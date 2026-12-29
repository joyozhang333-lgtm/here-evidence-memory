import {test} from "node:test";
import assert from "node:assert/strict";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {randomBytes} from "node:crypto";
import {isBuiltin} from "node:module";
import {createAgentMemory} from "here-evidence-memory/agent";

const supported=isBuiltin("node:sqlite");
const {openSQLiteStore}=supported?await import("here-evidence-memory/sqlite"):{};
const {DatabaseSync}=supported?await import("node:sqlite"):{};
const scope={tenantId:"studio",userId:"member",space:"shared"};
const topic="private-instrument-log";
const turn=(at,text="第"+at+"天练琴。",id=at,key=topic)=>({
  sessionId:"visit-"+Math.floor(at/8),turnId:"q-"+id,at,text,factKey:key
});
function fixture(name,exercise){
  test(name,{skip:!supported},()=>{
    const dir=mkdtempSync(join(tmpdir(),"meetanew-originals-"));
    const filename=join(dir,"demo.sqlite"),key=randomBytes(32);
    const stores=new Set();
    const open=(options={})=>{
      const {clock=()=>1000000,allow,identity=scope,...other}=options;
      const store=openSQLiteStore({filename,key,layout:"compact",...other});
      stores.add(store);
      const memory=createAgentMemory({clock,store,allow});
      const app=product=>memory.forProduct({...identity,product});
      const [a,b,r]=["journal","companion","planner"].map(app);
      return {a,b,r,app,memory,chat:r.conversation(()=>true),close:()=>{stores.delete(store);store.close();}};
    };
    const main=open();
    try{
      for(const p of [main.a,main.b,main.r])p.grant();
      exercise({open,key,filename,...main});
    }finally{
      for(const db of stores)db.close();
      rmSync(dir,{recursive:true,force:true});
    }
  });
}
function fill(a,n=40){
  const rows=Array.from({length:n},(_,i)=>({...turn(i+1),role:"user"}));
  const p=a.previewImport(rows,{topicFor:()=>topic});
  assert.equal(a.commitImport(p).inserted,n);
}
const days=view=>view.read()?.map(x=>x.at);
const indexed={endpoints:true};
const fast={maxReads:2};

fixture("5,000 same-topic turns, reopen, read 2 sources, no unencrypted label or source text",({a,close,open,filename})=>{
  fill(a,5000);
  assert.equal(a.indexHistory({followUps:true,endpoints:true}),5000);
  close();
  const file=readFileSync(filename);
  for(const raw of [topic,"第5000天练琴。","visit-312"])assert(!file.includes(Buffer.from(raw)));
  const {chat,a:journal,r}=open();
  const both=chat.originals(topic,fast);
  assert.equal(both.readCount,2);
  assert.deepEqual(days(both),[1,5000]);
  for(const which of ["first","latest"]){
    const single=chat.originals(topic,{which,maxReads:1});
    assert.equal(single.readCount,1);
    assert.deepEqual(days(single),[which==="first"?1:5000]);
  }
  assert.equal(chat.originals(topic,{maxReads:1}).action,"refine");
  assert.equal(r.trace("练琴",{topic,maxReads:2}).state,"refine");
  assert.throws(()=>journal.indexHistory({endpoints:"yes"}),TypeError);
  assert.equal(journal.indexHistory({endpoints:true,maxBytes:1}),0);
  assert.deepEqual(days(chat.originals(topic,fast)),[1,5000]);
  journal.dropIndex();
  assert.equal(chat.originals(topic,fast).action,"refine");
  assert.deepEqual(days(chat.originals(topic,{maxReads:5000})),[1,5000]);
});

fixture("out-of-order additions, imports and ties on a second writer never reuse stale endpoints",({a,open,chat})=>{
  fill(a);
  a.indexHistory(indexed);
  const prior=chat.originals(topic,fast);
  const other=open().a;
  other.remember(turn(42,"这周我要休息。"));
  assert.equal(prior.read(),null);
  assert.equal(chat.originals(topic,fast).action,"refine");
  assert.deepEqual(days(chat.originals(topic,{maxReads:3})),[1,42]);
  other.remember(turn(0,"比第一条更早的发言。","late-import"));
  assert.deepEqual(days(chat.originals(topic,{maxReads:4})),[0,42]);
  other.remember(turn(42,"同一个时刻不同记录。","tie"));
  assert.equal(chat.originals(topic,{maxReads:5}).action,"clarify");
  assert.equal(other.indexHistory(indexed),43);
  assert.equal(chat.originals(topic,{maxReads:3}).action,"clarify");
  assert.deepEqual(days(chat.originals(topic,{which:"first",maxReads:1})),[0]);
  assert.equal(chat.originals(topic,{which:"latest",maxReads:2}).action,"clarify");
  other.forget(turn(42).sessionId,turn(42).turnId);
  assert.equal(chat.originals(topic,fast).action,"refine");
  assert.deepEqual(days(chat.originals(topic,{maxReads:50})),[0,42]);
  assert.equal(other.indexHistory(indexed),42);
  assert.deepEqual(days(chat.originals(topic,fast)),[0,42]);
});

