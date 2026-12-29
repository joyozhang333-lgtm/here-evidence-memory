// Optional compatibility probe. Pass a previously verified 0.6.4 or
// 0.7.0-rc.1 package directory. Never opens an existing customer database.
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
import {randomBytes} from "node:crypto";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {createAgentMemory} from "../../dist/agent.js";
import {openSQLiteStore} from "../../adapters/sqlite.mjs";
const root=process.argv[2];
if(!root)throw new Error("Expected verified prior package directory");
const {name,version}=JSON.parse(readFileSync(join(root,"package.json")));
assert.equal(name,"here-evidence-memory");
assert(["0.6.4","0.7.0-rc.1"].includes(version));
const old=path=>import(pathToFileURL(resolve(root,path)));
const {createAgentMemory:previous}=await old("dist/agent.js");
const {openSQLiteStore:oldStore}=await old("adapters/sqlite.mjs");
const dir=mkdtempSync(join(tmpdir(),"meetanew-upgrade-"));
const config={filename:join(dir,"upgrade.sqlite"),key:randomBytes(32),layout:"compact"};
const owner={tenantId:"sample",userId:"sample",product:"journal"};
const sources=[
  "我在考虑报名木工课。","旧码头那天的事，请别提了。","我后来才知道门票到期了。",
  "又收到了朋友发来的消息。","我先看看日程。","明天再做决定。"
];
const blocked=sources[1];
const clock=()=>100,signedIn=()=>true;
const source=i=>({sessionId:i<=2?"s":"q"+i,turnId:String(i),at:i+1});
const encode=({texts})=>texts.map(()=>[1,0]);
const settings={products:[owner.product],isActive:signedIn,dimensions:2,encode,
  snapshot:{encoderId:"identical-model",maxBytes:4096}};
const index={maxBytes:16384,followUps:true,endpoints:true};
try{
  const before=oldStore(config);
  try{
    const app=previous({store:before,clock}).forProduct(owner);
    app.grant();
    for(const [i,text] of sources.entries()){
      assert.equal(app.remember({...source(i),factKey:"craft",text}),"ok");
    }
    assert.equal(app.indexHistory(index),sources.length);
    if(version==="0.7.0-rc.1"){
      const oldFinder=app.localFinder(settings);
      assert.equal((await oldFinder.prepare({maxReads:sources.length})).indexed,sources.length);
      assert.equal(oldFinder.save().state,"ok");
      oldFinder.close();
    }
  }finally{before.close();}
  const after=openSQLiteStore(config);
  try{
    const app=createAgentMemory({store:after,clock}).forProduct(owner);
    assert.deepEqual(app.revisit({...source(1),product:owner.product},{signedIn}).evidence,[]);
    assert.equal(app.indexHistory(index),sources.length);
    const q="我想找以前的原话。";
    // Lookup buckets can collide under a random account key. Budget
    // for all six, never interpret an over-budget result as a negative.
    const exact=word=>{
      const r=app.findQuotes(q,{containing:[word],maxReads:sources.length});
      assert.equal(r.state,"ok");
      return r;
    };
    const lead=exact("报名木工课");
    assert.equal(lead.evidence[0]?.text,sources[0]);
    assert.deepEqual(exact("旧码头").evidence,[]);
    const next=await app.reviewNext(lead,0,()=>assert.fail("Jumped across a withheld turn"),{maxReads:2});
    assert.equal(next.reason,"insufficient");
    const chat=app.conversation(signedIn);
    const full=chat.originals("craft",{which:"all",maxReads:sources.length});
    assert.deepEqual(full.read().map(r=>r.text),sources.filter(t=>t!==blocked));
    const seen=[];
    const fresh=app.localFinder({...settings,encode(batch){
      seen.push(...batch.texts);
      return encode(batch);
    }});
    assert.equal((await fresh.prepare({maxReads:0})).state,"refine");
    const live=await fresh.prepare({maxReads:sources.length});
    assert.deepEqual([live.indexed,live.restored],[sources.length-1,0]);
    assert.deepEqual(seen,sources.filter(s=>s!==blocked));
    assert.equal(fresh.save().state,"ok");
    fresh.close();
    const retry=app.localFinder(settings);
    const restored=await retry.prepare({maxReads:0});
    assert.deepEqual([restored.state,restored.restored,restored.readCount],["ok",sources.length-1,0]);
    retry.close();
    app.revoke();assert.equal(full.read(),null);
    chat.close();
  }finally{after.close();}
  console.log(version,"upgrade: eligible originals, no hidden content in encoder, no skipped boundary, safe restore.");
}finally{config.key.fill(0);rmSync(dir,{recursive:true,force:true});}
