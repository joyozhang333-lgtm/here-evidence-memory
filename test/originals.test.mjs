import {test} from "node:test";
import assert from "node:assert/strict";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";

const person={tenantId:"test",userId:"test",space:"notebook"};
const topic="choir";
const first="我报名参加了合唱团。";
const last="后来我没有去试音。";
const row=(at,text,id=at,key=topic)=>({at,text,factKey:key,sessionId:"session-"+id,turnId:"turn-"+id});
function setup(options={}){
  const memory=createAgentMemory({clock:()=>100,...options});
  const app=name=>memory.forProduct({...person,product:name});
  const [a,b,r]=["first","second","reader"].map(app);
  for(const p of [a,b,r])p.grant();
  a.remember(row(10,first));b.remember(row(30,last));a.remember(row(20,"换了个排练场。"));
  a.remember(row(21,"同一个名字的另一个人。",21,"other"));
  return {a,b,r,chat:r.conversation(()=>true),memory};
}
const contents=view=>view.read()?.map(x=>x.text);

test("show the available endpoints, in time order, with no model prompt or source IDs",()=>{
  const {chat}=setup();
  const both=chat.originals(topic);
  assert.equal(both.action,"show");
  assert.equal(both.readCount,4);
  assert.deepEqual(both.read(),[{product:"first",at:10,text:first},{product:"second",at:30,text:last}]);
  assert.doesNotMatch(JSON.stringify(both),/试音|session-|turn-|choir|合唱团/);
  assert(Object.isFrozen(both)&&Object.isFrozen(both.read())&&Object.isFrozen(both.read()[0]));
  assert.equal("packet" in both,false);
  assert.deepEqual(contents(chat.originals(topic,{which:"first"})),[first]);
  assert.equal(both.read(),null);
  assert.deepEqual(contents(chat.originals(topic,{which:"latest"})),[last]);
  assert.deepEqual(contents(chat.originals(topic,{products:["first"]})),[first,"换了个排练场。"]);
  assert.deepEqual(contents(chat.originals("other")),["同一个名字的另一个人。"]);
  assert.equal(chat.originals("missing").action,"empty");
});

test("never replace an over-budget endpoint, skip a tie or guess that equal words mean no change",()=>{
  const {a,chat}=setup();
  for(const options of [{maxChars:12},{maxReads:2}]){
    const result=chat.originals(topic,options);
    assert.equal(result.action,"refine");assert.equal(result.read(),null);
  }
  a.remember(row(50,first));
  const again=chat.originals(topic);
  assert.deepEqual(contents(again),[first,first]);
  assert.deepEqual(again.read().map(x=>x.at),[10,50]);
  a.remember(row(50,"我想等下一期。","same-time"));
  assert.equal(chat.originals(topic).action,"clarify");
  assert.equal(chat.originals(topic,{which:"latest"}).read(),null);
  assert.deepEqual(contents(chat.originals(topic,{which:"first"})),[first]);
  assert.throws(()=>chat.originals(""),/invalid|expected/i);
  assert.throws(()=>chat.originals(topic,{which:"whatever"}),/invalid|expected/i);
  assert.throws(()=>chat.originals(topic,{maxReads:0}),/positive/);
});

test("a new turn, a second click, a pause or sign-out cannot release old words",()=>{
  const {r,a,b,memory}=setup();
  let signed=true;
  const chat=r.conversation(()=>signed);
  const turn=chat.receive("合唱团是什么时候报名的？",{trace:{topic}});
  const before=chat.originals(topic);
  assert(!turn.isCurrent());
  assert.equal(chat.receive("今天不想聊了。",{private:true}).action,"pause");
  assert.equal(before.read(),null);
  const old=chat.originals(topic);
  a.remember(row(40,"这次我又参加了。"));
  assert.equal(old.read(),null);
  const next=chat.originals(topic);
  b.forget("session-30","turn-30");
  assert.equal(next.read(),null);
  const snapshot=chat.originals(topic);
  signed=false;
  assert.equal(snapshot.read(),null);
  signed=true;
  assert.equal(snapshot.read(),null);
  assert.equal(chat.originals(topic).action,"unavailable");
  const fresh=r.conversation(()=>true).originals(topic);
  memory.purge(person);
  assert.equal(fresh.read(),null);
  assert.equal(r.conversation(()=>true).originals(topic).read(),null);
});

test("apply host exclusions before choosing a date, even on a trusted topic",()=>{
  let hide=false;
  const {chat}=setup({allow:e=>!hide||e.at!==10});
  hide=true;
  const visible=chat.originals(topic);
  assert.deepEqual(contents(visible),["换了个排练场。",last]);
  hide=false;
  const both=chat.originals(topic);
  assert.deepEqual(contents(both),[first,last]);
  hide=true;
  assert.equal(both.read(),null);
});

