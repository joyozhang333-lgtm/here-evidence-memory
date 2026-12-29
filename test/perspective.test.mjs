import test from "node:test";
import assert from "node:assert/strict";
import {createAgentMemory} from "here-evidence-memory/agent";

function fixture(lines){
  const m=createAgentMemory({clock:()=>2000});
  function app(product){
    const h=m.forProduct({tenantId:"demo",product,userId:"reader",space:"circle"});
    h.grant();
    return h;
  }
  const journal=app("notebook"),reader=app("companion");
  const add=(text,i)=>journal.remember({text,turnId:"t"+i,at:i,sessionId:"a",factKey:"theatre"});
  lines.forEach(add);
  const chat=reader.conversation(()=>true);
  const ask=(q,trace={})=>chat.receive(q,{trace:{topic:"theatre",...trace}});
  return {journal,reader,add,ask};
}

const en=["Last season I was nervous when my daughter performed.","I felt proud when my daughter went on stage."];
const zh=["上一季女儿演出时，我很紧张。","这一次看女儿登台，我觉得很自豪。"];

test("A relative can be present when the speaker reports a feeling or an action",()=>{
  for(const [lines,now,early] of [
    [en,"How did I say I felt when my daughter went on stage?","How did I say I felt the first time she performed?"],
    [en,"How did I feel about my daughter performing this time?","How did I feel when she performed last season?"],
    [zh,"这次看女儿登台时我是什么感受？","上一季她登台的时候，我是什么感受？"],
    [["I met my brother at the station.","I gave my brother the tickets."],
      "Did I give my brother the tickets?","Did I meet my brother at the station earlier?"],
    [["我上次到车站接了弟弟。","我把演出票交给了弟弟。"],
      "这次我有没有把演出票给弟弟？","上次我有没有去车站接弟弟？"]
  ]){
    const {reader,ask,journal}=fixture(lines);
    const first=ask(early);
    assert.equal(first.action,"recall",early);
    assert.ok(first.packet.evidence.every(e=>e.use==="historical"));
    const latest=ask(now);
    assert.equal(first.isCurrent(),false);
    assert.equal(latest.action,"recall",now);
    assert.ok(latest.packet.text.includes(lines[1]));
    assert.notEqual(reader.trace(now,{topic:"theatre"}).next,"use-latest");
    assert.equal(reader.cite(latest.packet,[1]).reason,"resolved");
    journal.revoke();
    assert.equal(latest.isCurrent(),false);
    assert.equal(reader.cite(latest.packet,[1]).reason,"stale");
  }
});
test("An early time or asOf cannot make someone else's feelings into the speaker's",async()=>{
  for(const [lines,qs] of [
    [en,["How did my daughter feel last season?","What did she want initially?",
      "How did I say my partner felt?","What did my daughter decide?",
      "How did I feel and what did she feel?",
      "How did I feel about what my daughter decided?","Did I say she liked the piano?",
      "How did I feel about her? Did she say she was happy?"]],
    [zh,["我女儿上次是什么感受？","最初她怎么想的？","我妈当时喜欢什么？",
      "我姐姐最初说了什么？","上一次女儿觉得怎么样？","她和我当时分别是什么感受？",
      "我当时是什么感受？她呢？","我当时认为她喜欢那场演出吗？"]]
  ]){
    const {reader,ask}=fixture(lines);
    for(const q of qs)for(const asOf of [undefined,1]){
      const live=ask(q,{asOf});
      assert.equal(live.action,"clarify",q);
      assert.equal(live.packet,undefined);
      const t=reader.trace(q,{topic:"theatre",asOf});
      assert.equal(reader.context(t),"");
      assert.equal((await reader.review(t,()=>[0])).evidence.length,0);
    }
  }
});
test("If a relationship is ambiguous, do not manufacture a new query behind the user's back",()=>{
  for(const lines of [en,["My daughter felt afraid on stage."],["She said I felt happy."],
        ["My daughter was delighted. I felt happy."],["I felt relaxed but she felt tense."]]){
    const {ask}=fixture(lines);
    const q="How did I feel when my daughter performed?";
    assert.notEqual(ask(q,{topic:undefined}).action,"recall");
    if(lines!==en)assert.equal(ask(q).action,"clarify",lines.join());
    assert.equal(ask("I meant a different person.").action,"clarify");
    assert.equal(ask("How did I feel last season? I feel different today.").action,"listen");
    assert.equal(ask("Don't remember this.").action,"pause");
  }
});
test("A new speaker clarification is its own turn. It cannot revive another account's reply",()=>{
  const {ask,reader}=fixture(en);
  assert.equal(ask("How did she feel in the theatre?").action,"clarify");
  const self=ask("How did I feel in the theatre?");
  assert.equal(self.action,"recall");
  assert.equal(ask("What did someone else say?").action,"clarify");
  assert.equal(self.isCurrent(),false);
  reader.revoke();
  assert.equal(ask("How did I feel in the theatre?").packet,undefined);
});
