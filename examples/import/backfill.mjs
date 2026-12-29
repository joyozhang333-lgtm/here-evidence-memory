// A complete local backfill with a simulated network failure. Node 24.
// No credentials or model. The scratch database and its disposable key are removed on exit.
import {strict as assert} from "node:assert";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomBytes} from "node:crypto";
import {createAgentMemory} from "here-evidence-memory/agent";
import {openSQLiteStore} from "here-evidence-memory/sqlite";

const root=mkdtempSync(join(tmpdir(),"meetanew-demo-"));
const key=randomBytes(32);
const subject=Object.freeze({tenantId:"fiction",userId:"member-42",space:"personal"});
const src={...subject,product:"journal"};
const dst={...subject,product:"assistant"};
let store;
function login(){
  store?.close();
  store=openSQLiteStore({filename:join(root,"synthetic.db"),layout:"compact",key});
  const m=createAgentMemory({store});
  return [m.forProduct(src),m.forProduct(dst)];
}

// The host has verified the same signed-in owner in both products. This frozen
// source is already scoped to one person. Never use a client-supplied cursor,
// ID, text or 'consent' flag as the authority for a background job.
const special=new Map([
  [0,"爸爸走了以后，我总觉得，只要这家修表铺还开着，他就还在。"],
  [2300,"修表铺的钥匙还在我这儿。合同到期我不续租了，爸爸的工作台我想搬回家。"],
  [4999,"工作台搬回家了。周六，我和女儿一起修好了第一只闹钟。"]
]);
const snapshot=Object.freeze(Array.from({length:5000},(_,i)=>Object.freeze({
  sessionId:"visit-"+Math.floor(i/20),turnId:"line-"+i,at:Date.UTC(2024,0,1)+i*3600000,
  role:"user",text:special.get(i)??"第"+i+"次去植物园，今天又看到玉兰花开了。"
})));
function readPage(cursor) {
  const first=cursor===null?0:Number(cursor);
  assert(Number.isSafeInteger(first)&&first>=0&&first<snapshot.length&&first%250===0);
  return {data:snapshot.slice(first,first+250),next:first+250<snapshot.length?String(first+250):null};
}
try{
  let [writer,reader]=login();
  // Two independent choices made only in this fictional setup.
  writer.grant();reader.grant();
  const job=Object.freeze({source:src,sourceId:"fixed-snapshot",revision:writer.status().revision});
  const permission={approved:true,sourceId:job.sourceId,source:src};
  let checkpoint={cursor:null,done:false};
  let interrupted=false;
  function run(maxPages){
    assert(!checkpoint.done);
    return writer.importPages(readPage,{
      revision:job.revision,cursor:checkpoint.cursor,maxPages,
      authorize:()=>permission.approved&&permission.source===job.source&&permission.sourceId===job.sourceId,
      checkpoint:next=>{
        // Lose an acknowledgment after the second committed page.
        if(next==="500"&&!interrupted){interrupted=true;throw Error("simulated outage");}
        checkpoint={cursor:next,done:next===null};
      }
    });
  }
  const first=await run();
  assert.equal(first.state,"unavailable");
  assert.equal(checkpoint.cursor,"250");
  [writer,reader]=login();
  const again=await run(2);
  assert.equal(again.duplicates,250);
  assert.equal(again.state,"paused");
  const last=await run();
  assert.equal(last.state,"complete");
  assert.equal(first.inserted+again.inserted+last.inserted,snapshot.length);
  assert(checkpoint.done);
  console.log("Imported 5,000 turns, safely retried 250 after reconnecting.");
  assert.equal(writer.indexHistory(),5000);
  [writer,reader]=login();
  const result=reader.trail("今天，我把店里的钥匙交了。");
  assert(reader.isCurrent(result));
  assert.equal(result.reason,"related");
  assert.deepEqual([...result.evidence].sort((a,b)=>a.at-b.at).map(row=>row.text),[...special.values()]);
  console.log("Reopened in another app, three dated leads for review. No labels.");
  writer.revoke();
  assert(!reader.isCurrent(result));
  assert.deepEqual(reader.trail("钥匙").evidence,[]);
  console.log("Source revoked. The previous read and a new query both release nothing.");
}finally{
  store?.close();
  key.fill(0);
  rmSync(root,{recursive:true,force:true});
}
