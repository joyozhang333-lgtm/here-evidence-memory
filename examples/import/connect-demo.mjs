// Run only on this synthetic account with the included candidate SDK.
// In a real integration the server authenticates the login, resolves each
// signed selection to a source and supplies an opaque thread identifier.
import {randomBytes,randomUUID} from "node:crypto";
import {createAgentMemory} from "here-evidence-memory/agent";
import {openSQLiteStore} from "here-evidence-memory/sqlite";
import {strict as assert} from "node:assert";

const owner={tenantId:"example",userId:"one",space:"personal"};
const now=Date.UTC(2026,11,1);
const key=randomBytes(32);
const store=openSQLiteStore({filename:":memory:",layout:"compact",key});
const memory=createAgentMemory({clock:()=>now,store});
const client=product=>memory.forProduct({...owner,product});
const topic=randomUUID();
const sources=[
  ["journal",0,"每天睡前，提醒我读十分钟书吧。"],
  ["companion",6,"最近下夜班太晚，先把这个习惯停一阵。"],
  ["planner",10,"只在今晚提醒我一次，明天不用。"]
].map(([product,month,text])=>({product,at:Date.UTC(2026,month,9),sessionId:"sample",turnId:"one",text}));
try{
  // The products reuse IDs. An authenticated product is part of each address.
  for(const {product} of sources)client(product).grant();
  const importOne=({product,...row})=>{
    const app=client(product);
    const preview=app.previewImport([{...row,role:"user"}]);
    assert.equal(preview.eligible,1);
    return app.commitImport(preview);
  };
  for(const source of sources)assert.equal(importOne(source).inserted,1);

  let generation=1;
  const login=id=>()=>id===generation;
  const signedIn=login(1),app=client("journal");
  // Simulate the owner choosing all three from an authenticated list.
  // No search, model or untrusted file supplies the link.
  const picks=sources.map(({product,sessionId,turnId,at})=>{
    const receipt=app.revisit({product,sessionId,turnId,at},{signedIn});
    assert.equal(receipt.readCount,1);
    assert(app.isCurrent(receipt));
    return {receipt,index:0};
  });
  memory.confirmConnection(owner,picks,{topic,signedIn});
  assert(picks.every(p=>!app.isCurrent(p.receipt)));
  for(const source of sources)assert.equal(importOne(source).duplicates,1);

  generation++;
  const other=client("planner").conversation(login(2));
  const view=other.originals(topic,{which:"all",maxReads:3});
  assert.equal(view.readCount,3);
  assert.deepEqual(view.read().map(row=>row.text),sources.map(s=>s.text));
  client("companion").revoke();
  assert.equal(view.read(),null);
  const remaining=other.originals(topic,{which:"all",maxReads:2});
  assert.deepEqual(remaining.read().map(row=>row.product),["journal","planner"]);
  generation++;
  assert.equal(remaining.read(),null);
  other.close();
  console.log("Linked three selected originals. Reimport preserved the link. Revoke left two. Logout retired the view.");
}finally{store.close();key.fill(0);}
