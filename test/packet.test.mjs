import {test} from "node:test";
import assert from "node:assert/strict";
import {createAgentMemory} from "here-evidence-memory/agent";
const date=Date.UTC(2026,6,12),day=86400000;
function setup(){
  let now=date;
  const mem=createAgentMemory({clock:()=>now});
  const handle=product=>mem.forProduct({tenantId:"shop",userId:"member",product});
  const writer=handle("private-product-identifier"),reader=handle("recipient");
  writer.grant();reader.grant();
  const say=(n,text,factKey="work")=>writer.remember({sessionId:"session-never-in-prompt",
      turnId:"turn-never-in-prompt-"+n,text,factKey,at:date-(100-n)*day});
  const trace=(q="工作",opt={})=>reader.trace(q,{topic:"work",...opt});
  return {reader,writer,say,trace,advance:()=>{now+=40*day;}};
}
test("short packet keeps reference IDs out of model text but verifiable behind each local number",()=>{
  const {reader,say,trace}=setup();
  say(5,"我很担心换工作。");say(7,"换工作的事我还没想好。");say(97,"我决定留在原来的团队。");
  const receipt=trace("我做了什么决定？");
  const options={language:"zh",maxQuotes:2};
  const packet=reader.packet(receipt,options);
  assert.equal(packet.reason,"ready");
  assert(reader.isCurrent(packet));
  assert.equal(packet.bytes,Buffer.byteLength(packet.text));
  assert.equal("tokens" in packet,false);
  assert(packet.text.includes("留在原来的团队"));
  assert(packet.text.includes("担心换工作"));
  assert(!packet.text.includes("session-never"));
  assert(!packet.text.includes("private-product"));
  assert.deepEqual(packet.evidence.map(c=>[c.ref,c.use,c.turnId]),[[1,"report","turn-never-in-prompt-97"],[2,"historical","turn-never-in-prompt-5"]]);
  for(const line of packet.text.split("\n").slice(1)){
    const [ref,day,,text]=JSON.parse(line), row=packet.evidence[ref-1];
    assert.equal(text,row.text);assert.equal(day,new Date(row.at).toISOString().slice(0,10));
  }
  assert(Object.isFrozen(packet.evidence[0]));
});
test("model-specific budget measures the entire rendered context, never cuts an update or falls back to an old fact",()=>{
  const {reader,say,trace}=setup();
  say(1,"我喜欢画画。");say(99,"我更喜欢和大家一起在工作室里讨论最近的构图。");
  const state=trace();
  // A deterministic stand-in. The independent benchmark uses an actual tokenizer.
  const countTokens=s=>Math.ceil(Buffer.byteLength(s)/3);
  const one=reader.packet(state,{maxQuotes:1,countTokens});
  const kept=reader.packet(state,{maxTokens:one.tokens,countTokens});
  assert.equal(kept.text,one.text);
  assert.equal(kept.tokens,countTokens(kept.text));
  for(const options of [{maxBytes:one.bytes-1},{maxTokens:one.tokens-1,countTokens}]){
    const packet=reader.packet(state,options);
    assert.equal(packet.reason,"budget");assert.equal(packet.text,"");assert.deepEqual(packet.evidence,[]);
  }
  assert.throws(()=>reader.packet(state,{maxTokens:80}),/tokenizer/);
  assert.throws(()=>reader.packet(state,{maxTokens:80,countTokens:()=>NaN}),/token count/);
  assert.throws(()=>reader.packet(state,{countTokens:()=>{throw Error("private")} }),/^Error: LOCAL_TOKENIZER_FAILED/);
});
test("the full turn includes a retraction even when a search selects an earlier sentence",()=>{
  const {reader,say,trace}=setup();
  const full="我决定去巴黎。后来又取消了。🚃 <x>\u2028";
  say(93,full);
  const result=trace("巴黎");
  assert.notEqual(result.evidence[0].text,full);
  const packet=reader.packet(result,{language:"zh"});
  assert.equal(packet.evidence[0].text,full);
  assert(!packet.text.includes("<x>"));assert(!packet.text.includes("\u2028"));
  assert.equal(JSON.parse(packet.text.split("\n")[1])[3],full);
  assert.equal(packet.bytes,Buffer.byteLength(packet.text));
  assert.equal(packet.evidence[0].use,"verify");
});
test("new input, erasure, omitted latest and unrelated lookup cannot masquerade as a recommendation",()=>{
  const {reader,say,writer,trace}=setup();
  say(1,"我喜欢听音乐。");say(99,"我喜欢画画。");
  assert.equal(reader.packet(trace("我现在不想画画了。")).reason,"new-input");
  assert.equal(reader.packet(reader.trace("孤立的卫星")).text,"");
  writer.forget("session-never-in-prompt","turn-never-in-prompt-99");
  assert.equal(reader.packet(trace()).text,"");
});
test("an expiring, stale, fabricated or revoked read releases no context",()=>{
  const {reader,say,writer,trace,advance}=setup();
  say(99,"我决定留在原来的团队。");
  const result=trace("我决定了什么？");
  const packet=reader.packet(result);
  assert(reader.isCurrent(packet));assert.equal(reader.packet({...result}).text,"");
  advance();assert(!reader.isCurrent(packet));assert.equal(reader.packet(result).text,"");
  const latest=trace();
  const stale=reader.packet(latest,{maxTokens:100,countTokens:()=>{writer.revoke();return 1;}});
  assert.equal(stale.reason,"stale");assert.equal(stale.text,"");
  assert(!reader.isCurrent(stale));
});
test("multiple histories contribute one latest turn each first, with review as a separate route",async()=>{
  const {reader,say}=setup();
  say(10,"I liked the art club.");say(30,"I left the art club.");say(40,"I enjoyed hiking.","hobby");
  const b=reader.brief("activities",{topics:["work","hobby"]});
  const p=reader.packet(b,{maxQuotes:2});
  assert.deepEqual(p.evidence.map(c=>c.text),["I left the art club.","I enjoyed hiking."]);
  const leads=reader.findSessions("art club");
  assert.equal(reader.packet(leads).text,"");
  const review=await reader.review(leads,()=>[0]);
  const fromReview=reader.packet(review);
  assert.equal(fromReview.evidence[0].text,leads.evidence[0].text);
  assert.equal(fromReview.evidence[0].use,"verify");
});

