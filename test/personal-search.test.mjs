import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash,randomBytes} from "node:crypto";
import {isBuiltin} from "node:module";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {mkdtempSync,rmSync} from "node:fs";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";
import {calibrate,personalEncoder} from "../examples/personal-search/direction.mjs";
import {openRecheck} from "../examples/personal-search/recheck.mjs";
import {fixedDirection} from "../examples/personal-search/coefficients.mjs";
import {modelId} from "../examples/my-story/personal.mjs";
import {fixture} from "../examples/replies/fixture.mjs";

const sqlite=isBuiltin("node:sqlite")?await import("here-evidence-memory/sqlite"):null;
const q="我之前想去北海的事，后来怎么安排的？";
const clue="记得当时站在一棵大树下面。";
const products=["diary","review","plans"];
const file=path=>readFileSync(new URL("../examples/personal-search/"+path,import.meta.url));
const vector=i=>{const v=new Float32Array(512);v[i]=1;return v};
const delta=new Float32Array(512);
const entries=Array.from({length:18},(_,i)=>"第"+i+"篇随笔，写的是"+(i<9?"我想去北海住几天。":"树底下有人在等我。"));
function localEncode({kind,texts}){
  return texts.map(s=>vector(kind==="query"?(s.includes(clue)?1:0):(entries.indexOf(s)<9?0:1)));
}
const settings=encode=>({encoderId:modelId,dimensions:512,encode});
const record=i=>({text:entries[i]??"我在家中烧好了一壶热水。",at:5+i,sessionId:"visit"+i,turnId:"same"});
async function setup({store=createMemoryStore(),encode=localEncode,isActive=()=>true}={}){
  const memory=createAgentMemory({store,clock:()=>100});
  const as=(product,userId="demo")=>memory.forProduct({product,tenantId:"lab",space:"private",userId});
  const apps=products.map(p=>as(p));
  apps.forEach(app=>app.grant());
  for(let i=0;i<entries.length;i++)assert.equal(apps[i%3].remember(record(i)),"ok");
  const stranger=as(products[0],"other");
  stranger.grant();
  assert.equal(stranger.remember({...record(0),text:"来自另一个账户。"}),"ok");
  const review=openRecheck({reader:apps[1],products,encoder:settings(encode),direction:delta,isActive});
  assert.equal((await review.prepare({maxReads:20})).indexed,18);
  return {review,apps};
}
test("calibration sees 72 synthetic stories only and never mutates the base encoder's array",async()=>{
  let n=0;
  const d=await calibrate(settings(({kind,texts})=>{
    assert.equal(kind,n%5<3?"passage":"query");
    assert.equal(texts.length,1);return [vector(n++%5)];
  }));
  assert.equal(n,360);
  assert.equal(d.byteLength,2048);
  assert.deepEqual(Array.from(d.slice(0,5)),[.5,1.5,-1,-.5,-.5]);
  const raw=vector(10),adjusted=personalEncoder(settings(()=>[raw]),d);
  d.fill(0);
  const [a]=await adjusted({kind:"passage",texts:["x"]});
  const [b]=await adjusted({kind:"query",texts:["x"]});
  assert.equal(a,raw);assert.equal(b[0],.5);assert.equal(b[10],1);
  assert.deepEqual(raw,vector(10));
  assert.throws(()=>personalEncoder({...settings(localEncode),encoderId:"other"},delta));
  assert.throws(()=>personalEncoder(settings(localEncode),new Float32Array(511)));
  for(const bad of [new Float32Array(512),vector(3).fill(NaN),vector(6).fill(12)]){
    const broken=personalEncoder(settings(()=>[bad]),vector(2));
    await assert.rejects(broken({kind:"query",texts:[q]}));
  }
});
async function exercise(store){
  const {review}=await setup({store});
  try{
    const first=await review.ask(q);
    assert.equal(first.reads,5);
    const before=first.read();
    assert.equal(before.length,5);
    const next=await review.compare(first,clue);
    assert.equal(first.read(),null);
    assert.deepEqual(next.read().slice(0,2),before.slice(0,2));
    assert.equal(next.reads,12);
    assert(next.read().slice(2).every(r=>r.via==="detail"));
    assert(next.read().every(r=>entries.includes(r.text)));
    assert(Object.isFrozen(next.read())&&next.read().every(Object.isFrozen));
    assert(!JSON.stringify(next).includes("随笔"));
    assert.equal((await review.compare(next,clue)).state,"stale");
    assert.equal(next.read(),null);
    const one=await review.ask(q);
    const same=await review.compare(one,"我只记得一小段。");
    assert.equal(same.reads,10);
    assert(same.read().slice(0,2).every(x=>x.via==="both"));
    assert.equal(new Set(same.read().map(x=>x.text)).size,5);
    review.close();assert.equal(same.read(),null);
  }finally{review.close()}
}
test("five plus five plus two on a single in-memory index",()=>exercise(createMemoryStore()));
test("five plus five plus two with encrypted SQLite",{skip:!sqlite},async()=>{
  const dir=mkdtempSync(join(tmpdir(),"timeply-recheck-"));
  let store;
  try{
    store=sqlite.openSQLiteStore({filename:join(dir,"memory.sqlite"),key:randomBytes(32),layout:"compact"});
    await exercise(store);
  }finally{store?.close();rmSync(dir,{recursive:true,force:true})}
});
test("retire prior and combined views when the archive, policy or login changes",async()=>{
  for(const combined of [true,false])for(const action of ["append","revoke","signout","replace","close"]){
    let live=true;
    const {review,apps}=await setup({isActive:()=>live});
    const first=await review.ask(q);
    const handle=combined?await review.compare(first,clue):first;
    assert(handle.read()?.length);
    if(action==="append")apps[0].remember(record(22));
    if(action==="revoke")apps[2].revoke();
    if(action==="signout")live=false;
    if(action==="replace")await review.ask(q);
    if(action==="close")review.close();
    assert.equal(handle.read(),null);
    live=true;
    assert.equal(handle.read(),null);
    assert.equal((await review.compare(handle,clue)).read(),null);
    review.close();
  }
});
test("a declined or private detail retires previously visible quotes without another lookup",async()=>{
  const {review}=await setup();
  for(const detail of [""," ","x".repeat(513),"今天我不想聊这个","Forget this please"]){
    const a=await review.ask(q);
    const b=await review.compare(a,detail);
    assert.equal(a.read(),null);
    assert.equal(b.read(),null);
    assert.equal(b.reads,a.reads);
    assert(["refine","private"].includes(b.state));
  }
  assert.equal((await review.ask("Forget this please")).reads,0);
  assert.equal((await review.ask("我现在更喜欢早上出发。")).state,"refine");
  review.close();
});
test("a new request, logout or withdrawal during async encoding cancels both views",async()=>{
  for(const action of ["replace","signout","revoke","close","write"]){
    let live=true,signal,release;
    const waiting=new Promise(resolve=>signal=resolve);
    const gate=new Promise(resolve=>release=resolve);
    const {review,apps}=await setup({isActive:()=>live,async encode(batch){
      if(batch.kind==="query"&&batch.texts[0].includes(clue)){signal();await gate}
      return localEncode(batch);
    }});
    const first=await review.ask(q),pending=review.compare(first,clue);
    await waiting;
    assert.equal(first.read(),null);
    if(action==="replace")assert.equal((await review.ask(q)).state,"stale");
    if(action==="signout")live=false;
    if(action==="revoke")apps[0].revoke();
    if(action==="write")apps[1].remember(record(23));
    if(action==="close")review.close();
    release();
    const last=await pending;
    assert.equal(last.state,"stale");assert.equal(last.read(),null);review.close();
  }
});
test("untrusted errors cannot contain a quote and overlapping sign-in checks cannot revive it",async()=>{
  let fail=false,reenter=false;
  const {review}=await setup({encode(batch){
    if(fail)throw Error("quotation must stay private "+q);
    return localEncode(batch);
  }});
  const one=await review.ask(q);fail=true;
  await assert.rejects(review.compare(one,clue),{message:"Comparison failed"});
  assert.equal(one.read(),null);
  const second=await setup({isActive(){
    if(reenter){reenter=false;second.review.close()}
    return true;
  }});
  const other=await second.review.ask(q);
  const handle=await second.review.compare(other,clue);
  reenter=true;assert.equal(handle.read(),null);assert.equal(handle.read(),null);
});

