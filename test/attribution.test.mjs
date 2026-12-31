import test from "node:test";
import assert from "node:assert/strict";
import {createHash,randomBytes} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {isBuiltin} from "node:module";
import {createMemoryStore,createAgentMemory} from "here-evidence-memory/agent";
import {checkStatement} from "../examples/attribution/statement.mjs";

const sqlite=isBuiltin("node:sqlite");
const {openSQLiteStore}=sqlite?await import("here-evidence-memory/sqlite"):{};
const path=new URL("../examples/attribution/",import.meta.url);
const data=name=>readFileSync(new URL(name,path));
const study=JSON.parse(data("results.json"));
const families=JSON.parse(data("cases.json"));
const [question,action,yes,no,guess,opinion,otherDay,uncertain,withdrawal]=families[0];
const owner={tenantId:"one",userId:"parent",space:"private"};
const topic="the-teacher";
const entry=(text,at=10,id=at)=>({at,sessionId:"event",turnId:"e-"+id,text,factKey:topic});
function setup(store=createMemoryStore({topicIndex:true,endpointIndex:true})){
  const memory=createAgentMemory({store,clock:()=>1000});
  const bind=(product,identity={})=>memory.forProduct({...owner,...identity,product});
  const journal=bind("diary"),reader=bind("review");
  journal.grant();reader.grant();
  let live=true;
  const conversation=reader.conversation(()=>live);
  const begin=(options={})=>checkStatement({conversation,topic,question,...options});
  return {memory,journal,reader,conversation,bind,begin,logout:()=>{live=false}};
}
const report=({choices})=>choices.reported;

test("a reviewed affirmation or denial keeps the narrator’s complete words, date and origin",async()=>{
  for(const text of [yes,no]){
    const {journal,begin}=setup();
    journal.remember(entry(action,5));journal.remember(entry(text));
    const viewer=begin(),raw=viewer.inspect();
    assert.equal(raw.source.text,text);
    const choice=await viewer.classify(({source,choices,question:q})=>{
      assert.equal(q,question);assert.deepEqual(source,raw.source);
      assert(Object.isFrozen(source)&&Object.isFrozen(choices)&&Object.isFrozen(choices.reported));
      return choices.reported;
    });
    assert.equal(viewer.inspect(),null);
    const actual=choice.read();
    assert.deepEqual(actual,{basis:"reported",report:{at:10,product:"diary",text,question}});
    assert(Object.isFrozen(actual)&&Object.isFrozen(actual.report));
    assert(!JSON.stringify(choice).includes(text));
    assert(!("packet" in choice));
    viewer.close();assert.equal(choice.read(),null);
  }
});

test("a gesture, guesses, another person, other dates, uncertainty and retractions cannot supply a definite answer",async()=>{
  for(const [label,text] of Object.entries({action,guess,other:opinion,different:otherDay,unsure:uncertain,withdrawn:"女儿后来收回了自己的说法。"})){
    const {journal,begin}=setup();
    assert.equal(journal.remember(entry(text)),"ok");
    const checked=await begin().classify(({choices})=>choices[label]);
    assert.deepEqual(checked.read(),{basis:label,report:null});
    assert(!JSON.stringify(checked.read()).includes(text));
  }
});

test("no model score, serialized object, previous selection, default choice or error can stand in for the owner",async()=>{
  const {journal,begin}=setup();journal.remember(entry(yes));
  let old;
  const a=begin();
  assert.equal((await a.classify(({choices})=>{old=choices.reported;return null})).read(),null);
  for(const value of [1,8.2,true,"reported",{label:"reported"},null,old,undefined]){
    const result=await begin().classify(()=>value);
    assert.equal(result.state,"unavailable");assert.equal(result.read(),null);
  }
  const attempt=begin();
  assert.equal((await attempt.classify(async()=>{throw Error("exit")})).read(),null);
  assert.equal((await attempt.classify(report)).read(),null);
});

test("a correction that is private or skipped still ends the live reply without a write",async()=>{
  const {journal,conversation,begin}=setup();
  journal.remember(entry(yes));
  const approved=await begin().classify(report);
  assert(approved.read()?.report);
  const before=journal.status();
  const pause=conversation.receive(withdrawal,{private:true});
  assert.equal(pause.action,"pause");assert(!pause.packet);
  assert.equal(approved.read(),null);
  assert.deepEqual(journal.status(),before);
  const next=begin();
  assert.equal(next.inspect().source.text,yes);
  assert.equal((await next.classify(()=>null)).read(),null);
});

test("rechecking, signing out and closing the window invalidate pending choices",async()=>{
  for(const task of ["next","private","logout","close","delete","revoke","write"]){
    const {begin,journal,conversation,logout}=setup();
    journal.remember(entry(yes));
    const candidate=begin();
    let resume;
    const pending=candidate.classify(({choices})=>new Promise(r=>{resume=()=>r(choices.reported)}));
    assert.equal((await candidate.classify(report)).read(),null);
    if(task==="next")begin();
    if(task==="private")conversation.receive("今天只想说说。",{listenOnly:true});
    if(task==="logout")logout();
    if(task==="close")candidate.close();
    if(task==="delete")journal.forget("event","e-10");
    if(task==="revoke"){journal.revoke();journal.grant()}
    if(task==="write")journal.remember(entry(no,12));
    resume();
    assert.equal((await pending).read(),null,task);
  }
});