test("declining a topic stops the current read, without rewriting the person's preferences",()=>{
  const {reader,say}=setup();
  say(99,"我和爸爸在修表铺里一起修闹钟。");
  for(const text of ["今天不想聊爸爸。","可以不再问我了吗？","先别提起爸爸。","换个话题，好吗？",
    "I’d rather not talk about Dad today.","Please don't bring it up.","Can we not discuss the workshop?"]){
    for(const fn of ["recall","findSessions","trace","brief","trail"]){
      const r=reader[fn](text,{topic:"work"});
      assert.equal(r.state,"private",fn+" "+text);
      assert.equal(r.scanned,0);
    }
    assert.equal(reader.remember({sessionId:"s",turnId:"p",text}),"skipped");
  }
  assert.equal(reader.findSessions("我和爸爸做了什么？").evidence.length,1);
});
test("review cannot silently undo a current correction or join unrelated leads",async()=>{
  const {reader,say,trace}=setup();
  say(99,"我喜欢画画。");
  const changed=trace("我现在不想画画了。");
  const screened=reader.screen(changed);
  assert.equal(reader.packet(await reader.review(screened,()=>[0])).reason,"new-input");
  for(const [turnId,text] of [["a","去接小林的钥匙。"],["b","把新家的钥匙还给房东。"]])
    reader.remember({sessionId:turnId,turnId,text});
  const either=reader.trace("钥匙");
  assert.equal(either.evidence.length,2);
  assert.equal(reader.packet(either).text,"");
  const reviewed=await reader.review(either,()=>[1]);
  assert.equal(reader.packet(reviewed).evidence[0].use,"verify");
});

