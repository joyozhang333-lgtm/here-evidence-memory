import {test} from "node:test";
import assert from "node:assert/strict";
import {createAgentMemory} from "here-evidence-memory/agent";

const old="我决定去巴黎。";
const revised="我决定去巴黎。后来取消了，昨天已办完退票。";
const q="巴黎之行，决定是什么？";
const all=({candidates})=>candidates.map(v=>v.index);
const topic="holiday";
function trip(){
  const now=Date.UTC(2026,8,17);
  const memory=createAgentMemory({clock:()=>now});
  const handle=product=>memory.forProduct({tenantId:"publisher",userId:"test-person",product});
  const a=handle("notes"), b=handle("scheduler"), app=handle("assistant");
  for(const h of [a,b,app])h.grant();
  function add(who,n,text,factKey=topic){
    assert.equal(who.remember({sessionId:"s"+n,turnId:"one",text,at:now-n*1000,factKey}),"ok");
  }
  add(a,2,old);add(b,1,revised);
  return {app,a,b,add};
}

test("a focused sentence is a pointer only. Review, long context, packet and display restore the same whole source",async()=>{
  const {app}=trip();
  const trace=app.trace(q,{topic});
  assert(!trace.evidence[1].text.includes("退票"));
  const line=JSON.parse(app.context(trace,"zh").split("\n").at(-1));
  assert.equal(line.quote,revised);
  assert.deepEqual([line.start,line.end],[0,revised.length]);
  const checked=await app.review(trace,input=>{
    assert.deepEqual(input.candidates.map(c=>c.text),[old,revised]);
    return all(input);
  });
  assert.equal(checked.evidence[1].text,revised);
  assert.equal("start" in checked.evidence[1],false);
  const p=app.packet(checked,{maxQuotes:1});
  assert.equal(p.evidence[0].text,revised);
  const resolved=app.cite(p,[1]);
  assert.equal(resolved.reason,"resolved");assert(app.isCurrent(resolved));
  assert.equal(resolved.evidence[0].text,revised);
  assert.equal(resolved.evidence[0].product,"scheduler");
  assert.equal(Object.isFrozen(resolved.evidence[0]),true);
});

test("review never silently expands the original character allowance for a multi-sentence turn",async()=>{
  const {app}=trip();
  const t=app.trace(q,{topic,maxChars:old.length});
  assert.equal(t.evidence.length,1);
  assert.equal(app.context(t),"");
  let calls=0;
  const r=await app.review(t,()=>{calls++;return [0];});
  assert.equal(calls,0);assert.equal(r.reason,"insufficient");
});

test("review, repeat review and a narrow packet cannot lose the change and leave only the previous decision",async()=>{
  const {app}=trip();
  for(const trace of [app.trace(q,{topic}),app.brief(q,{topics:[topic]}),app.findSessions(q)]){
    const screened=app.screen(trace);
    const both=await app.review(screened,all);
    assert.equal(both.evidence.length,2);
    for(const receipt of [trace,screened,both]){
      const index=receipt.evidence.findIndex(v=>v.product==="notes");
      assert.equal((await app.review(receipt,()=>[index])).reason,"insufficient");
    }
    const p=app.packet(both,{language:"zh",maxQuotes:1});
    assert.deepEqual(p.evidence.map(row=>row.text),[revised]);
    for(const opts of [{maxBytes:p.bytes-1},{maxTokens:p.bytes-1,countTokens:Buffer.byteLength}]){
      const clipped=app.packet(both,{language:"zh",...opts});
      assert.equal(clipped.reason,"budget");
      assert.equal(clipped.text,"");
    }
  }
});

test("a later explicit history request can still select the earlier statement as history",async()=>{
  const {app}=trip();
  const t=app.trace("当初我怎么打算的？",{topic});
  assert.equal(t.next,"history-only");
  const p=app.packet(await app.review(app.screen(t),()=>[0]));
  assert.equal(p.evidence[0].text,old);assert.equal(p.evidence[0].use,"historical");
  assert.equal(app.cite(p,[1]).reason,"resolved");
});

test("an erased update cannot promote an old version via screen, reviewer or long context",async()=>{
  const {app,b}=trip();
  const p=app.packet(app.trace(q,{topic}));
  const cited=app.cite(p,[1]);
  b.forget("s1","one");
  assert(!app.isCurrent(cited));assert.equal(app.cite(p,[1]).reason,"stale");
  for(const receipt of [app.trace(q,{topic}),app.brief(q,{topics:[topic]})]){
    assert.equal(app.context(receipt),"");
    assert.equal(app.packet(receipt).text,"");
    let called=false;
    const r=await app.review(app.screen(receipt),()=>{called=true;return [0];});
    assert.equal(called,false);assert.equal(r.reason,"insufficient");
    assert.equal(app.packet(r).text,"");
  }
  const history=app.trace("我最初怎么想的？",{topic});
  assert.equal(history.next,"history-only");
  assert.equal(app.packet(history).evidence[0].text,old);
});

