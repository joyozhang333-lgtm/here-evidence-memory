import { test } from "node:test";
import assert from "node:assert/strict";
import {createAgentMemory} from "here-evidence-memory/agent";
function seed(){
  const p=createAgentMemory().forProduct({tenantId:"sample",userId:"user",product:"companion"});
  p.grant();
  const add=(id,text)=>p.remember({sessionId:id,turnId:"turn",text});
  add("1","周六和女儿一起修好了第一只闹钟。");
  add("2","I went to the workshop with Anna last week.");
  return {p,add};
}
test("a related conversation about the wrong person does not support the requested detail",()=>{
  const {p}=seed();
  for(const q of ["爸爸的闹钟","《星空》里的闹钟","Did I visit the workshop with Ann?","Did I visit the workshop with my father?"]){
    const candidate=p.findSessions(q);
    assert(candidate.evidence.length);
    assert.equal(p.screen(candidate).action,"review");
    const result=p.screen(candidate,{inferDetails:true});
    assert.equal(result.reason,"detail-missing");
    assert.equal(result.action,"withhold");assert.equal(result.evidence.length,0);
  }
  const result=p.screen(p.findSessions("Who went to the workshop with Anna?"),{inferDetails:true});
  assert.equal(result.action,"review");
  assert(result.evidence.length);
});
test("mandatory alternatives are checked across the permitted results, stale approvals never return",async()=>{
  const {p,add}=seed();
  const r=p.findSessions("闹钟 workshop");
  const options={required:[["女儿","daughter"],["Bob","Robert"]]};
  assert.equal(p.screen(r,options).missing,1);
  add("3","Robert came to the workshop too.");
  assert.equal(p.screen(r).reason,"stale");
  const checked=p.screen(p.findSessions("闹钟 workshop"),options);
  assert.equal(checked.action,"review");
  assert.throws(()=>p.screen(checked,{required:[[]]}));
  const review=await p.review(checked,()=>[]);
  assert.deepEqual(review.evidence,[]);
  p.revoke();
  assert(!p.isCurrent(checked));assert.equal(p.screen(checked).evidence.length,0);
});

test("sameTurn does not combine details from two different experiences",async()=>{
  const {p,add}=seed();
  const required=[["Anna"],["闹钟","alarm clock"]];
  const inspect=()=>p.findSessions("Anna 闹钟");
  assert.equal(p.screen(inspect(),{required}).action,"review");
  const separate=p.screen(inspect(),{required,sameTurn:true});
  assert.equal(separate.reason,"separate-turns");assert.equal(separate.evidence.length,0);
  let called=false;
  await p.review(separate,()=>{called=true;return [0];});
  assert(!called);
  add("3","Anna told me about her alarm clock.");
  const together=p.screen(inspect(),{required,sameTurn:true});
  assert.deepEqual(together.evidence.map(r=>r.sessionId),["3"]);
  assert(together.evidence.every(Object.isFrozen));
  assert.equal(p.packet(await p.review(together,()=>[0])).evidence.length,1);
  assert.throws(()=>p.screen(inspect(),{sameTurn:"true"}),/boolean/);
});
