import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {isBuiltin} from "node:module";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";
import {personalArchive,modelId} from "../examples/my-story/personal.mjs";
import {fit} from "../examples/my-story/calibrate.mjs";
import {digest,fixture,positions,prompts,stories} from "../examples/my-story/fixture.mjs";

const sqlite=isBuiltin("node:sqlite")?await import("here-evidence-memory/sqlite"):undefined;
const products=["journal","coach","reader"];
const account={tenantId:"one",space:"home",userId:"writer"};
const statement="我本来打算把外公的餐桌卖掉。";
const change="我把这张餐桌留在阳台上，给孩子做手工。";
const other="表哥把家里的餐桌卖了。";
const query="我那张餐桌后来怎么样了？";
function vector(i=0){
  const row=new Float32Array(512);
  row[i]=1;return row;
}
const encode=({texts})=>texts.map(s=>vector(s===change?3:s===other?7:0));
const encoder={dimensions:512,encoderId:modelId,encode};
const note=(text,at)=>({at,text,sessionId:"visit",turnId:"same"});
function setup(opts={}){
  const store=opts.store??createMemoryStore();
  const memory=createAgentMemory({store,clock:()=>100});
  const as=(product,extra={})=>memory.forProduct({...account,product,...extra});
  const [a,b,reader]=products.map(p=>as(p));
  if(!opts.reopened){
    for(const app of [a,b,reader])app.grant();
    for(const [i,app] of [a,b,reader].entries()){
      assert.equal(app.remember(note([statement,change,other][i],10+i*10)),"ok");
    }
  }
  const create=config=>personalArchive({reader,isActive:()=>true,products,encoder,...config});
  return {a,b,reader,as,create};
}
async function prepare(config){
  const env=setup();
  const archive=env.create(config);
  const ready=await archive.prepare({maxReads:3});
  assert.equal(ready.state,"ok");assert.equal(ready.indexed,3);
  return {...env,archive};
}
test("my story | frozen shared direction, finite pairwise fit and independent positions",()=>{
  const text=readFileSync(new URL("../examples/my-story/personal.mjs",import.meta.url),"utf8");
  const raw=JSON.parse(text.match(/const shift=new Int8Array\((\[[\s\S]+?\])\);/)[1]);
  assert.equal(raw.length,512);
  assert(raw.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=127));
  assert.equal(digest(Int8Array.from(raw)),"1ca5849b8b9bd2d3295c3d12eef16a811ede56de9449c011234788486269a68c");
  const w=fit([{diff:vector(3),margin:.12}]);
  assert.equal(w[3],127);
  assert.equal(w.filter(Boolean).length,1);
  assert.throws(()=>fit([{diff:new Float32Array(512),margin:0}]));
  const routine=fixture(),near=fixture("nearby");
  assert.equal(prompts.length,144);
  assert.equal(new Set(positions.flat().map(i=>Math.floor(i/10))).size,144);
  assert.equal(routine.filter((r,i)=>r.text===near[i].text).length,144);
  for(const [i,list] of positions.entries()){
    assert(list[0]<list[1]);
    assert.equal(new Set(list.slice(0,3).map(n=>routine[n].product)).size,3);
    assert.deepEqual(list.map(n=>near[n].text),stories[i].slice(0,4));
  }
  assert(!routine.some(r=>r.factKey));
});

