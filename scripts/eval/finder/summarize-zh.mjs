// Pass a scratch directory populated by docs/compact-zh.md and a NEW output
// path. Only fixed descriptors and checked numeric aggregates leave the run.
import {join} from "node:path";
import {writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {read,numeric,summarizeChanges,summarizeRuns} from "./check-results.mjs";
const [root,out]=process.argv.slice(2);
if(!out)throw Error("Expected RUN_DIRECTORY NEW_SUMMARY_JSON");
const group=key=>[1,2,3].map(n=>join(root,"stable",key+"-"+n+".json"));
const metric=name=>join(root,"metrics",name+".json");
const examples={
  e5:summarizeRuns(group("be"),{dimensions:384,bits:4,encoderId:"multilingual-e5-small/761b726/onnx_q8/trunc256/mean/v1"}),
  bge:summarizeRuns(group("bz"),{dimensions:512,bits:2,encoderId:"bge-small-zh-v1.5/75c43b0/onnx_q8/trunc256/cls/plain/v1"})
};
const {cpu,node,repeats}=examples.e5;
for(const model of Object.values(examples)){
  assert.deepEqual([model.cpu,model.node,model.repeats],[cpu,node,repeats]);
}
const a=examples.bge.checkpoints[1].systems.compact.summary;
const stats=(list,fn)=>{
  const values=list.map(item=>numeric(fn(item)));
  return [Math.min(...values),Math.max(...values)];
};
const connections={};
const expected={questions:48,bothInFive:a.all.both,firstIsOneOfPair:a.all.first,
  eitherInFive:a.all.any,firstIsDifferentPerson:a.all.relativeFirst,
  pairsRecoveredAfterCorrectChoice:a.all.any,unsupported:12,
  unsupportedWithCandidates:a.unsupportedWithLeads};
for(const name of ["scan","direct"]){
  const list=group(name).map(read);
  const [selection,count]=name==="scan"?["unindexed-literal",80000]:["known-source",48];
  for(const {setup:s,semantic,knownHistory:k} of list){
    assert.deepEqual([s.selection,s.people,s.products,s.turns,s.ownerConfirmedPairs,s.selectionReads],[selection,1,3,5000,24,count]);
    assert.deepEqual([k.n,k.sourceReadsPerView,k.promptTokens],[24,2,0]);
    assert.deepEqual(semantic,list[0].semantic);
    const {unsupportedWithOtherLinkedStories:other,...remaining}=semantic;
    assert(Number.isInteger(other)&&other>=0&&other<=12);
    assert.deepEqual(remaining,expected);
  }
  connections[name]={selectionReads:count,connectionMs:stats(list,r=>r.setup.connectionMs),
    sourceFileBytes:stats(list,r=>r.setup.linkedSourceFileBytes),
    p50Ms:stats(list,r=>r.knownHistory.p50),p95Ms:stats(list,r=>r.knownHistory.p95)};
  const semantic=numeric(list[0].semantic);
  if(connections.oracle)assert.deepEqual(connections.oracle,semantic);
  connections.oracle=semantic;
}
Object.assign(connections,{manuallyConfirmedPairs:24,reopenedViews:24,readsEach:2,promptTokens:0});

const changes={},native={},translated={},dev={};
for(const key of ["e5","bge"]){
  const {changes:data}=summarizeChanges(metric("changes-"+key));
  changes[key]=data;
}
assert.deepEqual(changes.e5.systems.text,changes.bge.systems.text);
const split=(file,part)=>{
  const {split,...numbers}=read(metric(file));
  assert.equal(split,part+"-zh");
  const {cases,supported,turnLabels,unsupported}=numbers;
  assert.deepEqual([cases,supported,turnLabels,unsupported],part==="holdout"?[364,342,301,22]:[106,99,93,7]);
  return numeric(numbers);
};
for(const key of ["e5","official4","official2","plain4","plain2"]){
  const life=numeric(read(metric("life-"+key)));
  assert.deepEqual([life.people,life.questions,life.eligible,life.stored],[10,3380,67,16648]);
  native[key]=life;
  translated[key]=split("holdout-"+key,"holdout");
  for(const baseline of ["local","fitted"])assert.deepEqual(translated[key].systems[baseline],translated.e5.systems[baseline]);
  assert.deepEqual(life.systems.local,native.e5.systems.local);
  if(key!=="e5")dev[key]=split("dev-"+key,"dev");
}
const data={format:1,version:"0.7.0-rc.2",cpu,node,repeats,
  scope:"Synthetic Chinese (selection and change trials), translated LongMemEval-S and a restricted Chinese LifeBench subset. Previously inspected. Retrieval only. Connections require correct explicit choices.",
  examples:{e5:examples.e5.checkpoints,bge:examples.bge.checkpoints},connections,changes,translated,native,dev};
writeFileSync(out,JSON.stringify(data,null,2)+"\n",{flag:"wx"});
console.log("Checked three runs per model, six connection trials, both development and holdout translations and LifeBench.");