test("a later correction or retraction retires a checked source, even after deleting the correction",async()=>{
  const {journal,begin}=setup();
  journal.remember(entry(yes));
  const confirmed=await begin().classify(report);
  assert(confirmed.read()?.report);
  journal.remember(entry(no,11));
  assert.equal(confirmed.read(),null);
  journal.forget("event","e-11");
  assert.equal(confirmed.read(),null);
  const second=await begin().classify(report);
  assert(second.read()?.report);
  journal.revoke();journal.grant();
  assert.equal(second.read(),null);
});

test("a different account, same timestamp or insufficient read budget cannot release a partial source",async()=>{
  const {journal,bind,begin}=setup();
  journal.remember(entry(yes));
  const separate=bind("review",{userId:"other"});separate.grant();
  assert.equal(begin({conversation:separate.conversation(()=>true)}).inspect(),null);
  journal.remember(entry(no,10,2));assert.equal(begin().inspect(),null);
  const unindexed=setup(createMemoryStore());
  for(const [i,text] of [yes,no,opinion].entries())unindexed.journal.remember(entry(text,2+i));
  assert.equal(unindexed.begin().inspect(),null);
  assert.equal((await unindexed.begin().classify(report)).read(),null);
});

test("a missed deadline, host failure or a request during a live check ends the review",async()=>{
  const {begin,journal}=setup();journal.remember(entry(yes));
  for(const ttlMs of [0,-1,NaN,1.1,300001])assert.throws(()=>begin({ttlMs}),TypeError);
  const view=begin({ttlMs:12});await delay(20);
  assert.equal(view.inspect(),null);
  assert.equal((await view.classify(report)).read(),null);
  for(const originals of [()=>{throw Error("unavailable")},()=>({action:"show",read(){throw Error("unavailable")}})]){
    assert.equal(begin({conversation:{originals}}).inspect(),null);
  }
  let checking;
  checking=begin({conversation:{originals:()=>({action:"show",read(){
    checking.inspect();return [{text:yes}];
  }})}});
  assert.equal(checking.inspect(),null);
});

test("one device updates a source while a second reviews it on encrypted SQLite",{skip:!sqlite},async()=>{
  const root=mkdtempSync(join(tmpdir(),"timeply-speaker-"));
  const config={key:randomBytes(32),filename:join(root,"test.sqlite"),layout:"compact"};
  const first=openSQLiteStore(config),second=openSQLiteStore(config);
  try{
    const {begin,journal}=setup(first);
    const other=createAgentMemory({store:second,clock:()=>1000}).forProduct({...owner,product:"diary"});
    journal.remember(entry(yes));
    const before=await begin().classify(report);
    assert.equal(before.read().report.text,yes);
    assert.equal(other.remember(entry(no,20)),"ok");
    assert.equal(before.read(),null);
    const next=begin();
    assert.equal(next.inspect().source.text,no);
    other.forget("event","e-20");
    assert.equal((await next.classify(report)).read(),null);
  }finally{second.close();first.close();rmSync(root,{recursive:true,force:true})}
});

test("the twelve families and all 288 scores reproduce the reported thresholds and margins",()=>{
  for(const [name,hash] of Object.entries(study.files)){
    assert.equal(createHash("sha256").update(data(name==="reader.py"?"../continuity/reader.py":name)).digest("hex"),hash,name);
  }
  assert.equal(families.length,12);
  assert(families.every(list=>list.length===9));
  assert.deepEqual(study.order,["action","affirm","deny","guess","other","different","unsure","withdrawn"]);
  for(const [i,mode] of ["proof","reply","person"].entries()){
    const row=study[mode];
    assert.equal(row.scores.length,12);
    assert(row.scores.every(s=>s.length===8&&s.every(Number.isFinite)));
    const gaps=row.scores.map(s=>Math.min(s[1],s[2])-Math.max(s[0],...s.slice(3)));
    assert.deepEqual(gaps,row.margins);
    assert.equal(gaps.filter(x=>x>0).length,row.separable);
    assert.equal(row.separable,[0,0,1][i]);
    for(const [name,bound] of [["positive",0],["strict",2]]){
      const counts=study.order.map((_,j)=>row.scores.filter(s=>s[j]>bound).length);
      const positive=counts[1]+counts[2];
      const total=counts.reduce((a,b)=>a+b,0);
      assert.deepEqual(row[name].byCase,Object.fromEntries(study.order.map((k,n)=>[k,counts[n]])));
      assert.equal(row[name].positive,positive);
      assert.equal(row[name].unsupported,total-positive);
      assert.equal(row[name].perfect,row.scores.filter(s=>s.every((v,j)=>(v>bound)===(j===1||j===2))).length);
    }
    assert.deepEqual([row.strict.positive,row.strict.unsupported],[[24,71],[23,71],[24,70]][i]);
  }
});
