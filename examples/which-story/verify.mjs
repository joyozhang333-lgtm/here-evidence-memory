import {readFileSync,rmSync,mkdtempSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";
const lab=mkdtempSync(join(tmpdir(),"meetanew-replay-"));
const cwd=new URL("./",import.meta.url);
const file=join(lab,"trial.json");
const run=(args,options={})=>execFileSync(process.execPath,args,{cwd,stdio:"inherit",...options});
try{
  run(["--test","choose.test.mjs"]);
  run(["run.mjs",file],{stdio:["ignore","ignore","inherit"]});
  const observed=JSON.parse(run(["summarize.mjs",file],{stdio:["ignore","pipe","inherit"],encoding:"utf8"}));
  const pinned=JSON.parse(readFileSync(new URL("observed.json",cwd)));
  assert.deepEqual(observed,pinned);
  for(const trial of observed.trials) {
    const {all,paraphrase}=trial.results;
    console.log(`${trial.n} 条。48 问中，首条找对事件 ${all.relevantFirst}，找错 ${all.wrongFirst}，无候选 ${all.noLeads}。`);
    console.log(`换种问法，前五条中有任一相关原话 ${paraphrase.anyInFive}/24。模拟人能选对时，找齐两次原话的上限 ${all.bothAfterCorrectChoice}/48。`);
  }
  console.log("与固定结果一致。Verified the original and updated statements, cancellations and permissions.");
} finally {
  rmSync(lab,{recursive:true,force:true});
}
