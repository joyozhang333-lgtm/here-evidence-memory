/** Aggregate previously produced fixture and public-corpus reports. No raw text,
 * embeddings, original record identifiers or local paths in the output.
 * Inputs: new output file, changes, English, translated Chinese, LifeBench,
 * then at least three comparable runs of examples/compact-search/benchmark.mjs.
 */
import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {positions} from "../../../examples/which-story/fixture.mjs";
const [out,changesFile,en,zh,life,...files]=process.argv.slice(2);
if(files.length<3)throw Error("Expected NEW_OUTPUT CHANGES EN ZH LIFE REPLAY1 REPLAY2 REPLAY3 ...");
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const nonnegative=x=>{assert(Number.isFinite(x)&&x>=0);return x;};
function numeric(node){
  if(typeof node==="number")return nonnegative(node);
  if(Array.isArray(node))return node.map(numeric);
  assert(node&&typeof node==="object");
  return Object.fromEntries(Object.entries(node).map(([k,v])=>{
    assert(/^[a-zA-Z][a-zA-Z0-9]*$/.test(k));return [k,numeric(v)];
  }));
}
const input=files.map(read);
const {cpu,node}=input[0];
assert(["arm64","x64"].includes(cpu)&&/^v\d+\.\d+\.\d+$/.test(node));
for(const r of input){
  assert.deepEqual([r.cpu,r.node],[cpu,node]);
  assert.deepEqual(r.cases.map(c=>c.n),[1000,5000]);
}
const minMax=values=>[Math.min(...values),Math.max(...values)];
function quality(rows){
  assert.equal(rows.length,60);
  const summary={};
  for(const [name,parity] of [["cue",0],["rephrased",1],["all",-1]]){
    const questions=Array.from({length:48},(_,i)=>i).filter(i=>parity<0||i%2===parity);
    const s=summary[name]={questions:questions.length,first:0,any:0,later:0,both:0,relativeFirst:0,relativeIncluded:0,empty:0};
    for(const i of questions){
      const {ids}=rows[i];
      const [a,b,c]=positions(Math.floor(i/2));
      s.first+=+(ids[0]===a||ids[0]===b);
      s.any+=+(ids.includes(a)||ids.includes(b));
      s.later+=+ids.includes(b);
      s.both+=+(ids.includes(a)&&ids.includes(b));
      s.relativeFirst+=+(ids[0]===c);
      s.relativeIncluded+=+ids.includes(c);
      s.empty+=+!ids.length;
    }
  }
  summary.unsupportedWithLeads=rows.slice(48).filter(x=>x.ids.length>0).length;
  return summary;
}
const checkpoints=input[0].cases.map(({n},i)=>{
  const runs=input.map(x=>x.cases[i]);
  const range=fn=>minMax(runs.map(c=>nonnegative(fn(c))));
  for(const r of runs){
    assert.deepEqual([r.admitted,r.built.added,r.built.readCount,r.restored.restored,r.restored.readCount],[n,n,n,n,0]);
    assert.deepEqual([r.cold.restored,r.cold.reads,r.add.added,r.add.readCount],[n,12,3,3]);
    assert.equal(r.saved.bytes,n*208+1584);
    assert.equal(r.built.arrayBytes,Math.ceil(n/64)*64*208+1536);
  }
  const systems={};
  const pct=(rows,p)=>rows.slice().sort((x,y)=>x-y)[Math.ceil(p*rows.length)-1];
  for(const name of ["lexical","compact","mixed"]){
    const initial=runs[0][name].results;
    const summary=quality(initial);
    for(const r of runs){
      const {results,reads,timesMs}=r[name];
      assert.deepEqual(r[name].summary,summary);
      // Each new random SQLite key changes the lexical candidate buckets.
      // Compare every returned ID and state. Report read counts as a range.
      const order=a=>a.map(({ids,state})=>[ids,state]);
      assert.deepEqual(order(results),order(initial),"Returned candidates or states changed");
      for(const x of results){
        assert(x.ids.length<=5&&x.ids.every(id=>Number.isInteger(id)&&id>=0&&id<n));
        assert(x.reads<=(name==="lexical"?n:12));
      }
      for(const [field,measured] of [["ms",timesMs],["reads",reads]]){
        const list=results.map(x=>x[field]);
        assert.deepEqual([measured.n,measured.p50,measured.p95],[60,pct(list,.5),pct(list,.95)]);
      }
    }
    systems[name]={summary,p50Reads:range(c=>c[name].reads.p50),p95Reads:range(c=>c[name].reads.p95),
      p50Ms:range(c=>c[name].timesMs.p50),p95Ms:range(c=>c[name].timesMs.p95)};
  }
  return numeric({n,systems,sourceBytes:range(x=>x.sourceBytes),diskBytes:range(x=>x.diskBytes),
    extraDiskBytes:range(x=>x.diskBytes-x.sourceBytes),packedBytes:runs[0].saved.bytes,arrayBytes:runs[0].built.arrayBytes,
    prepareMs:range(c=>c.buildMs),saveMs:range(c=>c.saveMs),reopenMs:range(c=>c.restartMs),
    noChangeMs:range(c=>c.refreshMs),addThreeMs:range(c=>c.addMs),
    coldRestoreMs:range(c=>c.cold.restoreMs),coldWorkerMs:range(c=>c.cold.coldQueryMs),
    coldTotalMs:range(c=>c.cold.subprocessMs)});
});
const changes=numeric(read(changesFile));
assert.deepEqual([changes.input,changes.admitted,changes.customAdmitted],[5000,5000,48]);
for(const [key,groups] of Object.entries(changes.ranks)){
  for(const [goal,name] of ["prior","changed","other","unknown"].entries()){
    const trial=groups[name],actual=changes.systems[key][name];
    assert.equal(trial.length,16);
    for(const {positions,n,reads} of trial){
      assert(n<=5&&reads<=(key==="text"?5000:12));
      assert(positions.length===3&&positions.every(p=>Number.isInteger(p)&&p<=n));
    }
    const score=predicate=>trial.filter(({positions,n})=>predicate(positions,n)).length;
    assert.deepEqual(actual,goal===3?{withLeads:score((_,n)=>n>0)}:{
      first:score(p=>p[goal]===1),any5:score(p=>p[goal]>0),
      sameStoryWrongFirst:score(p=>p.includes(1)&&p[goal]!==1),empty:score((_,n)=>!n)
    });
  }
}
// The row number below is a zero-based fictional story index. Keep only the
// ranks of its own three utterances. 0 means absent from the first five.
const selected={};
for(const [system,groups] of Object.entries(changes.ranks)){
  selected[system]=Object.fromEntries(Object.entries(groups).map(([g,records])=>[g,records[11]]));
}
delete changes.ranks;
const corpora={};
for(const [name,file] of [["en",en],["zh",zh]]){
  const {split,...stats}=read(file);
  assert.equal(split,"holdout-"+name);
  corpora[name]=numeric(stats);
}
corpora.life=numeric(read(life));
const report={format:1,cpu,node,repeats:input.length,checkpoints,changes,letters:{storyIndex:11,ranks:selected},corpora};
writeFileSync(out,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
console.log("Recomputed ranks, coverage and quantiles. All runs have identical ordered candidates.");
