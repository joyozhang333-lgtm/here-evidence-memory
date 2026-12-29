import test from "node:test";
import assert from "node:assert/strict";
import {isBuiltin} from "node:module";
import {randomBytes} from "node:crypto";
import {createMemoryStore,createAgentMemory} from "here-evidence-memory/agent";
const sqlite=isBuiltin("node:sqlite")?await import("here-evidence-memory/sqlite"):undefined;
const owner={tenantId:"org",userId:"person",product:"journal"};
const fixture=Array.from({length:1000},(_,i)=>({role:"user",turnId:"t"+i,sessionId:"s"+Math.floor(i/3),at:i+1,
  text:i===0?"我想再去看看修表铺。":i===999?"我改主意了，去海边。":"每天路过图书馆，停下来喝杯茶。"}));
function make(store){
  const memory=createAgentMemory({store,clock:()=>5000});
  const app=memory.forProduct(owner);
  app.grant();
  const p=app.previewImport(fixture,{topicFor:row=>row.at===1||row.at===1000?"travel":undefined});
  assert.equal(app.commitImport(p).inserted,1000);
  return app;
}
for(const layout of sqlite?["ram","indexed","classic","compact"]:["ram","indexed"]){
  test(layout+" returns no partial history when a source read budget is exhausted",async t=>{
    const store=layout==="ram"||layout==="indexed"?createMemoryStore({topicIndex:layout==="indexed"}):sqlite.openSQLiteStore({filename:":memory:",key:randomBytes(32),layout});
    t.after(()=>store.close?.());
    const app=make(store);
    const tiny={maxReads:1};
    assert.throws(()=>app.findSessions("hello",{maxReads:0}),/positive/);
    for(const method of ["recall","trace","brief","findSessions","trail"]){
      const blocked=app[method]("修表铺",tiny);
      assert.equal(blocked.state,"refine");
      assert.equal(blocked.evidence.length,0);
      assert(blocked.readCount<=1);
      assert(!app.isCurrent(blocked));
    }
    let calls=0;
    const noBatch=await app.findSessionsAsync("修表铺",()=>{calls++;return [];},tiny);
    assert.equal(calls,0);assert.equal(noBatch.state,"refine");
    const trace=app.trace("修表铺",{topic:"travel",maxReads:1});
    assert.equal(trace.state,"refine");
    assert.equal(app.packet(trace).text,"");
    assert.equal(app.findSessions("图书馆",{maxReads:1000}).state,"ok");
    const whole=app.trace("修表铺",{topic:"travel"});
    assert.deepEqual(whole.evidence.map(v=>v.at),[1,1000]);
    if(layout!=="ram"){
      const keyed=app.trace("修表铺",{topic:"travel",maxReads:2});
      assert.equal(keyed.readCount,2);
      assert.deepEqual(keyed.evidence,whole.evidence);
    }
    if(layout!=="compact")return;
    assert.equal(app.indexHistory(),1000);
    for(const options of [tiny,{maxReads:12,asOf:950},{maxReads:12,aliases:[["图书馆","图书室"]]}]){
      const tooBroad=app.findSessions("图书馆",options);
      assert.equal(tooBroad.state,"refine");assert.equal(tooBroad.evidence.length,0);
    }
    const unkeyed=app.trace("修表铺",{maxReads:64});
    assert.equal(unkeyed.state,"ok");assert(unkeyed.readCount<=64);
    assert.deepEqual(unkeyed.evidence,whole.evidence);
    const almost=app.trace("修表铺",{maxReads:unkeyed.readCount-1});
    assert.equal(almost.state,"refine");assert(!almost.evidence.length);
    assert.equal(app.packet(almost).text,"");
    const fresh={sessionId:"s2",turnId:"later",text:"我不想去海边了。",factKey:"travel",at:1500};
    assert.equal(app.remember(fresh),"ok");
    assert(!app.isCurrent(unkeyed));
    const newer=app.trace("修表铺",{maxReads:64});
    assert.equal(newer.evidence.at(-1).turnId,"later");
    assert.equal(app.trace("修表铺",{maxReads:unkeyed.readCount}).state,"refine");
    app.revoke();
    assert.equal(app.trace("修表铺",tiny).state,"disabled");
  });
}

test("the two passes share one budget and unmetered third-party stores cannot bypass it",()=>{
  const store=createMemoryStore();
  const app=make(store);
  assert.equal(app.trail("修表铺",{maxReads:1000}).state,"refine");
  const r=app.trail("修表铺",{maxReads:2000});
  assert.equal(r.state,"ok");assert.equal(r.readCount,2000);
  const unsafe=createAgentMemory({store:{...store,supportsReadBudget:undefined,list:()=>{throw Error("should not read");}}}).forProduct(owner);
  assert.equal(unsafe.findSessions("修表铺",{maxReads:4}).state,"refine");
});