fixture("interleave products, narrow the audience, handle a tie outside the chosen dates",({a,b,r,chat,open})=>{
  for(const i of [5,10,30,40,40])a.remember(turn(i,undefined,i===40?randomBytes(6).toString("hex"):i));
  for(const i of [3,20,45,52])b.remember(turn(i));
  for(const app of [a,b])app.indexHistory(indexed);
  const combined=chat.originals(topic,{maxReads:2});
  assert.equal(combined.readCount,2);
  assert.deepEqual(days(combined),[3,52]);
  assert.deepEqual(days(chat.originals(topic,{which:"latest",maxReads:1})),[52]);
  assert.equal(chat.originals(topic,{products:["journal"]}).action,"clarify");
  assert.deepEqual(days(chat.originals(topic,{products:["companion"],maxReads:2})),[3,52]);
  assert.equal(chat.originals(topic,{products:[]}).action,"empty");
  const view=chat.originals(topic);
  b.revoke();
  assert.equal(view.read(),null);
  assert.equal(chat.originals(topic).action,"clarify");
  b.grant();
  assert.equal(chat.originals(topic,{products:["companion"]}).action,"empty");
  const alt=open({identity:{...scope,userId:"elsewhere"}});
  alt.r.grant();
  assert.equal(alt.chat.originals(topic).action,"empty");
  r.revoke();
  assert.equal(chat.originals(topic).action,"unavailable");
});

fixture("a smaller clock, old directory or callback uses a complete filtered fallback",({a,open,chat})=>{
  fill(a);
  a.indexHistory();
  assert.equal(chat.originals(topic,fast).action,"refine");
  a.indexHistory(indexed);
  const back=open({clock:()=>20});
  assert.equal(back.chat.originals(topic,fast).action,"refine");
  assert.deepEqual(days(back.chat.originals(topic,{maxReads:40})),[1,20]);
  const filtered=open({allow:r=>r.at>10&&r.at<35});
  assert.equal(filtered.chat.originals(topic,fast).action,"refine");
  assert.deepEqual(days(filtered.chat.originals(topic,{maxReads:40})),[11,34]);
  const unlinked=open({topicIndex:false});
  assert.equal(unlinked.chat.originals(topic,fast).action,"refine");
  assert.deepEqual(days(unlinked.chat.originals(topic,{maxReads:40})),[1,40]);
  assert.throws(()=>unlinked.a.indexHistory(indexed),/INDEX_UNAVAILABLE/);
});

fixture("compare all three date selectors to a scan after inserts, duplicate times and re-indexing",({a,b,chat,open})=>{
  const scan=open({topicIndex:false}).chat;
  let seed=7;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  for(let epoch=0;epoch<7;epoch++){
    for(let step=0;step<50;step++){
      const at=random()%91, id=epoch+"-"+step;
      const p=(random()>>>8)%2?a:b;
      p.remember(turn(at,"练习记录 "+id+"。",id,"part-"+(random()%9)));
    }
    if(epoch%2===0)a.indexHistory({endpoints:true,followUps:true});
    if(epoch%3===0)b.indexHistory({endpoints:true});
    for(let key=0;key<10;key++) for(const which of ["first","latest","both"]){
      const options={which,maxReads:1000};
      const fast=chat.originals("part-"+key,options);
      const full=scan.originals("part-"+key,options);
      assert.equal(fast.action,full.action);
      assert.deepEqual(fast.read(),full.read());
    }
  }
});

fixture("missing or corrupted directory information cannot silently become a displayed quote",({a,close,open,filename})=>{
  fill(a);
  a.indexHistory(indexed);
  close();
  const db=new DatabaseSync(filename);
  try{db.exec("UPDATE hem_lexical SET sealed=zeroblob(length(sealed)) WHERE slot=-1");}finally{db.close();}
  assert.throws(()=>open().chat.originals(topic));
});

fixture("reject tied dates across individually unambiguous products, keeping ordinary lookups bounded",({a,b,r,chat})=>{
  for(const [app,dates] of [[a,[2,3,4,10]],[b,[1,2,7,8]],[r,[6,7,9,10]]]){
    for(const at of dates)app.remember(turn(at));
    app.indexHistory(indexed);
  }
  assert.equal(chat.originals(topic,{which:"latest",maxReads:2}).action,"clarify");
  assert.deepEqual(days(chat.originals(topic,{which:"first",maxReads:1})),[1]);
  assert.equal(chat.originals(topic,{maxReads:3}).action,"clarify");
  assert.deepEqual(days(chat.originals(topic,{products:["companion","planner"],maxReads:2})),[1,10]);
});
