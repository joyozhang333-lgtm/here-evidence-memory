import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {digest,hashOf} from "./fixture.mjs";
import {modelId} from "./personal.mjs";
const [fit,counts,regression,cost,out]=process.argv.slice(2);
if(!out)throw Error("Pass calibration, diagnostic, public, timing and new output paths");
const [f,c,p,t]=[fit,counts,regression,cost].map(file=>JSON.parse(readFileSync(file)));
assert.equal(f.examples,1260);assert.equal(f.model,modelId);assert.equal(c.model,modelId);
assert.equal(f.digest,"1ca5849b8b9bd2d3295c3d12eef16a811ede56de9449c011234788486269a68c");
assert.equal(f.weights.length,512);assert.equal(digest(Int8Array.from(f.weights)),f.digest);
const source=readFileSync(new URL("./personal.mjs",import.meta.url),"utf8");
assert.deepEqual(JSON.parse(source.match(/const shift=new Int8Array\((\[[\s\S]+?\])\);/)[1]),f.weights);
const scripts=["calibrate.mjs","compare.mjs","fixture.mjs","PROTOCOL.md","personal.mjs","cases.json"];
assert.deepEqual(Object.keys(c.sha256).sort(),scripts.sort());
for(const name of scripts)assert.equal(hashOf(name),c.sha256[name]);
for(const [report,name] of [[t,"storage.mjs"],[p,"public.mjs"]]){
  assert.equal(report.node,c.node);assert.equal(report.example,c.sha256["personal.mjs"]);
  assert.equal(report.script,hashOf(name));c.sha256[name]=report.script;
}
c.sha256["summarize.mjs"]=hashOf("summarize.mjs");
const data={version:"0.7.0-rc.3",experiment:"Optional owner query direction. Not enabled by default.",
  scope:"The same 36 fictional stories and 144 questions in each of three histories. 5000 user messages per history. Counts refer to retrieval. No live users or generated answers.",
  ranks:"One row for each question in cases.json order. Four questions per story. The four numbers are ranks of the prior, change, other and side statement. Zero means missing from view. Blocked, gained and lost use 1-based question numbers.",
  node:c.node,model:c.model,sha256:c.sha256,training:{pairs:f.examples,bytes:f.bytes,digest:f.digest}};
for(const key of ["routine","mixed","nearby"]){
  const {admitted,systems,trace,unavailable}=c[key];
  assert.equal(admitted,5000);assert(!unavailable.flat().some(Boolean));
  for(const mode of ["all","prefix","mine"]){
    const r=systems[mode];
    assert.equal(r.maxReads,8);assert.equal(r.queries,143);assert.equal(r.total,1144);
    assert.deepEqual(r.blocked,[130]);assert.equal(r.missing.withLeads,36);
    assert.equal(trace[mode].length,144);
    const own=trace[mode].filter((_,i)=>i%4<2);
    assert(own.every(x=>x.length===4&&x.every(n=>Number.isInteger(n)&&n>=0&&n<=8)));
    assert.equal(own.filter(([a,b])=>a&&b).length,r.personal.both);
    assert.equal(own.filter(([a,b])=>a||b).length,r.personal.either);
    assert.equal(own.filter(([,,o])=>o).length,r.personal.other);
    assert.equal(own.filter(([,,o])=>o===1).length,r.personal.otherFirst);
    assert.equal(trace[mode].filter((x,i)=>i%4===2&&x[2]).length,r.askingOther.visible);
    if(mode!=="all")assert.equal(systems.all.personal.both+r.personal.gained.length-r.personal.lost.length,r.personal.both);
  }
  data[key]={admitted,systems,trace};
}
assert.equal(p.cases,364);assert.equal(p.supported,342);assert.equal(p.unsupported,22);
assert.equal(p.systems.all.all5+p.changes.all5.gained-p.changes.all5.lost,p.systems.mine.all5);
data.regression=p;
assert.equal(t.runs.length,3);
for(const r of t.runs){
  assert.equal(r.checkpoint,722096);
  assert.equal(r.build.readCount,5000);
  assert.equal(r.reopens.length,2);assert(r.reopens.every(x=>x.originals===0));
  for(const k of ["all","mine"]){
    assert.equal(r.arms[k].both,c.routine.systems[k].personal.both);
    assert.equal(r.arms[k].wall.n,142);assert.equal(r.arms[k].reads,1136);
    assert.deepEqual(r.arms[k].blocked,[66]);
  }
}
data.cost={machine:"Apple M2",units:"Wall times in ms, storage in bytes",
  scope:"Routine only, 72 personal questions repeated twice per mode. Blocked index 66 within the personal subset is 130 in the full list. Two cold reopen checks per run. Warm timings exclude blocked calls. Rest includes the final view check.",
  runs:t.runs};
writeFileSync(out,JSON.stringify(data)+"\n",{flag:"wx"});
console.log("Verified three histories, public regression and three store replays");
