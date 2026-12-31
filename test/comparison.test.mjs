import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {isBuiltin} from "node:module";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {randomBytes} from "node:crypto";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";

const owner={tenantId:"example",userId:"writer",space:"shared"};
const rule="topic-1",when="topic-2",topics=[rule,when];
const row=(at,factKey,text,id=at)=>({sessionId:"session-"+id,turnId:"turn-"+id,at,text,factKey});
const source=row(5,rule,"I planned to say no.");
const date=row(8,when,"Review on Friday.");
const newer=row(20,rule,"I will check my calendar before answering.");
const later=row(23,when,"Please ask on Wednesday.");
const empty=(view,action)=>{assert.equal(view.action,action);assert.equal(view.read(),null)};
const mark=v=>JSON.parse(JSON.stringify(v.read().mark));
function fixture({store=createMemoryStore({topicIndex:true}),signedIn=()=>true,clock=()=>100,allow,first=true,person=owner}={}){
  const memory=createAgentMemory({clock,store,allow});
  const open=product=>memory.forProduct({...person,product});
  const [diary,coach,planner]=["diary","coach","planner"].map(open);
  if(first){
    for(const a of [diary,coach,planner])a.grant();
    assert.equal(diary.remember(source),"ok");
    assert.equal(planner.remember(date),"ok");
  }
  return {memory,diary,coach,planner,store,open,chat:coach.conversation(signedIn)};
}

test("an earlier approval can be checked in a future login, across apps, without duplicating text in the bookmark",()=>{
  const s=fixture();
  const initial=s.chat.compare({topics,maxReads:2});
  assert.equal(initial.readCount,2);
  const saved=mark(initial);
  assert.deepEqual(saved.sources.map(x=>x.product),["diary","planner"]);
  assert(!JSON.stringify(saved).includes(source.text));
  assert.equal(initial.read().changed,false);
  s.chat.close();
  assert.equal(initial.read(),null);
  for(let i=0;i<5000;i++)assert.equal(s.diary.remember(row(11,"unrelated","Another walk.",100+i)),"ok");
  const next=fixture({first:false,store:s.store});
  const same=next.chat.compare({topics,from:saved,maxReads:2});
  assert.equal(same.readCount,2);
  assert(!same.read().changed);
  assert(same.read().entries.every(e=>!e.previous));
  assert.equal(next.coach.remember(newer),"ok");
  assert.equal(same.read(),null);
  const after=next.chat.compare({topics,from:saved,maxReads:4});
  const {entries,changed}=after.read();
  assert(changed);
  assert.equal(after.readCount,4);
  assert.equal(entries[0].latest.text,newer.text);
  assert.equal(entries[0].previous.text,source.text);
  assert.equal(entries[0].previous.product,"diary");
  assert.equal(entries[0].latest.product,"coach");
  assert.equal(entries[1].previous,undefined);
  assert.equal(entries[1].latest.text,date.text);
  assert(Object.isFrozen(entries)&&Object.isFrozen(entries[0].previous));
  assert(Object.isFrozen(after.read().mark.sources[0]));
  const updated=after.read().mark;
  assert.equal(next.chat.compare({topics,from:updated}).read().changed,false);
  assert.equal(after.read(),null);
  assert.throws(()=>{entries[0].latest.text="altered"});
});

test("date order survives delayed writes, ties never imply an order, same text is not the same source",()=>{
  const {diary,chat}=fixture();
  const from=mark(chat.compare({topics}));
  diary.remember(row(1,rule,"A backfilled older request."));
  assert(!chat.compare({topics,from}).read().changed);
  diary.remember(row(21,rule,source.text));
  const update=chat.compare({topics,from}).read();
  assert(update.changed);
  assert.equal(update.entries[0].latest.text,update.entries[0].previous.text);
  diary.remember(row(21,rule,"Another statement at exactly the same time.","tie"));
  empty(chat.compare({topics,from}),"clarify");
  empty(chat.compare({topics}),"clarify");
});

