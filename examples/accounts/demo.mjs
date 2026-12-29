// Run after npm run build on Node 24. No credentials, network or real data.
// These are the *results* of a host identity check, never request parameters.
// In production look up the active login, verified linking decision, product
// and workspace on the server for each request. Never accept an ID from an agent.
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomBytes} from "node:crypto";
import {createAgentMemory} from "here-evidence-memory/agent";
import {openSQLiteStore} from "here-evidence-memory/sqlite";

const products=["journal","companion","assistant"];
const linked=new Map([
  ["journal",new Map([["J71","subject-32"]])],
  ["companion",new Map([["C21","subject-32"]])],
  ["assistant",new Map([["A94","subject-32"],["A28","subject-74"]])]
]);
const root=mkdtempSync(join(tmpdir(),"account-demo-"));
const options={filename:join(root,"agent.db"),key:randomBytes(32),layout:"compact"};
let store,memory;
function restart(){
  store?.close();
  store=openSQLiteStore(options);
  memory=createAgentMemory({store});
}
function login(product,subject,space="personal"){
  const userId=linked.get(product)?.get(subject);
  if(!userId)throw Error("No verified link");
  const app=memory.forProduct({tenantId:"demo",userId,product,space});
  let signedIn=true;
  const chat=app.conversation(()=>signedIn);
  // These controls are internal host code. Do not return the app or chat to a client.
  return {app,chat,logout(){signedIn=false;chat.close();}};
}
function authorize({app}){
  // Simulate an explicit approval from this verified settings screen.
  const seen=app.status();
  assert(!seen.enabled);
  app.grant(seen.revision);
}
const q="How do I prefer to organize my files?";
const settings={trace:{topic:"filing",maxReads:32},packet:{maxBytes:512}};
try{
  restart();
  const journal=login(products[0],"J71");
  const listener=login(products[1],"C21");
  const planner=login(products[2],"A94");
  assert.throws(()=>login("assistant","J71"),/No verified link/);
  authorize(journal);authorize(listener);
  // A personal filing preference changes. Two products contributed at different times.
  const now=Date.now();
  for(const [app,at,text] of [
    [journal.app,now-7*86400000,"I prefer to organize my files by event."],
    [listener.app,now-60000,"I now prefer to organize my files by date."]
  ]){
    assert.equal(app.remember({sessionId:"one",turnId:"one",at,text,factKey:"filing"}),"ok");
  }
  assert.equal(planner.chat.receive(q,settings).action,"unavailable");
  for(const login of [journal,listener,planner])login.logout();

  restart();
  const fresh=login("assistant","A94");
  assert(!fresh.app.status().enabled);
  authorize(fresh);
  const seen=fresh.chat.receive(q,settings);
  assert.equal(seen.action,"recall");
  assert.deepEqual(seen.packet.evidence.map(x=>x.product),["companion","journal"]);
  assert.match(seen.packet.evidence[0].text,/by date/);
  for(const [subject,space] of [["A94","work"],["A28","personal"]]){
    const isolated=login("assistant",subject,space);
    authorize(isolated);
    assert.equal(isolated.chat.receive(q,settings).action,"empty");
    isolated.logout();
  }
  // A pause does not update the database. It still invalidates a pending reply.
  assert.equal(fresh.chat.receive("Please don't mention this today.").action,"pause");
  assert(!seen.isCurrent());
  const inflight=fresh.chat.receive(q,settings);
  assert(inflight.isCurrent());
  const owner=login("companion","C21");
  owner.app.revoke(owner.app.status().revision);
  assert(!inflight.isCurrent());
  // The old preference survives in the journal. It cannot prove the current one.
  const surviving=fresh.app.trace(q,settings.trace);
  assert.equal(surviving.evidence.length,1);
  assert.equal(surviving.reason,"erased");
  assert.equal(fresh.app.packet(surviving).text,"");
  fresh.logout();owner.logout();

  restart();
  assert.equal(login("companion","C21").app.status().enabled,false);
  assert.equal(login("assistant","A94").chat.receive(q,settings).action,"empty");
  console.log("OK: three apps, fresh sign-ins, two people, two spaces, correction, pause and revocation");
}finally{
  store?.close();
  options.key.fill(0);
  rmSync(root,{recursive:true,force:true});
}
