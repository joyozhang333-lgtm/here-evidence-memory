// Optional upgrade and rollback exercise. Point to an installed copy of 0.6.4.
// Both versions touch a brand-new temporary database of fictional rows only.
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {randomBytes} from "node:crypto";
import {tmpdir} from "node:os";
import {DatabaseSync} from "node:sqlite";
import {openSQLiteStore} from "../../adapters/sqlite.mjs";
import {createAgentMemory} from "../../dist/agent.js";
const base=process.argv[2];
if(!base)throw Error("Expected an installed here-evidence-memory 0.6.4 directory");
const old=JSON.parse(readFileSync(join(base,"package.json")));
assert.equal(old.name,"here-evidence-memory");
assert.equal(old.version,"0.6.4");
const previous=path=>import(pathToFileURL(resolve(base,path)));
const {openSQLiteStore:openPrevious}=await previous("adapters/sqlite.mjs");
const {createAgentMemory:createPrevious}=await previous("dist/agent.js");
const root=mkdtempSync(join(tmpdir(),"memory-upgrade-"));
const filename=join(root,"sample.sqlite");
const opts={filename,key:randomBytes(32),layout:"compact"};
const owner={tenantId:"org",userId:"member",space:"own"};
const source={...owner,product:"journal"},reader={...owner,product:"assistant"};
const cfg={products:["journal"],isActive:()=>true,dimensions:2,encode:({texts})=>texts.map(()=>[0,1]),
  snapshot:{maxBytes:4096,encoderId:"sample-compatibility-1"}};
let time=100,clock=()=>time;
const using=(store,create)=>create({store,clock});
const doc=(turnId,text)=>({turnId,sessionId:"private",text});
const count=()=>{
  const db=new DatabaseSync(filename,{readOnly:true});
  try{return db.prepare("SELECT COUNT(*) n FROM hem_finder_snapshots").get().n;}
  finally{db.close();}
};
try{
  const before=openPrevious(opts);
  try{
    const sdk=using(before,createPrevious);
    const journal=sdk.forProduct(source);
    journal.grant();
    sdk.forProduct(reader).grant();
    assert.equal(journal.remember(doc("a","I need time to decide about the garden.")),"ok");
    journal.indexHistory();
  }finally{before.close();}
  const now=openSQLiteStore(opts);
  try{
    const app=using(now,createAgentMemory).forProduct(reader);
    const f=app.localFinder(cfg);
    assert.equal((await f.prepare({maxReads:1})).added,1);
    assert.equal(f.save().state,"ok");
    f.close();
    assert.equal(count(),1);
    const rollback=openPrevious(opts);
    try{
      const journal=using(rollback,createPrevious).forProduct(source);
      time++;
      assert.equal(journal.remember(doc("b","I decided to rent a plot.")),"ok");
      const g=app.localFinder(cfg);
      const built=await g.prepare({maxReads:1});
      assert.deepEqual([built.restored,built.added,built.readCount],[1,1,1]);
      assert.equal(g.save().state,"ok");
      const leads=await g.find("What did I decide?",{maxReads:2});
      assert.equal(leads.readCount,2);
      assert(app.isCurrent(leads));
      time++;
      journal.revoke();
      assert.equal(count(),0);
      assert(!app.isCurrent(leads));
      assert.equal(g.save().state,"stale");
      journal.grant();
      assert.equal((await g.find("What did I decide?",{maxReads:2})).state,"stale");
      const h=app.localFinder(cfg);
      const empty=await h.prepare({maxReads:0});
      assert.deepEqual([empty.state,empty.indexed,empty.restored],["ok",0,0]);
      h.close();
      console.log("0.6.4 initial write, upgrade, rollback append, revoke, regrant and stale receipts checked.");
    }finally{rollback.close();}
  }finally{now.close();}
}finally{opts.key.fill(0);rmSync(root,{recursive:true,force:true});}
