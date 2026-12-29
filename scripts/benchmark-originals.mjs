/** Measure the same direct view on disk, before and after materializing topic
 * endpoints. --extended includes 100k turns. --repeat uses three independent files.
 * No generated answers, external network, customer content or credentials.
 */
import {mkdtempSync,rmSync,statSync} from "node:fs";
import {tmpdir,cpus} from "node:os";
import {join} from "node:path";
import {randomBytes} from "node:crypto";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {openSQLiteStore} from "here-evidence-memory/sqlite";
import {createAgentMemory} from "here-evidence-memory/agent";

const dir=mkdtempSync(join(tmpdir(),"originals-cost-"));
const rounds=process.argv.includes("--repeat")?3:1;
const sizes=process.argv.includes("--extended")?[1000,5000,100000]:[1000,5000];
const start=Date.UTC(2015,0,1), clock=()=>Date.UTC(2026,11,1);
const names=["journal","companion","planner"];
const scope={tenantId:"fixture",userId:"musician",space:"practice"};
const topic="one-instrument";
const round=n=>Math.round(n*1000)/1000;
function stats(samples){
  const sorted=[...samples].sort((a,b)=>a-b);
  const pct=p=>round(sorted[Math.ceil(sorted.length*p)-1]);
  return {n:samples.length,p50Ms:pct(.5),p95Ms:pct(.95)};
}
function sizeOf(filename){
  const db=new DatabaseSync(filename,{readOnly:true});
  try{
    const total=table=>db.prepare("SELECT COALESCE(sum(length(sealed)),0) AS total FROM "+table).get().total;
    return {fileBytes:statSync(filename).size,indexBytes:total("hem_lexical"),bodyBytes:total("hem_records")};
  }finally{db.close();}
}
function example(i){
  return {sessionId:"practice-"+Math.floor(i/25),turnId:"turn-"+i,at:start+i*3300000,
    role:"user",text:"第"+(i+1)+"次练琴，我在写指法。"};
}
function experiment(n,products,run){
  const filename=join(dir,[n,products,run].join("-")+".sqlite"),key=randomBytes(32);
  const login=()=>{
    const store=openSQLiteStore({filename,key,layout:"compact"});
    const memory=createAgentMemory({store,clock});
    const handles=names.slice(0,products).map(product=>memory.forProduct({...scope,product}));
    return {handles,chat:handles.at(-1).conversation(()=>true),close:()=>store.close()};
  };
  const writer=login();
  const begun=performance.now();
  try{
    for(const handle of writer.handles)handle.grant();
    const stride=3000;
    for(let lo=0;lo<n;lo+=stride){
      const batches=Array.from({length:products},()=>[]);
      for(let i=lo;i<Math.min(lo+stride,n);i++)batches[i%products].push(example(i));
      writer.handles.forEach((app,i)=>{
        const page=app.previewImport(batches[i],{topicFor:()=>topic});
        assert.equal(app.commitImport(page).inserted,batches[i].length);
      });
    }
  }finally{writer.close();}
  const importMs=round(performance.now()-begun);
  const data=sizeOf(filename);
  function build(endpoints){
    const writer=login();
    const t=performance.now();
    let ms;
    try{
      assert.equal(writer.handles.reduce((sum,app)=>sum+app.indexHistory({endpoints}),0),n);
      ms=round(performance.now()-t);
    }finally{writer.close();}
    return {...sizeOf(filename),ms};
  }
  function lookup(indexed){
    const active=login();
    try{
      const {chat}=active;
      const reps=indexed?101:7, samples=[];
      let firstMs,readCount,bytes;
      const expected=[0,n-1].map(i=>({product:names[i%products],at:example(i).at,text:example(i).text}));
      for(let i=0;i<=reps;i++){
        const t=performance.now();
        const view=chat.originals(topic,{which:"both",maxReads:indexed?8:n});
        const shown=view.read();
        const ms=performance.now()-t;
        assert.equal(view.action,"show");
        assert.deepEqual(shown,expected);
        assert.equal(view.readCount,indexed?2:n);
        if(i===0){
          firstMs=round(ms);readCount=view.readCount;
          bytes=Buffer.byteLength(JSON.stringify(shown));
        }else samples.push(ms);
      }
      const bounded=chat.originals(topic,{maxReads:8});
      assert.equal(bounded.action,indexed?"show":"refine");
      if(!indexed)assert.equal(bounded.read(),null);
      const one=chat.originals(topic,{which:"latest",maxReads:indexed?1:n});
      assert.deepEqual(one.read(),expected.slice(-1));
      return {readCount,latestReads:one.readCount,firstMs,warm:stats(samples),which:"both",bounded:bounded.action,displayBytes:bytes};
    }finally{active.close();}
  }
  const base=build(false);
  const scan=lookup(false);
  const plus=build(true);
  const indexed=lookup(true);
  assert.equal(base.bodyBytes,plus.bodyBytes);
  assert.equal(indexed.displayBytes,scan.displayBytes);
  console.error("Verified",n,products,run,scan.warm.p50Ms,indexed.warm.p50Ms,indexed.firstMs,plus.indexBytes-base.indexBytes);
  return {run,n,products,importMs,data,base,plus,scan,indexed};
}
try{
  const runs=[];
  for(let run=1;run<=rounds;run++)for(const n of sizes)for(const products of [1,3])runs.push(experiment(n,products,run));
  console.log(JSON.stringify({description:"Authenticated view of first and last available original for one known topic. No model request.",
    node:process.version,sqlite:process.versions.sqlite,cpu:cpus()[0]?.model,platform:process.platform,
    modelCalls:0,modelTokens:0,readLimit:8,groupSize:25,runs},null,2));
}finally{rmSync(dir,{recursive:true,force:true});}
