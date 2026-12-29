// Merge aggregate measurements from fresh, local processes. No files with model input or output.
import {readFileSync} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
const [folder]=process.argv.slice(2);
if(!folder)throw Error("Pass a directory containing the aggregate measurements");
const read=name=>JSON.parse(readFileSync(join(folder,name+".json"),"utf8"));
const runs=[1,2,3].map(n=>read("cost-"+n));
const {node,cpu,arch,tokens}=runs[0];
assert.equal(tokens.encoder,"o200k_base");
for(const run of runs) {
  assert.deepEqual([run.node,run.cpu,run.arch,run.tokens],[node,cpu,arch,tokens]);
  assert.deepEqual(run.results.map(row=>row.total),[1000,5000,20000,100000]);
  for(const {compact:c} of run.results){
    assert.equal(c.freeRead.samples,31);
    assert.equal(c.broadBudget.samples,21);
    assert.ok(["refine","ok"].includes(c.specificBudget.state));
  }
}
const replay=["EN-holdout","EN-dev","ZH-holdout","ZH-dev"].map(read);
for(const row of replay){
  assert.equal(row.exactRankings,row.cases);
  assert(row.fewerRows<=row.usedIndex&&row.usedIndex<=row.indexBuilt&&row.indexBuilt<=row.cases);
}
const stories=["mixed-synthetic","mixed-EN","mixed-ZH"].map(read);
for(const row of stories){
  assert.equal(row.total,5000);
  assert.equal(row.revokedSources,0);
}
const report={sdk:"0.6.0",machine:{node,cpu,arch},tokens,runs:runs.map(r=>r.results),replay,stories};
function check(value){
  if(typeof value==="number")assert(Number.isFinite(value)&&value>=0);
  else if(typeof value==="string")assert.match(value,/^[a-zA-Z0-9_. -]{1,80}$/u);
  else if(typeof value==="object"&&value)for(const [key,child] of Object.entries(value)){
    assert.match(key,/^[a-zA-Z0-9_-]+$/u); check(child);
  }
  else throw Error("Unexpected data in aggregate");
}
check(report);
console.log(JSON.stringify(report,null,2));
