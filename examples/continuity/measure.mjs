// Node 24 + a local Python with a cached tiktoken o200k_base vocabulary.
// The customer kit itself only requires Node.
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {cpus,arch,platform} from "node:os";
import assert from "node:assert/strict";
import {plot} from "../../site/longitudinal.js";

const [output,iterations="11"]=process.argv.slice(2),trials=Number(iterations);
assert(output&&Number.isSafeInteger(trials)&&trials>0&&trials<=40,"Pass a new output path and 1–40 iterations");
const source=name=>new URL(name,import.meta.url);
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const files=Object.fromEntries(["start.mjs","measure.mjs","../../site/longitudinal.js","../../src/agent.ts",
  "../../adapters/sqlite.mjs","../../adapters/directory.mjs"].map(k=>[k,sha(readFileSync(source(k)))]));
// Illustrative dated data only. Keys stay in the host map. No prompt is
// assembled or sent by the owner review, approval guard or private archive.
const payload=lang=>{
  const c=plot[lang],date=["01-04","01-06","04-17","10-12"];
  const dated=ids=>JSON.stringify(ids.map(i=>[i+1,"2025-"+date[i],c.words[i]]));
  return {goalPair:dated([1,2]),allFour:dated([0,1,2,3])};
};
const python=`import tiktoken,json,sys
encoder=tiktoken.get_encoding('o200k_base')
obj=json.load(sys.stdin)
print(json.dumps(dict(version=tiktoken.__version__,name=encoder.name,
 counts={lang:{k:len(encoder.encode(s)) for k,s in data.items()} for lang,data in obj.items()})))`;
const tokens=JSON.parse(execFileSync(process.env.PYTHON??"python3",["-c",python],{
  input:JSON.stringify({zh:payload("zh"),en:payload("en")})}));
const cases=[["zh",1000],["zh",5000],["zh",20000],["zh",100000],["en",5000]];
const rows=cases.map(([lang,records])=>({lang,records,observations:[]}));
for(let i=0;i<trials;i++)for(let p=0;p<cases.length;p++){
  const set=rows[(i+p)%cases.length];
  const r=JSON.parse(execFileSync(process.execPath,[fileURLToPath(source("start.mjs")),String(set.records),
    "--json",...(set.lang==="en"?["--en"]:[])]));
  assert.equal(r.records,set.records);
  assert.equal(r.compareReads,4);
  assert.equal(r.guardReads,1);
  assert.equal(r.linkedReads,3);
  assert(r.correctedDraftStopped&&r.otherAccountBlocked&&r.oldPromptStopped&&r.logoutAndReopen&&r.revokedViewBlocked);
  assert.equal(r.unknownOutcome,"empty");
  assert.equal(r.automaticReads,0);
  assert.equal(r.ownerReads,1);
  assert.equal(r.repeatInserted,0);
  const {sqliteBytes,ingestWithReplayMs,indexAndCloseMs,reopenAndCompareMs,warmMedianMs,...fixed}=r;
  if(i===0)set.contract=fixed;
  else assert.deepEqual(set.contract,fixed);
  set.observations.push({sqliteBytes,ingestWithReplayMs,indexAndCloseMs,reopenAndCompareMs,warmMedianMs});
  console.log(i+1,set.lang,set.records,sqliteBytes,reopenAndCompareMs,warmMedianMs);
}
for(const group of rows){
  const v=group.observations;
  group.medians=Object.fromEntries(Object.keys(v[0]).map(key=>{
    const numbers=v.map(obs=>obs[key]).sort((a,b)=>a-b);
    return [key,(numbers[Math.floor(v.length/2)]+numbers[Math.floor((v.length-1)/2)])/2];
  }));
}
writeFileSync(output,JSON.stringify({version:"0.7.0-rc.4",node:process.version,sqlite:process.versions.sqlite,
  platform:platform(),arch:arch(),cpu:cpus()[0].model,trials,files,tokens,rows},null,2)+"\n",{flag:"wx"});