test("an opt-in complete packet keeps the referent and the change together through citation",async()=>{
  const {reader,say,trace,writer}=setup();
  const plan="我想让你每天睡前提醒我写三件好事。";
  const pause="最近下夜班太晚，先把这个习惯停一阵。";
  say(1,plan);say(98,pause);
  const request=trace("我以前那个睡前习惯，后来怎么了？");
  const config={format:"history",language:"zh"};
  const partial=reader.packet(request,{...config,maxQuotes:1});
  assert.equal(partial.evidence[0].text,pause);
  const expected=reader.packet(request,config);
  assert.equal(expected.evidence.length,2);
  const calls=[];
  // An injectable monotone counter tests the exact budget boundary.
  // The separate paired-context run uses a real model vocabulary.
  const complete={...config,requireAll:true,countTokens:s=>{calls.push(s);return s.length;}};
  const full=reader.packet(request,{...complete,maxTokens:expected.text.length});
  assert.deepEqual(calls,[expected.text]);
  assert.equal(full.tokens,full.text.length);
  assert.equal(full.text,expected.text);
  assert.deepEqual(full.evidence.map(r=>r.text),[pause,plan]);
  for(const refs of [[1],[2]])assert.equal(reader.cite(full,refs).reason,"incomplete");
  assert.equal(reader.cite(full,[2,1]).reason,"resolved");
  assert.equal(reader.cite(expected,[1]).reason,"resolved");
  assert.equal((await reader.review(full,()=>[0])).reason,"insufficient");
  calls.length=0;
  for(const opt of [{maxQuotes:1},{maxBytes:partial.bytes},{maxBytes:full.bytes-1}]){
    const nothing=reader.packet(request,{...complete,...opt});
    assert.equal(nothing.reason,"budget");assert.equal(nothing.bytes,0);
    assert(!nothing.evidence.length&&!nothing.text);
  }
  assert.equal(calls.length,0);
  const short=reader.packet(request,{...complete,maxTokens:full.tokens-1});
  assert.equal(short.reason,"budget");assert.equal(short.text,"");
  assert.deepEqual(calls,[expected.text]);
  assert.throws(()=>reader.packet(request,{requireAll:1}),/complete/);
  const narrowed=trace("我以前那个习惯怎么了？",{limit:1});
  assert.equal(narrowed.omittedForBudget,1);
  assert.equal(reader.packet(narrowed,complete).reason,"budget");
  const inherited=Object.create({...complete,maxTokens:full.tokens-1});
  assert.equal(reader.packet(request,inherited).reason,"budget");
  let reads=0;
  const fixed=reader.packet(request,{...config,get requireAll(){return ++reads===1;}});
  assert.equal(reads,1);
  assert.equal(reader.cite(fixed,[1]).reason,"incomplete");
  const gone=reader.packet(request,{...complete,countTokens(){writer.revoke();return 10;}});
  assert.equal(gone.reason,"stale");assert(!reader.isCurrent(full));
  assert.equal(reader.cite(full,[1,2]).reason,"stale");
});

test("requiring every source protects the middle even if the endpoints say exactly the same thing",()=>{
  const {reader,say,trace}=setup();
  const first="我想在周三晚上练琴。";
  say(1,first);say(6,"从下周起，我换到夜班，先停三个月。");say(99,first);
  const full=trace("之前我练琴的安排有哪些变化？");
  const narrow=reader.packet(full,{format:"history",language:"zh",maxQuotes:2});
  assert.equal(narrow.evidence.length,2);
  assert.deepEqual(narrow.evidence.map(x=>x.text),[first,first]);
  const guarded=reader.packet(full,{format:"history",language:"zh",maxQuotes:2,requireAll:true});
  assert.equal(guarded.reason,"budget");assert.equal(guarded.text,"");
  const ready=reader.packet(full,{format:"history",language:"zh",maxQuotes:3,requireAll:true});
  assert.match(ready.text,/夜班/);
  assert.equal(reader.cite(ready,[1,2]).reason,"incomplete");
  assert.equal(reader.cite(ready,[1,2,3]).reason,"resolved");
});

test("a complete history that cannot fit asks for refinement, not an invented answer or a silent fallback",()=>{
  const {reader,say}=setup();
  say(1,"我希望每天写三件好事。");say(98,"最近下夜班太晚，先把这个习惯停一阵。");
  const chat=reader.conversation(()=>true);
  const q="我以前那个睡前习惯，后来怎么了？";
  const options={trace:{topic:"work"},packet:{language:"zh",format:"history",requireAll:true}};
  const current=chat.receive(q,options);
  assert.equal(current.packet.evidence.length,2);
  for(const opt of [{packet:{...options.packet,maxQuotes:1}},{trace:{topic:"work",limit:1}},
    {trace:{topic:"work",maxChars:1}},{packet:{...options.packet,maxTokens:32,countTokens:()=>50}}]){
    const cap=chat.receive(q,{...options,...opt});
    assert.equal(cap.action,"refine");assert.equal(cap.packet,undefined);
  }
  assert(!current.isCurrent());
  let reads=0;
  const gate=Object.create({maxQuotes:1,get requireAll(){return ++reads===1;}});
  assert.equal(chat.receive(q,{...options,packet:gate}).action,"refine");
  assert.equal(reads,1);
  assert.equal(chat.receive("今天先不聊了。",options).action,"pause");
});
