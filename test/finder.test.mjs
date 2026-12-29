import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {randomBytes} from "node:crypto";
import {createAgentMemory,createMemoryStore} from "../dist/agent.js";

const sqlite=process.versions.node.split(".").map(Number);
const hasSQLite=sqlite[0]>22||sqlite[0]===22&&sqlite[1]>=13;
const fixture={tenantId:"sample",userId:"person",space:"personal"};
const row=(text,n=1,at=10)=>({sessionId:"d"+n,turnId:"0",text,at});
const rain="I used to call walking in the rain my quiet hour.";
const field="My father names the constellations from our field.";
const bell="On Thursday we fixed the bell above the shop.";
const query="Where did we repair the chime?";
function axis(text){
  if(text.includes("bell")||text.includes("chime"))return [1,0,0,0];
  if(text.includes("rain"))return [0,1,0,0];
  if(text.includes("constellations"))return [0,0,1,0];
  return [0,0,0,1];
}
function make(store,params={}){
  let online=true;
  const memory=createAgentMemory({store,clock:()=>100,...params});
  const agent=(product,overrides={})=>memory.forProduct({...fixture,product,...overrides});
  const a=agent("one"),b=agent("two"),c=agent("read");
  for(const h of [a,b,c])h.grant();
  const batches=[];
  const encode=batch=>{
    assert(Object.isFrozen(batch)&&Object.isFrozen(batch.texts));
    batches.push(batch);
    return batch.texts.map(axis);
  };
  const options={isActive:()=>online,dimensions:4,products:["one","two"],encode,batchSize:2};
  const finder=more=>c.localFinder({...options,...more});
  return {memory,a,b,c,agent,batches,options,finder,encode,logout:()=>{online=false;}};
}
async function withStore(mode,run){
  if(mode==="memory")return run(createMemoryStore());
  const {openSQLiteStore}=await import("../adapters/sqlite.mjs");
  const key=randomBytes(32),dir=mkdtempSync(join(tmpdir(),"finder-check-")),filename=join(dir,"fixture.sqlite");
  const open=()=>openSQLiteStore({filename,key,layout:"compact"});
  const store=open();
  try{return await run(store,open,filename);}
  finally{store.close();rmSync(dir,{recursive:true,force:true});}
}
const search={maxReads:2,limit:2};
const build={maxReads:20};
const miss=(x,state)=>{assert.equal(x.state,state);assert.equal(x.evidence.length,0);};

