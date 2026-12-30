// Compare two ways to focus solely on the reader's experience. The public
// slice is optional. Store ranks, not passages, vectors or personal text.
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import assert from "node:assert/strict";
import {createAgentMemory} from "here-evidence-memory/agent";
import {names,person,clock,ref} from "../which-story/fixture.mjs";
import {openEncoder} from "../compact-search/encoder.mjs";
import {fixture,digest,prompts,positions,size,hashOf} from "./fixture.mjs";
import {personalArchive} from "./personal.mjs";

const [directory,out,source,cache]=process.argv.slice(2);
if(!directory||!out||!!source!==!!cache)
  throw Error("Expected local model folder, new output file and optionally both public source and cache folders");

const passage=new Map(),question=new Map();
function publicBackground(){
  const input=readFileSync(join(source,"input.jsonl"));
  assert.equal(digest(input),"e86325a33c6abc372fd033a4775d65090ac578e5a0835ab3df0f80547bd858bc");
  const texts=new Map();
  for(const line of input.toString().trim().split("\n")){
    for(const [,text] of JSON.parse(line).rows)texts.set(digest("passage: "+text),text);
  }
  assert.equal(texts.size,70373);
  const ids=[...texts.keys()].sort().slice(50512,50512+size);
  const db=new DatabaseSync(join(cache,"public-bge.sqlite"),{readOnly:true});
  try{
    const one=db.prepare("SELECT embedding FROM v WHERE key=?");
    for(const id of ids){
      const b=one.get(Buffer.from(id,"hex")).embedding;
      assert.equal(b.byteLength,2048);
      const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
      passage.set(texts.get(id),Float32Array.from({length:512},(_,j)=>v.getFloat32(j*4,true)));
    }
  }finally{db.close();}
  return ids.map(id=>texts.get(id));
}
const model=openEncoder({directory,model:"bge-zh",python:process.env.PYTHON??"python3"});
let prefix=false,queries=0;
async function encode({kind,texts}){
  const table=kind==="passage"?passage:question;
  assert.equal(texts.length,1);
  if(kind==="query")queries++;
  const key=kind==="query"&&prefix?"我自己的事情。"+texts[0]:texts[0];
  if(!table.has(key))table.set(key,(await model.encode({kind,texts:[key]}))[0]);
  return [table.get(key)];
}

async function run(x){
  const sdk=createAgentMemory({clock});
  const handles=names.map(product=>sdk.forProduct({...person,product}));
  handles.forEach(a=>a.grant());
  const reader=handles[2],admitted=new Set(),numbers=new Map();
  for(const [i,{product,...turn}] of x.entries()){
    const status=handles[names.indexOf(product)].remember(turn);
    assert(["ok","skipped"].includes(status));
    if(status==="skipped")continue;
    admitted.add(i);numbers.set(ref(x[i]),i);
  }
  const archive=personalArchive({reader,encoder:{...model,encode},products:names,isActive:()=>true});
  const systems={},trace={};
  try{
    const prepared=await archive.prepare({maxReads:x.length});
    assert.equal(prepared.indexed,admitted.size);
    for(const mode of ["all","prefix","mine"]){
      prefix=mode==="prefix";
      const ranks=[],blocked=[];
      let maxReads=0,total=0;
      const askingOther={visible:0,first:0},missing={withLeads:0};
      const personal={prior:0,change:0,both:0,either:0,first:0,other:0,otherFirst:0,side:0,
        byGroup:[0,0,0],byQuestion:[0,0]};
      queries=0;
      for(const [j,q] of prompts.entries()){
        const v=await archive.search(q,{focus:mode==="mine"?"mine":"all",maxReads:8,maxChars:24000});
        assert(["ok","refine","private"].includes(v.state));
        const view=v.read();
        if(v.state!=="ok"){assert.equal(view,null);blocked.push(j+1);}
        else assert(view);
        const hits=(view??[]).map(r=>numbers.get(ref(r)));
        assert(hits.every(n=>admitted.has(n)));
        assert(hits.length<=v.reads&&v.reads<=8);
        maxReads=Math.max(maxReads,v.reads);total+=v.reads;
        const tuple=positions[Math.floor(j/4)].map(n=>hits.indexOf(n)+1);
        ranks.push(tuple);
        const [p,c,o,d]=tuple;
        if(j%4===3){if(hits.length)missing.withLeads++;continue;}
        if(j%4===2){if(o)askingOther.visible++;if(o===1)askingOther.first++;continue;}
        if(p)personal.prior++;
        if(c)personal.change++;
        if(p&&c){personal.both++;personal.byGroup[Math.floor(j/48)]++;personal.byQuestion[j%4]++;}
        if(p||c)personal.either++;
        if(p===1||c===1)personal.first++;
        if(o)personal.other++;
        if(o===1)personal.otherFirst++;
        if(d)personal.side++;
      }
      assert(queries<=prompts.length);
      if(mode!=="all"){
        const gained=[],lost=[],otherGained=[],otherLost=[];
        for(let i=0;i<ranks.length;i++){
          const [p,c,o]=ranks[i],[pp,cc,oo]=trace.all[i];
          if(i%4<2){
            if(p&&c&&!(pp&&cc))gained.push(i+1);
            if(!(p&&c)&&pp&&cc)lost.push(i+1);
          }else if(i%4===2){
            if(o&&!oo)otherGained.push(i+1);
            if(!o&&oo)otherLost.push(i+1);
          }
        }
        Object.assign(personal,{gained,lost});
        Object.assign(askingOther,{gained:otherGained,lost:otherLost});
      }
      systems[mode]={personal,askingOther,missing,blocked,queries,total,maxReads};
      trace[mode]=ranks;
    }
  }finally{archive.close();}
  return {admitted:admitted.size,unavailable:positions.map(r=>r.map(n=>Number(!admitted.has(n)))),systems,trace};
}
try{
  const files=["PROTOCOL.md","cases.json","fixture.mjs","personal.mjs","compare.mjs","calibrate.mjs"];
  const report={node:process.version,model:model.encoderId,sha256:Object.fromEntries(files.map(name=>[name,hashOf(name)]))};
  report.routine=await run(fixture());
  if(source)report.mixed=await run(fixture(publicBackground()));
  report.nearby=await run(fixture("nearby"));
  writeFileSync(out,JSON.stringify(report)+"\n",{flag:"wx"});
  for(const k of ["routine","mixed","nearby"])if(report[k])console.log(k,report[k].admitted,Object.fromEntries(
    Object.entries(report[k].systems).map(([n,{personal:p,askingOther:o}])=>[n,[p.both,p.other,p.otherFirst,o.first,o.visible]])));
}finally{model.close();}
