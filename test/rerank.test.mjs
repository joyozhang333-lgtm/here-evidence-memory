import {test} from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {isBuiltin} from "node:module";
import {createAgentMemory} from "here-evidence-memory/agent";
const sqlite=isBuiltin("node:sqlite")?await import("here-evidence-memory/sqlite"):null;

function seed(store){
  const m=createAgentMemory({store,clock:()=>10000});
  const app=(product,userId="one")=>m.forProduct({tenantId:"org",product,userId});
  const diary=app("journal"),friend=app("companion"),other=app("journal","two");
  for(const client of [diary,friend,other])client.grant();
  const say=(a,i,s,text)=>a.remember({sessionId:s,turnId:String(i),text,at:1+i});
  for(let i=0;i<20;i++)say(diary,i,"first","I took the railway to the beach, trip "+i);
  say(diary,60,"second","I left a sketchbook at the railway station.");
  say(friend,40,"first","We took a railway trip together, just once.");
  say(other,41,"first","The red kite near my railway.");
  for(let i=70;i<150;i++)say(diary,i,"other","After lunch I went sailing "+i);
  return {diary,friend,say};
}
for(const layout of sqlite?["ram","classic","compact"]:["ram"]){
  test(layout+" reranks at most the requested passages with session diversity and scoped visibility",async t=>{
    const store=layout==="ram"?undefined:sqlite.openSQLiteStore({filename:":memory:",key:randomBytes(32),layout});
    t.after(()=>store?.close());
    const {diary,friend}=seed(store);
    const output=[];
    const scorer=({passages})=>{
      assert(Object.isFrozen(passages));
      output.push(...passages);
      return passages.map(x=>x.includes("sketchbook")?1:0);
    };
    const settings={batchSize:2,rerankLimit:16,weights:{passage:0,session:0,coverage:0,semantic:1}};
    const r=await friend.findSessionsAsync("railway",scorer,settings);
    assert.equal(r.scored,5);
    assert.equal(output.length,5);
    assert.equal(output.filter(x=>x.includes("beach")).length,3);
    assert(output.every(x=>x.includes("railway")&&!x.includes("kite")));
    assert.equal(r.evidence.length,3);
    assert.match(r.evidence[0].text,/sketchbook/);
    assert(friend.isCurrent(r));
    if(layout==="compact"){
      assert.equal(diary.indexHistory(),101);
      const indexed=await friend.findSessionsAsync("railway",scorer,{...settings,maxReads:102});
      assert.deepEqual(indexed.evidence,r.evidence);
      assert.equal(indexed.scored,5);
    }
    const narrow=await friend.findSessionsAsync("railway",scorer,{...settings,products:["journal"],rerankLimit:2});
    assert.equal(narrow.scored,2);
    assert(narrow.evidence.every(x=>x.product==="journal"));
    let calls=0;
    const noScore=()=>{calls++;throw Error("Unexpected request");};
    // Unlike exhaustive semantic search, a lexical shortlist cannot discover a pure paraphrase.
    const missing=await friend.findSessionsAsync("coastline",noScore,settings);
    assert.equal(missing.scored,0);
    assert.equal(missing.evidence.length,0);
    const limited=await friend.findSessionsAsync("railway",noScore,{...settings,maxReads:1});
    assert.equal(limited.state,"refine");
    assert.equal(calls,0);
    await assert.rejects(friend.findSessionsAsync("railway",scorer,{rerankLimit:0}),/positive/);
    await assert.rejects(friend.findSessionsAsync("railway",scorer,{rerankLimit:2,weights:{semantic:2}}),/weights/);
    const revoked=await friend.findSessionsAsync("railway",({passages})=>{
      calls++;diary.revoke();return passages.map(()=>0.7);
    },settings);
    assert.equal(calls,1);
    assert.equal(revoked.state,"stale");
    assert(!friend.isCurrent(r));
    assert(!revoked.evidence.length);
  });
}
test("shortlisting keeps a complete snapshot when a new, previously unrelated row arrives",async()=>{
  const {diary,friend,say}=seed();
  const r=await friend.findSessionsAsync("railway",async({passages})=>{
    say(diary,777,"fresh","The ticket was cancelled.");
    return passages.map(()=>0.7);
  },{rerankLimit:6});
  assert.equal(r.state,"stale");
  assert.deepEqual(r.evidence,[]);
});