for(const mode of hasSQLite?["memory","compact"]:["memory"]){
  const check=(label,run)=>test(mode+" finder · "+label,()=>withStore(mode,run));
  check("opens only approved products and spaces, credits a whole quote after review",async store=>{
    const {agent,a,b,c,finder,batches}=make(store);
    for(const key of ["tenantId","userId","space"]){
      const foreign=agent("one",{[key]:"other"});
      foreign.grant();foreign.remember(row("Private for "+key+" bell",2));
    }
    c.remember(row("Do not retrieve from the reader itself"));
    b.remember(row(field));
    a.remember(row(rain));
    a.remember(row(bell,2));
    assert.equal(a.remember({...row("bell excluded",3),private:true}),"skipped");
    const f=finder();
    miss(await f.find(query,search),"refine");
    assert.equal((await f.prepare({maxReads:2})).state,"refine");
    assert.equal(batches.length,0);
    const p=await f.prepare(build);
    assert.equal(p.state,"ok");assert.equal(p.indexed,3);assert.equal(p.added,3);
    assert.equal(p.readCount,3);assert.equal(p.arrayBytes,64*(4/2+16)+4*4);
    assert.deepEqual(batches.map(x=>x.texts),[[field,rain],[bell]]);
    const leads=await f.find(query,{maxReads:1});
    assert.equal(leads.state,"ok");assert.equal(leads.scored,3);assert.equal(leads.readCount,1);
    assert.equal(leads.evidence[0].text,bell);assert.equal(leads.evidence[0].product,"one");
    assert(Object.isFrozen(leads.evidence[0]));
    assert.equal(c.context(leads),"");
    assert.equal(c.packet(leads).text,"");
    const review=await c.review(leads,({candidates})=>{
      assert.deepEqual(candidates.map(x=>x.text),[bell]);return [0];
    });
    const packet=c.packet(review);
    assert.equal(packet.reason,"ready");
    assert.equal(packet.evidence[0].use,"historical");
    assert.equal(c.cite(packet,[1]).evidence[0].text,bell);
    assert(!a.isCurrent(packet));
    const another=await f.find(query,search);
    assert(!c.isCurrent(packet));assert(c.isCurrent(another));
    f.close();assert(!c.isCurrent(another));f.close();
    miss(await f.find(query,search),"stale");
  });
  check("new material invalidates results and costs only new reads on refresh",async store=>{
    const {agent,a,b,c,finder,batches}=make(store);
    const f=finder();
    assert.equal((await f.prepare(build)).readCount,0);
    const empty=await f.find(query,search);assert(c.isCurrent(empty));
    assert.equal(batches.length,0);
    a.remember(row(rain));
    b.remember(row(field));
    assert(!c.isCurrent(empty));
    assert.equal((await f.prepare({maxReads:1})).state,"refine");
    assert.equal((await f.prepare({maxReads:2})).indexed,2);
    assert.equal((await f.prepare({maxReads:1})).readCount,0);
    const original=await f.find(query,search);
    agent("one",{space:"work"}).grant();
    assert(c.isCurrent(original));
    assert.equal(b.remember(row(field)),"duplicate");
    assert(c.isCurrent(original));
    assert.equal(b.remember(row(bell,2,5)),"ok");
    assert(!c.isCurrent(original));
    miss(await f.find(query,search),"stale");
    const add=await f.prepare({maxReads:1});
    assert.equal(add.readCount,1);assert.equal(add.indexed,3);assert.equal(add.added,1);
    assert.deepEqual(batches.filter(b=>b.kind==="passage").map(v=>v.texts),[[rain,field],[bell]]);
    assert.equal((await f.find(query,search)).evidence[0].text,bell);
    f.close();
  });
  check("pins time range and login. Suppressed queries cancel earlier receipts without scoring",async store=>{
    const {a,b,c,finder,batches,logout}=make(store);
    a.remember(row(rain,1,10));b.remember(row(field,1,20));a.remember(row(bell,2,30));
    const products=["one","two"];
    const f=finder({products,since:20,asOf:29});
    products.pop();
    const p=await f.prepare(build);
    assert.equal(p.readCount,3);assert.equal(p.indexed,1);
    assert.deepEqual(batches[0].texts,[field]);
    const prev=await f.find(query,search);
    assert.deepEqual(prev.evidence.map(x=>x.text),[field]);
    miss(await f.find("今天我不想聊这个",search),"private");
    assert(!c.isCurrent(prev));
    miss(await f.find("Forget this please",search),"private");
    miss(await f.find("On 2026-05-01 what did we fix?",search),"refine");
    miss(await f.find("我现在更喜欢早上出发。",search),"refine");
    assert.equal(batches.length,2);
    const active=await f.find(query,search);
    logout();assert(!c.isCurrent(active));
    miss(await f.find(query,search),"stale");assert.equal(batches.length,3);
  });
  check("drops in-flight vectors and never calls another batch after revoke",async store=>{
    const {a,b,c,finder}=make(store);
    a.remember(row(bell));b.remember(row(field));
    let calls=0;
    const f=finder({batchSize:1,encode:async batch=>{
      calls++;await Promise.resolve();a.revoke();return batch.texts.map(axis);
    }});
    assert.equal((await f.prepare(build)).state,"stale");assert.equal(calls,1);
    a.grant();
    assert.equal((await f.prepare(build)).state,"stale");
    assert.equal(calls,1);assert(c.status().enabled);
  });
  check("invalidates during query, review, append and encoder error",async store=>{
    const {a,b,c,finder}=make(store);
    a.remember(row(bell));b.remember(row(rain));
    const f=finder({encode:async batch=>{
      if(batch.kind==="query")b.remember(row(field,3));
      return batch.texts.map(axis);
    }});
    await f.prepare(build);miss(await f.find(query,search),"stale");
    assert.equal((await f.prepare(build)).added,1);
    const lead=await f.find(query,search);assert.equal(lead.state,"ok");
    const review=await c.review(lead,async ()=>{a.forget("d1","0");return [0];});
    assert.equal(review.reason,"stale");
    const g=finder({encode:batch=>{
      if(batch.kind==="query"){b.revoke();throw Error("never emit data");}
      return batch.texts.map(axis);
    }});
    await g.prepare(build);miss(await g.find(query,search),"stale");
  });
  check("query cancellation and close while asynchronous encoding is running",async store=>{
    const {a,c,finder}=make(store);a.remember(row(bell));
    let release;
    const f=finder({encode:async batch=>{
      if(batch.kind==="query")await new Promise(resolve=>{release=resolve;});
      return batch.texts.map(axis);
    }});
    await f.prepare(build);
    const pending=f.find(query,search);
    assert.equal((await f.prepare(build)).state,"refine");
    miss(await f.find("今天先别提以前的事",search),"private");
    release();const r=await pending;miss(r,"stale");assert(!c.isCurrent(r));
    const again=f.find(query,search);f.close();release();
    miss(await again,"stale");
  });
  check("never reuses pointers after erasure, confirmation, relink or permission changes",async store=>{
    const {a,b,c,memory,finder}=make(store);
    b.remember(row(rain));
    const f=finder();await f.prepare(build);
    const lead=await f.find(query,search);
    memory.confirmTopic(fixture,lead,[0],"chosen-by-owner");
    assert(!c.isCurrent(lead));miss(await f.find(query,search),"stale");
    const g=finder();await g.prepare(build);
    const next=await g.find(query,search);
    memory.forgetTopic(fixture,"chosen-by-owner");
    assert(!c.isCurrent(next));
    assert.equal(a.remember({sessionId:"new",turnId:"0",text:"New after erasure"}),"ok");
    miss(await g.find(query,search),"stale");
    const h=finder();await h.prepare(build);
    const before=await h.find(query,search);
    memory.purge(fixture);
    assert(!c.isCurrent(before));miss(await h.find(query,search),"stale");
  });
  check("newest question supersedes a reviewed result while originals stay immutable",async store=>{
    const {a,b,c,finder}=make(store);
    a.remember(row(rain));b.remember(row(field));
    a.remember({...row(bell),turnId:"1"});
    const f=finder();await f.prepare(build);
    const lead=await f.find(query,{maxReads:3,limit:5});
    assert.equal(lead.readCount,3);assert.equal(lead.evidence.length,2);
    assert.deepEqual(lead.evidence.map(r=>r.product),["one","two"]);
    assert.equal((await c.review(lead,()=>[])).reason,"insufficient");
    const packet=await c.review(lead,()=>[0]);
    assert.equal(packet.reason,"selected");
    const tooSmall=await f.find(query,{maxChars:1,maxReads:3});
    assert.equal(tooSmall.evidence.length,0);assert.equal(tooSmall.omittedForBudget,2);
    assert.equal(c.packet(packet).text,"");
    f.close();
  });
}

