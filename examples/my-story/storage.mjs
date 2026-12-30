// End-to-end replay with fresh encryption keys, locally encoded queries
// and NO embedding cache. Only the invented routine background is used.
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,statSync,writeFileSync} from "node:fs";
import {randomBytes} from "node:crypto";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createAgentMemory} from "here-evidence-memory/agent";
import {openSQLiteStore} from "here-evidence-memory/sqlite";
import {clock,names,person,ref} from "../which-story/fixture.mjs";
import {openEncoder} from "../compact-search/encoder.mjs";
import {fixture,prompts,positions,digest,hashOf} from "./fixture.mjs";
import {personalArchive} from "./personal.mjs";
const [directory,out]=process.argv.slice(2);
if(!out)throw Error("Expected local BGE folder and a new output file");
const x=fixture(),numbers=new Map(x.map((r,i)=>[ref(r),i]));
const q=prompts.filter((_,i)=>i%4<2);
const round=n=>Number(n.toFixed(4));
function profile(values){
  const list=values.slice().sort((a,b)=>a-b);
  const p=n=>round(list[Math.ceil(list.length*n)-1]);
  return {n:list.length,median:p(.5),p95:p(.95)};
}

async function run(repeat){
  const dir=mkdtempSync(join(tmpdir(),"meetanew-mine-")),filename=join(dir,"example.db"),key=randomBytes(32);
  const model=openEncoder({directory,model:"bge-zh",python:process.env.PYTHON??"python3"});
  let store,live,archive,queries=0,encoded=0,loginChecks=0,elapsed=0;
  const encoder={...model,async encode(batch){
    const start=performance.now();
    const v=await model.encode(batch);
    elapsed=performance.now()-start;
    if(batch.kind==="query")queries++;else encoded++;
    return v;
  }};
  function login(first=false){
    const session=live={};
    store=openSQLiteStore({filename,key,layout:"compact"});
    const sdk=createAgentMemory({store,clock});
    const handles=names.map(product=>sdk.forProduct({...person,product}));
    if(first)handles.forEach(a=>a.grant());
    archive=personalArchive({reader:handles[2],encoder,products:names,snapshotBytes:2_000_000,
      isActive:()=>{loginChecks++;return live===session;}});
    return handles;
  }
  function logout(){
    live=null;
    archive?.close();
    store?.close();
    archive=store=undefined;
  }
  async function passageTest(){
    const ms=performance.now(),build=await archive.prepare({maxReads:x.length});
    assert.equal(build.state,"ok");assert.equal(encoded,build.indexed);
    return {...build,milliseconds:round(performance.now()-ms)};
  }
  try{
    const handles=login(true);
    let written=0;
    let t=performance.now();
    for(const {product,...turn} of x){
      const status=handles[names.indexOf(product)].remember(turn);
      if(status==="ok")written++;else assert.equal(status,"skipped");
    }
    const appendMs=round(performance.now()-t);
    logout();
    const bytes=statSync(filename).size;
    login();
    const build=await passageTest();
    assert.equal(build.indexed,written);assert.equal(build.readCount,written);
    t=performance.now();
    const saved=archive.save(),saveMs=round(performance.now()-t);
    assert.equal(saved.state,"ok");
    logout();
    const withIndexBytes=statSync(filename).size;
    const reopens=[],arms={};
    for(const mode of ["all","mine"]){
      arms[mode]={answers:[],both:0,reads:0,checks:0,blocked:[],wall:[],encoder:[],rest:[],view:[]};
    }
    for(let pass=0;pass<2;pass++){
      t=performance.now();
      login();
      const restored=await archive.prepare({maxReads:0});
      const restoreMs=round(performance.now()-t);
      assert.equal(restored.restored,written);assert.equal(restored.added,0);
      assert.equal(restored.readCount,0);assert.equal(encoded,written);
      t=performance.now();
      const warmup=await archive.search(q[0],{focus:(pass+repeat)%2?"mine":"all"});
      assert(warmup.read());
      reopens.push({restoreMs,originals:restored.readCount,firstSearchMs:round(performance.now()-t),reads:warmup.reads});
      let previous=warmup;
      for(let n=0;n<q.length;n++){
        const j=(n*17+repeat*7+pass*11)%q.length;
        const order=(n+repeat+pass)%2?["mine","all"]:["all","mine"];
        for(const focus of order){
          const a=arms[focus],before=loginChecks,old=queries;
          elapsed=0;
          const start=performance.now();
          const view=await archive.search(q[j],{focus,maxReads:8,maxChars:24000});
          const display=performance.now();
          const hits=view.read();
          const end=performance.now();
          const took=end-start;
          assert.equal(previous.read(),null);
          previous=view;
          if(view.state!=="ok"){
            assert(["refine","private"].includes(view.state)&&!hits&&view.reads===0&&queries===old);
            if(pass)assert(a.blocked.includes(j+1));
            else{a.blocked.push(j+1);a.answers[j]=[];}
            continue;
          }
          assert(hits&&view.reads<=8);
          assert.equal(queries,old+1);
          const ids=hits.map(r=>numbers.get(ref(r)));
          assert(ids.every(Number.isInteger));
          const [p,c]=positions[Math.floor(j/2)];
          if(pass)assert.deepEqual(ids,a.answers[j]);
          else{
            a.answers[j]=ids;
            if(ids.includes(p)&&ids.includes(c))a.both++;
          }
          a.reads+=view.reads;a.checks+=loginChecks-before;
          a.wall.push(took);a.encoder.push(elapsed);a.rest.push(took-elapsed);a.view.push(end-display);
        }
      }
      if(pass)assert.equal(archive.dropSaved().state,"ok");
      live=null;assert.equal(previous.read(),null);
      logout();
    }
    login();
    const gone=await archive.prepare({maxReads:0});
    assert.equal(gone.state,"refine");assert.equal(gone.readCount,0);
    assert.equal(encoded,written);
    for(const arm of Object.values(arms)){
      arm.blocked.sort((a,b)=>a-b);
      arm.digest=digest(JSON.stringify(arm.answers));delete arm.answers;
      for(const k of ["wall","encoder","rest","view"])arm[k]=profile(arm[k]);
    }
    return {written,appendMs,bytes,build,saveMs,checkpoint:saved.bytes,withIndexBytes,reopens,arms};
  }finally{
    logout();model.close();key.fill(0);rmSync(dir,{recursive:true,force:true});
  }
}
const report={node:process.version,script:hashOf("storage.mjs"),example:hashOf("personal.mjs"),runs:[]};
for(let i=0;i<3;i++){
  const r=await run(i);
  report.runs.push(r);
  console.log(i,r.written,r.arms.all.wall.median,r.arms.mine.wall.median);
}
for(const k of ["mine","all"])assert.equal(new Set(report.runs.map(r=>r.arms[k].digest)).size,1);
writeFileSync(out,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