test("read and text budgets are atomic across sources, including both ends of a change",()=>{
  const {diary,chat}=fixture();
  const from=mark(chat.compare({topics}));
  diary.remember(newer);diary.remember(later);
  const length=[source,date,newer,later].reduce((n,r)=>n+r.text.length,0);
  for(const limit of [1,2,3,4,5]){
    const v=chat.compare({topics,from,maxReads:limit});
    empty(v,"refine");assert(v.readCount<=limit);
  }
  empty(chat.compare({topics,from,maxChars:length-1}),"refine");
  const pair=chat.compare({topics,from,maxReads:6,maxChars:length});
  assert.equal(pair.readCount,6);
  assert.equal(pair.read().entries.filter(r=>r.previous).length,2);
  empty(chat.compare({topics:[rule,"not-present"]}),"empty");
  assert.throws(()=>chat.compare({topics:[]}));
  assert.throws(()=>chat.compare({topics:[rule,rule]}));
  assert.throws(()=>chat.compare({topics:[rule],maxReads:0}));
  assert.throws(()=>chat.compare({topics,maxChars:NaN}));
});

test("scope, reader and subject set are bound even when source IDs collide",()=>{
  const s=fixture(),from=mark(s.chat.compare({topics}));
  for(const field of ["userId","tenantId","space"]){
    const foreign=fixture({store:s.store,person:{...owner,[field]:"different"}});
    const v=foreign.chat.compare({topics,from});
    empty(v,"unavailable");assert.equal(v.readCount,0);
  }
  empty(s.planner.conversation(()=>true).compare({topics,from}),"unavailable");
  for(const next of [[rule],[when,rule],[rule,"another"]])empty(s.chat.compare({topics:next,from}),"unavailable");
  s.coach.remember(newer);
  for(const edit of [{turnId:"missing"},{at:8},{at:101},{topic:"other"},{product:"planner"},from.sources[1]]){
    const sources=[{...from.sources[0],...edit},from.sources[1]];
    empty(s.chat.compare({topics,from:{...from,sources}}),"unavailable");
  }
});