test("configuration and encoder validation fail closed, no original in errors",async()=>{
  const {a,b,c,finder}=make(createMemoryStore());
  for(const bad of [{products:[]},{products:["one","one"]},{products:[" one"]},{products:["absent"]},
    {dimensions:3},{dimensions:8192},{dimensions:0},{similarity:"adaptive"},{similarity:"other"},
    {batchSize:0},{batchSize:513},{asOf:1,since:2},{isActive:3},{encode:null}])assert.throws(()=>finder(bad));
  a.remember(row(bell));b.remember(row(rain));
  for(const invalid of [()=>{},()=>[],()=>[[1],[2]],()=>[[0,0,0,0],axis(bell)],()=>[[NaN,1,2,3],axis(bell)],
    ()=>[axis(rain),[3,5,"2",1]],()=>{throw Error(bell);},()=>Promise.reject(new Error(bell))]){
    const f=finder({encode:invalid});
    await assert.rejects(f.prepare(build),e=>e.message==="LOCAL_ENCODING_FAILED");
    miss(await f.find(query,search),"refine");f.close();
  }
  const f=finder({isActive:()=>{throw Error(bell);}});
  assert.equal((await f.prepare(build)).state,"stale");
  const g=finder();await g.prepare(build);
  for(const params of [{},{maxReads:-1},{maxReads:NaN},{maxReads:1,maxChars:0},{maxReads:1,limit:.1}]){
    await assert.rejects(g.find(query,params),/positive integer/);
  }
  const h=make(createMemoryStore(),{allow:()=>true});
  assert.throws(()=>h.finder(),/UNAVAILABLE/);
  assert.throws(()=>make({...createMemoryStore(),localRows:undefined}).finder(),/UNAVAILABLE/);
  assert(c.status().enabled);
});

