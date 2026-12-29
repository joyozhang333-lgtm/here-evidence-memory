// Run offline on Node.js 20+. Fictional products and UI events. Replace
// session and source metadata with authenticated, owner-scoped host queries.
import {strict as assert} from "node:assert";
import {createAgentMemory} from "here-evidence-memory/agent";
import {replyReader} from "./reader.mjs";

const owner={tenantId:"demo",space:"personal",userId:"one"};
const identity={...owner,product:"planner"};
const clock=()=>Date.UTC(2026,11,1);
const memory=createAgentMemory({clock});
const products=["journal","companion","planner"];
const [journal,companion,planner]=products.map(product=>memory.forProduct({...owner,product}));
for(const app of [journal,companion,planner])app.grant();

const parent={...owner,product:"journal",sessionId:"march",turnId:"1",at:Date.UTC(2026,2,1)};
const reply={...owner,product:"companion",sessionId:"october",turnId:"1",at:Date.UTC(2026,9,1)};
assert.equal(journal.remember({...parent,text:"我准备把奶奶留下的缝纫机卖了。"}),"ok");
assert.equal(companion.remember({...reply,text:"拿到门口又舍不得了。现在它在我工作室。"}),"ok");

// Only the source app knows that the person selected Reply. This map holds
// no message text. A real source must also check both current authorizations,
// uniqueness, hidden turns and edits. An export is not a trusted reply index.
const key=({tenantId,userId,space},{product,sessionId,turnId,at})=>
  JSON.stringify([tenantId,userId,space,product,sessionId,turnId,at]);
const replies=new Map([parent,reply].map(row=>[key(owner,row),{parent,reply}]));
let active=true,revision=1;
const browser=replyReader({
  memory,identity,products,clock,
  signedIn:login=>active&&login.userId===owner.userId&&login.tenantId===owner.tenantId&&
    login.space===owner.space&&login.product===identity.product,
  version:()=>revision,
  resolve:(login,row)=>replies.get(key(login,row))??null
});
try{
  const view=browser.inspect(parent);
  assert(view.open(0));
  const [{original,other}]=view.read();
  assert.equal(view.reads(),2);
  console.log(original.product,original.text);
  console.log(other.product,other.text);
  // End the source grant. Clear any UI, derived links and queues as well.
  companion.revoke();
  revision++;
  replies.clear();
  assert.equal(view.read(),null);
  console.log("Withdrawn · 2 original reads · 0 messages sent to a model");
}finally{
  active=false;
  browser.close();
}