for(const op of ["revoke","forget","clear","topic","purge","additional-grant"]){
  test(op+" retires both a pending view and a durable bookmark",()=>{
    const s=fixture(),from=mark(s.chat.compare({topics}));
    s.coach.remember(newer);
    const live=s.chat.compare({topics,from});
    assert(live.read().changed);
    if(op==="revoke"){s.diary.revoke();s.diary.grant();}
    if(op==="forget")s.coach.forget(newer.sessionId,newer.turnId);
    if(op==="clear")s.planner.clear();
    if(op==="topic")s.memory.forgetTopic(owner,rule);
    if(op==="purge")s.memory.purge(owner);
    if(op==="additional-grant")s.open("other").grant();
    assert.equal(live.read(),null);
    const check=s.chat.compare({topics,from});
    empty(check,"unavailable");
    assert.equal(check.readCount,0);
  });
}
test("a new message, pause, fresh inspection or logout supersedes a comparison",()=>{
  let signed=true;
  const {chat}=fixture({signedIn:()=>signed});
  for(const interrupt of [()=>chat.receive("pause",{listenOnly:true}),()=>chat.receive("new",{private:true}),
    ()=>chat.receive("What was the original date?"),()=>chat.originals(when),()=>chat.compare({topics})]){
    const v=chat.compare({topics});
    assert(v.read());
    interrupt();
    assert.equal(v.read(),null);
  }
  const v=chat.compare({topics});
  signed=false;assert.equal(v.read(),null);
  signed=true;assert.equal(v.read(),null);
  empty(chat.compare({topics}),"unavailable");
});
test("clock rollback, host suppression and a throwing or reentrant verifier fail closed",()=>{
  let now=100,denied="",run;
  const s=fixture({clock:()=>now,allow:r=>r.text!==denied,signedIn:()=>{
    const f=run;run=undefined;f?.();return true;
  }});
  const first=s.chat.compare({topics}),from=mark(first);
  now=50;assert.equal(first.read(),null);
  empty(s.chat.compare({topics,from}),"unavailable");
  now=200;s.diary.remember(newer);
  denied=newer.text;empty(s.chat.compare({topics,from}),"unavailable");
  denied=source.text;empty(s.chat.compare({topics,from}),"unavailable");
  denied="";
  const v=s.chat.compare({topics,from});assert(v.read());
  denied=date.text;assert.equal(v.read(),null);
  denied="";assert.equal(v.read(),null);
  const w=s.chat.compare({topics,from});
  run=()=>s.chat.receive("Stop now",{private:true});
  assert.equal(w.read(),null);
  const h=s.chat.compare({topics});
  run=()=>{throw Error("session gone")};
  assert.throws(()=>h.read(),/session gone/);
  assert.equal(h.read(),null);
});
test("an intervening write between topic reads cannot yield a mixed view",()=>{
  const store=createMemoryStore({topicIndex:true});
  let seen=0;
  const mod={...store,listTopics(...args){
    const out=store.listTopics(...args);
    if(++seen===2)s.diary.remember(newer);
    return out;
  }};
  const s=fixture({store:mod});
  empty(s.chat.compare({topics}),"unavailable");
});
test("unmetered and unaddressable storage cannot silently fall back to a wide scan",()=>{
  const store=createMemoryStore({topicIndex:true});
  const s=fixture({store:{...store,listSource:undefined}});
  const from=mark(s.chat.compare({topics}));
  s.coach.remember(newer);
  empty(s.chat.compare({topics,from}),"refine");
  const raw=fixture({store:{...store,count:undefined},first:false});
  empty(raw.chat.compare({topics}),"refine");
});
test("a bookmark can cross an encrypted SQLite restart and notices changes on another connection",{skip:!isBuiltin("node:sqlite")},async()=>{
  const {openSQLiteStore}=await import("here-evidence-memory/sqlite");
  const path=mkdtempSync(join(tmpdir(),"timeply-compare-"));
  const filename=join(path,"db"),key=randomBytes(32);
  const open=()=>openSQLiteStore({filename,key,layout:"compact",topicIndex:true});
  const stores=[];
  try{
    const store=open();stores.push(store);
    const first=fixture({store});
    const from=mark(first.chat.compare({topics}));
    first.chat.close();
    stores.pop().close();
    const a=open(),b=open();stores.push(a,b);
    const s=fixture({store:a,first:false}),other=fixture({store:b,first:false});
    for(let i=0;i<130;i++)other.coach.remember(row(10+i%10,rule,"many intermediate revisions",300+i));
    other.coach.remember(newer);
    for(const p of [s.diary,s.planner,s.coach])p.indexHistory({endpoints:true});
    const result=s.chat.compare({topics,from,maxReads:6});
    assert(result.readCount<=6);
    assert(result.read().changed);
    assert.equal(result.read().entries[0].previous.text,source.text);
    other.coach.remember(later);
    assert.equal(result.read(),null);
    const next=s.chat.compare({topics,from});
    assert.equal(next.read().entries[1].latest.text,later.text);
    other.diary.revoke();
    assert.equal(next.read(),null);
    empty(s.chat.compare({topics,from}),"unavailable");
    assert(!readFileSync(filename).includes(Buffer.from(source.text)));
  }finally{
    for(const store of stores)store.close();
    key.fill(0);rmSync(path,{recursive:true,force:true});
  }
});