test("packed nearest results agree with an independent brute-force reconstruction",async()=>{
  const {a,finder}=make(createMemoryStore());
  let state=738;
  const random=()=>((state=state*16807%2147483647)/2147483647)-.5;
  const raw=Array.from({length:182},()=>Array.from({length:24},random));
  for(let i=0;i<181;i++)assert.equal(a.remember(row("source-"+i,i)),"ok");
  const f=finder({dimensions:24,encode:({texts,kind})=>texts.map(s=>raw[kind==="query"?181:+s.slice(7)])});
  const unit=v=>v.map(x=>x/Math.hypot(...v));
  const all=raw.map(unit),q=all.pop();
  const mean=q.map((_,i)=>all.reduce((s,v)=>s+v[i],0)/all.length);
  const adjusted=q.map((x,j)=>x-mean[j]);
  const ranking=all.map((v,i)=>{
    const diff=v.map((x,j)=>x-mean[j]),norm=Math.hypot(...diff);
    const levels=unit(diff.map(x=>Math.round(7*x/Math.max(...diff.map(Math.abs)))));
    return {i,score:levels.reduce((s,x,j)=>s+x*adjusted[j]*norm,0)-norm**2/2};
  }).sort((a,b)=>b.score-a.score);
  const p=await f.prepare({maxReads:181});
  assert.equal(p.arrayBytes,24*4+(12+16)*192);
  for(const k of [1,2,5,19,97,181,288]){
    const r=await f.find(query,{maxReads:k,limit:k,maxChars:9000});
    assert.deepEqual(r.evidence.map(e=>e.text),ranking.slice(0,k).map(({i})=>"source-"+i));
  }
  f.close();
});

if(hasSQLite)test("compact SQLite · another connection can invalidate or add to an open finder",async()=>withStore("compact",async(store,open,filename)=>{
  const {a,c,finder}=make(store);
  a.remember(row(bell));
  const other=open();
  try{
    const h=createAgentMemory({store:other,clock:()=>100}).forProduct({...fixture,product:"one"});
    const f=finder();await f.prepare(build);
    const lead=await f.find(query,search);
    h.remember(row(rain,2));assert(!c.isCurrent(lead));
    assert.equal((await f.prepare({maxReads:1})).added,1);
    const next=await f.find(query,search);
    h.clear();assert(!c.isCurrent(next));h.grant();h.remember({sessionId:"d1",turnId:"0",text:rain});
    miss(await f.find(query,search),"stale");
    for(const suffix of ["","-wal"]){
      const data=readFileSync(filename+suffix);
      assert(!data.includes(bell)&&!data.includes(rain));
    }
  }finally{other.close();}
}));

test("bounded optional text rerank opens exactly the same sources and honors the chosen question",async()=>{
  const {a,b,c,finder}=make(createMemoryStore());
  a.remember(row(field));b.remember(row("We repaired a chime for the theater."));
  const f=finder({encode:({texts})=>texts.map(()=>[1,0,0,0])});
  assert.throws(()=>f.save(),/UNAVAILABLE/);
  await f.prepare(build);
  assert.equal((await f.find(query,search)).evidence[0].text,field);
  const weights={passage:1,session:1,coverage:1,semantic:50};
  const result=await f.find(query,{...search,weights});
  assert.equal(result.readCount,2);
  assert.match(result.evidence[0].text,/chime/);
  assert.equal(c.packet(result).text,"");
  await assert.rejects(f.find(query,{...search,weights:{...weights,semantic:Infinity}}),/weights/);
  assert(!c.isCurrent(result));
  f.close();
});

test("Login loss after query is checked on screened and reviewed receipts too",async()=>{
  const {a,c,finder,logout}=make(createMemoryStore());
  a.remember(row(bell));const f=finder();await f.prepare(build);
  const lead=await f.find(query,search);
  const screened=c.screen(lead,{required:[["bell"]]});
  const review=await c.review(screened,()=>[0]);
  assert.equal(review.reason,"selected");
  const packet=c.packet(review);
  assert.equal(packet.reason,"ready");
  logout();
  assert(!c.isCurrent(screened));assert(!c.isCurrent(review));assert(!c.isCurrent(packet));
  assert.equal(c.cite(packet,[1]).reason,"stale");
});

