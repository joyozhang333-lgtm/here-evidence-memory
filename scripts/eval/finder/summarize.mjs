/** Aggregate previously produced fixture and public-corpus reports. No raw text,
 * embeddings, original record identifiers or local paths in the output.
 * Inputs: new output file, changes, English, translated Chinese, LifeBench,
 * then at least three comparable runs of examples/compact-search/benchmark.mjs.
 */
import {writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {read,numeric,summarizeChanges,summarizeRuns} from "./check-results.mjs";
const [out,changesFile,en,zh,life,...files]=process.argv.slice(2);
if(files.length<3)throw Error("Expected NEW_OUTPUT CHANGES EN ZH LIFE REPLAY1 REPLAY2 REPLAY3 ...");
const {cpu,node,checkpoints,repeats}=summarizeRuns(files);
const {changes,selected}=summarizeChanges(changesFile);
const corpora={};
for(const [name,file] of [["en",en],["zh",zh]]){
  const {split,...stats}=read(file);
  assert.equal(split,"holdout-"+name);
  corpora[name]=numeric(stats);
}
corpora.life=numeric(read(life));
const report={format:1,cpu,node,repeats,checkpoints,changes,letters:{storyIndex:11,ranks:selected},corpora};
writeFileSync(out,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
console.log("Recomputed ranks, coverage and quantiles. All runs have identical ordered candidates.");
