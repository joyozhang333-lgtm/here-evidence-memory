import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {isBuiltin} from "node:module";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {randomBytes} from "node:crypto";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";

const owner={tenantId:"example",userId:"writer",space:"family"};
const entry={sessionId:"may",turnId:"one",text:"The Sunday recording is a short walk through the pine trees.",at:1,factKey:"recording"};
const q="What did I say about the Sunday recording?";
const opts={trace:{topic:"recording",maxReads:3}};
const topic=entry.factKey;
const finderOptions={products:["diary"],dimensions:8,encode:({texts})=>texts.map(()=>Float32Array.of(1,2,3,4,5,6,7,8)),isActive:()=>true};
function start(store=createMemoryStore({topicIndex:true}),write=true,person=owner,now=5000){
  const memory=createAgentMemory({store,clock:()=>now});
  const open=product=>memory.forProduct({...person,product});
  const diary=open("diary"),coach=open("coach");
  if(write){
    diary.grant();
    coach.grant();
    assert.equal(diary.remember(entry),"ok");
  }
  const mode=(choice="on-request")=>memory.setRecallMode(person,choice,coach.status().revision);
  const chat=coach.conversation(()=>true);
  return {store,memory,diary,coach,open,mode,chat};
}
test("ordinary search, direct address, async scoring and live replies cannot turn on an archived space",async()=>{
  const store=createMemoryStore({topicIndex:true});
  let accesses=0;
  for(const k of ["list","listTopics","listSource","localRows","count"]){
    const old=store[k];
    if(old)store[k]=(...args)=>{accesses++;return old(...args)};
  }
  const {coach,chat,mode,diary}=start(store);
  const revision=mode();
  assert.deepEqual(coach.status(),{enabled:true,revision,onRequest:true});
  assert.deepEqual(diary.status(),coach.status());
  const before=accesses;
  const extras={ownerReview:true,maxReads:10,onRequest:true,signedIn:()=>true};
  for(const result of [
    coach.recall(q,extras),coach.trace(q,{...extras,topic}),coach.brief(q,{...extras,topics:[topic]}),
    coach.trail(q,extras),coach.findQuotes(q,{...extras,containing:["pine trees"]}),
    coach.revisit({...entry,product:"diary"},extras),coach.findSessions(q,extras),
    await coach.findSessionsAsync(q,()=>assert.fail(),extras)
  ]){
    assert.equal(result.state,"private");
    assert.deepEqual(result.evidence,[]);
    assert.equal(result.readCount,0);
  }
  const live=chat.receive(q,opts);
  assert.equal(live.action,"listen");
  assert.equal(live.packet,undefined);
  assert.equal(chat.receive(q,{private:true}).action,"pause");
  assert.throws(()=>coach.localFinder(finderOptions),/LOCAL_INDEX_UNAVAILABLE/);
  assert.equal(accesses,before);
  const view=chat.originals(topic,{which:"latest",maxReads:1});
  assert.equal(view.read()[0].text,entry.text);
  assert.equal(view.readCount,1);
  assert(accesses>before);
  assert.equal(chat.receive(q,opts).action,"listen");
  assert.equal(view.read(),null);
});
test("change retires an in-flight automatic reply, previously found quotes, a draft, bookmarks and local indexes",async()=>{
  const {coach,chat,mode,diary}=start();
  const old=diary.beginTurn(),hit=coach.recall(q),from=chat.compare({topics:[topic]}).read().mark;
  const live=chat.receive(q,opts);
  assert.equal(live.action,"recall");
  assert(coach.isCurrent(hit)&&live.isCurrent());
  const finder=coach.localFinder(finderOptions);
  assert.equal((await finder.prepare({maxReads:1})).state,"ok");
  mode();
  assert(!live.isCurrent());
  assert(!coach.isCurrent(hit));
  assert.equal(old.commit({...entry,turnId:"stale"}),"stale");
  assert.equal(chat.compare({topics:[topic],from}).action,"unavailable");
  assert.equal((await finder.find(q,{maxReads:1})).state,"stale");
  const review=chat.originals(topic);
  assert.equal(review.read()[0].text,entry.text);
  mode("automatic");
  assert.equal(review.read(),null);
  assert.equal(chat.receive(q,opts).action,"recall");
  assert.equal(coach.status().onRequest,undefined);
});
test("archived space accepts new turns and owner review across logins without authorizing automated use",()=>{
  const {coach,diary,mode,open,store,chat}=start();
  mode();
  const from=JSON.parse(JSON.stringify(chat.compare({topics:[topic]}).read().mark));
  chat.close();
  assert.equal(coach.remember({...entry,turnId:"two",at:3,text:"The recording ends at the lake."}),"ok");
  const next=start(store,false);
  const checked=next.chat.compare({topics:[topic],from,maxReads:3});
  assert.equal(checked.read().entries[0].previous.text,entry.text);
  assert.equal(checked.read().entries[0].latest.at,3);
  assert.equal(next.chat.receive(q,opts).action,"listen");
  let login=true;
  const newChat=diary.conversation(()=>login);
  const review=newChat.originals(topic);
  assert.equal(review.read().length,2);
  login=false;
  assert.equal(review.read(),null);
  login=true;
  assert.equal(newChat.originals(topic).action,"unavailable");
  const third=open("third");
  assert(third.grant().onRequest);
  assert.equal(third.recall(q).state,"private");
  const request=next.chat.originals(topic);
  assert(diary.revoke().onRequest);
  assert.equal(request.read(),null);
  assert.equal(next.chat.originals(topic).read().length,1);
  assert(diary.grant().onRequest);
  assert.equal(next.chat.originals(topic).read().length,1);
  assert.equal(next.chat.originals(topic).read()[0].product,"coach");
});
test("settings affect only this space and persist through deletion, regrant and fresh SDK handles",()=>{
  const {store,diary,coach,mode,memory}=start();
  mode();
  for(const id of [{...owner,space:"books"},{...owner,userId:"other"},{...owner,tenantId:"elsewhere"}]){
    assert.equal(start(store,true,id).chat.receive(q,opts).action,"recall");
  }
  assert.equal(diary.clear().onRequest,true);
  memory.purge(owner);
  assert.equal(coach.status().enabled,false);
  const next=start(store,false,owner,5002);
  next.diary.grant();next.coach.grant();
  assert.equal(next.diary.remember(entry),"skipped");
  assert.equal(next.diary.remember({...entry,at:5001,turnId:"new"}),"ok");
  assert.equal(next.coach.status().onRequest,true);
  assert.equal(next.chat.receive(q,opts).action,"listen");
  next.mode("automatic");
  assert.equal(next.chat.receive(q,opts).action,"recall");
});
test("trusted policy edits require full support, the current revision and a known mode",()=>{
  const {store,coach,memory,mode}=start();
  assert.equal(coach.setRecallMode,undefined);
  assert.throws(()=>memory.setRecallMode(owner,"automatic"),TypeError);
  assert.throws(()=>memory.setRecallMode(owner,"enabled",0),TypeError);
  assert.throws(()=>memory.setRecallMode(owner,"on-request",0),/STALE_MEMORY_POLICY/);
  assert.throws(()=>start({...store,supportsRecallMode:undefined},false).mode(),/UNSUPPORTED/);
  let scope;
  const old=store.policy;
  store.policy=(s,reader)=>{scope=s;return old(s,reader)};
  mode();
  assert.throws(()=>old(scope),/READER_UPGRADE_REQUIRED/);
  assert.throws(()=>memory.setRecallMode(owner,"automatic",2),/STALE_MEMORY_POLICY/);
  assert(coach.status().onRequest);
});
test("a scorer finishing after a pause cannot hand history back to the session",async()=>{
  const {mode,coach}=start();
  const result=await coach.findSessionsAsync(q,async({passages})=>{
    mode();
    return passages.map(()=>1);
  });
  assert.equal(result.state,"stale");
  assert.equal(result.evidence.length,0);
});
for(const layout of ["compact","classic"])test("encrypted "+layout+" on-request policy is durable and invalidates other connections",{skip:!isBuiltin("node:sqlite")},async()=>{
  const {openSQLiteStore}=await import("here-evidence-memory/sqlite");
  const folder=mkdtempSync(join(tmpdir(),"timeline-quiet-"));
  const filename=join(folder,"archive"),key=randomBytes(32),opened=new Set();
  const connect=()=>{const s=openSQLiteStore({filename,key,layout});opened.add(s);return s};
  try{
    const one=start(connect()),two=start(connect(),false);
    const pending=two.chat.receive(q,opts);
    assert.equal(pending.action,"recall");
    one.mode();
    assert(!pending.isCurrent());
    assert.equal(two.chat.receive(q,opts).action,"listen");
    for(const db of opened)db.close();
    opened.clear();
    const next=start(connect(),false);
    assert.equal(next.coach.recall(q).state,"private");
    assert.equal(next.coach.status().onRequest,true);
    const old=next.chat.originals(topic);
    assert.equal(old.read()[0].text,entry.text);
    const other=start(connect(),false);
    other.mode("automatic");
    assert.equal(old.read(),null);
    assert.equal(next.chat.receive(q,opts).action,"recall");
    next.mode();
    other.memory.purge(owner);
    assert(next.coach.grant().onRequest);
    assert.equal(next.chat.originals(topic).action,"empty");
    for(const txt of ["onRequest","on-request",entry.text])
      assert(!readFileSync(filename).includes(Buffer.from(txt)));
  }finally{
    for(const db of opened)db.close();
    key.fill(0);
    rmSync(folder,{recursive:true,force:true});
  }
});