test("no store access when signed out, closed or invalidated by a re-entrant call",()=>{
  let lists=0;
  const store=createMemoryStore();
  const {r}=setup({store:{...store,list(...a){lists++;return store.list(...a)}}});
  assert.equal(r.conversation(()=>false).originals(topic).action,"unavailable");
  const closed=r.conversation(()=>true);
  closed.close();
  assert.equal(closed.originals(topic).read(),null);
  let once=true;
  const chat=r.conversation(()=>{if(once){once=false;chat.receive("先听我说完。",{private:true});}return true;});
  assert.equal(chat.originals(topic).read(),null);
  assert.equal(lists,0);
});

test("check live policy after session validation and withhold a quote now in the future",()=>{
  let now=100;
  const {r,a,chat}=setup({clock:()=>now});
  const both=chat.originals(topic);
  now=15;
  assert.equal(both.read(),null);
  now=100;
  assert.equal(both.read(),null);
  let change=false;
  const fresh=r.conversation(()=>{if(change)a.revoke();return true;});
  const view=fresh.originals(topic);
  change=true;
  assert.equal(view.read(),null);
});

test("a failed login check cannot revive results when authentication later recovers",()=>{
  const {r}=setup();
  let fault=false;
  const signedIn=()=>{if(fault)throw new Error("Could not verify session");return true;};
  const previous=r.conversation(signedIn);
  const other=r.conversation(signedIn);
  const view=previous.originals(topic);
  const turn=other.receive("合唱团是什么时候报名的？",{trace:{topic}});
  assert.equal(turn.action,"recall");
  assert.equal(view.read().length,2);
  fault=true;
  assert.throws(()=>view.read(),/verify session/);
  assert.throws(()=>turn.isCurrent(),/verify session/);
  fault=false;
  assert.equal(view.read(),null);
  assert.equal(turn.isCurrent(),false);
  assert.equal(other.originals(topic).action,"unavailable");
  assert.equal(previous.receive("先听我说完。",{private:true}).action,"unavailable");
  assert.equal(r.conversation(signedIn).originals(topic).read().length,2);
});

test("a host filter that observes sign-out during final review cannot release an old view",()=>{
  let signed=true,stop=false;
  const {r}=setup({allow(){if(stop)signed=false;return true;}});
  const chat=r.conversation(()=>signed);
  const view=chat.originals(topic);
  assert.equal(view.read().length,2);
  stop=true;
  assert.equal(view.read(),null);
  stop=false;signed=true;
  assert.equal(view.read(),null);
});

test("when checking host access fails, discard this view even after the host recovers",()=>{
  let fault=false;
  const {r}=setup({allow(){if(fault)throw new Error("Filter unavailable");return true;}});
  const chat=r.conversation(()=>true);
  const view=chat.originals(topic);
  fault=true;
  assert.throws(()=>view.read(),/Filter unavailable/);
  fault=false;
  assert.equal(view.read(),null);
  assert.equal(chat.originals(topic).read().length,2);
});

test("do not return quotes to a nested read or complete a delivery cancelled during validation",()=>{
  let inside=false,check;
  const {r}=setup({allow(){
    if(!inside&&check){
      inside=true;
      try{check();}finally{inside=false;}
    }
    return true;
  }});
  const chat=r.conversation(()=>true);
  const view=chat.originals(topic);
  let calls=0;
  check=()=>{calls++;assert.equal(view.read(),null);};
  assert.deepEqual(contents(view),[first,last]);
  assert(calls>0);
  check=()=>{chat.receive("先停一下。",{private:true});};
  assert.equal(view.read(),null);
  check=undefined;
  assert.equal(view.read(),null);
});

test("do not restore a discarded live answer when an external filter becomes available again",()=>{
  let fail=false,logout=false,ok=true;
  const {r}=setup({allow(){
    if(fail)throw new Error("Review interrupted");
    if(logout)ok=false;
    return true;
  }});
  const chat=r.conversation(()=>ok);
  const ask=()=>chat.receive("合唱团是什么时候报名的？",{trace:{topic}});
  const prior=ask();
  assert(prior.isCurrent());
  fail=true;
  assert.throws(()=>prior.isCurrent(),/Review interrupted/);
  fail=false;
  assert(!prior.isCurrent());
  const fresh=ask();
  assert(fresh.isCurrent());
  logout=true;
  assert(!fresh.isCurrent());
  logout=false;ok=true;
  assert(!fresh.isCurrent());
  assert.equal(ask().action,"unavailable");
});
