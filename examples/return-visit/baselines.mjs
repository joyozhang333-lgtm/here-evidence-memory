// Re-run both earlier experiments against the SAME rebuilt public vectors.
// The second script compares each plain ranking with the result from the
// first. Keep that check intact. Never replace a published measurement.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {join,dirname,resolve} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";

const [model,data,cache,out]=process.argv.slice(2);
assert(out,"Pass the pinned BGE directory, public holdout, slice cache and a new output directory");
const repo=fileURLToPath(new URL("../../",import.meta.url));
const root=mkdtempSync(join(tmpdir(),"timeply-controls-"));
try{
  const scripts=["continuity","personal-search"];
  const files=new Set(["package.json","dist/agent.js","examples/process.mjs",
    "examples/compact-search/encoder.mjs","examples/local-search/score.py",
    "examples/replies/reader.mjs","examples/which-story/fixture.mjs","examples/next-original/fixture.mjs"]);
  for(const dir of scripts){
    const name="examples/"+dir+"/observed.json";
    const recorded=JSON.parse(readFileSync(join(repo,name)));
    for(const entry of Object.keys(recorded.files))files.add(join("examples",dir,entry));
  }
  for(const name of files){
    assert(!name.startsWith("..")&&!name.startsWith("/"));
    const to=join(root,name);
    mkdirSync(dirname(to),{recursive:true});
    copyFileSync(join(repo,name),to);
  }
  const dest=resolve(out);
  mkdirSync(dest,{mode:0o700});
  for(const [i,dir] of scripts.entries()){
    const script=join(root,"examples",dir,i?"compare.mjs":"replay.mjs");
    const result=join(dest,dir+".json");
    execFileSync(process.execPath,[script,resolve(model),result,resolve(data),resolve(cache)],{cwd:root,stdio:"inherit"});
    if(i===0)writeFileSync(join(root,"examples/continuity/observed.json"),readFileSync(result),{flag:"wx"});
  }
}finally{rmSync(root,{recursive:true,force:true})}