test("two requirements stay in force through second screening, selection, compression and citation",async()=>{
  const {app,add,a,b}=trip();
  add(a,4,"和女儿一起修好了闹钟。","clock");
  add(b,3,"爸爸给了我一块怀表。","watch");
  const groups=[["爸爸"],["女儿"]];
  const constrained=app.screen(app.findSessions("爸爸的怀表和女儿的闹钟"),{required:groups});
  assert.equal(constrained.evidence.length,2);
  groups[0].splice(0,1,"女儿");
  groups.length=0;
  const narrowed=app.screen(constrained);
  for(const i of [0,1])assert.equal((await app.review(narrowed,()=>[i])).reason,"insufficient");
  const r=await app.review(narrowed,all);
  const p=app.packet(r);
  assert.equal(app.packet(r,{maxQuotes:1}).text,"");
  assert.equal(app.cite(p,[1]).reason,"incomplete");
  const both=app.cite(p,[2,1]);
  assert.equal(both.reason,"resolved");
  assert.deepEqual(both.evidence.map(row=>row.ref),[2,1]);
});

test("citation resolution rejects invented numbers, fabricated packets, other handles and revoked grants",()=>{
  const {app,a,b}=trip();
  const packet=app.packet(app.trace(q,{topic}));
  assert.equal(packet.evidence.length,2);
  assert.equal(app.cite(packet,[2]).reason,"incomplete");
  assert.equal(app.cite(packet,[1,2]).reason,"resolved");
  for(const refs of [null,[],["1"],[true],[NaN],[0],[2.5],[1,-1],[3],[1,1],new Array(1),[{ref:1,text:"fiction"}]]){
    const invalid=app.cite(packet,refs);
    assert.equal(invalid.reason,"invalid");
    assert.deepEqual(invalid.evidence,[]);
  }
  assert.equal(app.cite({...packet},[1]).reason,"stale");
  assert.equal(a.cite(packet,[1]).reason,"stale");
  const refs=[1];
  Object.defineProperty(refs,"0",{get(){b.revoke();return 1;}});
  assert.equal(app.cite(packet,refs).reason,"stale");
  assert.equal(app.cite(packet,[1]).reason,"stale");
});

test("budget applies per topic, so an unrelated complete report can still fit",async()=>{
  const {app,a,add}=trip();
  add(a,3,"我喝茶。","drink");
  const brief=app.brief("近况",{topics:[topic,"drink"]});
  const checked=await app.review(brief,all);
  const r=app.packet(checked,{maxBytes:150,language:"zh"});
  assert.deepEqual(r.evidence.map(row=>row.text),["我喝茶。"]);
});

test("screening an update out of a current trace does not allow the older version through",async()=>{
  const {app,add,a}=trip();
  add(a,0,"改成明年在家过节。");
  const r=app.screen(app.trace(q,{topic}),{required:[["巴黎"]],sameTurn:true});
  assert.equal(r.evidence.length,2);
  assert.equal((await app.review(r,all)).reason,"insufficient");
});

test("a short history view preserves UTC dates, exact words and numbering without making current claims",async()=>{
  const {app}=trip();
  const both=app.trace(q,{topic});
  for(const language of ["zh","en"]){
    const p=app.packet(both,{format:"history",language,countTokens:text=>Buffer.byteLength(text),maxTokens:512});
    const lines=p.text.split("\n");
    assert.equal(p.bytes,p.tokens);
    assert.match(lines[0],/历史|Past only/);
    assert.equal(lines.length,3);
    for(const [index,s] of lines.slice(1).entries()){
      const [ref,date,text]=JSON.parse(s);
      assert.equal(ref,index+1);assert.equal(date,"20260916");
      assert.equal(text,[revised,old][index]);assert.equal(p.evidence[index].use,"historical");
    }
    assert.equal(app.cite(p,[1]).reason,"resolved");
  }
  assert.throws(()=>app.packet(both,{format:"raw"}),/format/);
  assert.throws(()=>app.packet(both,{requireFirst:null}),/requirement/);
});

