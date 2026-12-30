// Regression only. Previously examined translated public LongMemEval-S
// histories in a local cache. The two modes have the SAME eight-read cap.
// This measures source retrieval, never final-answer accuracy.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {createAgentMemory} from "here-evidence-memory/agent";
import {digest,hashOf} from "./fixture.mjs";
import {personalArchive,modelId} from "./personal.mjs";

const [source,cache,out]=process.argv.slice(2);
if(!out)throw Error("Expected two local public folders and a new output file");
const lines=(path,sha)=>{
  const data=readFileSync(join(source,path+".jsonl"));
  assert.equal(digest(data),sha);
  return data.toString().trimEnd().split("\n");
};
const data=lines("input","e86325a33c6abc372fd033a4775d65090ac578e5a0835ab3df0f80547bd858bc");
const truth=lines("labels","db7051dfa27cfb70e7369ef13447ef44612fb4cda6ea9fd4f0f71ab8869a3167");
assert.equal(data.length,truth.length);
const db=new DatabaseSync(join(cache,"public-bge.sqlite"),{readOnly:true});
const lookup=db.prepare("SELECT embedding FROM v WHERE key=?");
function vector(text){
  const {embedding:b}=lookup.get(Buffer.from(digest(text),"hex"));
  assert.equal(b.byteLength,2048);
  const view=new DataView(b.buffer,b.byteOffset,b.byteLength);
  return Float32Array.from({length:512},(_,i)=>view.getFloat32(4*i,true));
}
async function predict({rows,question}){
  const sdk=createAgentMemory({clock:()=>100});
  const reader=sdk.forProduct({tenantId:"public",userId:"reader",product:"source"});
  reader.grant();
  for(const [key,text] of rows){
    const [sessionId,turnId]=key.split(":");
    assert.equal(reader.remember({sessionId,turnId,text,at:1}),"ok");
  }
  const encoder={encoderId:modelId,dimensions:512,
    encode:({kind,texts})=>texts.map(t=>vector((kind==="query"?"plain":"passage")+": "+t))};
  const archive=personalArchive({reader,encoder,products:["source"],isActive:()=>true});
  try{
    const built=await archive.prepare({maxReads:Math.max(1,rows.length)});
    assert.equal(built.indexed,rows.length);
    const result={};
    for(const focus of ["all","mine"]){
      const v=await archive.search(question,{maxChars:1000000,focus});
      assert(v.reads<=8&&["ok","refine","private"].includes(v.state));
      const leads=v.read();
      if(v.state==="ok")assert(leads);
      result[focus]={state:v.state,reads:v.reads,
        ids:(leads??[]).map(x=>x.sessionId+":"+x.turnId)};
    }
    return result;
  }finally{archive.close();}
}
const summary={split:"holdout-zh",node:process.version,script:hashOf("public.mjs"),example:hashOf("personal.mjs"),
  cases:data.length,supported:0,turnLabels:0,unsupported:0,systems:{},changes:{}};
try{
  for(let i=0;i<data.length;i++){
    const c=JSON.parse(data[i]);
    const predicted=await predict(c);
    const t=JSON.parse(truth[i]);
    assert(c.n===t.n&&t.split+"-"+t.lang===summary.split);
    const targets=new Set(t.target),gold=new Set(t.gold);
    if(t.abs)summary.unsupported++;
    else{summary.supported++;summary.turnLabels+=Number(gold.size>0);}
    let plain;
    for(const mode of ["all","mine"]){
      const {state,ids,reads}=predicted[mode];
      const r=summary.systems[mode]??={reads:0,noLeadsWhenUnsupported:0,states:{}};
      r.reads+=reads;
      r.states[state]=(r.states[state]??0)+1;
      if(t.abs){r.noLeadsWhenUnsupported+=Number(!ids.length);continue;}
      const checks={first:targets.has(ids[0]?.split(":")[0])};
      for(const k of [5,8]){
        const top=ids.slice(0,k),sessions=top.map(id=>id.split(":")[0]);
        checks["any"+k]=sessions.some(id=>targets.has(id));
        checks["all"+k]=targets.size>0&&[...targets].every(id=>sessions.includes(id));
        checks["turn"+k]=top.some(id=>gold.has(id));
      }
      for(const [name,ok] of Object.entries(checks)){
        r[name]=(r[name]??0)+Number(ok);
        if(plain){
          const delta=summary.changes[name]??={gained:0,lost:0};
          if(ok&&!plain[name])delta.gained++;
          if(!ok&&plain[name])delta.lost++;
        }
      }
      if(mode==="all")plain=checks;
    }
  }
  writeFileSync(out,JSON.stringify(summary,null,2)+"\n",{flag:"wx"});
  console.log(JSON.stringify(summary.systems));
}finally{db.close();}
