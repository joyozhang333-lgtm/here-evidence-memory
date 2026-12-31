import test from "node:test";
import assert from "node:assert/strict";
import {isBuiltin} from "node:module";
import {mkdtempSync,rmSync,readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {randomBytes} from "node:crypto";
import {createAgentMemory} from "here-evidence-memory/agent";

const sqlite=isBuiltin("node:sqlite")?await import("here-evidence-memory/sqlite"):undefined;
const person={tenantId:"team",userId:"fixture",space:"study"};
const topic="only-the-owner-chose-this-one";
const row=(i,at=i,factKey=topic)=>({sessionId:"history",turnId:"t"+i,at,factKey,text:"The next decision was number "+i+"."});
function setup(t){
  const dir=mkdtempSync(join(tmpdir(),"timeply-rolling-"));
  const filename=join(dir,"memory.sqlite"),key=randomBytes(32),stores=[];
  const open=(liveTopics=[topic],options={},owner=person)=>{
    const store=sqlite.openSQLiteStore({filename,key,layout:"compact",liveTopics});
    stores.push(store);
    const mem=createAgentMemory({store,clock:()=>200000,...options});
    const app=product=>mem.forProduct({...owner,product});
    const a=app("diary"),b=app("coach"),review=app("review");
    return {store,mem,a,b,review,chat:review.conversation(()=>true)};
  };
  t.after(()=>{for(const s of stores)s.close();key.fill(0);rmSync(dir,{recursive:true,force:true})});
  const c=open();
  for(const p of [c.a,c.b,c.review])p.grant();
  return {...c,open,dir,filename,key};
}
function last(c,maxReads=1,key=topic){
  return c.chat.originals(key,{which:"latest",maxReads});
}
function insert(app,items){
  const preview=app.previewImport(items.map(({factKey,...r})=>({...r,role:"user"})),{topicFor:()=>topic});
  assert.equal(preview.eligible,items.length);
  return app.commitImport(preview);
}
const run=(name,fn)=>test("live topic dates · "+name,{skip:!sqlite},fn);

run("opt-in and bounded configuration for compact files only",()=>{
  const key=randomBytes(32);
  const open=extra=>sqlite.openSQLiteStore({filename:":memory:",layout:"compact",key,...extra});
  for(const liveTopics of [null,false,{},"tag",[""],[" "],[" t"],["a","a"],[42],["a\0"],["a".repeat(257)],new Array(2),Array.from({length:33},(_,i)=>String(i))])
    assert.throws(()=>open({liveTopics}),/liveTopics/);
  assert.throws(()=>open({liveTopics:[topic],layout:"classic"}),/compact/);
  assert.throws(()=>open({liveTopics:[topic],topicIndex:false}),/topic index/);
  open({liveTopics:[]}).close();
});

run("5,000 appends, no manual index, two connections, late imports, ties, restarts and ownership",t=>{
  const c=setup(t),next=c.open();
  const all=Array.from({length:5000},(_,i)=>row(i,1+(i*157)%5000));
  for(let start=0;start<all.length;start+=500){
    const part=all.slice(start,start+500);
    const app=start%1000===0?c.a:next.b;
    assert.deepEqual(insert(app,part),{state:"ok",inserted:500,duplicates:0});
    assert.deepEqual(insert(app,part),{state:"ok",inserted:0,duplicates:500});
  }
  const reopened=c.open(),view=reopened.chat.originals(topic,{maxReads:2});
  assert.equal(view.readCount,2);
  assert.deepEqual(view.read().map(r=>r.at),[1,5000]);
  const directive=reopened.chat.compare({topics:[topic],maxReads:1}).read().mark;
  const check=()=>reopened.chat.guard({topics:[topic],from:directive,maxAgeMs:3000,maxReads:1});
  const old=check();
  assert(old.isCurrent());
  assert.equal(next.a.remember(row("later",9000)),"ok");
  assert(!old.isCurrent());
  assert.equal(check().action,"recheck");
  const changed=reopened.chat.compare({topics:[topic],from:directive,maxReads:2});
  assert.equal(changed.read().entries[0].previous.at,5000);
  assert.equal(changed.read().entries[0].latest.at,9000);
  assert.equal(c.b.remember(row("delayed",6000)),"ok");
  assert.equal(last(reopened).read()[0].at,9000);
  assert.equal(c.b.remember(row("tie",9000)),"ok");
  assert.equal(last(next).action,"refine");
  assert.equal(last(next,2).action,"clarify");
  assert.equal(next.b.remember(row("after",9001)),"ok");
  assert.equal(last(next).read()[0].at,9001);
  const other=c.open([topic],{},{...person,userId:"other"});
  for(const a of [other.a,other.review])a.grant();
  assert.equal(last(other).action,"empty");
  other.a.remember(row("other",10000));
  assert.equal(last(other).read()[0].at,10000);
  assert.equal(last(next).read()[0].at,9001);
  for(const file of readdirSync(c.dir)){
    const bytes=readFileSync(join(c.dir,file));
    for(const v of [topic,"The next decision","only-the-owner"])assert(!bytes.includes(Buffer.from(v)));
  }
});

run("an untracked writer leaves an explicit gap that no later append may hide",t=>{
  const c=setup(t),legacy=c.open([]);
  c.a.remember(row(1));
  assert.equal(last(c).read()[0].at,1);
  legacy.a.remember(row(200));
  c.a.remember(row(2));
  assert.equal(last(c,2).action,"refine");
  assert.equal(last(c,3).read()[0].at,200);
  assert.equal(c.a.indexHistory({endpoints:true}),3);
  assert.equal(last(c).read()[0].at,200);
  legacy.a.remember(row(9,9,"different"));
  assert.equal(c.a.remember(row(3)),"ok");
  assert.equal(last(c).read()[0].at,200);
  c.a.dropIndex();
  assert.equal(last(c).action,"refine");
  assert.equal(last(c,4).read()[0].at,200);
  assert.equal(c.a.indexHistory({endpoints:true,followUps:true}),5);
  assert.equal(last(c).read()[0].at,200);
  assert.equal(c.a.indexHistory({endpoints:true,maxBytes:1}),0);
  assert.equal(last(c).read()[0].at,200);
});

run("batch conflicts roll back both records and date pointers",t=>{
  const c=setup(t);
  const saved=row(4);
  c.a.remember(saved);
  const before=last(c);
  const bad=insert(c.a,[row(8),row(13),{...saved,text:"a different account"}]);
  assert.deepEqual(bad,{state:"conflict",inserted:0,duplicates:0});
  assert.equal(before.read()[0].at,4);
  assert.equal(last(c.open()).read()[0].at,4);
  assert.equal(c.a.remember(row(6)),"ok");
  assert.equal(last(c.open()).read()[0].at,6);
});

run("no shortcut around time bounds, custom policy, removal, withdrawal, pause or purge",t=>{
  const c=setup(t);
  for(const v of [3,4,6,5])assert.equal(c.a.remember(row(v)),"ok");
  const past=c.open([topic],{clock:()=>4});
  assert.equal(last(past).action,"refine");
  assert.equal(last(past,4).read()[0].at,4);
  const allow=c.open([topic],{allow:r=>r.at!==6});
  assert.equal(last(allow).action,"refine");
  assert.equal(last(allow,4).read()[0].at,5);
  const active=last(c);
  c.a.forget("history","t6");
  assert.equal(active.read(),null);
  assert.equal(last(c).action,"refine");
  assert.equal(last(c,3).read()[0].at,5);
  c.a.indexHistory({endpoints:true});
  const verified=c.chat.compare({topics:[topic],maxReads:1}).read().mark;
  const other=c.open();
  other.mem.setRecallMode(person,"on-request",other.a.status().revision);
  assert.equal(c.review.trace("What was next?",{topic,maxReads:1}).state,"private");
  assert.equal(c.chat.guard({topics:[topic],from:verified,maxAgeMs:400,maxReads:1}).isCurrent(),false);
  const visible=last(c);
  assert.equal(visible.read()[0].at,5);
  other.a.revoke();
  assert.equal(visible.read(),null);
  assert.equal(last(c).action,"empty");
  other.a.grant();
  assert.equal(last(c).action,"empty");
  other.mem.purge(person);
  assert.equal(last(c).action,"unavailable");
});

run("different hosts can rotate tracked subjects without making forgotten metadata authoritative",t=>{
  const c=setup(t);
  for(let n=0;n<34;n++){
    const subject="topic-"+n;
    const a=c.open([subject]);
    a.a.remember(row(n,10,subject));
    a.a.remember(row(50+n,20,subject));
    assert.equal(last(a,1,subject).read()[0].at,20);
  }
  const old=c.open(["topic-0"]);
  assert.equal(last(old,1,"topic-0").action,"refine");
  assert.equal(last(old,2,"topic-0").read()[0].at,20);
  const recent=c.open(["topic-33"]);
  assert.equal(last(recent,1,"topic-33").read()[0].at,20);
});
