import test from "node:test";
import assert from "node:assert/strict";
import {isBuiltin} from "node:module";
import {randomBytes} from "node:crypto";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";

const owner={tenantId:"tenant",userId:"same",space:"coach"};
const topic="choice";
const old="我想辞掉烘焙店的工作。",latest="我跟老板谈过了，先改成每周三天。";
const q="烘焙店后来怎么样了？";
const row=(at,text,key=topic,turn=at)=>({sessionId:"s"+turn,turnId:"a"+turn,at,text,factKey:key??undefined});
const setup=({store=createMemoryStore({endpointIndex:true,topicIndex:true}),signed=()=>true,linked=true,allow,clock=()=>100}={})=>{
  const memory=createAgentMemory({store,clock,allow});
  const [a,b,r]=["a","b","r"].map(product=>memory.forProduct({...owner,product}));
  for(const app of [a,b,r])app.grant();
  assert.equal(a.remember(row(10,old,linked?topic:null)),"ok");
  assert.equal(b.remember(row(31,latest,linked?topic:null)),"ok");
  const ask=(options={})=>r.findQuotes(q,{containing:["烘焙店"],maxReads:20,...options});
  const chat=r.conversation(signed);
  const get=(opts={},leads=ask())=>chat.reconnect(leads,{maxReads:10,...opts});
  return {a,b,r,memory,ask,chat,get};
};
const fail=(v,action)=>{assert.equal(v.action,action);assert.equal(v.read(),null)};
function success(v){
  assert.equal(v.action,"show");
  const pairs=v.read();
  assert.equal(pairs.length,1);
  assert(Object.isFrozen(pairs)&&Object.isFrozen(pairs[0])&&Object.isFrozen(pairs[0].latest));
  assert.equal(pairs[0].match,0);
  assert.equal(pairs[0].first.text,old);
  assert.equal(pairs[0].latest.text,latest);
  assert.equal(pairs[0].first.product,"a");assert.equal(pairs[0].latest.product,"b");
  assert(!JSON.stringify(v).includes(old));
}
test("one search hit can reopen a confirmed pair across products and across a change of vocabulary",()=>{
  const s=setup();
  const leads=s.ask();
  assert.equal(leads.evidence.length,1);
  const v=s.get({maxReads:leads.readCount+2},leads);
  assert.equal(v.readCount,4);success(v);
  assert.equal(s.chat.receive("Just listen",{listenOnly:true}).action,"listen");
  assert.equal(v.read(),null);
  fail(s.get({maxReads:3}),"refine");
  fail(s.get({maxReads:1}),"refine");
  fail(s.get({maxChars:old.length+latest.length-1}),"refine");
  success(s.get({maxChars:old.length+latest.length}));
  assert.throws(()=>s.get({maxTopics:0}),RangeError);
});
test("word overlap, proximity and a serialized receipt cannot manufacture a relationship",()=>{
  const s=setup({linked:false});
  const leads=s.ask();
  fail(s.get({},leads),"empty");
  fail(s.get({},JSON.parse(JSON.stringify(leads))),"unavailable");
  fail(s.get({},s.r.recall(q,{maxReads:5})),"unavailable");
  fail(s.get({},s.r.findSessions(q)),"refine");
  fail(s.a.conversation(()=>true).reconnect(leads,{maxReads:8}),"unavailable");
  const second=s.r.findQuotes("每周三天",{containing:["每周三天"]});
  s.memory.confirmConnection(owner,[{receipt:leads,index:0},{receipt:second,index:0}],{signedIn:()=>true,topic});
  fail(s.get({},leads),"unavailable");
  success(s.get());
  const out=s.get();
  s.memory.confirmTopic(owner,s.ask(),[0],null);
  assert.equal(out.read(),null);
  fail(s.get(),"empty");
});
test("reconnect preserves the search’s time window, product set, host policy and prior character cap",()=>{
  const s=setup();
  fail(s.get({},s.ask({products:["a"]})),"empty");
  fail(s.get({},s.ask({asOf:19})),"empty");
  fail(s.get({},s.ask({maxChars:old.length})),"refine");
  s.b.remember(row(80,"后来找了另一份工作。"));
  success(s.get({},s.ask({asOf:31})));
  const recent=s.r.findQuotes("每周三天",{containing:["每周三天"],since:30,asOf:40});
  fail(s.get({},recent),"empty");
  let deny=false;
  const restricted=setup({allow:r=>!deny||r.at!==31});
  deny=true;
  fail(restricted.get(),"unavailable");
});
test("invalidate on connection loss, filtered data, grant change, new turn, erasure, time rollback or privacy edits",()=>{
  for(const event of ["logout","deny","grant","append","delete","clock","quiet","close","stop"]){
    let login=true,visible=true,now=100;
    const s=setup({signed:()=>login,allow:()=>visible,clock:()=>now});
    const v=s.get();
    success(v);
    if(event==="logout")login=false;
    if(event==="deny")visible=false;
    if(event==="grant")s.b.revoke();
    if(event==="append")s.b.remember(row(81,"我收到了新的邀请。"));
    if(event==="delete")s.a.forget("s10","a10");
    if(event==="clock")now=11;
    if(event==="quiet")s.memory.setRecallMode(owner,"on-request",s.r.status().revision);
    if(event==="close")s.chat.close();
    if(event==="stop")s.chat.receive("今天不想说了",{private:true});
    assert.equal(v.read(),null,event);
    login=visible=true;now=100;
    assert.equal(v.read(),null);
  }
});
test("two linked subjects remain separate and a temporal tie or partial budget withholds the whole result",()=>{
  const s=setup();
  s.a.remember(row(22,"我在烘焙店买过两个面包。","bread"));
  s.a.remember(row(30,"只剩半个了。","bread"));
  const v=s.get({maxReads:8});
  assert.equal(v.readCount,8);
  assert.deepEqual(v.read().map(p=>[p.match,p.latest.at]),[[0,30],[1,31]]);
  assert.equal(s.get({maxTopics:1}).read().length,1);
  fail(s.get({maxReads:7}),"refine");
  s.a.remember(row(31,"有两个版本。",topic,"tie"));
  fail(s.get(),"clarify");
});
test("a changed search, a closed finder and a limited index cannot leak another result",async()=>{
  const s=setup();
  for(const cfg of [{},{products:["a"]},{asOf:20},{since:18}]){
    let calls=0;
    const finder=s.r.localFinder({dimensions:8,products:["a","b"],isActive:()=>true,...cfg,
      encode:({texts})=>texts.map(text=>{calls++;return Float32Array.of(text===latest?0:1,1,0,0,0,0,0,0)})});
    await finder.prepare({maxReads:2});
    const leads=await finder.find(q,{maxReads:1,limit:1});
    const before=calls;
    const v=s.get({maxReads:3},leads);
    assert.equal(calls,before);
    if(!Object.keys(cfg).length){
      assert.equal(v.readCount,3);success(v);
      const next=await finder.find(q,{maxReads:1});
      assert.equal(v.read(),null);
      const again=s.get({},next);
      success(again);finder.close();
      assert.equal(again.read(),null);
    }else{
      fail(v,"empty");finder.close();
    }
  }
});
test("compact SQLite can reopen a later statement without rereading the entire stable topic",{skip:!isBuiltin("node:sqlite")},async()=>{
  const {openSQLiteStore}=await import("here-evidence-memory/sqlite");
  const store=openSQLiteStore({filename:":memory:",key:randomBytes(32),layout:"compact"});
  try{
    const s=setup({store});
    for(let i=0;i<100;i++)assert.equal((i%2?s.a:s.b).remember(row(18,"我还在考虑。",topic,200+i)),"ok");
    s.a.indexHistory({endpoints:true});s.b.indexHistory({endpoints:true});
    const leads=s.ask();
    assert.equal(leads.state,"ok");
    const v=s.get({maxReads:leads.readCount+2},leads);
    success(v);
    assert.equal(v.readCount,leads.readCount+2);
    s.b.clear();assert.equal(v.read(),null);
  }finally{store.close()}
});
