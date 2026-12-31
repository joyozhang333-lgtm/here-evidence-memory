// One-machine cost profile. No query cache or precomputed passage vectors.
// Run on fictional sessions only, in a separate process from compare.mjs.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {cpus,arch,platform} from "node:os";
import {execFileSync} from "node:child_process";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";
import {names,person,clock,ref} from "../which-story/fixture.mjs";
import {openEncoder} from "../compact-search/encoder.mjs";
import {fixture,digest} from "../replies/fixture.mjs";
import {calibrate} from "./direction.mjs";
import {openRecheck} from "./recheck.mjs";
const [directory,output]=process.argv.slice(2);
assert(directory&&output,"Pass the pinned encoder directory and a new output path");
const source=name=>readFileSync(new URL(name,import.meta.url));
const sha=name=>digest(source(name));
const cases=JSON.parse(source("cases.json")),baseline=JSON.parse(source("observed.json"));
for(const [name,hash] of Object.entries(baseline.files))assert.equal(sha(name),hash,name);
const {x,positions}=fixture();
for(const [i,ids] of positions.entries())for(const [j,id] of ids.entries())x[id].text=cases[i][j];
const memory=createAgentMemory({clock,store:createMemoryStore()});
const apps=names.map(product=>memory.forProduct({...person,product}));
for(const a of apps)a.grant();
const ids=new Map();
for(const [i,{product,factKey:ignored,...record}] of x.entries()){
  const state=apps[names.indexOf(product)].remember(record);
  if(state==="ok")ids.set(ref(x[i]),i);
  else assert.equal(state,"skipped");
}
const python=process.env.PYTHON??"python3";
const encoder=openEncoder({directory,model:"bge-zh",python});
const started=performance.now(),ms=t=>Number((performance.now()-t).toFixed(3));
const summary=items=>{
  const sorted=items.slice().sort((a,b)=>a-b);
  return {n:items.length,p50:sorted[Math.ceil(items.length*.5)-1],p95:sorted[Math.ceil(items.length*.95)-1]};
};
let review;
try{
  const delta=await calibrate(encoder);
  const calibrationMs=ms(started);
  assert.equal(digest(Buffer.from(delta.buffer)),baseline.adjustmentDigest);
  review=openRecheck({reader:apps[1],products:names,encoder,isActive:()=>true});
  const begin=performance.now(),ready=await review.prepare({maxReads:x.length}),indexMs=ms(begin);
  assert.equal(ready.indexed,ids.size);
  const order=cases.flatMap((_,i)=>[2*i,2*i+1]);
  const paired=baseline.results.find(r=>r.name==="similar"&&r.background==="repeated");
  const timings=[],packets=[];
  for(let run=0;run<5;run++){
    const a=[],b=[],first=[],both=[];
    let opens=0;
    for(const i of order){
      const item=cases[i>>1];
      const t=performance.now();
      const look=await review.ask(item[3+i%2]),original=look.read();
      a.push(ms(t));
      const s=performance.now();
      const again=await review.compare(look,item[7]),shown=again.read();
      b.push(ms(s));
      opens+=again.reads;
      const positionsOf=quotes=>quotes.map(r=>ids.get(ref(r)));
      first[i]=positionsOf(original);
      both[i]=positionsOf(shown);
      if(run===0&&(i===5||i===22)){
        const decision=await review.choose(again,()=>[0,i===5?3:2]);
        const quotes=decision.read();
        assert.deepEqual(positionsOf(quotes),positions[i>>1].slice(0,2));
        const compact=values=>JSON.stringify(values.map((v,j)=>[j+1,new Date(v.at).toISOString().slice(0,10),v.text]));
        packets.push({question:i,selected:compact(quotes),displayed:compact(shown)});
      }
    }
    assert.equal(opens,paired.compareWithDetail.totalReads);
    assert.equal(digest(JSON.stringify(first)),paired.firstLook.rankingDigest);
    assert.equal(digest(JSON.stringify(both)),paired.compareWithDetail.rankingDigest);
    timings.push({first:a,second:b,totalReads:opens});
    order.push(...order.splice(0,11));
  }
  const py=`import sys,json,tiktoken
enc=tiktoken.get_encoding("o200k_base")
cases=json.load(sys.stdin)
for case in cases:
 for field in ("selected","displayed"):
  case[field]=len(enc.encode(case[field]))
print(json.dumps({"tokenizer":"o200k_base","tiktoken":tiktoken.__version__,"cases":cases}))`;
  const tokens=JSON.parse(execFileSync(process.env.TOKEN_PYTHON??python,["-c",py],{input:JSON.stringify(packets)}));
  const report={sdk:baseline.sdk,node:process.version,platform:platform(),arch:arch(),cpu:cpus()[0].model,
    encoder:encoder.encoderId,adjustmentBytes:delta.byteLength,files:{"cost.mjs":sha("cost.mjs"),"observed.json":sha("observed.json")},
    provided:x.length,admitted:ids.size,indexArrayBytes:ready.arrayBytes,calibrationMs,indexMs,
    firstMs:summary(timings.flatMap(r=>r.first)),extraMs:summary(timings.flatMap(r=>r.second)),
    combinedMs:summary(timings.flatMap(r=>r.first.map((a,i)=>Number((a+r.second[i]).toFixed(3))))),
    tokens,timings};
  writeFileSync(output,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
  console.log("index",report.indexArrayBytes,calibrationMs,indexMs);
  console.log(report.firstMs,report.extraMs,report.combinedMs,tokens);
}finally{review?.close();encoder.close()}