test("a background guard carries no user content or new mark and stops before opening superseded sources",()=>{
  const store=createMemoryStore({endpointIndex:true});
  const {chat,coach,planner}=fixture({store});
  const from=mark(chat.compare({topics}));
  const opts={topics,from,maxAgeMs:500,maxReads:2};
  const ready=chat.guard(opts);
  assert.equal(ready.action,"unchanged");
  assert.equal(ready.readCount,2);
  assert(ready.isCurrent());
  assert.deepEqual(JSON.parse(JSON.stringify(ready)),{action:"unchanged",readCount:2});
  assert.equal(coach.remember(newer),"ok");
  assert(!ready.isCurrent());
  const changed=chat.guard(opts);
  assert.equal(changed.action,"recheck");
  assert(!changed.isCurrent());
  assert.equal(changed.readCount,1);
  // An owner can still compare both originals and decide whether to update the approval.
  const approved=mark(chat.compare({topics,from,maxReads:3}));
  const fresh=chat.guard({...opts,from:approved});
  assert(fresh.isCurrent());
  planner.remember(later);
  assert(!fresh.isCurrent());
  const check=chat.guard({...opts,from:approved});
  assert.equal(check.action,"recheck");
  assert.equal(check.readCount,2);
  assert(!check.isCurrent());
});
test("a plan cannot prove its outcome or an unapproved reason, even when search finds the plan",()=>{
  const {chat,coach}=fixture();
  const from=mark(chat.compare({topics:[rule]}));
  assert(coach.recall("say no").evidence.length);
  for(const change of [{topics:["outcome"]},{topics:[rule,"why"]},{topics:[rule],from:null}]){
    const check=chat.guard({from,maxAgeMs:100,...change});
    assert.equal(check.action,"unavailable");
    assert.equal(check.readCount,0);
    assert(!check.isCurrent());
  }
  assert.throws(()=>chat.guard({from,topics,maxAgeMs:0}),RangeError);
  assert.throws(()=>chat.guard({from,topics}),RangeError);
});
test("a time limit is measured from the last approved view and can expire during generation",()=>{
  let now=100;
  const {chat}=fixture({clock:()=>now});
  const opts={topics,from:mark(chat.compare({topics})),maxAgeMs:60};
  now=159;
  const view=chat.guard(opts);
  assert(view.isCurrent());
  now++;
  assert(!view.isCurrent());
  const expired=chat.guard(opts);
  assert.equal(expired.action,"recheck");
  assert.equal(expired.readCount,0);
  assert(!expired.isCurrent());
  now=99;
  assert(!chat.guard(opts).isCurrent());
  now=110;
  assert(!view.isCurrent());
});
test("a decision check cannot bypass owner-only mode even with an owner mark from that mode",()=>{
  const {memory,chat,coach}=fixture();
  memory.setRecallMode(owner,"on-request",coach.status().revision);
  const from=mark(chat.compare({topics}));
  const opts={topics,from,maxAgeMs:100};
  const check=chat.guard(opts);
  assert.equal(check.action,"unavailable");
  assert.equal(check.readCount,0);
  assert(!check.isCurrent());
  memory.setRecallMode(owner,"automatic",coach.status().revision);
  assert(!chat.guard(opts).isCurrent());
});
test("no automated continuation after a new message, ambiguity, revoked evidence, logout or a constrained budget",()=>{
  for(const event of ["message","tie","revoke","logout","budget","host"]){
    let login=true,permitted=true;
    const {chat,diary,coach}=fixture({signedIn:()=>login,allow:()=>permitted});
    const opts={topics,from:mark(chat.compare({topics})),maxAgeMs:100};
    const check=chat.guard(opts);
    assert(check.isCurrent());
    if(event==="message")chat.receive("Please listen.",{listenOnly:true});
    if(event==="tie")coach.remember({...source,text:"another statement"});
    if(event==="revoke")diary.revoke();
    if(event==="logout")login=false;
    if(event==="host")permitted=false;
    if(event==="budget")assert(!chat.guard({...opts,maxReads:1}).isCurrent());
    assert(!check.isCurrent(),event);
    if(!["message","budget"].includes(event))assert(!chat.guard(opts).isCurrent(),event);
  }
});
