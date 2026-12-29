// Offline regression test. Only this pinned public fixture is accepted.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {rows,stories,unknown} from "../which-story/fixture.mjs";
import {labShape,packetFor} from "./shared.mjs";
import {decode,lab,compare} from "./engine.mjs";
const input=process.argv[2];
const source=input?readFileSync(input):readFileSync(new URL("../../site/downloads/meetanew-5000.html",import.meta.url));
const b64=input?.endsWith(".gz")?source.toString("base64"):
  source.toString("utf8").match(/<script id="fixed" type="application\/octet-stream">([A-Za-z0-9+/=]+)<\/script>/u)?.[1];
assert(b64);
const dataset=await decode(b64);
const all=labShape(dataset.raw);
assert.deepEqual(all,rows.map(({factKey,...r})=>r));
assert.deepEqual(dataset.questions,stories.flatMap(s=>[s[3],s[5]]).concat(unknown));
assert.deepEqual(dataset.today,stories.map(s=>s[6]));
const sdk=lab(dataset);
assert(await sdk.prepare());
const queries=dataset.questions;
let previous;
for(const [method,expected] of [
  [true,"3e922cbc8b305d2c8672000602f392b258e744a3072d33124fb34c6fbb05a1ff"],
  [false,"2a1864791ea9e682e1a8761a90e913b9e5fbfa907d75fa9e042dcfa0655cb90e"]
]){
  const ranks=[];
  let count=0,targets=0,missing=0;
  for(const [i,question] of queries.entries()){
    const result=await sdk.search(question,method);
    if(previous)assert.equal(previous.current(),false);
    assert(result.current()&&result.state==="ok");
    assert.equal(result.reads,method?12:5000);
    ranks.push(result.candidates);
    if(i>=48)missing+=Number(result.candidates.length>0);
    for(const [slot,n] of result.candidates.entries()){
      const choice=await sdk.pick(result,slot);
      assert(choice.current()&&choice.tokens>0&&choice.tokens<=64);
      assert.equal(choice.packet,packetFor(all[n]));
      assert.equal(choice.tokens,dataset.costs[n]);
      const limited=await sdk.pick(result,slot,32);
      assert(!choice.current()&&limited.current()&&limited.tokens===0&&limited.reason==="budget");
      count++;
      if(compare(i,result.candidates,slot).kind==="later")targets++;
    }
    const abstain=await sdk.pick(result,null);
    assert(abstain.current()&&!abstain.packet&&abstain.tokens===0);
    previous=abstain;
  }
  const ordered=createHash("sha256").update(JSON.stringify(ranks)).digest("hex");
  assert.equal(ordered,expected);
  console.log({semantic:method,questions:ranks.length,quotes:count,updates:targets,unknownWithLeads:missing});
}
const lead=await sdk.search("上周六我独自坐在窗边慢慢吃完",false);
assert(lead.current()&&lead.candidates.includes(616));
const selected=await sdk.pick(lead,lead.candidates.indexOf(616));
sdk.listen("今天先听我说。");
assert(!selected.current());
for(const phrase of dataset.today)sdk.listen(phrase);
assert.equal((await sdk.search("今天我不想聊这个",false)).candidates.length,0);
const q=await sdk.search(queries[9],true);
const a=await sdk.pick(q,0);
assert(q.current()&&a.current());
assert.equal(q.candidates[0],536);
const pending=sdk.pick(q,1);
sdk.revoke();
assert(!a.current()&&!q.current()&&!await pending);
await assert.rejects(sdk.search(queries[1],false));
const other=lab(dataset);
await other.prepare();
const inflight=other.search(queries[8],true);
other.revoke();
assert(!await inflight);
console.log("Whole quotes, exact budgets, free text, all 24 interruptions, revoke during selection and search passed.");