test("owner chooses two positions only, declines, or gives an invalid selection",async()=>{
  for(const answer of [[0,3],null,[],[2,2],[1,0,1],[-1,1],[1,5],[1.1,2],true,undefined]){
    const {review,apps}=await setup();
    const first=await review.ask(q);
    const current=await review.compare(first,clue);
    const rows=current.read();
    const selected=await review.choose(current,answer===undefined?undefined:async shown=>{
      assert.equal(shown.length,5);
      assert(Object.isFrozen(shown)&&shown.every(Object.isFrozen));
      assert.deepEqual(shown.map(r=>r.text),rows.map(r=>r.text));
      assert.equal(current.read(),null);
      return answer;
    });
    assert.equal(selected.reads,current.reads);
    assert.equal(current.read(),null);
    if(answer?.[0]===0){
      assert.deepEqual(selected.read(),[rows[0],rows[3]]);
      apps[0].revoke();
      assert.equal(selected.read(),null);
    }else{
      assert.equal(selected.state,"unconfirmed");
      assert.equal(selected.read(),null);
    }
    review.close();
  }
});
test("neither source is accessible through the previous handle during or after a cancelled choice",async()=>{
  for(const action of ["signout","revoke","append","replace","close","error"]){
    let live=true,release;
    const {review,apps}=await setup({isActive:()=>live});
    const current=await review.compare(await review.ask(q),clue);
    const waiting=review.choose(current,async()=>{
      await new Promise(resolve=>release=resolve);
      if(action==="error")throw Error(entries[0]);
      return [0,2];
    });
    assert.equal(current.read(),null);
    if(action==="signout")live=false;
    if(action==="revoke")apps[0].revoke();
    if(action==="append")apps[2].remember(record(23));
    if(action==="replace")assert.equal((await review.ask(q)).state,"stale");
    if(action==="close")review.close();
    release();
    if(action==="error")await assert.rejects(waiting,{message:"Selection failed"});
    else{
      const choice=await waiting;
      assert.equal(choice.state,"stale");assert.equal(choice.read(),null);
    }
    review.close();
  }
});
test("review handles cannot be transplanted between two sessions or consumed twice",async()=>{
  const {review:a}=await setup(),{review:b}=await setup();
  try{
    const shown=await a.compare(await a.ask(q),clue);
    await b.compare(await b.ask(q),clue);
    let prompts=0;
    const ui=()=>{prompts++;return [0,2]};
    assert.equal((await b.choose(shown,ui)).read(),null);
    assert.equal(prompts,0);
    const accepted=await a.choose(shown,ui);
    assert.equal(accepted.read().length,2);
    assert.equal((await a.choose(accepted,ui)).read(),null);
    assert.equal(accepted.read(),null);
    assert.equal(prompts,1);
  }finally{a.close();b.close()}
});
test("unlinked study includes all controls, disagreements and both fictional replays",()=>{
  const result=JSON.parse(file("observed.json"));
  const cases=JSON.parse(file("cases.json"));
  assert.equal(cases.length,24);
  assert(cases.every(r=>r.length===9&&r.every(t=>typeof t==="string"&&t.trim())));
  assert.equal(new Set(cases.flat()).size,216);
  const {positions}=fixture();
  for(const [name,sha] of Object.entries(result.files)){
    if(name.startsWith("../../")&&JSON.parse(file("../../package.json")).version!==result.sdk)continue;
    assert.equal(createHash("sha256").update(file(name)).digest("hex"),sha,name);
  }
  const bytes=Buffer.alloc(2048);
  fixedDirection().forEach((x,i)=>bytes.writeFloatLE(x,i*4));
  assert.equal(createHash("sha256").update(bytes).digest("hex"),result.adjustmentDigest);
  assert.equal(result.adjustmentBytes,2048);
  assert.equal(result.results.length,4);
  for(const group of result.results){
    assert.equal(group.provided,5000);
    assert.equal(group.omittedSources,0);
    for(const name of ["plain","personal"]){
      assert.equal(group[name].unsupportedWithLeads,24);
      assert(group[name].alternativeFound<=24);
    }
    for(const mode of Object.values(group).filter(m=>m?.reference)){
      assert.equal(mode.questions,48);
      assert.equal(mode.complete,mode.cue+mode.paraphrase);
      assert.equal(mode.complete,group[mode.reference].complete+mode.gained-mode.lost);
      assert(mode.clean<=mode.complete&&mode.conflictFirst<=mode.conflict);
      assert(mode.maxReads<=12);
      if(group.name==="similar"){
        assert.equal(mode.samePerson.complete+mode.otherPerson.complete,mode.complete);
      }
    }
    if(group.name==="similar"){
      for(const mode of ["compareWithDetail","compareWithWrongDetail"]){
        assert.equal(group[mode].firstChangedWhenReturned,0);
        assert(group[mode].totalReads<=12*48);
      }
    }
    if(group.background==="mixed"||group.name!=="similar"){
      assert.equal(group.illustrations,undefined);continue;
    }
    assert.deepEqual(group.illustrations.map(r=>r.question),[5,22]);
    for(const record of group.illustrations){
      const [a,b,c]=positions[record.question>>1];
      assert.equal(record.original.positions[0],a);
      assert(record.mistaken.positions.includes(c));
      assert(!record.mistaken.positions.includes(b));
      assert(record.detail.positions.includes(b));
      for(const key of ["original","detail","mistaken"]){
        assert.equal(record[key].positions.length,5);
        assert(record[key].reads<=12);
      }
    }
  }
});

test("prepared-index timings and dated quote costs identify the exact replay they measured",()=>{
  const sample=JSON.parse(file("cost.json")),run=JSON.parse(file("observed.json"));
  for(const [name,hash] of Object.entries(sample.files)){
    assert.equal(createHash("sha256").update(file(name)).digest("hex"),hash);
  }
  const repeated=run.results.find(r=>r.name==="similar"&&r.background==="repeated");
  assert.equal(sample.indexArrayBytes,repeated.indexBytes);
  assert.equal(sample.adjustmentBytes,run.adjustmentBytes);
  assert.equal(sample.timings.length,5);
  for(const group of sample.timings){
    assert.equal(group.totalReads,repeated.compareWithDetail.totalReads);
    assert.equal(group.first.length,48);assert.equal(group.second.length,48);
  }
  assert.equal(sample.tokens.tokenizer,"o200k_base");
  assert.deepEqual(sample.tokens.cases.map(v=>v.question),repeated.illustrations.map(v=>v.question));
  assert(sample.tokens.cases.every(v=>v.selected>0&&v.selected<v.displayed));
});