test("my story | default returns exactly the unmodified SDK order before and after a shift",async()=>{
  const calls=[],frozen=vector();
  const {archive,reader}=await prepare({encoder:{...encoder,encode:b=>{
    calls.push(b.kind);return b.kind==="query"?[frozen]:encode(b);
  }}});
  const base=reader.localFinder({isActive:()=>true,products,dimensions:512,bits:2,batchSize:1,
    similarity:"streaming",encode});
  try{
    await base.prepare({maxReads:3});
    const result=await base.find(query,{maxReads:8,limit:8});
    const initial=await archive.search(query);
    const order=initial.read();
    assert.deepEqual(order.map(r=>r.text),result.evidence.map(r=>r.text));
    assert(order.every(Object.isFrozen)&&Object.isFrozen(order));
    assert.equal(new Set(order.map(r=>r.product)).size,3);
    assert.equal(reader.isCurrent(initial),false);
    assert(!JSON.stringify(initial).includes("餐桌"));
    const second=await archive.search(query,{focus:"mine"});
    assert.equal(initial.read(),null);
    assert.equal(second.read().length,3);
    assert.deepEqual(frozen,vector());
    assert.deepEqual((await archive.search(query)).read(),order);
    assert.deepEqual(calls,["passage","passage","passage","query","query","query"]);
    assert.equal(second.read(),null);
  }finally{archive.close();base.close();}
});

test("my story | only the explicit choice changes the query, never a passage",async()=>{
  const captured=[];
  const reader={localFinder(opts){
    return {async find(q){
      for(const kind of ["passage","query"]){
        const [v]=await opts.encode({kind,texts:[q]});
        captured.push(v);
      }
      return {readCount:0,state:"refine"};
    },close(){}};
  }};
  const archive=personalArchive({reader,encoder,products,isActive:()=>true});
  await archive.search("查我自己的经历");
  await archive.search(query,{focus:"mine"});
  await archive.search(query);
  assert.notDeepEqual(captured[3],vector());
  assert(Math.abs(Math.hypot(...captured[3].map((x,i)=>i?x:x-1))-.48)<1e-6);
  for(const i of [0,1,2,4,5])assert.deepEqual(captured[i],vector());
  archive.close();
});

test("my story | one history, two modes, a source and time window, strict read and text budgets",async()=>{
  const {create,a}=setup();
  assert.equal(a.remember({...note("不公开的内容",12),turnId:"priv",private:true}),"skipped");
  const archive=create({products:products.slice(0,2),since:11,asOf:29});
  try{
    const p=await archive.prepare({maxReads:2});
    assert.equal(p.readCount,2);assert.equal(p.indexed,1);
    for(const focus of ["all","mine"]){
      const hit=await archive.search(query,{focus,maxReads:1});
      assert.equal(hit.reads,1);assert.equal(hit.read()[0].text,change);
      const short=await archive.search(query,{focus,maxChars:2});
      assert.deepEqual(short.read(),[]);assert.equal(hit.read(),null);
    }
  }finally{archive.close();}
});
test("my story | a pause or live correction retires old views and avoids the encoder",async()=>{
  let queries=0;
  const {archive}=await prepare({encoder:{...encoder,encode(b){if(b.kind==="query")queries++;return encode(b);}}});
  for(const focus of ["all","mine"]){
    const old=await archive.search(query,{focus});
    const before=queries;
    for(const [q,state]of [["今天我不想聊这个","private"],["我现在更喜欢早上出发。","refine"],
        ["Forget this please","private"],["On 2026-05-01 what did we fix?","refine"]]){
      const v=await archive.search(q,{focus});
      assert.equal(v.state,state);assert.equal(v.reads,0);assert.equal(v.read(),null);
      assert.equal(old.read(),null);
    }
    assert.equal(queries,before);
  }
  archive.close();
});

test("my story | stale after another app writes, revokes, switches login or closes",async()=>{
  for(const focus of ["all","mine"])for(const action of ["append","revoke","signout","close"]){
    let session=1;
    const {a,b,archive}=await prepare({isActive:()=>session===1});
    const v=await archive.search(query,{focus});assert(v.read());
    if(action==="revoke")b.revoke();
    if(action==="signout")session=2;
    if(action==="close")archive.close();
    if(action==="append")assert.equal(a.remember({...note("我又改主意了。",40),turnId:"again"}),"ok");
    assert.equal(v.read(),null);
    if(action==="append"){
      assert.equal((await archive.prepare({maxReads:1})).added,1);
      assert.equal(v.read(),null);
    }else assert.equal((await archive.search(query,{focus})).state,"stale");
    archive.close();archive.close();
  }
});