const snapshot={encoderId:"local/example-v2/normalization-1",maxBytes:1024*1024};
if(hasSQLite){
  const check=(label,run)=>test("saved finder · "+label,()=>withStore("compact",run));
  const inspect=async filename=>{
    const {DatabaseSync}=await import("node:sqlite");
    const db=new DatabaseSync(filename,{readOnly:true});
    try{
      if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='hem_finder_snapshots'").get())return [];
      return db.prepare("SELECT sealed FROM hem_finder_snapshots").all().map(x=>Buffer.from(x.sealed));
    }finally{db.close();}
  };
  check("explicit save, restart, zero-source read, incremental refresh, drop without deleting history",async(store,open,file)=>{
    const {a,b,finder,options,batches}=make(store);
    a.remember(row(field));b.remember(row(bell));a.remember(row(rain,2));
    const f=finder({snapshot});
    assert.equal(f.save().state,"refine");
    assert.equal((await f.prepare({maxReads:0})).state,"refine");
    assert.equal((await f.prepare(build)).indexed,3);
    assert.equal((await inspect(file)).length,0);
    assert.deepEqual(f.save(),{state:"ok",bytes:118});
    const [blob]=await inspect(file);
    assert.equal(blob.length,118+29);
    assert(!blob.includes(snapshot.encoderId)&&!blob.includes(field));
    f.close();
    const second=open();
    try{
      const reader=createAgentMemory({store:second,clock:()=>100}).forProduct({...fixture,product:"read"});
      const g=reader.localFinder({...options,snapshot});
      batches.length=0;
      const r=await g.prepare({maxReads:0});
      assert.equal(r.restored,3);assert.equal(r.added,0);assert.equal(r.readCount,0);
      assert.equal(batches.length,0);
      const lead=await g.find(query,{maxReads:1});
      assert.equal(lead.evidence[0].text,bell);
      b.remember(row("We took an earlier train.",2,1));
      assert(!reader.isCurrent(lead));
      assert.equal(g.save().state,"stale");
      const h=finder({snapshot});
      assert.equal((await h.prepare({maxReads:0})).state,"refine");
      const p=await h.prepare({maxReads:1});
      assert.equal(p.restored,3);assert.equal(p.added,1);assert.equal(p.readCount,1);
      assert.deepEqual(batches.filter(s=>s.kind==="passage").map(s=>s.texts),[["We took an earlier train."]]);
      assert.equal(h.save().bytes,136);assert.equal(h.dropSaved().state,"ok");
      assert.equal((await inspect(file)).length,0);
      assert.equal((await h.find(query,{maxReads:1})).evidence[0].text,bell);
      assert.equal((await finder({snapshot}).prepare({maxReads:0})).state,"refine");
      h.close();g.close();
    }finally{second.close();}
  });
  check("only the precise model, reader, product list, time window and capacity can restore",async(store,open,file)=>{
    const {a,b,options,finder}=make(store);
    a.remember(row(rain));b.remember(row(bell));
    const f=finder({snapshot});await f.prepare(build);assert.equal(f.save().state,"ok");
    const other={...snapshot,encoderId:"new-model"};
    for(const config of [{snapshot:other},{products:["two"]},{products:["two","one"]},{dimensions:6},{asOf:99},{since:1},
      {snapshot:{...snapshot,maxBytes:10}}]){
      const g=finder({snapshot,...config});
      assert.equal((await g.prepare({maxReads:0})).state,"refine");
      g.close();
    }
    const otherReader=a.localFinder({...options,snapshot});
    assert.equal((await otherReader.prepare({maxReads:0})).state,"refine");
    assert.equal((await otherReader.prepare(build)).added,2);
    assert.equal(otherReader.save().state,"ok");
    const short=finder({snapshot:{...snapshot,maxBytes:20}});
    await short.prepare(build);assert.equal(short.save().state,"refine");
    assert.equal((await inspect(file)).length,2);
    assert.equal((await finder({snapshot}).prepare({maxReads:0})).restored,2);
    const g=finder({snapshot:other});await g.prepare(build);assert.equal(g.save().state,"ok");
    assert.equal((await inspect(file)).length,2);
    assert.equal((await finder({snapshot}).prepare({maxReads:0})).state,"refine");
    assert.equal(f.dropSaved().state,"ok"); // Older selector cannot remove the replacement.
    assert.equal((await finder({snapshot:other}).prepare({maxReads:0})).restored,2);
    for(const bad of [{encoderId:" "},{encoderId:"x\nx"},{encoderId:22},{maxBytes:0},{maxBytes:Infinity},{maxBytes:67108865}]){
      assert.throws(()=>finder({snapshot:{...snapshot,...bad}}),/snapshot settings/);
    }
    assert.throws(()=>make(createMemoryStore()).finder({snapshot}),/UNAVAILABLE/);
  });
  check("account and space collisions do not transfer an index or erase a neighbor",async(store,open,file)=>{
    const {a,finder,agent,options}=make(store);
    a.remember(row(bell));
    const f=finder({snapshot});await f.prepare(build);f.save();
    for(const key of ["tenantId","space","userId"]){
      const other=Object.fromEntries(["one","two","read"].map(p=>[p,agent(p,{[key]:"elsewhere"})]));
      for(const h of Object.values(other))h.grant();
      other.one.remember(row(rain));
      const g=other.read.localFinder({...options,snapshot});
      assert.equal((await g.prepare({maxReads:0})).state,"refine");
      assert.equal((await g.prepare(build)).added,1);
      assert.equal((await g.find(query,search)).evidence[0].text,rain);
      g.save();assert.equal((await inspect(file)).length,2);
      other.one.revoke();assert.equal((await inspect(file)).length,1);
    }
    assert.equal((await finder({snapshot}).prepare({maxReads:0})).restored,1);
  });
  for(const op of ["forget","revoke","clear","grant","purge","link","forgetTopic"]){
    check("deletes every checkpoint in the same transaction as "+op,async(store,open,file)=>{
      const {a,b,c,memory,options,finder}=make(store);
      a.remember({...row(bell),factKey:"event"});
      b.remember(row(rain));
      const f=finder({snapshot}),g=a.localFinder({...options,snapshot});
      for(const h of [f,g]){await h.prepare(build);h.save();}
      assert.equal((await inspect(file)).length,2);
      const previous=await f.find(query,search);
      if(op==="forget")a.forget("d1","0");
      else if(op==="purge")memory.purge(fixture);
      else if(op==="forgetTopic")memory.forgetTopic(fixture,"event");
      else if(op==="link")memory.confirmTopic(fixture,previous,[0],null);
      else a[op]();
      assert(!c.isCurrent(previous));
      assert.equal((await inspect(file)).length,0);
      assert.equal(f.save().state,"stale");
    });
  }
  check("fails closed on damaged stored bytes without encoding or exposing a source",async(store,open,file)=>{
    const {a,b,finder,batches}=make(store);
    a.remember(row(field));b.remember(row(rain));
    const f=finder({snapshot});await f.prepare(build);f.save();f.close();
    const {DatabaseSync}=await import("node:sqlite");
    const maintenance=new DatabaseSync(file);
    try{maintenance.exec("UPDATE hem_finder_snapshots SET sealed=zeroblob(length(sealed))");}finally{maintenance.close();}
    const g=finder({snapshot});batches.length=0;
    await assert.rejects(g.prepare(build),e=>/authentication failed/.test(e.message)&&!e.message.includes(field));
    assert.equal(batches.length,0);miss(await g.find(query,search),"refine");
    assert.equal(g.dropSaved().state,"ok");
    assert.equal((await g.prepare(build)).added,2);
  });
  check("adaptive centered vectors and a partial trailing block survive restart exactly",async(store,open,file)=>{
    const {a,finder}=make(store);
    const vec=n=>Array.from({length:384},(_,j)=>Math.cos((j+1)*(n+1)*1.23));
    const opts={snapshot,similarity:"adaptive",dimensions:384,encode:({kind,texts})=>texts.map(t=>vec(kind==="query"?301:+t.slice(5)))};
    for(let i=0;i<141;i++)a.remember(row("turn "+i,i));
    const f=finder(opts);await f.prepare({maxReads:141});
    const ask={maxReads:40,limit:30};
    const one=await f.find(query,ask);
    assert.equal(f.save().state,"ok");f.close();
    const g=finder(opts);
    assert.equal((await g.prepare({maxReads:0})).restored,141);
    assert.deepEqual((await g.find(query,ask)).evidence,one.evidence);
  });
}

