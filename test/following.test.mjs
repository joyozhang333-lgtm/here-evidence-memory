import test from "node:test";
import assert from "node:assert/strict";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";
import {isBuiltin} from "node:module";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomBytes} from "node:crypto";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";

const sqlite=isBuiltin("node:sqlite")?await import("here-evidence-memory/sqlite"):undefined;
const now=Date.UTC(2026,10,21);
const owner={tenantId:"t",userId:"test"};
const seed="我想给姐姐买一件生日礼物。",next="挑好了，是一把红伞。";
const q="给姐姐买了什么生日礼物？";
const both=()=>[0,1];
function setup(opts={},extra={}){
  const memory=createAgentMemory({clock:()=>now,...opts});
  const as=(product,user=owner)=>memory.forProduct({...user,product});
  const writer=as("journal"),reader=as("coach"),other=as("list");
  for(const p of [writer,reader,other])if(!p.status().enabled)p.grant();
  function write(turnId,text,at,options={},app=writer){
    assert.equal(app.remember({sessionId:"s",turnId,text,at,...options}),"ok");
  }
  if(!extra.skip){
    write("a",seed,100,extra.a);
    write("b",next,300,extra.b);
  }
  return {memory,as,writer,reader,other,write,search:(settings={})=>reader.findSessions(q,settings)};
}
test("a wordless continuation requires separate review and both sources through packing and citation",async()=>{
  const {reader,search,writer}=setup();
  for(const searchResult of [search({turnsPerSession:2}),await reader.findSessionsAsync(q,({passages})=>passages.map(()=>0)),
      await reader.findSessionsAsync(q,({passages})=>passages.map(()=>0),{rerankLimit:2})]){
    assert.deepEqual(searchResult.evidence.map(v=>v.text),[seed]);
    const pair=await reader.reviewNext(searchResult,0,input=>{
      assert.equal(input.question,q);
      assert(Object.isFrozen(input.candidates)&&Object.isFrozen(input.candidates[0]));
      assert.deepEqual(input.candidates,[{index:0,at:100,text:seed},{index:1,at:300,text:next}]);
      return both();
    },{maxReads:2});
    assert.equal(pair.reason,"selected");assert.equal(pair.readCount,2);
    assert.deepEqual(pair.evidence.map(v=>v.text),[seed,next]);
    assert.equal(reader.packet(pair,{maxQuotes:1}).text,"");
    const packet=reader.packet(pair,{format:"history",language:"zh"});
    assert.equal(packet.reason,"ready");
    assert.deepEqual(packet.evidence.map(v=>v.text),[seed,next]);
    assert.equal(reader.packet(pair,{format:"history",language:"zh",maxBytes:packet.bytes-1}).text,"");
    assert.equal(reader.cite(packet,[1]).reason,"incomplete");
    assert.equal(reader.cite(packet,[2]).reason,"incomplete");
    assert.equal(reader.cite(packet,[1,2]).reason,"resolved");
    assert.equal((await reader.review(pair,()=>[1])).reason,"insufficient");
    assert.equal((await reader.reviewNext(pair,0,both)).reason,"invalid");
    assert.equal((await reader.reviewNext(searchResult,0,()=>[1])).reason,"insufficient");
    assert.equal((await reader.reviewNext(searchResult,0,()=>[])).reason,"insufficient");
    assert.equal((await reader.reviewNext(searchResult,0,()=>[0,0])).reason,"invalid");
    assert.equal((await reader.reviewNext(searchResult,0,()=>{throw Error("unavailable");})).reason,"unavailable");
    assert.equal((await reader.reviewNext(searchResult,0,both,{maxReads:1})).state,"refine");
  }
  const pair=await reader.reviewNext(search(),0,both);
  const packet=reader.packet(pair);
  writer.forget("s","b");
  assert(!reader.isCurrent(pair));
  assert.equal(reader.cite(packet,[1,2]).reason,"stale");
});