test("my story | colliding source keys in other users, tenants and spaces do not mix",async()=>{
  const {as,create}=setup();
  for(const other of [{userId:"two"},{tenantId:"else"},{space:"work"}]){
    const otherApp=as("journal",other);otherApp.grant();
    assert.equal(otherApp.remember(note("别的空间",10)),"ok");
  }
  const archive=create();await archive.prepare({maxReads:3});
  assert(!(await archive.search(query,{focus:"mine"})).read().some(r=>r.text==="别的空间"));
  archive.close();
});

test("my story | concurrent request or grant change during scoring cancels the first request",async()=>{
  for(const action of ["replace","revoke","close","logout"]){
    let live=true,intervene;
    const {archive,b}=await prepare({isActive:()=>live,encoder:{...encoder,async encode(batch){
      if(batch.kind==="query")await intervene();
      return encode(batch);
    }}});
    intervene=async()=>{
      if(action==="replace")assert.equal((await archive.search(query)).state,"refine");
      if(action==="revoke")b.revoke();
      if(action==="logout")live=false;
      if(action==="close")archive.close();
    };
    const old=await archive.search(query,{focus:"mine"});
    assert.equal(old.state,"stale");assert.equal(old.read(),null);
    archive.close();
  }
});

test("my story | a login callback cannot re-enter a result during authorization",async()=>{
  let v,check=0;
  const {archive}=await prepare({isActive:()=>{
    if(v){check++;assert.equal(v.read(),null);}
    return true;
  }});
  v=await archive.search(query,{focus:"mine"});assert(v.read());assert(check>0);
  archive.close();
});

test("my story | invalid options and encoder failures cannot revive an old result",async()=>{
  const {create}=setup();
  for(const bad of [{encoderId:"unrelated"},{dimensions:384},{encode:null}]){
    assert.throws(()=>create({encoder:{...encoder,...bad}}));
  }
  for(const bad of [{focus:"guess"},{focus:1},{maxReads:0},{maxReads:9},{maxChars:0},{maxChars:1.5}]){
    const {archive}=await prepare();
    const old=await archive.search(query);
    await assert.rejects(archive.search(query,bad));
    assert.equal(old.read(),null);archive.close();
  }
  for(const bad of [undefined,[],[{}],[vector(),vector()],[new Float32Array(512)],
    [vector().fill(Infinity)],[vector().fill(NaN)],[Array(512).fill("private text")]]){
    const {archive}=await prepare({encoder:{...encoder,encode:b=>b.kind==="query"?bad:encode(b)}});
    await assert.rejects(archive.search(query,{focus:"mine"}),/^Error: LOCAL_ENCODING_FAILED$/);
    archive.close();
  }
});

test("my story | a restored encrypted index works for both modes, then can be dropped",{skip:!sqlite},async()=>{
  const dir=mkdtempSync(join(tmpdir(),"meetanew-test-story-"));
  const filename=join(dir,"demo.sqlite"),key=randomBytes(32);
  let store,active;
  function login(reopened){
    store=sqlite.openSQLiteStore({filename,key,layout:"compact"});
    const {create}=setup({store,reopened});
    active=create({snapshotBytes:20000});
    return active;
  }
  try{
    const first=login(false);await first.prepare({maxReads:3});
    const expected=(await first.search(query,{focus:"mine"})).read();
    assert.equal(first.save().state,"ok");first.close();store.close();
    assert(!readFileSync(filename).includes(Buffer.from(statement)));
    const second=login(true);const p=await second.prepare({maxReads:0});
    assert.equal(p.readCount,0);assert.equal(p.restored,3);
    assert.equal((await second.search(query)).reads,3);
    assert.deepEqual((await second.search(query,{focus:"mine"})).read(),expected);
    assert.equal(second.dropSaved().state,"ok");second.close();store.close();
    const third=login(true);assert.equal((await third.prepare({maxReads:0})).state,"refine");
  }finally{active?.close();store?.close();key.fill(0);rmSync(dir,{recursive:true,force:true});}
});
