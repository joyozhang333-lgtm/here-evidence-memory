// Offline synthetic replay. Only the encoder sees question text during semantic ranking.
// No topic links, gold identifiers or case labels are given to the finder.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,statSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {openEncoder} from "./encoder.mjs";
import {openSQLiteStore} from "../../adapters/sqlite.mjs";
import {createAgentMemory} from "../../dist/agent.js";
import {stories,positions,names,ref,rows,numbers,person,clock,unknown} from "../which-story/fixture.mjs";

const weights={...JSON.parse(readFileSync(new URL("../local-search/weights.json",import.meta.url))),semantic:50};
const [path,output,choice]=process.argv.slice(2);
if(choice!==undefined&&choice!=="--bge-zh")throw Error("Expected --bge-zh or no flag");
const modelName=choice?"bge-zh":"e5",bits=choice?2:4;
if(!path||!output)throw Error("Usage: node examples/compact-search/benchmark.mjs MODEL NEW_OUTPUT_JSON [--bge-zh]");
const dir=mkdtempSync(join(tmpdir(),"meetanew-local-"));
const encoder=openEncoder({model:modelName,directory:path,python:process.env.PYTHON??"python3"});
const questions=stories.flatMap(s=>[s[3],s[5]]).concat(unknown);
const time=async fn=>{
  const start=performance.now(),out=await fn();
  return [out,Number((performance.now()-start).toFixed(3))];
};
const stats=values=>{
  const order=values.slice().sort((a,b)=>a-b);
  return {n:order.length,p50:order[Math.ceil(order.length*.5)-1],p95:order[Math.ceil(order.length*.95)-1]};
};
function evaluate(results) {
  const summary={};
  for(const [name,filter] of [["cue",i=>i%2===0],["rephrased",i=>i%2===1],["all",()=>true]]){
    const s={questions:0,first:0,any:0,later:0,both:0,relativeFirst:0,relativeIncluded:0,empty:0};
    for(const [i,{ids}] of results.entries()){
      if(i>=48||!filter(i))continue;
      const [early,later,relative]=positions(Math.floor(i/2));
      s.questions++;
      s.first+=Number(ids[0]===early||ids[0]===later);
      s.any+=Number(ids.includes(early)||ids.includes(later));
      s.later+=Number(ids.includes(later));
      s.both+=Number(ids.includes(early)&&ids.includes(later));
      s.relativeFirst+=Number(ids[0]===relative);
      s.relativeIncluded+=Number(ids.includes(relative));
      s.empty+=Number(!ids.length);
    }
    summary[name]=s;
  }
  summary.unsupportedWithLeads=results.slice(48).filter(r=>r.ids.length).length;
  return {summary,reads:stats(results.map(r=>r.reads)),timesMs:stats(results.map(r=>r.ms)),results};
}

