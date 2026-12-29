// Fictional oracle. The fixture simulates a person who already knows which
// two messages concern each event. Neither the encoder nor the retriever gets
// those answers. Only the evaluation and the simulated selections can see them.
import assert from "node:assert/strict";
import {randomBytes,randomUUID} from "node:crypto";
import {mkdtempSync,rmSync,statSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {openEncoder} from "./encoder.mjs";
import {openSQLiteStore} from "../../adapters/sqlite.mjs";
import {createAgentMemory} from "../../dist/agent.js";
import {stories,positions,names,rows,clock,ref,numbers,person,unknown} from "../which-story/fixture.mjs";

const [directory,out,option]=process.argv.slice(2);
assert(option===undefined||option==="--scan");
if(!directory||!out)throw Error("Usage: node examples/compact-search/connections.mjs BGE_DIR NEW_RESULTS_JSON [--scan]");
const dir=mkdtempSync(join(tmpdir(),"meetanew-reopen-"));
const filename=join(dir,"synthetic.sqlite"),key=randomBytes(32);
const encoder=openEncoder({directory,model:"bge-zh",python:process.env.PYTHON??"python3"});
const open=()=>{
  const store=openSQLiteStore({filename,key,layout:"compact"});
  const memory=createAgentMemory({store,clock});
  const apps=names.map(product=>memory.forProduct({...person,product}));
  return {store,apps,memory};
};
const topics=stories.map(()=>randomUUID());
const question="我想核对当时的原话。";
const stats=list=>{
  const sorted=list.slice().sort((a,b)=>a-b);
  return {n:list.length,p50:+sorted[Math.ceil(.5*list.length)-1].toFixed(3),p95:+sorted[Math.ceil(.95*list.length)-1].toFixed(3)};
};
const original=({text,at,product})=>({text,at,product});
const timeline=i=>positions(i).slice(0,2).map(id=>original(rows[id]));
const settings={which:"all",maxReads:2};
const quote=(app,i,signedIn)=>{
  const {product,text,sessionId,turnId,at}=rows[i];
  const receipt=option==="--scan"
    ?app.findQuotes(question,{containing:[text],products:[product],maxReads:rows.length})
    :app.revisit({product,sessionId,turnId,at},{signedIn});
  assert.equal(receipt.state,"ok");
  const index=receipt.evidence.findIndex(row=>ref(row)===ref(rows[i]));
  assert(index>=0);
  return {receipt,index};
};
function populate(){
  const {memory,store,apps}=open();
  let active=true,selectionReads=0,connectionMs=0;
  const signedIn=()=>active;
  try{
    for(const app of apps)app.grant();
    for(const {product,factKey,...turn} of rows){
      assert.equal(apps[names.indexOf(product)].remember(turn),"ok");
    }
    // The source application supplies no thread IDs during ingestion.
    const review=apps[0];
    assert.equal(review.conversation(signedIn).originals(topics[0],settings).action,"empty");
    const started=performance.now();
    for(const i of stories.keys()){
      const picks=positions(i).slice(0,2).map(id=>quote(review,id,signedIn));
      for(const {receipt,index} of picks){
        selectionReads+=receipt.readCount;
        assert(!receipt.evidence[index].factKey);
      }
      memory.confirmConnection(person,picks,{topic:topics[i],signedIn});
      assert(!review.isCurrent(picks[0].receipt));
    }
    connectionMs=+(performance.now()-started).toFixed(3);
  }finally{active=false;store.close();}
  if(!option)assert.equal(selectionReads,2*topics.length);
  return {selection:option?"unindexed-literal":"known-source",people:1,products:names.length,turns:rows.length,ownerConfirmedPairs:topics.length,
    selectionReads,connectionMs,linkedSourceFileBytes:statSync(filename).size};
}

async function run(){
  const setup=populate();
  // Open a new login on a different product. No vector index is needed for
  // direct history. If it is wanted, build it AFTER the association edits.
  const {store,apps}=open();
  let online=true;
  const reader=apps[2],signedIn=()=>online;
  const chat=reader.conversation(signedIn);
  const finder=reader.localFinder({products:names,dimensions:encoder.dimensions,bits:2,batchSize:32,
    isActive:signedIn,similarity:"adaptive",encode:encoder.encode});
  const statsKnown=[];
  const known=i=>{
    const start=performance.now();
    const view=chat.originals(topics[i],settings),quotes=view.read();
    statsKnown.push(performance.now()-start);
    assert.equal(view.readCount,2);
    assert.deepEqual(quotes,timeline(i));
    return view;
  };
  try{
    for(const i of stories.keys())known(i);
    const knownHistory={...stats(statsKnown),sourceReadsPerView:2,promptTokens:0};
    const built=await finder.prepare({maxReads:rows.length});
    assert.equal(built.added,rows.length);
    const questions=stories.flatMap(s=>[s[3],s[5]]).concat(unknown);
    const counts={questions:48,bothInFive:0,firstIsOneOfPair:0,eitherInFive:0,
      firstIsDifferentPerson:0,pairsRecoveredAfterCorrectChoice:0,unsupported:unknown.length,
      unsupportedWithCandidates:0,unsupportedWithOtherLinkedStories:0};
    for(const [j,q] of questions.entries()){
      const r=await finder.find(q,{limit:5,maxReads:12,maxChars:2400});
      assert.equal(r.state,"ok");assert(r.readCount<=12&&reader.isCurrent(r));
      if(j>=48){
        counts.unsupportedWithCandidates+=Number(r.evidence.length>0);
        counts.unsupportedWithOtherLinkedStories+=Number(r.evidence.some(row=>row.factKey));
        continue;
      }
      const i=Math.floor(j/2),[a,b,other]=positions(i);
      const ids=r.evidence.map(x=>numbers.get(ref(x)));
      counts.bothInFive+=Number(ids.includes(a)&&ids.includes(b));
      counts.firstIsOneOfPair+=Number([a,b].includes(ids[0]));
      counts.firstIsDifferentPerson+=Number(ids[0]===other);
      // Explicit oracle selection. A similar message or a stored key does
      // not prove relevance. Never turn this into an automatic choice.
      const choice=ids.findIndex(id=>id===a||id===b);
      if(choice<0)continue;
      counts.eitherInFive++;
      const topic=r.evidence[choice].factKey;
      assert.equal(topic,topics[i]);
      const view=chat.originals(topic,settings);
      assert.equal(view.readCount,2);
      assert.deepEqual(view.read(),timeline(i));
      counts.pairsRecoveredAfterCorrectChoice++;
    }
    const view=known(0);
    online=false;
    assert.equal(view.read(),null);
    finder.close();
    // A separate fresh login withdraws one source. Its old words never
    // reappear after granting again. The other product remains independent.
    const app=apps[1],check=app.conversation(()=>true);
    const prior=check.originals(topics[0],settings);
    assert.deepEqual(prior.read(),timeline(0));
    apps[0].revoke();
    assert.equal(prior.read(),null);
    apps[0].grant();
    assert.deepEqual(check.originals(topics[0],settings).read(),timeline(0).filter(row=>row.product!==names[0]));
    check.close();
    return {scope:"Fictional 5000. Pairs confirmed by an oracle. The final choice is also an oracle, not automatic recall.",
      setup,knownHistory,semantic:counts};
  }finally{online=false;finder.close();chat.close();store.close();}
}
try{
  const data=await run();
  writeFileSync(out,JSON.stringify(data,null,2)+"\n",{flag:"wx"});
  console.log(JSON.stringify(data));
}finally{encoder.close();rmSync(dir,{force:true,recursive:true});}
