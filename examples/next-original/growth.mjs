// Controlled growth replay, Node 24. A fresh encrypted database per arm,
// a local encoder, and identical synthetic text in the same source order.
// Each comparison holds the passage encoder's batch size fixed at one.
import {openSQLiteStore} from "here-evidence-memory/sqlite";
import {createAgentMemory} from "here-evidence-memory/agent";
import {openEncoder} from "../compact-search/encoder.mjs";
import {clock,names,person,rows,positions,stories,unknown,numbers,ref} from "../which-story/fixture.mjs";
import {randomBytes,createHash} from "node:crypto";
import {mkdtempSync,rmSync,statSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import assert from "node:assert/strict";

const [folder,out,model="bge-zh",pack]=process.argv.slice(2);
const bits=Number(pack??(model==="e5"?4:2));
if(!out||!["bge-zh","e5"].includes(model)||![2,4].includes(bits))
  throw Error("Expected a model directory, new output JSON, optional bge-zh or e5 and 2 or 4");
const encoder=openEncoder({model,directory:folder,python:process.env.PYTHON??"python3"});
const prompts=stories.flatMap(v=>[v[3],v[5]]).concat(unknown);
const seconds=ms=>Number((ms/1000).toFixed(3));
const stats=values=>{
  const a=values.slice().sort((x,y)=>x-y);
  return [50,95,100].map(n=>Number(a[Math.ceil(a.length*n/100)-1].toFixed(3)));
};
const sha=b=>createHash("sha256").update(b).digest("hex");
const cuts=[1,9,32,63,64,65,127,128,255,256,511,512,999,1000,1001,1024,2048,3000,4095,4096,4999,5000];
async function reveal(finder,reader,n){
  const answers=[],ms=[];
  const report={any:0,change:0,both:0,familyFirst:0,unansweredWithLeads:0};
  for(const [i,prompt]of prompts.entries()){
    const start=performance.now();
    const found=await finder.find(prompt,{maxReads:12,limit:5});
    ms.push(performance.now()-start);
    assert.equal(found.readCount,Math.min(12,n));
    assert(reader.isCurrent(found));
    const ids=found.evidence.map(r=>numbers.get(ref(r)));
    assert(ids.length<=5&&ids.every(Number.isInteger));
    answers.push(ids);
    if(i>=48){report.unansweredWithLeads+=Number(ids.length>0);continue;}
    const [p,c,o]=positions(Math.floor(i/2));
    assert(c<n&&o<n);
    report.any+=Number(ids.includes(p)||ids.includes(c));
    report.change+=Number(ids.includes(c));
    report.both+=Number(ids.includes(p)&&ids.includes(c));
    report.familyFirst+=Number(ids[0]===o);
  }
  return {n,...report,milliseconds:stats(ms),answers,hash:sha(JSON.stringify(answers))};
}
async function run(similarity,incremental,limit){
  const dir=mkdtempSync(join(tmpdir(),"meetanew-grow-")),file=join(dir,"a.db"),key=randomBytes(32);
  const config={products:names,dimensions:encoder.dimensions,bits,batchSize:1,similarity,
    snapshot:{encoderId:encoder.encoderId+"/one",maxBytes:2_000_000}};
  let store,apps,reader,finder,live,encoded=0,reads=0,building=0,writing=0;
  const clocked=[],saves=[],checks=[];
  const encode=batch=>{
    if(batch.kind==="passage"){
      assert.equal(batch.texts.length,1);
      encoded++;
    }
    return encoder.encode(batch);
  };
  function login(first){
    // A new login check and fresh reader after each close. A real app
    // binds this closure to its own authenticated user and login instance.
    const session=live={};
    store=openSQLiteStore({filename:file,key,layout:"compact"});
    const app=createAgentMemory({store,clock});
    apps=names.map(product=>app.forProduct({...person,product}));
    if(first)for(const product of apps)product.grant();
    reader=apps[1];
    finder=reader.localFinder({...config,encode,isActive:()=>live===session});
  }
  function logout(){
    live=undefined;finder?.close();store?.close();
    finder=reader=apps=store=undefined;
  }
  try{
    login(true);
    let previous;
    for(let i=0;i<limit;i++){
      const n=i+1;
      const {product,factKey:excluded,...turn}=rows[i];
      let start=performance.now();
      assert.equal(apps[names.indexOf(product)].remember(turn),"ok");
      writing+=performance.now()-start;
      if(previous){assert(!reader.isCurrent(previous));previous=undefined;}
      if(!incremental&&n!==limit)continue;
      start=performance.now();
      const k=incremental?1:limit;
      const build=await finder.prepare({maxReads:k});
      const cost=performance.now()-start;
      building+=cost;
      if(incremental)clocked.push(cost);
      assert.equal(build.state,"ok");assert.equal(build.readCount,k);
      assert.equal(build.added,k);assert.equal(build.indexed,n);assert.equal(encoded,n);
      reads+=build.readCount;
      if(!cuts.includes(n))continue;
      const before=n===1000||n===5000?await reveal(finder,reader,n):null;
      const args={maxReads:12,limit:5,turnsPerSession:2};
      const query=prompts[n%48];
      const probe=await finder.find(query,args);
      const prior=probe.evidence.map(ref);
      start=performance.now();
      const saved=finder.save();
      const writeMs=performance.now()-start;
      assert.equal(saved.state,"ok");
      live=undefined;
      assert(!reader.isCurrent(probe));
      logout();
      const disk=statSync(file).size;
      login(false);
      start=performance.now();
      const restored=await finder.prepare({maxReads:0});
      const restoreMs=performance.now()-start;
      assert.equal(restored.state,"ok");assert.equal(restored.restored,n);
      assert.equal(restored.readCount,0);assert.equal(restored.added,0);assert.equal(encoded,n);
      saves.push({n,checkpointBytes:saved.bytes,disk,arrayBytes:build.arrayBytes,
        writeMs:+writeMs.toFixed(3),restoreMs:+restoreMs.toFixed(3)});
      if(before){
        const after=await reveal(finder,reader,n);
        assert.deepEqual(before.answers,after.answers);
        checks.push(after);
        const {answers,...brief}=after;
        console.log(similarity,incremental?"incremental":"all",JSON.stringify(brief));
      }
      previous=await finder.find(query,args);
      assert.deepEqual(previous.evidence.map(ref),prior);
      assert(reader.isCurrent(previous));
    }
    assert.equal(reads,limit);assert.equal(encoded,limit);
    apps[0].revoke();
    assert(!reader.isCurrent(previous));
    assert.equal((await finder.find(prompts[0],{maxReads:12})).state,"stale");
    assert.equal((await finder.prepare({maxReads:0})).state,"stale");
    apps[0].grant();
    const again=reader.localFinder({...config,encode,isActive:()=>true});
    try{assert.equal((await again.prepare({maxReads:0})).state,"refine");}finally{again.close();}
    return {similarity,incremental,limit,reads,encoded,buildSeconds:seconds(building),
      writeSeconds:seconds(writing),appendMs:incremental?stats(clocked):null,saves,checks};
  }finally{
    logout();
    key.fill(0);rmSync(dir,{recursive:true,force:true});
  }
}
try{
  const runs=[];
  for(const similarity of ["adaptive","streaming"]){
    const step=await run(similarity,true,5000);
    runs.push(step);
    for(const n of [1000,5000]){
      const full=await run(similarity,false,n);
      runs.push(full);
      const reference=step.checks.find(r=>r.n===n).answers;
      const same=full.checks[0].answers.filter((x,i)=>JSON.stringify(x)===JSON.stringify(reference[i])).length;
      if(similarity==="streaming")assert.equal(same,prompts.length);
      console.log(similarity,n,same,"rankings match");
    }
  }
  writeFileSync(out,JSON.stringify({node:process.version,bits,encoderId:encoder.encoderId,
    code:sha(readFileSync(new URL(import.meta.url))),runs},null,2)+"\n",{flag:"wx"});
}finally{encoder.close();}