test("only an original live search on this handle can expand, and only within time and character bounds",async()=>{
  const {reader,as,search,writer}=setup();
  const found=search();
  let called=0;
  const check=()=>{called++;return both();};
  assert.equal((await as("coach").reviewNext(found,0,check)).reason,"stale");
  assert.equal((await reader.reviewNext({...found},0,check)).reason,"stale");
  for(const raw of [reader.screen(found),reader.recall(q),reader.trace(q),await reader.review(found,()=>[0])])
    assert.equal((await reader.reviewNext(raw,0,check)).reason,"invalid");
  for(const i of [1,-1,NaN,Infinity,0.1])assert.equal((await reader.reviewNext(found,i,check)).reason,"invalid");
  assert.equal((await reader.reviewNext(search({asOf:299}),0,check)).reason,"insufficient");
  assert.equal((await reader.reviewNext(search({maxChars:seed.length+next.length-1}),0,check)).reason,"insufficient");
  assert.equal((await reader.reviewNext(found,0,check,{maxGapMs:199})).reason,"insufficient");
  for(const opts of [{maxGapMs:0},{maxReads:-1},{maxReads:5.5}])
    await assert.rejects(reader.reviewNext(found,0,check,opts),RangeError);
  writer.revoke();
  assert.equal((await reader.reviewNext(found,0,check)).reason,"stale");
  assert.equal(called,0);
});
test("honor the original product, session, timestamp, topic and host filters before review",async()=>{
  const {reader,search,write,as,other}=setup();
  write("d","另一场聊天。",250,{sessionId:"different"});
  write("e","另一个产品。",250,{},other);
  const foreign=as("journal",{tenantId:"t",userId:"separate"});foreign.grant();
  write("f","另一位顾客。",240,{},foreign);
  const pair=await reader.reviewNext(search({products:["journal"]}),0,both);
  assert.deepEqual(pair.evidence.map(v=>v.text),[seed,next]);
  assert.equal(pair.readCount,3);
  let called=0;
  const check=()=>{called++;return both();};
  for(const tied of [100,300]){
    const x=setup();
    x.write("tie","另一种说法。",tied);
    assert.equal((await x.reader.reviewNext(x.search(),0,check)).reason,"insufficient");
  }
  const topics=setup({},{a:{factKey:"one"},b:{factKey:"two"}});
  assert.equal((await topics.reader.reviewNext(topics.search(),0,check)).reason,"insufficient");
  const distant=setup({},{skip:true});
  distant.write("old",seed,20);distant.write("new",next,31*60000);
  assert.equal((await distant.reader.reviewNext(distant.search(),0,check)).reason,"insufficient");
  let allowed=true;
  const x=setup({allow:row=>allowed||row.turnId!=="denied"});
  x.write("denied","换成另外一件了。",250);
  const earlier=x.search();
  allowed=false;
  assert.equal((await x.reader.reviewNext(earlier,0,check)).reason,"insufficient");
  assert.equal(called,0);
});
test("a source cancellation or another append during async review drops both quotes",async()=>{
  for(const action of ["append","revoke","allow","erase"]){
    let approved=true;
    const {reader,writer,write,search}=setup({allow:row=>approved||row.turnId!=="b"});
    const result=await reader.reviewNext(search(),0,async()=>{
      await Promise.resolve();
      if(action==="append")write("c","还是没有买。",320);
      if(action==="revoke")writer.revoke();
      if(action==="allow")approved=false;
      if(action==="erase")writer.forget("s","a");
      return both();
    });
    assert.equal(result.reason,"stale");assert.deepEqual(result.evidence,[]);
  }
});
test("an unmetered third party store cannot silently perform a full read",async()=>{
  const store=createMemoryStore();delete store.supportsReadBudget;
  const {reader,search}=setup({store});
  const leads=search();store.list=()=>{throw Error("Unexpected scan");};
  assert.equal((await reader.reviewNext(leads,0,both)).state,"refine");
});

