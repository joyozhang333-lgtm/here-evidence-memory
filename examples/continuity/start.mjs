// Run with Node.js 24. Only local synthetic turns. No remote model or API.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {mkdtempSync,rmSync,statSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {performance} from "node:perf_hooks";
import {createAgentMemory} from "../../dist/agent.js";
import {openSQLiteStore} from "../../adapters/sqlite.mjs";
import {plot,outcomeReview} from "../../site/longitudinal.js";

const args=process.argv.slice(2),lang=args.includes("--en")?"en":"zh";
const t=(zh,en)=>lang==="zh"?zh:en;
const c=plot[lang],n=Number(args.find(x=>/^\d+$/.test(x))??5000);
assert(Number.isSafeInteger(n)&&n>=100&&n<=100000,"Use 100 to 100000 messages");
const owner={tenantId:"demo",userId:"reader",space:"choice"};
const directory=mkdtempSync(join(tmpdir(),"timeply-")),file=join(directory,"example.db"),key=randomBytes(32);
const topics=["goal","choice"];
let store,now=Date.parse("2025-01-06T20:00:00Z");
const date=s=>Date.parse("2025-"+s+"T12:00:00Z");
function launch(identity=owner){
  const memory=createAgentMemory({clock:()=>now,store});
  const open=product=>memory.forProduct({...identity,product});
  const journal=open("journal"),coach=open("coach"),review=open("review");
  return {memory,journal,coach,review,chat:review.conversation(()=>true)};
}
function reopen(){
  store?.close();
  store=openSQLiteStore({filename:file,layout:"compact",key,topicIndex:true,liveTopics:[...topics,"october-pickup"]});
  return launch();
}
function turn(at,text,num,factKey){
  return {at,text,turnId:"turn-"+num,sessionId:"session-"+Math.floor(num/8),factKey};
}
function importRows(app,items,factKey){
  // The app has a verified stream for this topic. Files may not set it.
  const real=items.map(({at,text,turnId,sessionId})=>({at,text,turnId,sessionId,role:"user"}));
  const preview=app.previewImport(real,{topicFor:()=>factKey});
  assert.equal(preview.eligible,items.length);
  return app.commitImport(preview);
}
function bytes(){
  return [file,file+"-wal",file+"-shm"].reduce((acc,f)=>acc+(existsSync(f)?statSync(f).size:0),0);
}
function test(){
  const a=reopen();
  for(const app of [a.journal,a.coach,a.review])app.grant();
  assert.equal(a.journal.remember(turn(date("01-04"),c.words[0],0,"choice")),"ok");
  assert.equal(a.coach.remember(turn(date("01-06"),c.words[1],1,"goal")),"ok");
  const from=JSON.parse(JSON.stringify(a.chat.compare({topics,maxReads:2}).read().mark));
  assert(c.words.every(text=>!JSON.stringify(from).includes(text)));
  a.chat.close();
  now=date("12-11");
  const b=reopen();
  // Every intervening turn here is a topic check-in. The UI uses unrelated
  // filler instead. Timestamps increase even when an import is out of order.
  const work=[[],[]];
  for(let i=2;i<n-2;i++){
    const label=i%64+1;
    const text=i%2?t("练习册第 "+label+" 页，我画了一条线。","I marked page "+label+" in my practice book."):
      t("今天的选择写在笔记本第 "+label+" 页。","I put a note about today’s choice on page "+label+".");
    work[i%2].push(turn(date("01-07")+i*55000,text,i));
  }
  let imported=0;
  const ingestion=performance.now();
  for(const [j,app] of [b.journal,b.coach].entries()){
    const subject=j===0?"choice":"goal";
    for(let start=0;start<work[j].length;start+=1000){
      const chunk=work[j].slice(start,start+1000).reverse();
      const first=importRows(app,chunk,subject);
      assert.equal(first.inserted,chunk.length);
      imported+=first.inserted;
      assert.equal(importRows(app,chunk,subject).inserted,0);
    }
  }
  assert.equal(imported,n-4);
  assert.equal(b.coach.remember(turn(date("04-17"),c.words[2],n-2,"goal")),"ok");
  assert.equal(b.journal.remember(turn(date("10-12"),c.words[3],n-1,"choice")),"ok");
  const ingestMs=performance.now()-ingestion;
  const index=performance.now();
  const toIndex=[b.journal,b.coach].reduce((sum,app)=>sum+app.indexHistory({endpoints:true,maxBytes:n*500}),0);
  assert.equal(toIndex,n);
  b.chat.close();
  store.close();store=undefined;
  const indexMs=performance.now()-index;
  const sqliteBytes=bytes();
  const c0=performance.now();
  const w=reopen();
  const input={topics,from,maxReads:4};
  const lookup=w.chat.compare(input),result=lookup.read();
  const reopenAndCompareMs=performance.now()-c0;
  assert.equal(lookup.action,"show");
  assert(result.changed&&lookup.readCount===4);
  const [g,d]=result.entries;
  assert.deepEqual([d.previous.text,g.previous.text,g.latest.text,d.latest.text],c.words);
  const warm=[];
  for(let i=0;i<30;i++){
    const t0=performance.now(),v=w.chat.compare(input),value=v.read();
    warm.push(performance.now()-t0);assert(value?.changed&&v.readCount===4);
  }
  warm.sort((a,b)=>a-b);
  assert.equal(w.chat.compare({...input,maxReads:3}).action,"refine");
  const expired=w.chat.guard({topics,from,maxAgeMs:365*86400000,maxReads:2});
  assert.equal(expired.action,"recheck");
  assert.equal(expired.readCount,1);
  assert(!expired.isCurrent());
  const absent=w.chat.originals("october-pickup",{maxReads:1});
  assert.equal(absent.action,"empty");
  const unavailable=launch({...owner,userId:"other"}).chat.compare(input);
  assert.equal(unavailable.read(),null);
  const search=w.review.findQuotes(t("那堂课呢？","What about that class?"),{
    containing:[t("才想起","I remembered")],limit:1,maxReads:8
  });
  const linked=w.chat.reconnect(search,{maxReads:12});
  assert.equal(linked.action,"show");
  assert.equal(linked.read()[0].latest.text,c.words[3]);
  // The following new turns occur after all timed and disk measurements.
  const outcome=outcomeReview(w,lang);
  assert.equal(outcome.report().text,c.report);
  const correction=outcome.correct();
  assert.deepEqual(correction,{text:c.correction,stopped:true,guardReads:1,reads:2});
  const pending=w.chat.guard({topics,from:result.mark,maxAgeMs:86400000,maxReads:2});
  assert(pending.isCurrent());
  assert.equal(w.review.remember(turn(now,c.revision,n,"goal")),"ok");
  assert(!pending.isCurrent());
  const approval=w.chat.compare({topics,from:result.mark,maxReads:6});
  assert.equal(approval.read().entries[0].latest.text,c.revision);
  w.journal.revoke();
  assert.equal(approval.read(),null);
  w.chat.close();
  // A separate archive has an owner-opened boundary. The same setting
  // survives a new application process opening the database.
  const space={...owner,space:"voice-note"};
  const archive=launch(space);
  archive.journal.grant();archive.review.grant();
  archive.journal.remember(turn(date("03-11"),c.quiet,1,"note"));
  archive.memory.setRecallMode(space,"on-request",archive.journal.status().revision);
  archive.chat.close();
  reopen().chat.close();
  const second=launch(space);
  const silent=second.review.trace(c.trigger,{topic:"note",maxReads:1});
  assert.equal(silent.state,"private");assert.equal(silent.readCount,0);
  const privateView=second.chat.originals("note",{maxReads:1});
  assert.equal(privateView.read()[0].text,c.quiet);
  second.journal.revoke();
  assert.equal(privateView.read(),null);
  const ms=x=>Number(x.toFixed(3));
  return {lang,records:n,imported,repeatInserted:0,apps:3,topics:2,sqliteBytes,
    ingestWithReplayMs:ms(ingestMs),indexAndCloseMs:ms(indexMs),reopenAndCompareMs:ms(reopenAndCompareMs),
    warmRuns:warm.length,warmMedianMs:ms((warm[14]+warm[15])/2),
    compareReads:lookup.readCount,linkedReads:linked.readCount,guardReads:expired.readCount,
    oldPromptStopped:true,unknownOutcome:absent.action,correctedDraftStopped:correction.stopped,otherAccountBlocked:true,logoutAndReopen:true,
    automaticReads:silent.readCount,ownerReads:privateView.readCount,revokedViewBlocked:true};
}
try{
  const result=test();
  if(args.includes("--json"))console.log(JSON.stringify(result));
  else {
    console.log("Timeply · "+t("一次跨月复盘","A year in review"));
    console.log(t("三款模拟应用，关库重开。读取以下四句原话。","Three simulated apps. Database reopened. Four sources read."));
    for(const [i,text] of c.words.entries())console.log(c.months[i]+"  "+text);
    console.log(t("旧提醒已拦下。还没有她实际去接弟弟的记录。","Old prompt stopped. No confirmed pickup."));
    console.log(t("补充记录 · ","First account · ")+c.report);
    console.log(t("本人更正 · ","Owner correction · ")+c.correction);
    console.log(t("基于旧说法的草稿已拦下。","The draft based on the earlier account was stopped."));
    console.log(t("私人留言由本人打开。自动查阅 0 句，本人查看 1 句，撤回后旧页面失效。",
      "Private note. Automatic reads 0. Owner reads 1. Old view expired after revocation."));
    console.log(JSON.stringify(result,null,2));
  }
}finally{
  store?.close();
  key.fill(0);
  rmSync(directory,{recursive:true,force:true});
}
