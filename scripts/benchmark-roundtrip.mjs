// Storage and identity regression, not a language-understanding benchmark.
// Each synthetic round consists of a user entry and a contradictory assistant
// reply. The supplied pair of literal clues identifies exactly one user turn.
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,statSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomBytes} from "node:crypto";
import {createAgentMemory} from "here-evidence-memory/agent";
import {openSQLiteStore} from "here-evidence-memory/sqlite";

const root=mkdtempSync(join(tmpdir(),"meetanew-roundtrip-"));
const filename=join(root,"store.sqlite"),key=randomBytes(32);
const productNames=["notebook","companion","planner"];
// Only a server can establish this binding. No phone numbers or client claims.
const primary=Object.freeze({tenantId:"fixture",userId:"member",space:"personal"});
const controls=[{...primary,userId:"other"},{...primary,space:"work"},{...primary,tenantId:"other"}];
const start=Date.UTC(2024,0,1);
const clock=()=>Date.UTC(2026,0,1);
const session=i=>Math.floor(i/20);
const writer=i=>session(i)%productNames.length;
function sample(i){
  // 50 rooms and 100 cases. No single room or case is a unique identifier
  // in either checkpoint. A shuffle separates nearby room/case pairs.
  const k=(i*2371)%5000;
  const containing=[(100+Math.floor(k/100))+"号展厅",(200+k%100)+"号展柜"];
  const where=containing.join("的");
  const object=["旧闹钟","瓷盘","漆盒","手摇风琴","挂毯","陶罐","木雕"][i%7];
  const text=i%2?where+"，我决定保留"+object+"。":where+"，我决定撤下"+object+"。";
  const wrong=where+"，你的决定是"+(i%2?"撤下":"保留")+object+"。";
  // Product-local IDs intentionally collide across apps. No global IDs,
  // tags, expected labels or ingestion positions are supplied to the lookup.
  const local={sessionId:"visit-"+Math.floor(session(i)/3),at:start+i*60000};
  const user={...local,turnId:"u"+(i%20),text,role:"user"};
  return {containing,user,assistant:{...local,at:local.at+1000,turnId:"a"+(i%20),text:wrong,role:"assistant"}};
}
function login(){
  const store=openSQLiteStore({filename,key,layout:"compact"});
  const m=createAgentMemory({store,clock});
  return {
    open:(i,scope=primary)=>m.forProduct({...scope,product:productNames[i]}),
    close:()=>store.close()
  };
}
function step(work){
  const client=login();
  try{return work(client.open);}finally{client.close();}
}
const question="我在这个展柜的原话是什么？";
const query=(reader,i)=>reader.findQuotes(question,{containing:sample(i).containing,maxReads:64});
function check(receipt,i){
  const {user}=sample(i);
  assert.equal(receipt.state,"ok");
  assert.equal(receipt.evidence.length,1);
  assert.equal(receipt.omittedForBudget,0);
  const [found]=receipt.evidence;
  for(const k of ["text","at","sessionId","turnId"])assert.equal(found[k],user[k]);
  assert.equal(found.product,productNames[writer(i)]);
  assert.equal(found.factKey,undefined);
  assert(receipt.readCount>=1&&receipt.readCount<=64);
}
const results=[];
try{
  step(open=>{
    for(let p=0;p<3;p++)open(p).grant();
    for(const [i,owner] of controls.entries()){
      const writer=open(0,owner),reader=open(2,owner);
      writer.grant();reader.grant();
      const {user}=sample(0);
      const {at,sessionId,turnId}=user;
      assert.equal(writer.remember({at,sessionId,turnId,text:user.text+"独立记录"+i+"。"}),"ok");
    }
  });
  let inserted=0,excluded=0,duplicates=0;
  for(const n of [1000,5000]){
    // Reopen once per visit. For each visit replay exactly the same import.
    for(let i=inserted;i<n;i+=20){
      const batch=[];
      for(let j=i;j<i+20;j++){
        const {user,assistant}=sample(j);
        batch.push(user,assistant);
      }
      step(open=>{
        const app=open(writer(i));
        const report=app.previewImport(batch);
        assert.equal(report.examined,40);
        assert.equal(report.skipped.nonUser,20);
        assert.equal(report.eligible,20);
        excluded+=report.skipped.nonUser;
        const committed=app.commitImport(report);
        assert.equal(committed.inserted,20);
        inserted+=committed.inserted;
        const retry=app.commitImport(app.previewImport(batch));
        assert.equal(retry.inserted,0);
        assert.equal(retry.duplicates,20);
        duplicates+=retry.duplicates;
      });
    }
    assert.equal(inserted,n);assert.equal(excluded,n);assert.equal(duplicates,n);
    assert.equal(step(open=>productNames.reduce((sum,_,p)=>sum+open(p).indexHistory(),0)),n);
    const db=new DatabaseSync(filename,{readOnly:true});
    let indexBytes;
    try{indexBytes=db.prepare("SELECT sum(length(sealed)) AS n FROM hem_lexical").get().n;}
    finally{db.close();}
    const fileBytes=statSync(filename).size;
    let recovered=0,highestReads=0;
    // Every lookup is in a different product from its writer. Repeat the
    // first thousand after the archive grows. No one-time warm in-memory copy.
    for(let start=0;start<n;start+=100)step(open=>{
      const apps=productNames.map((_,j)=>open(j));
      for(let i=start;i<start+100;i++){
        const reader=apps[(writer(i)+1)%3];
        const receipt=query(reader,i);
        assert(reader.isCurrent(receipt));
        check(receipt,i);
        highestReads=Math.max(highestReads,receipt.readCount);
        recovered++;
      }
    });
    step(open=>{
      for(const [i,owner] of controls.entries()){
        const {evidence}=query(open(2,owner),0);
        assert.deepEqual(evidence.map(r=>r.text),[sample(0).user.text+"独立记录"+i+"。"]);
        assert.equal(query(open(2,owner),1).evidence.length,0);
      }
    });
    assert.equal(recovered,n);
    results.push({rounds:n,messages:2*n,visits:n/20,inserted,excluded,duplicates,recovered,highestReads,indexBytes,fileBytes});
  }
  step(open=>{
    const reader=open(1),origin=open(0);
    const old=query(reader,0);
    check(old,0);
    origin.revoke();
    assert(!reader.isCurrent(old));
  });
  step(open=>{
    const reader=open(1);
    assert(!open(0).status().enabled);
    assert.equal(query(reader,0).evidence.length,0);
    check(query(reader,40),40);
    assert.equal(query(open(2,controls[0]),0).evidence.length,1);
  });
  console.log(JSON.stringify({results,controls:controls.length,withdrawal:true,modelCalls:0}));
}finally{rmSync(root,{recursive:true,force:true});}
