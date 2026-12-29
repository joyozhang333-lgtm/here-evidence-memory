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

for(const lang of ["zh","en"])test("a short outcome retires the old answer before memory access "+lang,()=>{
  const {chat,q,opts,count}=setup(lang);
  const reports=lang==="zh"?[
    "后来我又去了。那张书桌是我和女儿一起做的。","我后来又去上课了。","其实我最后没去。",
    "我最后还是去了。","我去过了。","那天我在门口站了一会儿，还是没进去。","我最后没能去成。",
    "那天我们又回去了。","今天我去上课了。","没去。","我还是去了，不过只待了十分钟。","我今天退掉了那门课。",
    "我换了工作。","我又搬回家了。","后来我把钥匙交了。","我已经做完了。"
  ]:[
    "I went back. My daughter and I built that desk together.","I didn't go in the end.",
    "I finally went.","In the end, I didn't make it.","We went back that day.",
    "I did go after all.","I missed the class.","I never went.","I went once.",
    "I went to the door, but never went in.","I ended up going.","I changed jobs.",
    "I moved back home.","I handed over the keys.","We finished it.","I cancelled the class."
  ];
  for(const report of reports){
    const earlier=chat.receive(q,opts);
    assert(earlier.packet?.text);
    const before=count();
    const next=chat.receive(report,opts);
    assert.equal(next.action,"listen",report);
    assert(!next.packet&&next.isCurrent()&&!earlier.isCurrent());
    assert.equal(count(),before,report);
  }
});
for(const lang of ["zh","en"])test("questions about an outcome still request evidence "+lang,()=>{
  const {chat,opts,count}=setup(lang);
  const questions=lang==="zh"?[
    "我后来又去了吗？","我报名的木工课，我去上了吗？","我最后有没有去","我到底去没去",
    "我后来去了几次","我最后把钥匙交给谁了","我换了工作之后，哪次聊过修表铺？","还记得我后来有没有去吗？",
    "我去了没有","我后来又去了哪里","我没去过吗？","我后来回家了没","记得我当时的决定吗？"
  ]:[
    "Did I go back?","When did I go?","Did I go to the woodworking class I signed up for?",
    "I didn't go, did I?","Did I decide to go or actually go?","How did I feel after I went back?",
    "I went back, right?","Can you remind me when I went back?","Where did I go","I went back how many times",
    "Do you remember if I cancelled the class?"
  ];
  for(const question of questions){
    const before=count();
    const next=chat.receive(question,opts);
    assert.notEqual(next.action,"listen",question);
    assert(count()>before,question);
  }
});

for(const lang of ["zh","en"])test("a correction or an outcome at the end of the turn supersedes an earlier lead "+lang,()=>{
  const {chat,opts,count,q}=setup(lang);
  const corrections=lang==="zh"?[
    "不是的，那天我其实去了。","不对，我没进去。","不完全是。后来我又去了。","当时我说想去，后来我去了。",
    "我本来没准备去，结果还是去了。","你记得那扇门吗？其实那天我没进去。","起先是想学的。最后没去成。"
  ]:[
    "No, I did go that day.","Not quite. I actually went back.","No. We didn't go.",
    "At first I wasn't sure, but I went.","The plan was to go. In the end we stayed home.",
    "Do you remember the door? That day I never went in.","That’s not right, I missed the class."
  ];
  for(const report of corrections){
    const earlier=chat.receive(q,opts);
    assert(earlier.packet?.text);
    const before=count();
    const next=chat.receive(report,opts);
    assert.equal(next.action,"listen",report);
    assert(!next.packet&&next.isCurrent()&&!earlier.isCurrent());
    assert.equal(count(),before,report);
  }
  const questions=lang==="zh"?["不是的，那我那天到底去了没有","不对，那天我去的是哪一间？","当时想去，后来我去了吗？"]:
    ["No, did I go that day?","Not quite, which class did I miss?","I planned to go. Did I?"];
  for(const prompt of questions){
    const before=count();
    assert.notEqual(chat.receive(prompt,opts).action,"listen",prompt);
    assert(count()>before,prompt);
  }
});
for(const lang of ["zh","en"])test("explicit listening needs no language guess, and never overrides a private boundary "+lang,()=>{
  const {chat,opts,count,q}=setup(lang);
  const previous=chat.receive(q,opts);
  assert(previous.packet?.text);
  const before=count();
  const here=chat.receive(q,{...opts,listenOnly:true});
  assert.equal(here.action,"listen");
  assert(!previous.isCurrent()&&here.isCurrent()&&!here.packet);
  const paused=chat.receive(q,{...opts,private:true,listenOnly:true});
  assert.equal(paused.action,"pause");assert(!here.isCurrent());
  const implicitPrivate=chat.receive(lang==="zh"?"不要聊这件事":"Let's not discuss this",{listenOnly:true});
  assert.equal(implicitPrivate.action,"pause");
  assert.equal(count(),before);
});

for(const lang of ["zh","en"])test("a question about current preferences differs from announcing today's preference "+lang,()=>{
  const {chat,opts,count}=setup(lang);
  const lookups=lang==="zh"?[
    "我现在喜欢什么？","我现在在哪里住？","我最近想做什么？","你记得我现在喜欢什么吗？",
    "我现在不吃什么？","你还记得我现在在做什么吗？","我最近喜欢什么","我现在最想去哪里？"
  ]:[
    "Do you remember what I now prefer?","What do I now like?","Did I tell you I changed my mind?",
    "Can you recall where I now live?","Which tea do I now prefer?"
  ];
  for(const query of lookups){
    const before=count();
    assert.notEqual(chat.receive(query,opts).action,"listen",query);
    assert(count()>before,query);
  }
  const news=lang==="zh"?[
    "我现在喜欢喝茶。","我最近喜欢什么都自己做。","我现在不吃海鲜了，记得吗？",
    "你记得我现在喜欢什么吗？我改喝茶了。","刚才说错了。我现在喜欢什么都自己选。",
    "我最近想去上海。上次说了什么？"
  ]:[
    "I now prefer tea.","I changed my mind. Do you remember where we went?",
    "Do you remember what I now prefer? I actually like tea.",
    "I now live in Madrid, remember?"
  ];
  for(const report of news){
    const before=count();
    const next=chat.receive(report,opts);
    assert.equal(next.action,"listen",report);
    assert.equal(count(),before,report);
  }
});