async function run(n){
  const file=join(dir,n+".sqlite"),key=randomBytes(32);
  function open(){
    const store=openSQLiteStore({filename:file,layout:"compact",key});
    const app=createAgentMemory({store,clock});
    return {store,apps:names.map(product=>app.forProduct({...person,product}))};
  }
  const seed=open();
  let admitted=0;
  try{
    for(const app of seed.apps)app.grant();
    for(const {product,factKey,...turn} of rows.slice(0,n)){
      const state=seed.apps[names.indexOf(product)].remember(turn);
      assert(["ok","skipped"].includes(state));
      if(state==="ok")admitted++;
    }
    assert.equal(seed.apps.reduce((sum,app)=>sum+app.indexHistory(),0),admitted);
  }finally{seed.store.close();}
  const sourceBytes=statSync(file).size;
  let {store,apps}=open();
  let reader=apps[1];
  let online=true;
  let encoded=0;
  const passageMs=[],queryMs=[];
  const encode=async batch=>{
    const [vectors,ms]=await time(()=>encoder.encode(batch));
    if(batch.kind==="passage"){encoded+=batch.texts.length;passageMs.push(ms);}
    else queryMs.push(ms);
    return vectors;
  };
  const config={products:names,dimensions:encoder.dimensions,bits,batchSize:32,encode,isActive:()=>online,similarity:"adaptive",
    snapshot:{encoderId:encoder.encoderId,maxBytes:2_000_000}};
  let finder=reader.localFinder(config);
  try{
    const [built,buildMs]=await time(()=>finder.prepare({maxReads:n}));
    assert.equal(built.state,"ok");
    assert.equal(built.added,admitted);
    assert.equal(encoded,admitted);
    const [saved,saveMs]=await time(()=>finder.save());
    assert.equal(saved.state,"ok");
    finder.close();
    store.close();
    const diskBytes=statSync(file).size;
    const [cold,subprocessMs]=await time(()=>JSON.parse(execFileSync(process.execPath,
      ["--no-warnings",fileURLToPath(new URL("./cold-start.mjs",import.meta.url))],{
        encoding:"utf8",input:JSON.stringify({filename:file,key:key.toString("hex"),model:path,modelName,bits,dimensions:config.dimensions,
          identity:{...person,product:names[1]},products:names,encoderId:config.snapshot.encoderId,
          now:clock(),query:questions[1],n:admitted})
      })));
    const firstIds=cold.ids.map(s=>numbers.get(s));
    delete cold.ids;
    cold.subprocessMs=subprocessMs;
    const restart=performance.now();
    ({store,apps}=open());
    reader=apps[1];
    finder=reader.localFinder(config);
    const restored=await finder.prepare({maxReads:0});
    const restartMs=Number((performance.now()-restart).toFixed(3));
    assert.equal(restored.restored,admitted);
    assert.equal(restored.readCount,0);
    assert.equal(encoded,admitted);
    const [warm,refreshMs]=await time(()=>finder.prepare({maxReads:1}));
    assert.equal(warm.added,0);assert.equal(warm.readCount,0);
    const lexical=[],compact=[],mixed=[];
    for(const q of questions){
      for(const [name,find,list] of [
        ["lexical",()=>reader.findSessions(q,{limit:5,maxReads:n,maxChars:2400}),lexical],
        ["compact",()=>finder.find(q,{limit:5,maxReads:12,maxChars:2400}),compact],
        ["mixed",()=>finder.find(q,{limit:5,maxReads:12,maxChars:2400,weights}),mixed]
      ]){
        const [out,ms]=await time(find);
        const ids=out.evidence.map(r=>{
          const index=numbers.get(ref(r));
          assert(index<n&&r.text===rows[index].text&&r.at===rows[index].at&&!r.factKey);
          return index;
        });
        if(out.state==="ok")assert(reader.isCurrent(out));
        else assert(!ids.length);
        assert(ids.length<=5);
        if(name!=="lexical")assert(out.readCount<=12);
        list.push({ids,ms,reads:out.readCount,state:out.state});
      }
    }
    assert.equal(encoded,admitted);
    assert.deepEqual(firstIds,compact[1].ids);
    const queryTiming=stats(queryMs);
    const appends=Array.from({length:3},(_,i)=>({sessionId:"new",turnId:"u"+i,text:"我把新店的选址留到第"+(i+1)+"次见面再谈。"}));
    for(const row of appends)assert.equal(apps[2].remember(row),"ok");
    assert.equal((await finder.find(questions[0],{maxReads:5})).state,"stale");
    assert.equal((await finder.prepare({maxReads:2})).state,"refine");
    const [add,addMs]=await time(()=>finder.prepare({maxReads:3}));
    assert.equal(add.added,3);assert.equal(add.readCount,3);assert.equal(encoded,admitted+3);
    const lead=await finder.find(questions[0],{maxReads:5});
    assert(reader.isCurrent(lead));
    apps[2].revoke();
    assert(!reader.isCurrent(lead));
    assert.equal((await finder.find(questions[0],{maxReads:5})).state,"stale");
    return {n,admitted,sourceBytes,diskBytes,cold,built,buildMs,saved,saveMs,restored,restartMs,refreshMs,add,addMs,queryTiming,
      lexical:evaluate(lexical),compact:evaluate(compact),mixed:evaluate(mixed)};
  }finally{online=false;finder.close();store.close();}
}

try{
  const report={node:process.version,cpu:process.arch,encoderId:encoder.encoderId,bits,cases:[]};
  for(const n of [1000,5000]){
    const out=await run(n);
    report.cases.push(out);
    console.log(JSON.stringify({n,built:out.built,buildMs:out.buildMs,query:out.queryTiming,
      lexical:out.lexical.summary,compact:out.compact.summary,reads:out.compact.reads,ms:out.compact.timesMs}));
  }
  writeFileSync(output,JSON.stringify(report,null,2)+"\n",{flag:"wx",mode:0o600});
}finally{encoder.close();rmSync(dir,{recursive:true,force:true});}
