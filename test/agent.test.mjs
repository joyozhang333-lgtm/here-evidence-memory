import test from "node:test";
import assert from "node:assert/strict";
import {createAgentMemory, createMemoryStore} from "../dist/agent.js";

const identity = {tenantId:"project:one",userId:"member",product:"planner"};
const turn = {sessionId:"session",turnId:"one",text:"I hid the garnet inside a compass."};
const row = {...turn,at:5,product:"planner"};
function pair(options) {
  const memory = createAgentMemory({clock:()=>5,...options});
  const planner = memory.forProduct(identity);
  const tutor = memory.forProduct({...identity,product:"tutor"});
  return {memory,planner,tutor};
}
test("consent at both ends, opt-in starts with new writes, provenance survives a new client",()=>{
  const store=createMemoryStore();
  const {planner,tutor}=pair({store});
  assert.equal(planner.remember(turn),"disabled");
  assert.equal(tutor.recall("garnet").state,"disabled");
  planner.grant(0);
  assert.deepEqual(planner.recall("garnet").evidence,[]);
  assert.equal(planner.remember(turn),"ok");
  assert.deepEqual(tutor.recall("garnet").evidence,[]);
  tutor.grant(1);
  const again=pair({store}).tutor;
  const result=again.recall("garnet");
  assert.deepEqual(result.evidence,[row]);
  assert(again.isCurrent(result));
  assert(!tutor.isCurrent(result));
  assert(!again.isCurrent({...result}));
  assert.throws(()=>{result.evidence[0].text="forged";});
  assert.deepEqual(again.recall("garnet",{products:["tutor"]}).evidence,[]);
});
test("tenants, users, personal spaces and ambiguous separators stay separate",()=>{
  const {memory,planner}=pair();
  planner.grant();
  planner.remember(turn);
  for (const change of [{tenantId:"other"},{userId:"other"},{space:"personal"},{tenantId:"project",userId:"one:member"}]) {
    const other=memory.forProduct({...identity,...change});
    other.grant();
    assert.deepEqual(other.recall("compass").evidence,[]);
  }
  assert.equal(planner.recall("compass").evidence.length,1);
  for (const value of ["",null,undefined," a","a\n",1,{}]) assert.throws(()=>memory.forProduct({...identity,userId:value}));
});
test("no generated, explicitly private, future, sensitive or host-rejected evidence",()=>{
  const {planner}=pair({allow:r=>!r.text.includes("private project")});
  planner.grant();
  for (const patch of [{role:"assistant"},{private:true},{at:6},{text:"私密内容不要记下来"},
    {text:"Do not save my notes"},{text:"Please don’t share this."},{text:"Do not ever remember this"},
    {text:"不要把这些话同步出去"},{text:"private project"},{text:"someone@example.invalid"},{text:"密码 123456"},
    {text:""},{text:"账号 １２３４５６７８９"},{text:"Bearer mocked-example"}])
    assert.equal(planner.remember({...turn,...patch}),"skipped");
  assert.equal(planner.recall("garnet").scanned,0);
  planner.remember(turn);
  assert.equal(planner.recall("不要使用记忆，问问 compass").state,"private");
  assert.equal(planner.recall("Don't use my memory of the compass").state,"private");
});
test("same source retry is idempotent, conflict cannot rewrite history",()=>{
  const {planner}=pair();
  planner.grant();
  assert.equal(planner.remember(turn),"ok");
  assert.equal(planner.remember({...turn,at:3}),"duplicate");
  assert.equal(planner.remember({...turn,text:"other"}),"conflict");
  assert.equal(planner.remember({...turn,factKey:"changed"}),"conflict");
  assert.equal(planner.remember({...turn,sessionId:"session2"}),"ok");
  assert.equal(planner.recall("garnet").scanned,2);
});
test("forget, clear, revoke, re-enable and owner purge invalidate in-flight generations",()=>{
  const {memory,planner,tutor}=pair();
  planner.grant(); tutor.grant();
  planner.remember(turn); tutor.remember({...turn,text:"I like amber."});
  const old=tutor.recall("compass");
  planner.forget("session","one",old.revision);
  assert(!tutor.isCurrent(old));
  assert.equal(planner.remember(turn,old.revision),"stale");
  assert.throws(()=>planner.clear(old.revision),/STALE/);
  assert.equal(tutor.recall("compass").scanned,1);
  planner.remember(turn);
  planner.clear();
  assert(planner.status().enabled);
  assert.equal(tutor.recall("amber").evidence.length,1);
  planner.remember(turn);
  const pending=planner.status().revision;
  planner.revoke();
  assert(!planner.status().enabled);
  assert.throws(()=>planner.grant(pending),/STALE/);
  planner.grant();
  assert.equal(planner.remember(turn,pending),"stale");
  assert.deepEqual(tutor.recall("compass").evidence,[]);
  const before=tutor.status().revision;
  memory.purge(identity,before);
  assert(!tutor.status().enabled);
  assert(!planner.status().enabled);
  assert.throws(()=>memory.purge(identity,before));
  tutor.grant();
  assert.deepEqual(tutor.recall("amber").evidence,[]);
});
test("concurrent policy change in either callback blocks the result",()=>{
  const denied=pair({allow:()=>{denied.planner.revoke();return true;}});
  denied.planner.grant();
  assert.equal(denied.planner.remember(turn),"stale");
  const {planner,tutor}=pair();
  planner.grant();tutor.grant();planner.remember(turn);
  const result=tutor.recall("compass",{semanticScore:()=>{planner.clear();return 1;}});
  assert.equal(result.state,"stale");
  assert.deepEqual(result.evidence,[]);
});
test("query budget skips whole statements, and optional historical view respects current consent",()=>{
  const {planner}=pair();planner.grant();
  planner.remember({...turn,text:"I live in Oslo.",at:2,factKey:"home"});
  planner.remember({...turn,text:"I live in Florence.",at:4,factKey:"home",turnId:"two"});
  const response=planner.recall("where do I live?",{maxChars:4});
  assert.deepEqual(response.evidence,[]);
  assert.equal(response.omittedForBudget,1);
  assert.deepEqual(planner.recall("Oslo").evidence,[]);
  assert.equal(planner.recall("Oslo",{asOf:2}).evidence[0].turnId,"one");
  planner.revoke();
  assert.deepEqual(planner.recall("Oslo",{asOf:2,history:true}).evidence,[]);
  assert.throws(()=>planner.grant(-1));
});
test("natural requests for local-only handling suppress both writes and retrieval",()=>{
  const {planner,tutor}=pair();planner.grant();tutor.grant();
  for (const text of ["这件事不要告诉其他产品","只限这个应用","别让其他应用知道","请只留在这个应用","私下说","Please keep this between us","Do not tell the other apps","Only for this session","I want this to stay private","off the record"]) {
    assert.equal(planner.remember({...turn,text:text+" garnet"}),"skipped",text);
    assert.equal(tutor.recall(text+" garnet").state,"private");
  }
});
test("product filtering is exact and fails closed on a string",()=>{
  const {planner,tutor}=pair();planner.grant();tutor.grant();planner.remember(turn);
  assert.throws(()=>tutor.recall("compass",{products:"planner-pro"}),TypeError);
  assert.deepEqual(tutor.recall("compass",{products:["planner-pro"]}).evidence,[]);
  assert.equal(tutor.recall("compass",{products:["planner"]}).scanned,1);
});
test("late corrections and subsequent grants invalidate earlier output and queued writes",()=>{
  const {planner,tutor}=pair();
  const early=planner.beginTurn();
  planner.grant();tutor.grant();
  assert.equal(early.commit(turn),"disabled");
  const pending=planner.beginTurn();
  planner.remember({...turn,text:"I live in Oslo.",at:1,factKey:"home"});
  const receipt=tutor.recall("Oslo");
  assert(tutor.isCurrent(receipt));
  tutor.remember({...turn,text:"I live in Kyoto.",at:4,factKey:"home"});
  assert(!tutor.isCurrent(receipt));
  assert.deepEqual(tutor.recall("Oslo").evidence,[]);
  planner.revoke(); planner.grant();
  assert.equal(pending.commit(turn),"stale");
});
test("re-evaluate local policy on read and stop an in-progress scorer after revocation",()=>{
  const store=createMemoryStore();
  const {planner,tutor}=pair({store});planner.grant();tutor.grant();
  for (const n of [1,2,3]) planner.remember({...turn,turnId:String(n),text:turn.text+n});
  assert.deepEqual(pair({store,allow:()=>false}).tutor.recall("garnet").evidence,[]);
  let runs=0;
  const result=tutor.recall("garnet",{semanticScore:()=>{runs++;planner.revoke();return 1;}});
  assert.equal(result.state,"stale");
  assert.equal(runs,1);
});
