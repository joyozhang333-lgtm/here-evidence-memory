import test from "node:test";
import assert from "node:assert/strict";
import {createAgentMemory, timeFocus} from "here-evidence-memory/agent";
import {candidateAtTime} from "../examples/citations/when.mjs";

function fixture(){
  const m=createAgentMemory({clock:()=>86400000});
  const reader=m.forProduct({tenantId:"test",userId:"user",product:"fiction"});
  reader.grant();
  const add=(text,at,turnId=String(at))=>reader.remember({sessionId:"s",turnId,text,at,factKey:"studio"});
  add("上一次开门营业时我很紧张。",10);
  add("我决定把工作室搬到楼下。",20);
  add("我决定把工作室搬到花园旁边。",30);
  function inspect(question,options={}){
    const t=reader.trace(question,{topic:"studio",...options});
    return reader.review(t,({candidates})=>candidateAtTime(question,t,candidates));
  }
  return {reader,add,inspect};
}
test("an English question about a feeling does not claim a live feeling",()=>{
  const {reader}=fixture();
  for(const q of ["How did I feel when the studio opened?","What did I just ask about the studio?",
     "What do I now want you to call the studio?","How DID I FEEL back then?"]){
    const turn=reader.conversation(()=>true).receive(q,{trace:{topic:"studio"}});
    assert.equal(turn.action,"recall",q);
    assert(turn.packet.text);
  }
  for(const q of ["I feel better now.","I just decided to stay.","I now want to change that.",
       "How did I feel? I feel quite different now.","How did I feel back then? I changed my mind.",
       "第一次开门我当时什么心情？今天其实很轻松。","当时是怎么想的？我已经决定搬家。"]){
    const turn=reader.conversation(()=>true).receive(q,{trace:{topic:"studio"}});
    assert.equal(turn.action,"listen",q);
    assert.equal(turn.packet,undefined);
  }
});
test("a reference to today cannot silently unlock past-only citation rules",async()=>{
  const {reader}=fixture();
  for(const q of ["我最初打算搬家，现在还这样想吗？","What was the original plan and what is it now?",
    "上次说想搬家，目前计划有变化吗？"]){
    assert.equal(timeFocus(q),"sequence");
    const t=reader.trace(q,{topic:"studio"});
    assert.notEqual(t.next,"history-only");
    assert.equal((await reader.review(t,()=>[0])).evidence.length,0);
  }
});
test("choose the relevant time using complete original turns. Ties, missing positions and mixed questions require review",async()=>{
  const {reader,inspect,add}=fixture();
  for(const q of ["起初的打算是什么？","最早的打算是什么？","Which was my initial choice?","What did I first tell you?"]){
    assert.equal(timeFocus(q),"first");
    const old=await inspect(q);
    assert.equal(old.evidence[0].at,10);
    const packet=reader.packet(old);
    assert.equal(packet.evidence[0].use,"historical");
    assert.equal(reader.cite(packet,[1]).reason,"resolved");
    assert.equal((await inspect(q,{limit:1})).evidence.length,0);
  }
  assert.equal((await inspect("上一次开门时我的感受是什么？")).evidence[0].at,10);
  assert.equal((await inspect("工作室最后选了哪里？")).evidence[0].at,30);
  assert.equal((await inspect("最开始和最近的想法有何不同？")).evidence.length,0);
  add("上一次开门时我和朋友一起。",15);
  assert.equal((await inspect("上一次开门我做了什么？")).evidence.length,0);
  add("另一个方向。",10,"same-moment");
  assert.equal((await inspect("最初想法是什么？")).evidence.length,0);
});
test("do not turn an unrelated word or question into a chronology",()=>{
  assert.equal(timeFocus("我敢上场吗？"),"unspecified");
  assert.equal(timeFocus("I am playing first violin."),"unspecified");
  assert.equal(timeFocus("How did my choice change?"),"sequence");
  assert.equal(timeFocus("请问最终选了什么？"),"latest");
});
