// Node 24. Both databases are disposable. Only the public fictional stories.
import {randomBytes} from "node:crypto";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
import {tmpdir,cpus} from "node:os";
import {performance} from "node:perf_hooks";
import {join} from "node:path";
import assert from "node:assert/strict";
import {createAgentMemory} from "../../dist/agent.js";
import {openSQLiteStore} from "../../adapters/sqlite.mjs";
import {openShelf} from "../return-visit/shelf.mjs";
import {openEncoder} from "../compact-search/encoder.mjs";
import {savedSearch} from "./search.mjs";

const root=mkdtempSync(join(tmpdir(),"timeply-choices-"));
const secret=randomBytes(32),settingsKey=randomBytes(32);
const owner={tenantId:"lab",userId:"account",space:"personal"};
const products=["journal","coach"];
const clock=()=>Date.UTC(2026,11,10);
const slots=[],records=[],questions=[],at=new Map(),handles=new Map();
const read=f=>JSON.parse(readFileSync(new URL(f+".json",import.meta.url)));
function login(product){
  const store=openSQLiteStore({key:secret,filename:join(root,"source.sqlite"),layout:"compact"});
  const memory=createAgentMemory({clock,store});
  const shelf=openShelf({key:settingsKey,filename:join(root,"settings.sqlite")});
  const session={memory,owner,product,products,isActive:()=>true};
  const client=shelf.forLogin(session);
  return {shelf,session,client,memory,close(){client.close();shelf.close();store.close()}};
}

function dates(i){
  if(i===120)return ["2025-09-05","2025-09-19"].map(s=>Date.parse(s));
  if(i===121)return ["2026-03-02","2026-03-04"].map(s=>Date.parse(s));
  return [0,1].map(j=>Date.UTC(2025,0,1+2*i+j));
}

function examples(){
  const earlier=["which-story/cases","replies/cases","next-original/vignettes","continuity/stories","personal-search/cases"];
  for(const file of earlier){
    for(const row of read("../"+file))records.push([row[0],row[file.startsWith("next-")?2:1]]);
  }
  for(const [a,b,shared] of read("neighbors")){
    const n=records.length;
    for(const row of [a,b]){
      for(const [kind,q] of [["direct",row[2]],["indirect",row[3]],["absent",row[4]]])
        questions.push({kind,id:records.length,q});
      records.push(row.slice(0,2));
    }
    questions.push({kind:"ambiguous",id:n,q:shared});
  }
  assert.equal(records.length,144);
}

async function seed(){
  const one=login(products[0]);
  const skipped=[];
  try{
    const apps=products.map(product=>one.memory.forProduct({...owner,product}));
    apps.forEach(app=>app.grant());
    for(const [i,values] of records.entries()){
      const rows=values.map((text,j)=>({product:products[j],role:"user",at:dates(i)[j],
        sessionId:"s-"+i,turnId:"m-"+j,text}));
      // Respect the same SDK exclusions as a normal import. Never replace a
      // refused source or make an exception for a benchmark question.
      const checks=rows.map(({product,...row},j)=>apps[j].previewImport([row]));
      if(checks.some(report=>report.eligible!==1)){skipped.push(i);continue}
      checks.forEach((preview,j)=>assert.equal(apps[j].commitImport(preview).inserted,1));
      const view=one.client.inspect(rows);
      const ok=await one.client.keep(view,products,shown=>{
        assert.deepEqual(shown.map(r=>r.text),values);
        return true; // Simulated owner approval for this fictional pair
      });
      assert.equal(ok.state,"saved");
      slots.push(ok.slot);handles.set(i,ok.slot);
      assert(!at.has(rows[0].at));
      at.set(rows[0].at,i);
    }
  }finally{one.close()}
  assert.deepEqual(skipped,[40,42]);
  return skipped;
}

async function test(directory){
  examples();
  const skipped=await seed();
  const second=login(products[1]);
  const viewer=savedSearch({shelf:second.shelf,session:second.session,
    createEncoder:directory?()=>openEncoder({directory,model:"bge-zh",python:process.env.PYTHON??"python3"}):undefined});
  try{
    const start=performance.now();
    const build=await viewer.prepare(slots,{maxReads:284,approve:({pairs,localEncoding})=>
      pairs===142&&localEncoding===!!directory});
    const prepareMs=performance.now()-start;
    assert.deepEqual(build,{state:"ready",pairs:142,originalReads:284,packedVectorBytes:directory?72704:0});
    const report={provided:records.length,skipped,build};
    const ranking=options=>options.read()?.map(pair=>{
      assert(pair.every(r=>Object.keys(r).sort().join()==="at,product"));
      const id=at.get(pair[0].at);
      assert(Number.isInteger(id));assert.deepEqual(pair.map(r=>r.at),dates(id));
      return id;
    })??[];
    report.literal=[];
    for(const fragment of ["班主任","调座位","领读","已经原谅了","伸出一只手","我答应替她说"]){
      const options=await viewer.find({fragment});
      report.literal.push({fragment,state:options.state,ids:ranking(options)});
    }
    if(directory){
      report.trials=[];
      for(const {kind,id,q} of questions){
        const options=await viewer.find({question:q});
        report.trials.push({kind,id,state:options.state,ids:ranking(options)});
      }
      report.cost={questions:questions.length,passages:build.originalReads};
    }
    if(process.argv.includes("--timing")){
      const stats=samples=>{
        samples.sort((a,b)=>a-b);
        const quantile=q=>Number(samples[Math.ceil(q*samples.length)-1].toFixed(3));
        return {n:samples.length,medianMs:quantile(.5),p95Ms:quantile(.95)};
      };
      const timing={cpu:cpus()[0].model,node:process.version,localEncoder:!!directory,
        prepareMs:Number(prepareMs.toFixed(3))};
      const actions={exact:{fragment:"班主任"}};
      if(directory)actions.semantic={question:read("neighbors")[0][2]};
      for(const [method,request] of Object.entries(actions)){
        const dates=[],click=[];
        for(let t=0;t<21;t++){
          const before=performance.now();
          const list=await viewer.find(request);
          const ids=ranking(list);
          const chosen=ids.indexOf(120);
          assert(chosen>=0);
          const after=performance.now();
          const pair=await viewer.choose(list,items=>items[chosen]);
          assert.deepEqual(pair.read().map(r=>r.text),records[120]);
          dates.push(after-before);
          click.push(performance.now()-after);
        }
        timing[method]={toDates:stats(dates),clickToOriginals:stats(click)};
      }
      report.timing=timing;
    }
    report.selected=[];
    for(const [fragment,i] of [["调座位",120],["领读",121]]){
      const options=await viewer.find({fragment});
      assert.deepEqual(ranking(options),[i]);
      const shown=await viewer.choose(options,items=>items[0]); // Simulated click
      const rows=shown.read();
      assert.deepEqual(rows.map(r=>r.text),records[i]);
      report.selected.push({id:i,dates:rows.map(r=>new Date(r.at).toISOString().slice(0,10))});
      if(i===121){
        const other=login(products[0]);
        try{assert(await other.client.remove(handles.get(i),()=>true))}
        finally{other.close()}
        assert.equal(shown.read(),null);
        report.invalidated=true;
      }
    }
    return report;
  }finally{viewer.close();second.close()}
}

try{
  console.log(JSON.stringify(await test(process.argv.slice(2).find(s=>s!=="--timing")),null,2));
}finally{
  secret.fill(0);settingsKey.fill(0);
  rmSync(root,{recursive:true,force:true});
}