test("A rejected asynchronous session probe or a clock observing logout cannot open a row",async()=>{
  for(const reason of ["promise","clock","revoke"]){
    let opening=false,online=true;
    const store=createMemoryStore();
    const reads=store.localRows;
    let calls=0;
    store.localRows=(...args)=>{calls++;return reads(...args);};
    const m=make(store,{clock:()=>{
      if(opening){
        opening=false;
        if(reason==="clock")online=false;
        if(reason==="revoke")m.a.revoke();
      }
      return 100;
    }});
    m.a.remember(row(bell));
    const local=m.finder({isActive:()=>reason==="promise"?Promise.reject(Error("expired")):online});
    opening=true;
    assert.equal((await local.prepare({maxReads:2})).state,"stale");
    assert.equal(calls,0);
    assert.equal(m.batches.length,0);
    online=true;
    assert.equal((await local.prepare({maxReads:2})).state,"stale");
  }
});

test("two-bit search checks the format before receiving a source",()=>{
  const {a,finder,batches}=make(createMemoryStore());
  a.remember(row(rain));
  for(const bits of [0,1,3,-2,2.5,"2",NaN,false,null,{}]){
    assert.throws(()=>finder({dimensions:512,bits}),RangeError);
  }
  for(const dimensions of [2,4,256,382,386,510,514,768,4096]){
    assert.throws(()=>finder({dimensions,bits:2}),RangeError);
  }
  assert.equal(batches.length,0);
});