function compact(t){
  const dir=mkdtempSync(join(tmpdir(),"meetanew-next-"));
  const filename=join(dir,"db"),key=randomBytes(32);
  const active=new Set();
  function open(cacheSessionStats=true){
    const store=sqlite.openSQLiteStore({filename,key,layout:"compact",cacheSessionStats});
    active.add(store);return store;
  }
  t.after(()=>{for(const c of active)c.close();rmSync(dir,{recursive:true,force:true});});
  return {open,filename};
}
if(sqlite){
test("a 5,000 turn session only needs two additional reads, including after restart",async t=>{
  const {open,filename}=compact(t);
  const store=open();
  const {reader,writer,search}=setup({store});
  const filler=Array.from({length:4998},(_,i)=>({role:"user",at:i+500,sessionId:"s",turnId:"x"+i,text:"今天沿湖慢走。"}));
  const preview=writer.previewImport(filler);
  assert.equal(writer.commitImport(preview).inserted,filler.length);
  const opts={maxReads:2};
  assert.equal((await reader.reviewNext(search(),0,both)).state,"refine");
  assert.throws(()=>writer.indexHistory({followUps:1}),TypeError);
  assert.equal(writer.indexHistory({followUps:true}),5000);
  assert.equal(writer.indexHistory({followUps:true,maxBytes:4}),0);
  const other=setup({store:open(false)},{skip:true});
  const lookup=()=>other.search({maxReads:64});
  const leads=lookup();
  assert.equal(leads.state,"ok");
  const proof={...opts,isAdjacent:({before,after})=>before.turnId==="a"&&after.turnId==="b"};
  const direct=other.reader.findQuotes(q,{containing:["姐姐","生日礼物"]});
  const verified=await other.reader.reviewAdjacent(direct,0,both,proof);
  assert.equal(verified.reason,"selected");assert.equal(verified.readCount,2);
  const found=await other.reader.reviewNext(leads,0,both,opts);
  assert.equal(found.readCount,2);assert.equal(found.reason,"selected");
  assert.deepEqual(found.evidence.map(v=>v.text),[seed,next]);
  assert(!readFileSync(filename).includes(Buffer.from(next)));
  assert.equal((await other.reader.reviewNext(leads,0,both,{maxReads:1})).state,"refine");
  // Tail is backdated, in another connection and does not match the query.
  other.write("c","中间又说了一句话。",200);
  assert(!other.reader.isCurrent(verified));
  assert.equal((await other.reader.reviewAdjacent(lookup(),0,both,{...proof,maxReads:3})).reason,"insufficient");
  assert.equal((await reader.reviewNext(search(),0,both,opts)).state,"refine");
  const after=await reader.reviewNext(search(),0,both,{maxReads:3});
  assert.equal(after.readCount,3);assert.equal(after.evidence[1].turnId,"c");
  assert.equal(writer.indexHistory({followUps:true}),5001);
  assert.equal((await reader.reviewNext(search(),0,both,opts)).evidence[1].turnId,"c");
  other.write("ambiguous","同一时间的另一句话。",200);
  assert.equal((await reader.reviewNext(search(),0,both,{maxReads:3})).reason,"insufficient");
  assert.equal(writer.indexHistory({followUps:true}),5002);
  assert.equal((await reader.reviewNext(search(),0,both,{maxReads:3})).reason,"insufficient");
  other.writer.forget("s","ambiguous");
  assert.equal((await reader.reviewNext(search(),0,both,opts)).state,"refine");
  assert.equal(writer.indexHistory(),5001);
  assert.equal((await reader.reviewNext(search(),0,both,opts)).state,"refine");
});

test("out-of-order imports, ties, tail anchors and tiny mixed sessions agree with scans",async t=>{
  const {open}=compact(t);
  const {reader,writer,write,search}=setup({store:open()},{skip:true});
  write("lead",seed,6000);
  write("following",next,8000);
  write("early","更早的安排。",5000);
  write("different","隔壁",7000,{sessionId:"second"});
  const probe=async()=>{
    const result=await reader.reviewNext(search(),0,both);
    return [result.reason,result.evidence.map(r=>r.turnId)];
  };
  for(const [n,at] of [[0,0],[1,7500],[2,7500],[3,6700],[4,6000]]){
    if(n)write("later"+n,"后来又变了。",at);
    const after=await probe();
    writer.dropIndex();
    const scan=await probe();
    assert.deepEqual(after,scan);
    assert.equal(writer.indexHistory({followUps:true}),n+4);
    assert.deepEqual(await probe(),scan);
  }
  assert.deepEqual(await probe(),["insufficient",[]]);
  write("late-import",seed,5010,{sessionId:"second"});
  const leads=search({limit:4});
  const i=leads.evidence.findIndex(row=>row.turnId==="late-import");
  assert(i>=0);
  assert.equal((await reader.reviewNext(leads,i,both,{maxReads:3})).state,"refine");
  assert.equal((await reader.reviewNext(leads,i,both)).evidence[1].turnId,"different");
});
}

test("a reviewed pair preserves the order of the exchange even on a linked topic with the same calendar date",async()=>{
  const {reader,search}=setup({},{a:{factKey:"present"},b:{factKey:"present"}});
  const pair=await reader.reviewNext(search(),0,both);
  for(const format of ["labeled","history"]){
    const packet=reader.packet(pair,{format});
    assert.deepEqual(packet.evidence.map(row=>row.text),[seed,next]);
    assert(packet.evidence.every(row=>row.use==="historical"));
    assert.equal(reader.packet(pair,{format,maxBytes:packet.bytes-1}).reason,"budget");
    assert.equal(reader.cite(packet,[1,2]).reason,"resolved");
  }
});

