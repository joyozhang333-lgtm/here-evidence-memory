import assert from "node:assert/strict";
import {test} from "node:test";
import {createAgentMemory} from "../dist/agent.js";

function fixture(){
  const now=Date.UTC(2026,1,20);
  const memory=createAgentMemory({clock:()=>now});
  const shared={tenantId:"fixture",userId:"visitor",space:"music"};
  const writer=memory.forProduct({...shared,product:"tutor"});
  const reader=memory.forProduct({...shared,product:"journal"});
  writer.grant();
  reader.grant();
  for(const [key,text] of [["lesson","我决定下周去上小提琴课。"],["format","I prefer a short lesson."]]){
    assert.equal(writer.remember({sessionId:"feb",turnId:key,factKey:key,at:now-1000,text}),"ok");
  }
  return {reader,writer};
}

test("the subject and the kind of evidence are separate across both languages",()=>{
  const {reader}=fixture();
  const lesson={topic:"lesson"};
  const original=reader.trace("小提琴",lesson);
  assert.equal(original.next,"use-latest");
  assert.equal(reader.trace("小提琴",{...lesson,questionKind:"decision"}).next,"use-latest");
  for(const questionKind of ["preference","outcome","feeling","reflection","self-description","event","explanation"]){
    const r=reader.trace("小提琴",{...lesson,questionKind});
    assert.equal(r.next,"check-now");
    assert.equal(r.reason,"unconfirmed");
    assert.deepEqual(r.evidence,original.evidence);
    assert(reader.isCurrent(r));
    assert.match(reader.context(r,"zh"),/另外的依据/);
  }
  assert.equal(reader.trace("Did I take the violin lesson?",{...lesson,questionKind:"decision"}).next,"check-now");
  assert.equal(reader.trace("我参加音乐课了吗",{...lesson,questionKind:"decision"}).next,"check-now");
  assert.equal(reader.trace("I didn't attend.",lesson).reason,"new-input");
  assert.equal(reader.trace("课时多长",{topic:"format",questionKind:"outcome"}).next,"check-now");
  assert.throws(()=>reader.trace("lesson",{...lesson,questionKind:"unknown"}),RangeError);
  assert.throws(()=>reader.brief("short",{questionKind:false}),RangeError);
});

test("each thread in a brief needs its own supporting statement",()=>{
  const {reader,writer}=fixture();
  const topics=["lesson","format"];
  const r=reader.brief("课时",{topics,questionKind:"preference"});
  assert.deepEqual(r.threads.map(t=>t.next),["check-now","use-latest"]);
  const outcome=reader.brief("music",{topics,questionKind:"outcome"});
  assert(outcome.threads.every(t=>t.next==="check-now"));
  assert.match(reader.context(outcome),/outcome/);
  assert.equal(reader.trace("音乐",{questionKind:"outcome",topic:"missing"}).next,"abstain");
  writer.revoke();
  assert.equal(reader.context(outcome),"");
  assert.equal(reader.context(r),"");
  assert.equal(reader.trace("音乐",{topic:"lesson",questionKind:"decision"}).next,"abstain");
});

test("a surface match cannot turn an attributed or historical statement into current evidence",()=>{
  const {reader}=fixture();
  for(const query of ["为什么决定去上课","我后来上完课了吗", "Am I nervous about lessons?", "What do I like about the violin?", "我还是没去。","我已经决定不参加了。"]){
    const trace=reader.trace(query,{topic:"lesson"});
    assert.equal(trace.next,"check-now",query);
    assert.equal(trace.evidence[0].text,"我决定下周去上小提琴课。");
  }
  assert.equal(reader.trace("音乐",{topic:"lesson",questionKind:"decision",asOf:Date.UTC(2026,1,19)}).next,"abstain");
  assert.equal(reader.trace("我以前做过什么决定？",{topic:"lesson",questionKind:"decision"}).next,"history-only");
});

test("a newer, uncertain turn stays open even if an older report was explicit",()=>{
  const {reader,writer}=fixture();
  const opts={topic:"lesson",questionKind:"decision"};
  const first=reader.trace("学习安排",opts);
  assert.equal(first.next,"use-latest");
  writer.remember({factKey:"lesson",turnId:"next",text:"我决定再等等。",sessionId:"march",at:Date.UTC(2026,1,20)-1});
  assert(!reader.isCurrent(first));
  const newer=reader.trace("学习安排",opts);
  assert.equal(newer.evidence.at(-1).text,"我决定再等等。");
  assert.equal(newer.next,"check-now");
});


test("additional time, open questions, quoted text and changes of plan",()=>{
  const cases=[
    ["我决定辞职，已经在考虑要不要撤回。","工作"],
    ["我喜欢游泳，那都是上个学期的事了。","运动"],
    ["我决定去上摄影课是我姐替我决定的。","摄影"],
    ["我喜欢听戏这句话是他替我写的。","戏"],
    ["我决定去爬山，到了山脚就放弃了。","登山"],
    ["我以前想学油画，现在决定学木刻。","美术"],
    ["我决定换城市。","搬完家了没"],
    ["我决定换城市。","去了哪座城市"],
    ["我决定搬去苏州。","我后来定居在哪里"],
    ["我决定学西语。","我有没有考过西语证书"],
    ["我决定学西语。","我决定学西语后，现在考到哪一级了"],
    ["我决定学西语。","我的性格跟当时相比怎么样"],
    ["我决定学西语。","我已经不学了，想换成日语"],
    ["我喜欢瑜伽。","我还练瑜伽么"],
    ["I decided to buy a camera.","What camera do I own?"],
    ["I decided to buy a camera.","Which camera did I decide on and when did it arrive?"],
    ["I decided to buy a camera.","my purchase history"],
    ["I like oatmeal on Sundays.","On what day do I usually eat oatmeal?"],
    ["I decided to cancel, a quote from a novel.","Weekend plans"],
    ["I decided to study here in 2011.","College"],
    ["I like it, at least that's what my friend assumes.","This"]
  ];
  for(const [text,query] of cases){
    const {reader}=fixture();
    assert.equal(reader.remember({factKey:"other",sessionId:"example",turnId:"one",text}),"ok");
    const result=reader.trace(query,{topic:"other"});
    assert.notEqual(result.next,"use-latest",text+" / "+query);
    assert.equal(result.evidence[0].text,text);
  }
});
