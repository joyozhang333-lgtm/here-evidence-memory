import test from "node:test";
import assert from "node:assert/strict";
import {isBuiltin} from "node:module";
import {randomBytes} from "node:crypto";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {mkdtempSync,rmSync} from "node:fs";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";

const sqlite=isBuiltin("node:sqlite")?await import("here-evidence-memory/sqlite"):undefined;
const owner={tenantId:"t",userId:"one",space:"home"};
const prompt="我后来参加年会了吗？";
const start="我们组的年会开完了。",change="我在门口领大家进场，没上台。";
const seed=Object.freeze({product:"diary",sessionId:"s",turnId:"a",at:100});
const next=Object.freeze({...seed,turnId:"b",at:200});
const signedIn=()=>true;
const choices={signedIn,nextUserTurn:()=>next};
const study=(word,turnId,at,extra={})=>({text:word,turnId,at,sessionId:"s",...extra});
const axis=text=>text.includes("年会")?[1,0,0,0]:text===change?[.9,.1,0,0]:[0,0,1,0];
const encode=({texts})=>texts.map(axis);
function fixture(t,{layout,opts={},original={},later={},skip=false}={}){
  let store=createMemoryStore({topicIndex:true});
  if(layout){
    const dir=mkdtempSync(join(tmpdir(),"meetanew-next-"));
    store=sqlite.openSQLiteStore({filename:join(dir,"a.db"),key:randomBytes(32),layout});
    t.after(()=>{store.close();rmSync(dir,{recursive:true,force:true});});
  }
  const app=createAgentMemory({store,clock:()=>10_000,...opts});
  const as=(product,account=owner)=>app.forProduct({...account,product});
  const writer=as("diary"),other=as("notes"),reader=as("assistant");
  for(const handle of [writer,other,reader])handle.grant();
  assert.equal(writer.remember(study(start,"a",100,original)),"ok");
  if(!skip)assert.equal(writer.remember(study(change,"b",200,later)),"ok");
  const search=(options={})=>reader.findSessions(prompt,{limit:1,products:["diary"],...options});
  const open=(leads=search(),options={},idx=0)=>reader.nextOriginal(leads,idx,{...choices,...options});
  const finder=(options={})=>reader.localFinder({products:["diary"],dimensions:4,isActive:signedIn,encode,...options});
  return {app,as,writer,reader,other,open,search,finder};
}
function denied(quote,state="refine",reads=0){
  assert.equal(quote.state,state);
  assert.equal(quote.readCount,reads);
  assert.deepEqual(quote.evidence,[]);
  assert(!JSON.stringify(quote).includes("进场"));
}
for(const layout of [undefined,...(sqlite?["classic","compact"]:[])]){
  test("next original uses one direct lookup and can be chosen only by the owner / "+(layout??"memory"),async t=>{
    const {app,reader,writer,other,open,search}=fixture(t,{layout});
    other.remember(study("另一款产品里的同名消息。","b",200));
    writer.remember(study("下一句不应出现。","c",300));
    const result=search();
    assert.equal(result.evidence[0].text,start);
    let checks=0;
    const receipt=open(result,{nextUserTurn:h=>{
      assert(Object.isFrozen(h));assert.deepEqual(h,seed);
      checks++;
      return next;
    }});
    assert(checks>=2);
    assert.equal(receipt.state,"ok");assert(reader.isCurrent(receipt));
    assert.equal(receipt.readCount,1);
    assert.deepEqual(receipt.evidence,[{...next,text:change}]);
    assert(Object.isFrozen(receipt)&&Object.isFrozen(receipt.evidence[0]));
    let calls=0;
    assert.equal(reader.packet(receipt,{countTokens:()=>++calls}).reason,"insufficient");
    assert.equal((await reader.review(receipt,()=>{calls++;return [0];})).reason,"insufficient");
    assert.equal(reader.screen(receipt).action,"withhold");
    assert.equal(calls,0);
    denied(open(receipt),"stale");
    denied(open({...result}),"stale");
    denied(other.nextOriginal(result,0,choices),"stale");
    const picks=[{receipt:result,index:0},{receipt,index:0}];
    assert.throws(()=>app.confirmConnection({...owner,userId:"different"},picks,{topic:"a",signedIn}),/STALE/);
    app.confirmConnection(owner,picks,{topic:"a",signedIn});
    assert(!reader.isCurrent(receipt));
    const chat=reader.conversation(signedIn);
    assert.deepEqual(chat.originals("a",{which:"all"}).read().map(r=>r.text),[start,change]);
    chat.close();
  });
}
test("does not permit a cross-session, cross-product, tied, missing, future, denied or superseded target",async t=>{
  const {reader,other,writer,open,search}=fixture(t);
  other.remember(study("同编号，另一产品。","b",200));
  writer.remember(study("同编号，另一会话。","b",200,{sessionId:"t"}));
  const found=search();
  for(const change of [{product:"notes"},{sessionId:"t"},{at:100},{at:1},{at:-1},{at:1.2},{at:10001},{at:NaN},
      {turnId:"a"},{turnId:""},{turnId:"b\n"},{turnId:null}]){
    denied(open(found,{nextUserTurn:()=>({...next,...change})}));
  }
  for(const check of [()=>null,()=>undefined,()=>false,()=>{throw Error("source content");},
    async()=>next,async()=>{throw Error("source content");}]){
    denied(open(found,{nextUserTurn:check}));
  }
  denied(open(found,{maxGapMs:99}));
  denied(open(found,{nextUserTurn:()=>({...next,at:210})}),"refine",1);
  denied(open(found,{nextUserTurn:()=>({...next,turnId:"missing"})}));
  denied(open(search({asOf:110})));
  denied(open(search({maxChars:start.length})));
  denied(open(search({maxChars:start.length+change.length-1})),"refine",1);
  assert.equal(open(search({maxChars:start.length+change.length})).state,"ok");
  denied(open(reader.revisit(seed,{signedIn})),"stale");
  denied(open(reader.recall(prompt)),"stale");
  for(const index of [1,NaN,-1,.5,"0"])denied(open(found,{},index));
  for(const key of ["signedIn","nextUserTurn"])assert.throws(()=>open(found,{[key]:null}),/trusted/);
  assert.throws(()=>open(found,{maxGapMs:-1}),/positive/);
});
test("the source can refuse a cut, edit or hidden turn without falling through to the next visible quote",t=>{
  const {reader,writer,open,search}=fixture(t,{skip:true});
  writer.remember(study("只剩我在门口。","c",300));
  const found=search();
  denied(open(found));
  denied(open(found,{nextUserTurn:()=>null}));
  const local=fixture(t,{original:{factKey:"one"},later:{factKey:"two"}});
  denied(local.open(),"refine",1);
  const deniedQuote=fixture(t,{opts:{allow:row=>row.turnId!=="b"},skip:true});
  assert.equal(deniedQuote.writer.remember(study(change,"b",200)),"skipped");
  denied(deniedQuote.open());
  const leads=reader.findQuotes(prompt,{containing:["年会"]});
  denied(open(leads));
});
test("selection is retired on lost login, changed source or brand new turn, including races",t=>{
  for(const event of ["logout","cut","changed","append","revoked","deny","error"]){
    let logged=true,visible=true,where=next;
    const {app,writer,reader,open,search}=fixture(t,{opts:{allow:r=>r.turnId!=="b"||visible}});
    const leads=search();
    const selected=open(leads,{signedIn:()=>{if(logged===null)throw Error("closed");return logged;},nextUserTurn:()=>where});
    assert(reader.isCurrent(selected));
    if(event==="logout")logged=false;
    if(event==="error")logged=null;
    if(event==="cut")where=null;
    if(event==="changed")where={...next,turnId:"c",at:201};
    if(event==="append")writer.remember(study("还有一件事。","c",300));
    if(event==="revoked")writer.revoke();
    if(event==="deny")visible=false;
    assert(!reader.isCurrent(selected),event);
    assert.throws(()=>app.confirmConnection(owner,[{receipt:leads,index:0},{receipt:selected,index:0}],{topic:"s",signedIn}),/STALE/);
    logged=true;where=next;
    assert(!reader.isCurrent(selected),event);
  }
  const {open,search,writer}=fixture(t);
  const lead=search();
  for(const auth of [async()=>true,()=>false,()=>{throw Error("offline");},async()=>{throw Error();}]){
    denied(open(lead,{signedIn:auth}),"stale");
  }
  let visits=0;
  denied(open(lead,{nextUserTurn:()=>++visits===1?next:null}),"stale",1);
  denied(open(lead,{nextUserTurn:()=>{writer.revoke();return next;}}),"stale");
});
test("one hit by default, two by request, no budget extension or session ID collision",async t=>{
  const {reader,writer,other,finder,open}=fixture(t);
  writer.remember(study("我在那儿喝水。","c",300));
  other.remember(study("这次年会我们做了准备。","a",90));
  const f=finder({products:["diary","notes"]});
  assert.equal((await f.prepare({maxReads:4})).state,"ok");
  const run=opt=>f.find(prompt,{maxReads:4,limit:4,...opt});
  let r=await run();
  assert.equal(r.evidence.length,2);
  assert.equal(r.readCount,4);assert.equal(r.omittedForBudget,0);
  for(const opt of [null,0,1.1,3,"2",NaN])await assert.rejects(run({turnsPerSession:opt}),/one or two/);
  assert(!reader.isCurrent(r));
  for(const weights of [undefined,{passage:1,session:1,coverage:1,semantic:10}]){
    r=await run({turnsPerSession:2,weights});
    assert.equal(r.evidence.length,3);assert.equal(r.readCount,4);
    assert.equal(r.omittedForBudget,0);
    assert.deepEqual(r.evidence.filter(row=>row.product==="diary").map(row=>row.turnId),["a","b"]);
    assert.equal(r.evidence.filter(row=>row.product==="notes").length,1);
  }
  const cut=await run({limit:2,turnsPerSession:2});
  assert.equal(cut.evidence.length,2);assert.equal(cut.omittedForBudget,1);
  const limited=await run({turnsPerSession:2,maxReads:1});
  assert.equal(limited.readCount,1);assert.equal(limited.evidence.length,1);
  const hit=await run({turnsPerSession:2,maxChars:start.length});
  assert.equal(hit.evidence.length,1);assert.equal(hit.omittedForBudget,2);
  const picked=open(hit);denied(picked);
  const first=await run({turnsPerSession:1});
  const extra=open(first);
  assert(reader.isCurrent(extra));
  await run({turnsPerSession:2});
  assert(!reader.isCurrent(extra));
  const newest=open(await run());
  f.close();assert(!reader.isCurrent(newest));
});
test("active finder, source time limit, login and access are all needed",async t=>{
  const {reader,finder,open}=fixture(t);
  const old=finder({asOf:150});
  await old.prepare({maxReads:2});
  denied(open(await old.find(prompt,{maxReads:1})));old.close();
  let logged=true;
  const f=finder({isActive:()=>logged});
  await f.prepare({maxReads:2});
  const selected=open(await f.find(prompt,{maxReads:1}));
  assert(reader.isCurrent(selected));
  logged=false;assert(!reader.isCurrent(selected));
  logged=true;assert(!reader.isCurrent(selected));
});
test("a failed lookup never scans the entire store or exposes selected prompts to another actor",t=>{
  let noScan=false;
  const base=createMemoryStore();
  const store={...base,list:(...args)=>{assert(!noScan);return base.list(...args);},listSource:undefined};
  const {open,search}=fixture(t,{opts:{store}});
  const q=search();noScan=true;
  denied(open(q));
});

test("a backwards clock crossing the second quote retires it even on an ordinary search",t=>{
  let now=200;
  const {reader,search,open}=fixture(t,{opts:{clock:()=>now}});
  const seed=search(),hit=open(seed,{maxGapMs:100});
  assert.equal(hit.state,"ok");assert(reader.isCurrent(hit));
  now=199;
  assert(!reader.isCurrent(hit));
  denied(open(seed));
  now=201;
  assert(!reader.isCurrent(hit));
  assert.equal(open(search()).state,"ok");
});
