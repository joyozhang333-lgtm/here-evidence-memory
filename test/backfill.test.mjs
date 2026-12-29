import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {isBuiltin} from "node:module";
import {randomBytes} from "node:crypto";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createAgentMemory} from "here-evidence-memory/agent";

const sqlite=isBuiltin("node:sqlite")?await import("here-evidence-memory/sqlite"):null;
const snapshot=Date.UTC(2025,2,1);
const createRow=i=>({sessionId:"s"+Math.floor(i/10),turnId:String(i),role:"user",text:"Paper boats. "+i,at:snapshot+i});
function scenario(store){
  const mem=createAgentMemory({clock:()=>snapshot+6000,store});
  const app=product=>mem.forProduct({tenantId:"site",userId:"this",product});
  const from=app("source"),to=app("second");
  return {from,to};
}
for(const layout of sqlite?["ram","classic","compact"]:["ram"]){
  test(layout+" automatic backfill of 5,000 messages survives a paused job, replay and fresh login",async t=>{
    const root=mkdtempSync(join(tmpdir(),"backfill-"));
    const settings={layout,filename:join(root,"db"),key:randomBytes(32)};
    let store=layout==="ram"?undefined:sqlite.openSQLiteStore(settings);
    t.after(()=>{store?.close();rmSync(root,{recursive:true,force:true});});
    let {from,to}=scenario(store);
    to.grant();from.grant();
    const {revision}=from.status();
    const read=async cursor=>{
      const page=Number(cursor??0);
      const data=Array.from({length:100},(_,i)=>createRow(page*100+i));
      data.push({...data[0],role:"assistant"},{...data[0],turnId:"never",private:true},data[1]);
      return {data,next:page===49?null:String(page+1)};
    };
    let saved;
    const dest={revision,authorize:async()=>true,checkpoint:async value=>{saved=value;}};
    const first=await from.importPages(read,{...dest,maxPages:20});
    assert.deepEqual(first,{pages:20,examined:2060,duplicates:20,inserted:2000,skipped:40,state:"paused",cursor:"20"});
    assert.equal(saved,"20");
    if(store){store.close();store=sqlite.openSQLiteStore(settings);({from,to}=scenario(store));}
    const done=await from.importPages(read,{...dest,cursor:saved});
    assert.deepEqual(done,{state:"complete",skipped:60,examined:3090,pages:30,duplicates:30,inserted:3000,cursor:null});
    assert.equal(saved,null);
    const replay=await from.importPages(read,{...dest,cursor:"49"});
    assert.equal(replay.duplicates,101);assert.equal(replay.inserted,0);
    if(store){store.close();store=sqlite.openSQLiteStore(settings);({to}=scenario(store));}
    assert.equal(to.recall("Paper boats").scanned,5000);
  });
}
test("backfill checks the original grant after I/O, after a preview, and before the next page",async()=>{
  const {from,to}=scenario();
  to.grant();from.grant();
  const o=()=>({revision:from.status().revision,authorize:()=>true});
  const one={data:[createRow(1)],next:null};
  const call=(opts={},read=async()=>one)=>from.importPages(read,{...o(),...opts});
  let reads=0;
  const blocked=await call({authorize:()=>false},()=>{reads++;return one;});
  assert.equal(blocked.state,"restricted");assert.equal(reads,0);
  const reset=()=>{to.revoke();to.grant();};
  const stale=await call({},async()=>{reset();return one;});
  assert.equal(stale.state,"stale");
  let n=0;
  assert.equal((await call({authorize:async()=>{if(++n===3)reset();return true;}})).state,"stale");
  assert.equal(to.recall("Paper boats").scanned,0);
  const controller=new AbortController();
  const aborted=await call({signal:controller.signal},async()=>{controller.abort();return one;});
  assert.equal(aborted.state,"aborted");
  assert.equal(to.recall("Paper boats").scanned,0);
  const parked=await call({checkpoint:async()=>{from.clear();}},async()=>({...one,next:"page2"}));
  assert.equal(parked.state,"stale");assert.equal(parked.pages,1);
  assert.equal(to.recall("Paper boats").scanned,0);
  const legacy=await call();
  assert.equal(legacy.inserted,0);assert.equal(legacy.skipped,1);
});
test("a changed, malformed or looping page stops before advancing the cursor",async()=>{
  const {from}=scenario();from.grant();
  const o={revision:from.status().revision,authorize:()=>true};
  await assert.rejects(from.importPages(()=>{}, {...o,authorize:undefined}),/Invalid history/);
  const call=data=>from.importPages(()=>({next:null,data}),o);
  const failed=await from.importPages(()=>{throw Error("Paper boats")},o);
  assert.equal(failed.state,"unavailable");assert(!JSON.stringify(failed).includes("Paper boats"));
  for(const bad of [[{...createRow(1),at:"bad"}],"invalid json"])assert.equal((await call(bad)).state,"invalid");
  assert.equal((await call([createRow(1),{...createRow(1),text:"changed"}])).state,"conflict");
  const cycle=await from.importPages(key=>({next:"2",data:[createRow(key?2:1)]}),o);
  assert.equal(cycle.state,"invalid");assert.equal(cycle.inserted,1);assert.equal(cycle.cursor,"2");
  assert.equal((await call([createRow(3),{...createRow(1),text:"changed"}])).state,"conflict");
  assert.equal(from.recall("boats").scanned,1);
  const crash=await from.importPages(()=>({next:"more",data:[createRow(2)]}),
    {...o,checkpoint:()=>{throw Error("source token");}});
  assert.equal(crash.state,"unavailable");assert.equal(crash.cursor,null);assert.equal(crash.inserted,1);
  const retry=await call([createRow(2)]);
  assert.equal(retry.inserted,0);assert.equal(retry.duplicates,1);
});
