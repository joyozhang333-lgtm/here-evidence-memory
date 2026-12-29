// Never pass customer data to this harness. It builds a local lookup
// from the exact public corpus used in the prior retrieval experiment.
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import assert from "node:assert/strict";
import {createAgentMemory} from "here-evidence-memory/agent";
import {names,person,clock,ref} from "../which-story/fixture.mjs";
import {openEncoder} from "../compact-search/encoder.mjs";
import {fixture,digest,prompts,simulatedSource} from "./fixture.mjs";
import {replyReader} from "./reader.mjs";
import {compactPool} from "./pool.mjs";

const [model,out,source,cache]=process.argv.slice(2);
if(!model||!out||!!source!==!!cache)
  throw Error("Expected local model folder, new output file and optionally both public source and cache directories");
const hashOf=name=>digest(readFileSync(new URL(name,import.meta.url)));
assert.equal(hashOf("PROTOCOL.md"),"168a8ac34306ba72f4c8f3b53b24c7ec2348a92d8523b13d42f5ddd36dd3f0dc");

const passage=new Map(),question=new Map();
function publicBackground(){
  const input=readFileSync(join(source,"input.jsonl"));
  assert.equal(digest(input),"e86325a33c6abc372fd033a4775d65090ac578e5a0835ab3df0f80547bd858bc");
  const texts=new Map();
  for(const line of input.toString().trim().split("\n")){
    for(const [,text] of JSON.parse(line).rows)texts.set(digest("passage: "+text),text);
  }
  assert.equal(texts.size,70373);
  const ids=[...texts.keys()].sort().slice(31415,31415+4928);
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
const encoder=openEncoder({directory:model,model:"bge-zh",python:process.env.PYTHON??"python3"});
async function encode({kind,texts}){
  const table=kind==="passage"?passage:question;
  assert.equal(texts.length,1);
  const key=texts[0];
  if(!table.has(key))table.set(key,(await encoder.encode({kind,texts}))[0]);
  return [table.get(key)];
}
const signedIn=()=>true;
const index={bits:2,batchSize:1,similarity:"streaming",encode,dimensions:encoder.dimensions};
const profile=values=>{
  const s=values.slice().sort((a,b)=>a-b);
  const p=n=>Number(s[Math.ceil(n*s.length)-1]?.toFixed(3)??0);
  return {median:p(.5),p95:p(.95)};
};

async function run(example){
  const sdk=createAgentMemory({clock});
  const handles=names.map(product=>sdk.forProduct({...person,product}));
  handles.forEach(a=>a.grant());
  const reader=handles[2];
  const {x,positions,chosen}=example;
  const admitted=new Set(),numbers=new Map(),displayNumbers=new Map();
  const displayKey=({at,product})=>JSON.stringify([at,product]);
  for(const [i,row] of x.entries()){
    const {product,...turn}=row;
    const status=handles[names.indexOf(product)].remember(turn);
    assert(["ok","skipped"].includes(status));
    if(status==="skipped")continue;
    admitted.add(i);numbers.set(ref(row),i);displayNumbers.set(displayKey(row),i);
  }
  assert.equal(displayNumbers.size,admitted.size);
  const allowed=[...admitted],systems={};
  const tally=(label,pairs=0)=>{
    const results=[],times=[];
    const stats={pairs,prior:0,change:0,both:0,other:0,otherFirst:0,unknownWithLeads:0,
      blocked:0,unavailable:0,readTotal:0,readMax:0,perGroup:[0,0,0]};
    return {
      add(j,hits,reads,ms,ok=true){
        assert(reads<=8&&hits.length<=8&&hits.every(i=>admitted.has(i)));
        if(!ok)stats.blocked++;
        if(ms!==undefined)times.push(ms);
        stats.readTotal+=reads;
        stats.readMax=Math.max(stats.readMax,reads);
        if(j%3===2){
          if(hits.length)stats.unknownWithLeads++;
          return;
        }
        const [p,c,o]=positions[Math.floor(j/3)];
        const has=hits.includes(p)&&hits.includes(c);
        if(!admitted.has(p)||!admitted.has(c))stats.unavailable++;
        if(hits.includes(p))stats.prior++;
        if(hits.includes(c))stats.change++;
        if(hits.includes(o))stats.other++;
        if(hits[0]===o)stats.otherFirst++;
        if(has){stats.both++;stats.perGroup[Math.floor(j/24)]++;}
        results.push({both:has,other:hits.includes(o)});
      },
      finish(base){
        if(base){
          stats.added=results.filter((r,j)=>r.both&&!base[j].both).length;
          stats.lost=results.filter((r,j)=>!r.both&&base[j].both).length;
          stats.otherAdded=results.filter((r,j)=>r.other&&!base[j].other).length;
        }
        systems[label]={...stats,lookupMsCached:profile(times)};
        return results;
      }
    };
  };
  const finder=reader.localFinder({...index,products:names,isActive:signedIn});
  const prepare=await finder.prepare({maxReads:5000});
  assert.equal(prepare.indexed,admitted.size);
  const corpus=allowed.map(i=>passage.get(x[i].text));
  const compact=compactPool(corpus);
  const direct=tally("direct"),alternative=tally("extra");
  const distinct=v=>{
    const s=new Set();
    return v.filter(j=>{const key=Math.floor(j/10);if(s.has(key))return false;s.add(key);return true;});
  };
  try{
    for(const [j,prompt] of prompts.entries()){
      const options={maxReads:8,limit:8,maxChars:24000};
      await finder.find(prompt,options);
      const t=performance.now();
      const hit=await finder.find(prompt,options);
      const ms=performance.now()-t;
      assert(["ok","refine","private"].includes(hit.state));
      const raw=hit.evidence.map(r=>numbers.get(ref(r)));
      if(hit.state!=="ok"){
        direct.add(j,[],hit.readCount,undefined,false);alternative.add(j,[],hit.readCount,undefined,false);
        continue;
      }
      assert(reader.isCurrent(hit));
      direct.add(j,raw,hit.readCount,ms);
      const start=performance.now();
      const {baseline,extra}=compact.select(question.get(prompt));
      const elapsed=performance.now()-start;
      assert.deepEqual(distinct(baseline.map(i=>allowed[i])),raw);
      assert.deepEqual(extra.slice(0,2),baseline.slice(0,2));
      // Simulate opening the eight chosen originals. No SDK display path for
      // this research-only ranking. Charge before per-conversation filtering.
      alternative.add(j,distinct(extra.map(i=>allowed[i])),extra.length,elapsed);
    }
  }finally{finder.close();compact.close();}
  const baseline=direct.finish();
  alternative.finish(baseline);
  let none;
  for(const condition of ["none","half","all","different"]){
    const {resolve,pairs}=simulatedSource(example,admitted,condition);
    const browser=replyReader({memory:sdk,identity:{...person,product:names[2]},products:names,signedIn,version:()=>1,resolve,clock,index});
    const results=tally(condition,pairs);
    try{
      assert.equal((await browser.prepare({maxReads:5000})).indexed,admitted.size);
      for(const [j,q] of prompts.entries()){
        const start=performance.now();
        const view=await browser.search(q,{leads:4,maxChars:24000});
        if(view.state!=="ok"){
          assert(["refine","private"].includes(view.state));
          results.add(j,[],view.reads(),undefined,false);continue;
        }
        const before=view.read();
        for(const i of before.keys())view.open(i);
        const displayed=view.read();
        const ms=performance.now()-start;
        const ids=displayed.map(item=>displayNumbers.get(displayKey(item.original)));
        for(const {other} of displayed)if(other)ids.push(displayNumbers.get(displayKey(other)));
        assert(ids.length<=view.reads());
        results.add(j,[...new Set(ids)],view.reads(),ms);
      }
    }finally{browser.close();}
    const rows=results.finish(none??baseline);
    if(condition==="none")none=rows;
  }
  return {admitted:admitted.size,admittedSpecific:[...chosen].filter(i=>admitted.has(i)).length,
    unavailableStories:positions.flatMap(([p,c],j)=>admitted.has(p)&&admitted.has(c)?[]:[j+1]),systems};
}
try{
  const files=["PROTOCOL.md","cases.json","fixture.mjs","reader.mjs","compare.mjs","pool.mjs"];
  const report={node:process.version,model:encoder.encoderId,sha256:Object.fromEntries(files.map(name=>[name,hashOf(name)]))};
  report.fictional=await run(fixture());
  if(source)report.mixed=await run(fixture(publicBackground()));
  writeFileSync(out,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
  for(const k of ["fictional","mixed"])if(report[k])console.log(k,Object.fromEntries(
    Object.entries(report[k].systems).map(([n,r])=>[n,[r.both,r.other,r.otherFirst,r.unknownWithLeads]])));
}finally{encoder.close();}