for(const dimensions of [384,512])for(const similarity of ["cosine","adaptive"]){
  const config={dimensions,similarity,bits:2,batchSize:32};
  const dense=n=>Float32Array.from({length:dimensions},(_,j)=>Math.sin((n+7)*(j+2)*.384)+Math.cos((j+3)*(n+2)*.1137));
  test("two-bit "+dimensions+" "+similarity+" handles ties, zero residuals and a later addition",async()=>{
    const {a,b,finder,c}=make(createMemoryStore());
    for(let i=0;i<129;i++)assert.equal(a.remember(row("the clock "+i,i)),"ok");
    const local=finder({...config,encode:({kind,texts})=>texts.map(t=>dense(Number(kind==="query"?t===query:t===rain)))});
    const p=await local.prepare({maxReads:129});
    assert.equal(p.arrayBytes,4*dimensions+192*(dimensions/4+16));
    const seen=await local.find("Which clock?",{maxReads:6,limit:4});
    assert.deepEqual(seen.evidence.map(x=>x.sessionId),["d0","d1","d2","d3"]);
    assert.equal(b.remember(row(rain)),"ok");
    assert(!c.isCurrent(seen));
    assert.equal((await local.prepare({maxReads:1})).added,1);
    const found=await local.find(query,{maxReads:1});
    assert.equal(found.evidence[0].text,rain);
    assert(c.isCurrent(found));
    b.revoke();
    assert(!c.isCurrent(found));
    miss(await local.find(query,{maxReads:2}),"stale");
    local.close();
  });
  if(hasSQLite)test("two-bit "+dimensions+" "+similarity+" restores only the matching login scope, packing and model",()=>withStore("compact",async(store,open)=>{
    const {a,b,c,finder,options}=make(store);
    let passages=0;
    const encode=({kind,texts})=>{
      if(kind==="passage")passages+=texts.length;
      return texts.map(s=>dense(kind==="query"?97:Number(s.slice(5))));
    };
    for(let i=0;i<138;i++)assert.equal((i%2?a:b).remember(row("item "+i,i)),"ok");
    const maxBytes=48+4*dimensions+138*(dimensions/4+16);
    const opt={...options,...config,encode,snapshot:{...snapshot,maxBytes}};
    const f=finder(opt);
    assert.equal((await f.prepare({maxReads:138})).indexed,138);
    const get=local=>local.find(query,{maxReads:12,limit:5});
    const top=await get(f);
    assert.equal(top.evidence[0].text,"item 97");
    assert.equal(top.readCount,12);
    assert.deepEqual(f.save(),{state:"ok",bytes:maxBytes});
    assert(c.isCurrent(top));
    f.close();assert(!c.isCurrent(top));
    const other=open();
    try{
      const app=createAgentMemory({store:other,clock:()=>100});
      const reader=app.forProduct({...fixture,product:"read"});
      for(const patch of [{bits:4},{bits:undefined},{dimensions:dimensions===384?512:384},
          {similarity:similarity==="adaptive"?"cosine":"adaptive"},
          {snapshot:{...snapshot,encoderId:"different"}},{snapshot:{...snapshot,maxBytes:maxBytes-1}}]){
        const wrong=reader.localFinder({...opt,...patch});
        assert.equal((await wrong.prepare({maxReads:0})).state,"refine");
        miss(await get(wrong),"refine");
        wrong.close();
      }
      const g=reader.localFinder(opt);
      const loaded=await g.prepare({maxReads:0});
      assert.equal(loaded.restored,138);assert.equal(loaded.readCount,0);assert.equal(passages,138);
      const next=await get(g);
      assert.deepEqual(next.evidence,top.evidence);
      assert(reader.isCurrent(next));
      a.forget("d97","0");
      assert(!reader.isCurrent(next));
      miss(await get(g),"stale");
      g.close();
      const h=reader.localFinder(opt);
      assert.equal((await h.prepare({maxReads:0})).state,"refine");
      assert.equal((await h.prepare({maxReads:137})).indexed,137);
      assert(!(await get(h)).evidence.some(x=>x.text==="item 97"));
      assert.equal(passages,275);h.close();
    }finally{other.close();}
  }));
}
test("explicit recall with a first-person hedge can use an index, without reviving a stale request",async()=>{
  const {finder,a,c,batches}=make(createMemoryStore());
  a.remember(row(bell));
  const f=finder();await f.prepare(build);
  for(const text of ["修的是哪口钟来着？我一时记不清了。",query+" I don't remember the details."]){
    const leads=await f.find(text,search);
    assert.equal(leads.state,"ok");assert(c.isCurrent(leads));
    assert.deepEqual(batches.at(-1).texts,[text]);
    const before=batches.length;
    for(const extra of [" Don't remember the details."," 请别提了。"," 我改了主意。"," I changed my mind."]){
      const retired=await f.find(query+extra,search);
      assert(!c.isCurrent(leads));assert(!retired.evidence.length);
      assert(["private","refine"].includes(retired.state));assert.equal(batches.length,before);
    }
  }
  f.close();
});

