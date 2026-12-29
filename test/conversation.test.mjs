import {test} from "node:test";
import assert from "node:assert/strict";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";
import {story,memories,day} from "../site/workbench.js";

function setup(lang="zh"){
  let calls=0,login=true;
  const store=createMemoryStore(),policy=store.policy;
  store.policy=scope=>{calls++;return policy(scope);};
  const mem=createAgentMemory({store,clock:()=>day});
  const make=product=>mem.forProduct({tenantId:"test",userId:"same",product});
  const send=make("journal"),read=make("listener");
  send.grant();read.grant();
  for(const row of memories)
    send.remember({sessionId:row.sessionId,turnId:row.turnId,text:row[lang],at:Date.parse(row.at),factKey:"repair"});
  const opts={trace:{topic:"repair",maxReads:8},packet:{language:lang}};
  const chat=read.conversation(()=>login);
  const q=lang==="zh"?"修表铺的工作台，后来怎么样了？":"What happened to the workbench at the repair shop?";
  return {chat,q,send,read,opts,count:()=>calls,sign:(b)=>{login=b;}};
}

for(const lang of ["zh","en"])test("the four homepage replies preempt an unfinished answer without an extra lookup "+lang,async()=>{
  const {chat,q,send,read,opts,count}=setup(lang);
  const revision=send.status().revision;
  for(const [i,[text]] of story[lang].follow.entries()){
    const prior=chat.receive(q,opts);
    assert(prior.isCurrent());assert.equal(prior.action,"recall");
    assert(prior.packet.text);
    const delivery=Promise.resolve().then(()=>prior.isCurrent()?prior.packet.text:"");
    const before=count();
    const fresh=chat.receive(text,opts);
    assert.equal(fresh.action,["listen","listen","pause","clarify"][i],text);
    assert(fresh.isCurrent());assert(!fresh.packet);
    assert.equal(await delivery,"");
    assert.equal(count(),before);
    // The read-only preflight never changed the record or the original grant.
    assert(read.isCurrent(prior.packet));assert.equal(send.status().revision,revision);
    const raw=read.trace(text,opts.trace);
    assert.equal(read.context(raw),"");assert.equal(read.packet(raw).text,"");
    const reviewed=await read.review(raw,()=>[0]);
    assert.equal(read.packet(reviewed).text,"");
    if(i!==2)assert.equal(raw.reason,"new-input");
  }
});
test("a paused turn never reads, and later turns in another conversation remain independent",()=>{
  const {chat,read,q,opts,count,sign}=setup();
  const separate=read.conversation(()=>true);
  const keep=separate.receive(q,opts);
  const before=count();
  assert.equal(chat.receive("something private",{private:true}).action,"pause");
  for(const text of ["你把两个人弄混了。","那不是同一个地方。","我指的是另外一家。","You mixed up Nina and Anya.","That's not who I meant."]){
    assert.equal(chat.receive(text,opts).action,"clarify",text);
  }
  for(const text of ["我现在有点担心。","我松了一口气。","这次我更愿意自己试试。","I felt sad.","I finally chose a different plan."]){
    assert.equal(chat.receive(text,opts).action,"listen",text);
  }
  assert.equal(count(),before);assert(keep.isCurrent());
  const turn=chat.receive(q,opts);
  assert(turn.isCurrent());
  sign(false);assert(!turn.isCurrent());sign(true);
  assert(!turn.isCurrent());
  assert.equal(chat.receive(q,opts).action,"unavailable");
  assert(keep.isCurrent());separate.close();assert(!keep.isCurrent());
});
test("no auto-retry on budget exhaustion, denied grant, a new source or a closed conversation",()=>{
  const {chat,q,send,opts}=setup();
  assert.equal(chat.receive(q,{trace:{maxReads:1}}).action,"refine");
  assert.equal(chat.receive(q,{trace:{topic:"nothing"}}).action,"empty");
  const seen=chat.receive(q,opts);
  send.remember({sessionId:"now",turnId:"new",text:"我把工作台给他了。",factKey:"repair"});
  assert(!seen.isCurrent());
  const again=chat.receive(q,opts);
  assert(again.isCurrent());
  send.revoke();assert(!again.isCurrent());
  assert.equal(chat.receive(q,opts).action,"empty");
  chat.close();assert.equal(chat.receive(q,opts).action,"unavailable");
});
test("a re-entrant new message can invalidate a turn while the tokenizer is running",()=>{
  const {chat,q,opts}=setup();
  const old=chat.receive(q,{...opts,packet:{maxTokens:200,countTokens(){chat.receive("今天不想聊了");return 50;}}});
  assert.equal(old.action,"unavailable");assert(!old.packet);assert(!old.isCurrent());
});
test("direct requests to retrieve are still searchable",()=>{
  const {chat,opts}=setup();
  for(const q of ["我想知道修表铺的事","我忘了工作台搬到哪里了","我上次说过什么？","I forgot where the workbench went.","Do I still have the keys?"])
    assert.equal(chat.receive(q,opts).action,"recall",q);
});