test("an explicit leading quote requirement forbids a convenient short substitute",async()=>{
  const {app,add,a}=trip();
  add(a,3,"喝茶。","drink");
  const r=await app.review(app.brief("近况",{topics:[topic,"drink"]}),all);
  const opts={language:"zh",maxBytes:150};
  assert.equal(app.packet(r,opts).evidence[0].text,"喝茶。");
  const bounded=app.packet(r,{...opts,requireFirst:true});
  assert.equal(bounded.reason,"budget");assert.equal(bounded.text,"");
  const token=app.packet(r,{language:"zh",maxTokens:150,requireFirst:true,countTokens:s=>Buffer.byteLength(s)});
  assert.equal(token.text,"");
});

test("optional local sizing starts with a selected review and enforces its hard ceiling",async()=>{
  const {choosePacket}=await import("../examples/citations/budget.mjs");
  const app=createAgentMemory().forProduct({userId:"user",tenantId:"a",product:"b"});
  app.grant();
  const question="When did the blue watch repair finish?";
  const scores=["blue watch repair","blue watch","blue watch repair finish","repair","blue"];
  for(const [i,text] of scores.entries())app.remember({text,sessionId:"s"+i,turnId:"t"});
  const leads=app.findSessions(question);
  const r=await app.review(leads,all);
  const options={language:"en",countTokens:s=>Math.ceil(Buffer.byteLength(s)/3),maxTokens:90};
  const p=choosePacket(app,r,question,options);
  assert.equal(p.reason,"ready");assert(p.tokens<=90);
  assert.throws(()=>choosePacket(app,leads,question,options),/selected/);
  assert.throws(()=>choosePacket(app,r,question,{...options,maxTokens:0}),/token limit/);
  assert.throws(()=>choosePacket(app,r,question,{}),/tokenizer/);
  app.revoke();
  assert.equal(choosePacket(app,r,question,options).reason,"stale");
});

test("a second lead can rescue a detail from the same conversation, without admitting the assistant's guess",async()=>{
  const app=createAgentMemory().forProduct({userId:"customer",tenantId:"tea",product:"home"});
  app.grant();
  for(const [id,text] of [
    ["0","我想给姐姐买一件特别的生日礼物。"],
    ["1","给姐姐的生日礼物挑好了，是一把红伞。"],
    ["2","姐姐的生日礼物我明天再寄。"]]){
    app.remember({sessionId:"one",turnId:id,text});
  }
  assert.equal(app.remember({sessionId:"one",turnId:"3",text:"姐姐的生日礼物是钥匙。",role:"assistant"}),"skipped");
  const query="给姐姐的生日礼物选了什么？";
  assert.equal(app.findSessions(query).evidence.length,1);
  const opts={limit:5,turnsPerSession:2};
  const leads=app.findSessions(query,opts);
  assert.equal(leads.evidence.length,2);
  assert(leads.evidence.some(row=>row.text.includes("红伞")));
  assert(!leads.evidence.some(row=>row.text.includes("钥匙")));
  const read=await app.review(leads,({candidates})=>candidates.filter(c=>c.text.includes("红伞")).map(c=>c.index));
  const p=app.packet(read,{language:"zh"});
  assert.equal(app.cite(p,[1]).evidence[0].turnId,"1");
  let called=false;
  await assert.rejects(app.findSessionsAsync(query,()=>{called=true;return []},{turnsPerSession:3}),/one or two/);
  assert(!called);
  for(const turnsPerSession of [0,3,"1",null,NaN])assert.throws(()=>app.findSessions(query,{turnsPerSession}),/one or two/);
});

test("a deeper session search respects global limits, product scope, scoring and withdrawal",async()=>{
  const {app,a,b}=trip();
  for(const product of [a,b])for(let i=0;i<4;i++){
    product.remember({sessionId:"shared",turnId:String(i),text:"I went kayaking in June, trip "+i+"."});
  }
  const opts={limit:3,turnsPerSession:2,rerankLimit:16};
  const question="kayaking in June";
  const sync=app.findSessions(question,opts);
  const rank=({passages})=>passages.map(()=>0);
  const asyncRead=await app.findSessionsAsync(question,rank,opts);
  assert.deepEqual(sync.evidence,asyncRead.evidence);
  assert.equal(sync.evidence.length,3);
  assert.notEqual(sync.evidence[0].product,sync.evidence[1].product);
  assert.equal(app.findSessions(question,{...opts,products:["notes"]}).evidence.length,2);
  assert.equal(app.findSessions(question,{...opts,maxChars:5}).evidence.length,0);
  const interrupted=await app.findSessionsAsync(question,batch=>{b.revoke();return rank(batch);},opts);
  assert.equal(interrupted.state,"stale");assert(!app.isCurrent(asyncRead));
});
