import {test} from "node:test";
import assert from "node:assert/strict";
import {isBuiltin} from "node:module";
import {randomBytes} from "node:crypto";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {mkdtempSync,rmSync} from "node:fs";
import {createAgentMemory} from "here-evidence-memory/agent";

const query="今天，我把店里的钥匙交了。";
const zh=["爸爸走了以后，我总觉得，只要这家修表铺还开着，他就还在。",
  "修表铺的钥匙还在我这儿。月底我不续租了，爸爸的工作台我想搬回家。",
  "工作台搬回家了。周六，我和女儿一起修好了第一只闹钟。"];
const en=["After Dad died, keeping the repair shop open made it feel like he was still here.",
  "I still have the keys to the repair shop. I'm giving up the lease, but I want to take Dad’s workbench home.",
  "My daughter and I fixed our first alarm clock at his workbench on Saturday."];
const account={userId:"reader",tenantId:"demo"};
function open(texts=zh,options={}) {
  const mem=createAgentMemory({clock:()=>3000,...options});
  const apps=["home","coach","journal","other"].map(product=>mem.forProduct({...account,product}));
  for(const [n,a] of apps.entries()){
    a.grant();
    if(n<3)a.remember({text:texts[n],sessionId:"s"+n,turnId:"t",at:100+n});
  }
  return {mem,apps,read:apps[3]};
}
test("a question can find three connected user turns without tags, a model or writing links",async()=>{
  for (const [texts,q,links] of [[zh,query,["修表铺","工作台"]],[en,"I handed back the keys today.",["repair shop","workbench"]]]) {
    const {read,apps,mem}=open(texts);
    const {revision}=read.status();
    const r=read.trail(q);
    assert.equal(r.reason,"related");
    assert.deepEqual(r.links.map(l=>l.phrase).sort(),links.slice().sort());
    assert.equal(r.evidence[0].text,texts[1]);
    assert(r.evidence.every(e=>e.factKey===undefined));
    assert.equal(read.status().revision,revision);
    for(const l of r.links) {
      assert(Object.isFrozen(l));
      for(const i of [l.from,l.to])assert(r.evidence[i].text.toLowerCase().includes(l.phrase));
    }
    assert(Object.isFrozen(r.links));
    assert.equal(read.packet(r).text,"");
    const reviewed=await read.review(r,({question,candidates})=>{
      assert.equal(question,q);
      assert.equal(candidates.length,3);
      return [0,1];
    });
    assert.equal(read.packet(reviewed,{maxBytes:1024}).evidence.length,2);
    assert(read.isCurrent(r));
    mem.confirmTopic(account,r,[0,1,2],"family-craft");
    assert(!read.isCurrent(r));
    assert.deepEqual(read.trace(q,{topic:"family-craft"}).evidence.map(e=>e.at),[100,101,102]);
    apps[1].revoke();
    assert.equal(read.trail(q).evidence.length,0);
  }
});
test("ambiguous subjects, common phrases and new access constraints cannot silently fabricate a link",()=>{
  const {read,apps,mem}=open();
  const unrelated=mem.forProduct({...account,userId:"other",product:"coach"});
  unrelated.grant();
  unrelated.remember({text:"工作台上的钥匙在仓库。",sessionId:"s",turnId:"t"});
  assert.equal(read.trail(query).links.length,2);
  assert.equal(read.trail(query,{products:["coach"]}).links.length,0);
  assert.throws(()=>read.trail(query,{products:"coach"}));
  assert.equal(read.trail(query,{limit:1}).evidence.length,1);
  assert.equal(read.trail(query,{limit:2}).evidence.length,2);
  assert.equal(read.trail(query,{maxChars:2}).reason,"budget");
  assert.equal(read.trail(query,{maxChars:zh[1].length}).omittedForBudget,2);
  assert.equal(read.trail(query,{asOf:101}).links.length,1);
  assert.equal(read.trail(query,{asOf:100}).reason,"missing");
  assert.equal(read.trail("只留在这里，"+query).state,"private");
  apps[2].remember({sessionId:"x",turnId:"1",text:"厂里的工作台也是实木的。"});
  // The second cue is still unique even though two people have a bench.
  assert.deepEqual(read.trail(query).links.map(c=>c.phrase),["搬回家","修表铺"]);
  apps[2].remember({sessionId:"y",turnId:"1",text:"把阳台上的花都搬回家吧。"});
  assert.deepEqual(read.trail(query).links.map(c=>c.phrase),["修表铺"]);
  apps[0].remember({sessionId:"x",turnId:"1",text:"我那把车钥匙掉在草地里了。"});
  const r=read.trail(query);
  assert.equal(r.reason,"ask-which");
  assert.deepEqual(r.evidence,[]);
  read.revoke();
  assert.equal(read.trail(query).state,"disabled");
});
test("stale results never reach an async reviewer, even if earlier links become unavailable mid-read",async()=>{
  let allowAll=true;
  const {read,apps}=open(zh,{allow:r=>allowAll||r.product!=="home"});
  const r=read.trail(query);
  allowAll=false;
  assert(!read.isCurrent(r));
  assert.equal((await read.review(r,()=>assert.fail())).reason,"stale");
  assert.deepEqual(read.trail(query).links.map(c=>c.phrase),["工作台"]);
  const before=read.trail(query);
  const review=await read.review(before,()=>{apps[2].clear();return [0];});
  assert.equal(review.reason,"stale");
  assert.equal(read.trail(query).reason,"single");
});
if(isBuiltin("node:sqlite"))test("compact index replay is equivalent across reopen, additions and erasure",async t=>{
  const {openSQLiteStore}=await import("here-evidence-memory/sqlite");
  const dir=mkdtempSync(join(tmpdir(),"trail-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const args={layout:"compact",key:randomBytes(32),filename:join(dir,"memory.db")};
  const store=openSQLiteStore(args);
  const {apps,read}=open(zh,{store});
  for(let n=0;n<250;n++)apps[n%3].remember({sessionId:"d"+n,turnId:"1",text:"周末我在山顶看日落，和朋友一起吃面条。"});
  const first=read.trail(query);
  assert.equal(first.reason,"related");
  apps.slice(0,3).forEach(a=>assert(a.indexHistory()>0));
  store.close();
  const disk=openSQLiteStore(args);
  try {
    const memory=createAgentMemory({clock:()=>3000,store:disk});
    const agent=memory.forProduct({...account,product:"other"});
    const second=agent.trail(query);
    const comparable=({scanned,...v})=>v;
    assert.deepEqual(comparable(first),comparable(second));
    assert(second.scanned<first.scanned);
    const src=memory.forProduct({...account,product:"journal"});
    src.forget("s2","t");
    assert(!agent.isCurrent(second));
    assert.equal(agent.trail(query).links.length,1);
  } finally {disk.close();}
});
