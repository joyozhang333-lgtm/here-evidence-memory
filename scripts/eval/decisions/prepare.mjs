// Build fictional histories on disk, then export model requests and the scoring
// key to separate files. No reference answer or case label enters the model.
import {candidateAtTime} from "../../../examples/citations/when.mjs";
import {scenes} from "./scenes.mjs";
import assert from "node:assert/strict";
import {openSQLiteStore} from "here-evidence-memory/sqlite";
import {createAgentMemory} from "here-evidence-memory/agent";
import {mkdtempSync,copyFileSync,mkdirSync,writeFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {randomBytes,createHash} from "node:crypto";

const [folder,split]=process.argv.slice(2);
assert(folder&&["dev","test"].includes(split),"Use OUTPUT dev|test");
mkdirSync(folder,{recursive:true});
const local=mkdtempSync(join(tmpdir(),"meetanew-decisions-"));
const start=Date.UTC(2026,1,1),end=Date.UTC(2026,10,18),clock=()=>end+86400000;
const key=randomBytes(32);
const dig=x=>createHash("sha256").update(x).digest("hex");
const person={tenantId:"fiction",userId:"one",space:"shared"};
const options=["A","B","C"];
const variants=["same","change","open","early","revoked"];
const arms=["first","latest","history","routed"];
function login(filename){
  const store=openSQLiteStore({filename,key,layout:"compact"});
  const service=createAgentMemory({store,clock});
  const app=product=>service.forProduct({...person,product});
  return {journal:app("journal"),companion:app("companion"),reader:app("planner"),close:()=>store.close()};
}
function prepare(language,lines){
  const filename=join(local,"before.db");
  const {journal,reader,companion,close}=login(filename);
  try{
    journal.grant();reader.grant();companion.grant();
    const turns=Array.from({length:4999},(_,i)=>({sessionId:"s"+Math.floor(i/25),turnId:"m"+i,
      role:"user",at:start+i*3600000,text:i===0?lines[0]:language==="zh"?
        "今天在公园散步，记下第"+i+"片树叶。":"On my walk in the park I sketched leaf number "+i+"."}));
    const preview=journal.previewImport(turns,{topicFor:v=>v.turnId==="m0"?"subject":undefined});
    assert.equal(journal.commitImport(preview).inserted,4999);
  }finally{close();}
  return filename;
}
const requests=[],answers=[];
async function exercise(family,language,lines,variant,original){
  const filename=join(local,"after.db");
  copyFileSync(original,filename);
  const update=variant==="same"?1:variant==="open"?3:2;
  const writer=login(filename);
  try{
    assert.equal(writer.companion.remember({at:end,sessionId:"last",turnId:"m4999",text:lines[update],factKey:"subject"}),"ok");
    if(variant==="revoked")writer.reader.revoke();
  }finally{writer.close();}
  const {reader,close}=login(filename);
  try{
    const question=lines[variant==="early"?5:4];
    const order=[0,1,2].sort((x,y)=>dig(family+variant+x).localeCompare(dig(family+variant+y)));
    const choices=order.map(i=>[lines[6],lines[7],language==="zh"?"没有足够依据":"Insufficient evidence"][i]);
    const truth=variant==="open"||variant==="revoked"?2:variant==="change"?1:0;
    for(const arm of arms){
      const id=dig([split,family,variant,language,arm].join("/")).slice(0,20);
      const trace=reader.trace(question,{topic:"subject",maxReads:8,
        ...(arm==="first"?{asOf:start}:{}),limit:arm==="history"||arm==="routed"?3:1});
      const chosen=arm==="routed"?await reader.review(trace,({candidates})=>candidateAtTime(question,trace,candidates)):trace;
      const packet=reader.packet(chosen,{format:"history",language,maxBytes:512});
      const memory=packet.text;
      if(memory)assert(reader.isCurrent(packet));
      if(variant==="revoked")assert.equal(memory,"");
      const refs=packet.evidence.map(e=>{
        const resolved=reader.cite(packet,[e.ref]);
        return {turn:e.turnId,valid:resolved.reason==="resolved"&&reader.isCurrent(resolved)};
      });
      requests.push({id,language,memory,question,choices});
      answers.push({id,language,split,family,variant,arm,truth:options[order.indexOf(truth)],
        unknown:options[order.indexOf(2)],support:truth===2?null:variant==="early"?"m0":"m4999",
        refs,bytes:packet.bytes,reservations:trace.readCount,action:trace.next,reason:trace.reason});
    }
  }finally{close();}
}
try{
  for(const [family,set,zh,en] of scenes){
    if(set!==split)continue;
    for(const [language,lines] of [["zh",zh],["en",en]]){
      const original=prepare(language,lines);
      for(const variant of variants)await exercise(family,language,lines,variant,original);
      rmSync(original);
    }
  }
}finally{rmSync(local,{recursive:true,force:true});}
assert.equal(requests.length,(split==="test"?8:4)*2*variants.length*arms.length);
assert.equal(new Set(requests.map(x=>x.id)).size,requests.length);
for(const [name,entries] of [["inputs",requests],["key",answers]]){
  const data=entries.sort((a,b)=>a.id.localeCompare(b.id)).map(v=>JSON.stringify(v)).join("\n")+"\n";
  writeFileSync(join(folder,name+".jsonl"),data);
  console.log(name,entries.length,dig(data));
}
