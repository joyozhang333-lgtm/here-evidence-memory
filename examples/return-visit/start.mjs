// Synthetic only. Simulated verified logins, choices and approvals.
// No remote calls. Node 24, after npm run build. Pass a pinned local BGE
// directory only to replay the optional first search with its real encoder.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {mkdtempSync,rmSync,statSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {performance} from "node:perf_hooks";
import {createAgentMemory} from "../../dist/agent.js";
import {openSQLiteStore} from "../../adapters/sqlite.mjs";
import {openEncoder} from "../compact-search/encoder.mjs";
import {examples,ingest} from "./history.mjs";
import {clock,names,person} from "../which-story/fixture.mjs";
import {openShelf} from "./shelf.mjs";

const args=process.argv.slice(2);
const directory=args.find(a=>!a.startsWith("--"));
const size=args.includes("--large")?100000:5000;
const {x,positions,cases}=examples();
const [early,later,other]=positions[2].map(i=>x[i]);
const expected=[early.text,later.text];
const audience=[names[0],names[2]];
const key=randomBytes(32),settingsKey=randomBytes(32);
const dir=mkdtempSync(join(tmpdir(),"timeply-visit-"));
const filename=join(dir,"history.sqlite"),settings=join(dir,"settings.sqlite");
const stats={messages:size,first:directory?"local-encoder":"owner-selection",firstArchive:5000};
let store,shelf,visit,encoder;
function close(){
  visit?.close();shelf?.close();store?.close();
  visit=shelf=store=undefined;
}
function login(product){
  store=openSQLiteStore({filename,key,layout:"compact"});
  const memory=createAgentMemory({store,clock});
  shelf=openShelf({filename:settings,key:settingsKey});
  visit=shelf.forLogin({owner:person,memory,product,products:names,isActive:()=>true});
  return names.map(p=>memory.forProduct({...person,product:p}));
}
function check(view){
  const rows=view.read();
  assert.deepEqual(rows?.map(r=>r.text),expected);
  assert(!rows.some(r=>r.text===other.text));
  assert(!JSON.stringify(view).includes(early.text));
  assert(rows.every(r=>!r.sessionId&&!r.turnId));
}
function distribution(samples){
  const times=samples.slice().sort((a,b)=>a-b);
  const quantile=f=>Number(times[Math.ceil(times.length*f)-1].toFixed(3));
  return {n:times.length,medianMs:quantile(.5),p95Ms:quantile(.95)};
}
try{
  const apps=login(names[0]);
  apps.forEach(app=>app.grant());
  ingest(apps,x);
  const before=apps.map(app=>app.status().revision);
  // Saying that the two belong together need not grant ongoing access.
  const trial=visit.inspect([early,later]);
  check(trial);
  assert.equal((await visit.keep(trial,audience,()=>false)).state,"not-saved");
  assert.equal(trial.read(),null);
  let chosen;
  if(directory){
    encoder=openEncoder({directory,model:"bge-zh",python:process.env.LOCAL_PYTHON||"python3"});
    const review=visit.startSearch(encoder);
    const setup=await review.prepare({maxReads:5000});
    assert.equal(setup.indexed,5000);
    const first=await review.ask(cases[2][4]);
    const next=await review.compare(first,cases[2][7]);
    chosen=await review.choose(next,rows=>{
      // Scripted reviewer for this fixture only. The model never selects.
      assert.deepEqual([rows[0].text,rows[3].text],expected);
      return [0,3];
    });
    stats.firstIndex=setup.indexed;
    stats.firstLookupReads=chosen.reads;
  }else{
    chosen=visit.inspect([early,later]);
    check(chosen);
    stats.firstLookupReads=chosen.reads;
  }
  const saved=await visit.keep(chosen,audience,async(rows,to)=>{
    assert.deepEqual(rows.map(r=>r.text),expected);
    assert.deepEqual(to,audience);
    return true; // Fixture only. A second, explicit owner action.
  });
  assert.equal(saved.state,"saved");
  stats.recordBytes=saved.recordBytes;
  stats.sourceTagBytes=64;
  assert.equal(chosen.read(),null);
  assert.deepEqual(apps.map(app=>app.status().revision),before);
  encoder?.close();encoder=undefined;
  if(size>5000){
    // The first search, if requested, still used only the original 5,000.
    // Additional *later* messages test whether the saved pair survives.
    const begin=Date.UTC(2026,5,1);
    for(let start=5000;start<size;start+=5000){
      const rows=Array.from({length:5000},(_,i)=>{
        const n=start+i;
        return {product:names[n%3],sessionId:"more-"+Math.floor(n/10),turnId:"m"+n%10,
          at:begin+n*60000,text:"我把日历翻到下一页，记下今天走过的第"+n+"段路。"};
      });
      ingest(apps,rows);
    }
  }
  close();
  stats.settingsFileBytes=statSync(settings).size;
  stats.historyFileBytes=statSync(filename).size;
  login(names[1]); // One source came from here. It was not in the audience.
  const denied=visit.fromSource(early);
  assert.equal(denied.read(),null);
  assert.equal(denied.reads,0);
  close();
  const fresh=[],warm=[];
  for(let i=0;i<21;i++){
    const start=performance.now();
    login(names[2]);
    const view=visit.fromSource(early);
    const shown=view.read();
    fresh.push(performance.now()-start);
    assert.deepEqual(shown?.map(row=>row.text),expected);
    assert.equal(view.reads,2);
    check(view);
    for(let n=0;n<30;n++){
      const t=performance.now();
      const again=visit.fromSource(n%2?early:later),rows=again.read();
      warm.push(performance.now()-t);
      assert.equal(again.reads,2);
      assert.deepEqual(rows?.map(row=>row.text),expected);
    }
    close();
  }
  stats.returnOriginalReads=2;
  stats.reopenBothAndDisplay=distribution(fresh);
  stats.repeatDisplay=distribution(warm);
  login(names[0]);
  assert(await visit.remove(visit.fromSource(later),()=>true));
  assert.equal(visit.open(saved.slot).read(),null);
  check(visit.inspect([early,later]));
  close();
  login(names[2]);
  assert.equal(visit.open(saved.slot).read(),null);
  assert.equal(visit.fromSource(early).read(),null);
  stats.removedAcrossProducts=true;
  stats.originalsRetained=true;
  console.log(JSON.stringify(stats,null,2));
}finally{
  encoder?.close();close();
  key.fill(0);settingsKey.fill(0);
  rmSync(dir,{recursive:true,force:true});
}