test("a pause after a question preempts even an in-flight search and is not a lasting preference",async()=>{
  const store=createMemoryStore(),initialCounts={policy:0,read:0,encode:0};
  for(const [name,key] of [["policy","policy"],["localRows","read"]]){
    const original=store[name];
    store[name]=(...args)=>{initialCounts[key]++;return original(...args);};
  }
  const {a,c,finder,encode}=make(store);
  assert.equal(a.remember(row(bell)),"ok");
  let resume,started;
  const entered=new Promise(resolve=>{started=resolve;});
  const f=finder({encode:async batch=>{
    initialCounts.encode++;
    if(batch.kind==="query"&&started){
      started();started=undefined;
      await new Promise(resolve=>{resume=resolve;});
    }
    return encode(batch);
  }});
  await f.prepare(build);
  const pending=f.find(query,search);
  await entered;
  const stops=[
    "请别提了。","先别问。","我不想被追问。","这话题先到这儿吧。","我不想继续这个话题。",
    "请不要再提那天的事了。","请别提那家修表铺。","别再提。","能不再提那件事吗？","我们今天就到这吧。","不必提从前的事。","请 别 \u2060 提了。",
    "Can we leave it here?","Please drop this subject.","Let’s stop talking about it.",
    "Ｃｏｕｌｄ　ｗｅ　ｌｅａｖｅ　ｉｔ　ｈｅｒｅ？","Stop bringing that up.","Let's leave that for now."
  ];
  const chat=c.conversation(()=>true);
  const before={...initialCounts};
  for(const stop of stops){
    const text=query+" "+stop;
    const paused=chat.receive(text);
    assert.equal(paused.action,"pause",stop);
    assert(!paused.packet);
    const here=await f.find(text,search);
    miss(here,"private");
    assert.equal(here.readCount,0);
    assert.deepEqual(initialCounts,before);
  }
  resume();miss(await pending,"stale");assert.equal(before.read,initialCounts.read);
  for(const [i,stop] of stops.entries()){
    assert.equal(a.remember(row(bell+" "+stop,i+2)),"skipped",stop);
    const text=query+" "+stop;
    assert.equal(c.findSessions(text).state,"private");
    assert.equal(c.recall(text).state,"private");
  }
  const later=await f.find(query,search);
  assert.equal(later.evidence[0].text,bell);
  assert(c.isCurrent(later));assert.equal(c.status().enabled,true);
  f.close();
});

test("asking about a situation, postponement or another person's choice isn't an instruction to stop",()=>{
  const {a,c}=make(createMemoryStore());
  const controls=[
    "要不要问问姐姐？","我在想要不要问问同事。","别提多开心了！","提醒我今天别提前走。","请别提交新的材料。",
    "我希望你先听我说完。","我想确认下你什么时候提醒我？我有点记不清了。",
    "Do not end the conversation.","I read a book about how to end the conversation.",
    "I'll skip it for now and make a choice later.","Which day did we meet? I don't recall the date."
  ];
  for(const text of controls){
    assert.notEqual(c.findSessions(text).state,"private",text);
  }
  assert.equal(a.remember(row("别提有多开心了！")),"ok");
});
