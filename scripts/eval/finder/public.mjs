// Replay only pinned, public, previously inspected LongMemEval-S inputs.
// Relevance labels are used by the evaluator, never by the index or encoder.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {createAgentMemory} from "../../../dist/agent.js";
const [source,cache,out,model,width,variant]=process.argv.slice(2);
const zh=model==="--bge-zh",dimensions=zh?512:384,bits=zh?Number(width):4;
assert(!model||(zh&&[2,4].includes(bits)&&["official","plain"].includes(variant)));
// Fixed from the compact development trials. Preserve the three lexical
// coefficients previously fitted to English development examples.
const weights={...JSON.parse(readFileSync(new URL("../../../examples/local-search/weights.json",import.meta.url))),semantic:50};
if(!out)throw Error("Expected public input folder, public embedding cache folder and new aggregate output");
const lines=path=>readFileSync(join(source,path+".jsonl"),"utf8").trimEnd().split("\n");
const data=lines("input"),truth=lines("labels");
const split=new Map([
  ["0d8e9e69a4bfa9349c59c32be7e390411d256275bb45734161d64ad8f02f8db2","dev-en"],
  ["3877dd4cee8c2c1f5ee11453a599bbc01a31b1aba9004789991a2c9f0c8e7371","dev-zh"],
  ["a9023d2d84ab52ab704417194131d89f52215b143bf134cff4266c88459051b4","holdout-en"],
  ["e86325a33c6abc372fd033a4775d65090ac578e5a0835ab3df0f80547bd858bc","holdout-zh"]
]).get(createHash("sha256").update(data.join("\n")+"\n").digest("hex"));
assert(split&&data.length===truth.length,"Unrecognized public input");
if(zh)assert(split.endsWith("-zh"));
const db=new DatabaseSync(join(cache,zh?"public-bge.sqlite":"public-e5-v1.sqlite"),{readOnly:true});
const lookup=db.prepare("SELECT embedding FROM v WHERE key=?");
function vector(text){
  const {embedding}=lookup.get(createHash("sha256").update(text).digest());
  assert.equal(embedding.byteLength,dimensions*4);
  const result=new Float32Array(dimensions),view=new DataView(embedding.buffer,embedding.byteOffset,embedding.byteLength);
  for(let i=0;i<dimensions;i++)result[i]=view.getFloat32(4*i,true);
  return result;
}
async function predict({rows,question}){
  const sdk=createAgentMemory({clock:()=>100});
  const reader=sdk.forProduct({tenantId:"public",userId:"reader",product:"source"});
  reader.grant();
  for(const [key,text] of rows){
    const [sessionId,turnId]=key.split(":");
    assert.equal(reader.remember({sessionId,turnId,text,at:1}),"ok");
  }
  const query=vector((zh?variant:"query")+": "+question);
  const cache=new Map(rows.map(([,s])=>[s,vector("passage: "+s)]));
  const encode=({kind,texts})=>texts.map(t=>kind==="passage"?cache.get(t):query);
  const result={};
  for(const similarity of (process.env.MEETANEW_STREAMING==="1"?["cosine","adaptive","streaming"]:["cosine","adaptive"])){
    const finder=reader.localFinder({products:["source"],dimensions,bits,similarity,encode,isActive:()=>true});
    try{
      const built=await finder.prepare({maxReads:Math.max(1,rows.length)});
      assert.equal(built.indexed,rows.length);
      for(const rerank of [false,true]){
        const leads=await finder.find(question,{maxReads:12,limit:5,maxChars:1000000,...(rerank?{weights}:{})});
        assert(leads.readCount<=12&&["ok","refine","private"].includes(leads.state));
        if(leads.state==="ok")assert(reader.isCurrent(leads));
        result[similarity+(rerank?"Text":"")]={state:leads.state,ids:leads.evidence.map(x=>x.sessionId+":"+x.turnId)};
      }
    }finally{finder.close();}
  }
  return result;
}
const summary={split,cases:data.length,supported:0,turnLabels:0,unsupported:0,systems:{}};
try{
  for(let i=0;i<data.length;i++){
    const c=JSON.parse(data[i]);
    const predicted=await predict(c);
    const t=JSON.parse(truth[i]);
    assert(c.n===t.n&&t.split+"-"+t.lang===split);
    const targets=new Set(t.target),gold=new Set(t.gold);
    if(t.abs)summary.unsupported++;
    else{summary.supported++;summary.turnLabels+=Number(gold.size>0);}
    for(const k of ["local","fitted"])predicted[k]={state:"recorded",ids:t.systems[k]};
    for(const [name,{state,ids}] of Object.entries(predicted)){
      const r=summary.systems[name]??={first:0,any5:0,all5:0,turn5:0,noLeadsWhenUnsupported:0,states:{}};
      r.states[state]=(r.states[state]??0)+1;
      if(t.abs){r.noLeadsWhenUnsupported+=Number(!ids.length);continue;}
      const sessions=ids.map(id=>id.split(":")[0]);
      r.first+=Number(targets.has(sessions[0]));
      r.any5+=Number(sessions.some(id=>targets.has(id)));
      r.all5+=Number(targets.size>0&&[...targets].every(id=>sessions.includes(id)));
      r.turn5+=Number(ids.some(id=>gold.has(id)));
    }
  }
  writeFileSync(out,JSON.stringify(summary,null,2)+"\n",{flag:"wx"});
  console.log(JSON.stringify(summary));
}finally{db.close();}
