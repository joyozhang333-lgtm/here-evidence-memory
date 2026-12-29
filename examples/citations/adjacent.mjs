// node examples/citations/adjacent.mjs after npm run build, Node 22.13+.
// Every grant, message and login is fictional. No account data or model calls.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createAgentMemory} from "here-evidence-memory/agent";
import {openSQLiteStore} from "here-evidence-memory/sqlite";

const directory=mkdtempSync(join(tmpdir(),"meetanew-desk-"));
const key=randomBytes(32); // Use your server's secure, persistent key store outside this demo.
const products=["journal","companion","planner"];
const owner={tenantId:"example",userId:"signed-in-account",space:"personal"};
const clock=()=>Date.UTC(2026,5,10);
function connect(){
  const store=openSQLiteStore({filename:join(directory,"quotes.db"),key,layout:"compact"});
  const memory=createAgentMemory({store,clock});
  return {store,apps:products.map(product=>memory.forProduct({...owner,product}))};
}
const start=Date.UTC(2024,3,10,12,7);
const lines=["我报名了木工课，想给女儿做张书桌。","那天我在门口站了一会儿，还是没进去。"];
const filler=["木工课换教室了。","周一有人来问木工课的报名时间。","书桌上的灯修好了。","读书会已经开始报名了。"];
const question="我报名的木工课，后来我去了吗？";
const containing=["报名","木工课","书桌"];

// This *source* ledger predates selection, redaction, export and import.
// It contains keys only and is scoped to the original account and session.
// Keep the original ordinal even when a message is not eligible for sharing.
const entry=i=>Object.freeze({turnId:"m"+i,at:start+i*60000});
const session=Array.from({length:20},(_,i)=>entry(i));
const positions=new Map(session.map((r,i)=>[r.turnId,{...r,position:i}]));
let signedIn=true,sourceAvailable=true;
function isAdjacent({product,sessionId,before,after}){
  if(!signedIn||!sourceAvailable||product!=="journal"||sessionId!=="s0")return false;
  const a=positions.get(before.turnId),b=positions.get(after.turnId);
  return a?.at===before.at&&b?.at===after.at&&b.position===a.position+1;
}
function reviewer({candidates}){
  // Synthetic stand-in for someone who has read both originals. A change
  // of subject or speaker, or a missing sentence, should return [].
  return candidates[0]?.text===lines[0]&&candidates[1]?.text===lines[1]?[0,1]:[];
}
try{
  const first=connect();
  try{
    for(const app of first.apps)app.grant(); // Each product was opted in separately.
    for(let start=0;start<5000;start+=500){
      const batches=products.map(()=>[]);
      for(let i=start;i<start+500;i++){
        const k=Math.floor(i/20);
        batches[k%3].push({...entry(i),sessionId:"s"+k,role:"user",text:lines[i]??filler[i%4]});
      }
      for(const [j,batch] of batches.entries()){
        const author=first.apps[j];
        const preview=author.previewImport(batch);
        // Production requires authorization for the selected import scope.
        assert.equal(author.commitImport(preview).inserted,batch.length);
      }
    }
    for(const app of first.apps)app.indexHistory({followUps:true});
  }finally{first.store.close();}

  const {store,apps:[journal,,reader]}=connect();
  try{
    // Two clues leave 1,250 matches. Never quietly raise a caller's budget.
    assert.equal(reader.findQuotes(question,{containing:containing.slice(0,2)}).state,"refine");
    const leads=reader.findQuotes(question,{containing});
    assert.equal(leads.readCount,1);
    assert.equal(leads.evidence.length,1);
    const options={isAdjacent,maxReads:2};
    const check=()=>reader.reviewAdjacent(leads,0,reviewer,options);
    const pair=await check();
    if(!signedIn||pair.reason!=="selected"||!reader.isCurrent(pair))throw Error("Withhold");
    const history=reader.packet(pair,{language:"zh",format:"history",maxBytes:320});
    if(!signedIn||history.reason!=="ready"||!reader.isCurrent(history))throw Error("Withhold");
    const proof=reader.cite(history,[1,2]);
    if(!signedIn||proof.reason!=="resolved"||!reader.isCurrent(proof))throw Error("Withhold");
    console.log(proof.evidence.map(row=>row.text).join("\n"));
    console.log("你说那天在门口站了一会儿，没进去。说的是这次木工课吗？");

    // The source learns that a message is missing. A previously resolved
    // pair must no longer render. Restoring access requires fresh review.
    sourceAvailable=false;
    assert(!reader.isCurrent(proof));
    sourceAvailable=true;
    assert(!reader.isCurrent(proof));
    const gap=await reader.reviewAdjacent(leads,0,()=>assert.fail("No review across a gap"),{
      ...options,isAdjacent:()=>false
    });
    assert.equal(gap.reason,"insufficient");
    const again=await check();
    assert.equal(again.reason,"selected");
    journal.revoke();
    assert(!reader.isCurrent(again));
    assert.equal(reader.packet(again).text,"");

    // Handle today's statement first, even when it changes the old story.
    const chat=reader.conversation(()=>signedIn);
    const now=chat.receive("后来我又去了。那张书桌是我和女儿一起做的。");
    assert.equal(now.action,"listen");
    assert(!now.packet);
    const listen=chat.receive("你记得我现在喜欢什么吗？",{listenOnly:true});
    assert.equal(listen.action,"listen");
    assert(!now.isCurrent());
    signedIn=false;
    assert(!listen.isCurrent());
    assert(!now.isCurrent());
    chat.close();
    console.log("Checked gaps, revocation, new information and sign-out.");
  }finally{store.close();}
}finally{rmSync(directory,{recursive:true,force:true});}