test("retained is different from consecutive when the archive omits an intervening user turn",async()=>{
  for(const cause of ["private","redacted","unselected","withdrawn"]){
    const {writer,reader,search}=setup({},{skip:true});
    const rows=[{id:"a",text:seed,at:100},{id:"break",text:"后来谈起了另一件事。",at:200},
      {id:"b",text:next,at:300}].map(item=>({...item,role:"user",sessionId:"s"}));
    if(cause==="private"||cause==="redacted")rows[1][cause]=true;
    const preview=writer.previewImport(rows);
    const result=writer.commitImport(preview,cause==="unselected"?[0,2]:undefined);
    if(cause==="withdrawn")writer.forget("s","break");
    assert.equal(result.inserted,cause==="withdrawn"?3:2);
    const leads=search();
    assert.equal((await reader.reviewNext(leads,0,both)).reason,"selected");
    let reviewed=false;
    const seen=[];
    const filtered=await reader.reviewAdjacent(leads,0,()=>{reviewed=true;return both();},{
      isAdjacent:pair=>{
        seen.push(pair);
        const pos=ref=>rows.findIndex(r=>r.id===ref.turnId&&r.at===ref.at);
        return pos(pair.before)>=0&&pos(pair.after)===pos(pair.before)+1;
      }
    });
    assert.equal(reviewed,false);
    assert.equal(filtered.reason,"insufficient");
    assert.equal(filtered.evidence.length,0);
    assert.equal(filtered.readCount,2);
    assert.deepEqual(seen,[{product:"journal",sessionId:"s",before:{turnId:"a",at:100},after:{turnId:"b",at:300}}]);
    assert(Object.isFrozen(seen[0])&&Object.isFrozen(seen[0].before)&&Object.isFrozen(seen[0].after));
    assert(!JSON.stringify(filtered).includes(next));
  }
});

test("invalid source checks and timing limits never send text to a reviewer",async()=>{
  const {reader,search}=setup();
  let calls=0;
  const decide=()=>{calls++;return both()};
  const leads=search();
  for(const options of [undefined,null,{},false,{isAdjacent:true}]){
    await assert.rejects(reader.reviewAdjacent(leads,0,decide,options),TypeError);
  }
  for(const isAdjacent of [()=>{throw Error("offline")},()=>1,()=>"yes",()=>undefined,
    ()=>null,async()=>true,async()=>{throw Error("asynchronous check")}]){
    assert.equal((await reader.reviewAdjacent(leads,0,decide,{isAdjacent})).reason,"unavailable");
  }
  let orderCalls=0;
  const options={isAdjacent:()=>{orderCalls++;return true}};
  assert.equal((await reader.reviewAdjacent({...leads},0,decide,options)).reason,"stale");
  assert.equal((await reader.reviewAdjacent(leads,0,decide,{...options,maxGapMs:100})).reason,"insufficient");
  assert.equal((await reader.reviewAdjacent(leads,0,decide,{...options,maxReads:1})).state,"refine");
  assert.equal((await reader.reviewAdjacent(leads,-1,decide,options)).reason,"invalid");
  assert.equal(calls,0);
  assert.equal(orderCalls,0);
});

test("source order stays attached through review, screening, packing, citations and confirmation",async()=>{
  const {memory,reader,search}=setup();
  let active=true;
  const options={isAdjacent:pair=>active&&pair.before.turnId==="a"&&pair.after.turnId==="b"};
  const leads=search();
  const pair=await reader.reviewAdjacent(leads,0,both,options);
  assert.equal(pair.reason,"selected");
  assert.equal((await reader.review(pair,()=>[0])).reason,"insufficient");
  const checked=reader.screen(pair,{});
  const again=await reader.review(pair,both);
  const packet=reader.packet(again,{format:"history",language:"zh"});
  assert.equal(packet.reason,"ready");
  assert.equal(reader.packet(again,{maxQuotes:1}).reason,"budget");
  assert.equal(reader.cite(packet,[1]).reason,"incomplete");
  const cites=reader.cite(packet,[1,2]);
  assert.equal(cites.reason,"resolved");
  for(const receipt of [pair,checked,again,packet,cites])assert(reader.isCurrent(receipt));
  active=false;
  assert.equal(reader.cite(packet,[1,2]).reason,"stale");
  active=true;
  for(const receipt of [pair,checked,again,packet,cites])assert(!reader.isCurrent(receipt));
  assert.equal(reader.packet(again).reason,"stale");
  assert.equal((await reader.review(pair,both)).reason,"stale");
  assert.throws(()=>memory.confirmTopic(owner,cites,[0,1],"gift"),/STALE_MEMORY_POLICY/);
  assert.equal((await reader.reviewAdjacent(leads,0,both,options)).reason,"selected");
});

test("dropping source permission during any asynchronous review or callback retires the pair",async()=>{
  const {reader,writer,search}=setup();
  let current=true;
  const options={isAdjacent:()=>current};
  assert.equal((await reader.reviewAdjacent(search(),0,async()=>{
    await Promise.resolve();current=false;return both();
  },options)).reason,"stale");
  current=true;
  const fresh=await reader.reviewAdjacent(search(),0,both,options);
  const packet=reader.packet(fresh,{maxTokens:100,countTokens(){current=false;return 1}});
  assert.equal(packet.reason,"stale");
  current=true;
  let invoked=0;
  assert.equal((await reader.reviewAdjacent(search(),0,()=>{invoked++;return both()},{
    isAdjacent:()=>{writer.revoke();return true}
  })).reason,"stale");
  assert.equal(invoked,0);
});
