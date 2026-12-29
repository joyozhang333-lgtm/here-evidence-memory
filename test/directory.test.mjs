import { test } from "node:test";
import {isBuiltin} from "node:module";
import {createAgentMemory} from "here-evidence-memory/agent";
import {randomBytes} from "node:crypto";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {mkdtempSync,readFileSync,readdirSync,rmSync} from "node:fs";
import assert from "node:assert/strict";
const sqlite=isBuiltin("node:sqlite")?await import("here-evidence-memory/sqlite"):undefined;
const owner={tenantId:"test",userId:"fictional"};
function setup(t){
  const path=mkdtempSync(join(tmpdir(),"directory-")),filename=join(path,"db"),key=randomBytes(32);
  const connections=[];
  function open(options={},cacheSessionStats=true){
    const store=sqlite.openSQLiteStore({filename,key,layout:"compact",cacheSessionStats});
    connections.push(store);
    const mem=createAgentMemory({store,clock:()=>100000,...options});
    return {mem,store,app:(product,member=owner)=>mem.forProduct({...member,product})};
  }
  t.after(()=>{connections.forEach(c=>c.close());rmSync(path,{force:true,recursive:true});});
  return {path,filename,key,open,...open()};
}
const normalize=({scanned,...output})=>output;
const history=Array.from({length:620},(_,i)=>({sessionId:"session-"+Math.floor(i/7),turnId:"msg-"+i,role:"user",at:i*30+2,text:[
  "I changed my mind about my Japanese lessons.","我喜欢蓝天，想念家的味道。","I just moved to Lisbon.",
  "关于我爸，他喜欢游泳。","那个橘子有点酸。","I was reading stories to my children.",
  "今天回到小院看白鹭。","Do you remember who won the match?","我开始骑单车。",
  "On a cold day of winter we reached a village.","I liked my first bicycle."
][i%11]+" "+(i%31===0?"🥝":String(i))}));
if(sqlite){
test("indexed queries match exhaustive results across aliases, products, timestamps, extra turns and restarts",t=>{
  const {open,app,path}=setup(t);
  const a=app("author"),b=app("listener"),reader=app("journal");
  a.grant();b.grant();reader.grant();
  for(const [i,writer] of [a,b].entries()){
    const report=writer.previewImport(history.filter((_,n)=>n%2===i),{topicFor:row=>"story-"+(row.at%137)});
    assert.equal(writer.commitImport(report).inserted,310);
  }
  const queries=["move","my father","爸爸的事","mom","自行车","kids","blue","今天","lisbon","柠檬","小院","蓝天",
    "winters","story children","changed mind","japanese","单车","bicycle","read stories","家","cold village",
    "work","我爸喜欢什么运动","9","83","中英文 reading","不曾聊过","🥝","last time","还记得吗","1970-01-01"];
  function get(client){
    const results=[];
    for(const method of ["trace","brief","findSessions"])for(const [i,q] of queries.entries()){
      const options={limit:4,maxChars:182,...(i%5===2?{products:["author"]}:{})};
      results.push(normalize(client[method](q,options)));
    }
    return results;
  }
  const baseline=get(reader);
  assert.equal(a.indexHistory(),310);assert.equal(b.indexHistory(),310);
  const other=open().app("journal");
  const check=other.findSessions("children");
  assert(check.scanned>0&&check.scanned<200);
  assert.deepEqual(get(other),baseline);
  for(const file of readdirSync(path)){
    const bytes=readFileSync(join(path,file));
    for(const word of ["japanese","小院","lisbon","children","story-","session-"])assert(!bytes.includes(word));
  }
  b.remember({sessionId:"session-0",turnId:"tail",at:50000,text:"Yesterday we took the early train to Lisbon."});
  assert(!other.isCurrent(check));
  reader.remember({sessionId:"outside",turnId:"tail",at:55000,text:"我爸爸又教了我一个新花样。"});
  const fresh=get(other);
  a.dropIndex();b.dropIndex();
  assert.deepEqual(fresh,get(reader));
  assert.equal(other.findSessions("children").scanned,622);
});
test("a wordless correction in another app, delete, relink, revoke, fallback and authorization",t=>{
  const {open,app,mem}=setup(t);
  const a=app("a"),b=app("b");
  a.grant();b.grant();
  const sample={sessionId:"s",turnId:"t",at:3,factKey:"hobby",text:"我喜欢在芦苇湾钓鱼。"};
  a.remember(sample);
  b.remember({...sample,at:5,text:"我决定以后都去南湖。"});
  const foreign=app("a",{...owner,userId:"unrelated"});
  foreign.grant();foreign.remember({...sample,at:7,text:"我在芦苇湾滑雪。"});
  for(const client of [a,b,foreign])assert.equal(client.indexHistory(),1);
  const reader=open().app("b");
  const result=reader.trace("芦苇湾");
  assert.deepEqual(result.evidence.map(x=>x.at),[3,5]);
  assert.deepEqual(reader.trace("芦苇湾",{products:["a"]}).evidence.map(x=>x.at),[3]);
  assert.deepEqual(reader.trace("芦苇湾",{asOf:4}).evidence.map(x=>x.at),[3]);
  assert.equal(open({allow:r=>r.product!=="b"}).app("b").trace("芦苇湾").next,"check-now");
  assert.equal(reader.findSessions("reed",{aliases:[["reed","芦苇湾"]]}).evidence.length,1);
  assert.equal(reader.findSessions("reed",{semanticScore:()=>0.99}).evidence.length,2);
  a.remember({...sample,factKey:"new",at:9,turnId:"new",text:"我喜欢修手表。"});
  b.remember({...sample,at:11,turnId:"new",text:"我决定改去划船。"});
  assert(!reader.isCurrent(result));
  assert.deepEqual(reader.trace("芦苇湾").evidence.map(x=>x.at),[3,5,11]);
  const link=b.findSessions("手表");
  mem.confirmTopic(owner,link,[0],null);
  assert(!b.isCurrent(link));
  assert.equal(reader.findSessions("手表").evidence[0].factKey,undefined);
  a.indexHistory();b.indexHistory();
  mem.forgetTopic(owner,"hobby");
  assert.equal(reader.findSessions("芦苇湾").evidence.length,0);
  assert.equal(foreign.findSessions("芦苇湾").evidence.length,1);
  a.indexHistory();
  a.revoke();a.grant();
  assert.equal(reader.findSessions("手表").evidence.length,0);
});
test("an index rebuild cannot enroll a product or evade an application visibility filter",t=>{
  const {app,open}=setup(t);
  const a=app("a");
  assert.equal(a.indexHistory(),0);
  a.grant();
  assert.throws(()=>open({allow:()=>true}).app("a").indexHistory(),/UNAVAILABLE/);
  assert.throws(()=>a.indexHistory({maxBytes:0}),/positive/);
  a.commitImport(a.previewImport(history.slice(0,100)));
  assert.equal(a.indexHistory({maxBytes:1}),0);
  assert.equal(a.findSessions("lisbon").scanned,100);
  assert.equal(a.indexHistory({maxBytes:100000}),100);
  assert.equal(a.indexHistory({maxBytes:1}),0);
  assert(a.findSessions("lisbon").scanned<100);
  a.dropIndex();assert.equal(a.findSessions("lisbon").scanned,100);
});

test("cached statistics track indexed and new sessions, rebuilds, account switches and external erasure",t=>{
  const {open,app}=setup(t);
  const a=app("a"),reader=app("reader"),cold=open({},false).app("reader");
  a.grant();reader.grant();
  const other=app("a",{...owner,userId:"another"});
  other.grant();
  other.remember({sessionId:"alpha",turnId:"same",at:1,text:"The apple on the table was red."});
  other.indexHistory();
  const ask=user=>normalize(user.findSessions("apple orchard"));
  for(let i=0;i<210;i++)a.remember({sessionId:i<5?"alpha":"s"+Math.floor(i/6),turnId:"m"+i,at:i,
    text:i%19===0?"We visited the apple orchard.":"I like watching the oak trees."});
  assert.equal(a.indexHistory(),210);
  const first=ask(reader);
  for(const client of [reader,cold])assert.deepEqual(ask(client),first);
  const second=open().app("a");
  second.remember({sessionId:"alpha",turnId:"new",at:500,text:"A new apple on the tree in the orchard."});
  second.remember({sessionId:"beta",turnId:"new2",at:501,text:"A new apple on the tree."});
  const current=ask(reader);
  assert.equal(ask(other).evidence.length,1);
  assert.deepEqual(ask(cold),current);
  assert.deepEqual(ask(reader),current);
  assert.equal(second.indexHistory(),212);
  assert.deepEqual(ask(reader),current);
  second.dropIndex();
  assert.deepEqual(ask(reader),current);
  assert.equal(second.indexHistory(),212);
  const old=reader.findSessions("apple orchard");
  second.clear();
  assert(!reader.isCurrent(old));
  assert.equal(reader.findSessions("apple orchard").evidence.length,0);
});
}

if(sqlite)test("small, dense multilingual histories use a bounded encrypted filter without lost rows",async t=>{
  const {open,filename,app,store}=setup(t);
  const writer=app("journal"),reader=app("reader"),elsewhere=app("notes");
  for(const x of [writer,reader,elsewhere])x.grant();
  // Non-contiguous row IDs, a partial final byte, and many distinct words.
  for(let i=0;i<193;i++){
    const text=Array.from({length:28},(_,j)=>String.fromCodePoint(0x5000+(i*29+j)%8000)).join("")+
      (i===13?" 芦苇湾的水彩画落在旧船舱里了。":" 明天出门走走。");
    assert.equal(writer.remember({sessionId:"s-"+(i>>3),turnId:"t-"+i,text,at:100+i}),"ok");
    if(i%11===0)elsewhere.remember({sessionId:"other",turnId:"o"+i,text:"Something unrelated."});
  }
  const queries=["芦苇湾","水彩画","旧船舱","芦","明天","出门走走","something","something unrelated"];
  for(const i of [0,1,6,7,8,97,130,191,192])queries.push(String.fromCharCode(0x5000+i*29,0x5001+i*29));
  function all(x){return queries.map(q=>normalize(x.findSessions(q,{products:["journal"]})));}
  const baseline=all(reader);
  assert.equal(writer.indexHistory(),193);
  assert.equal(writer.indexHistory({maxBytes:1}),0);
  const {DatabaseSync}=await import("node:sqlite");
  const db=new DatabaseSync(filename);
  assert.equal(db.prepare("SELECT count(*) AS n FROM hem_lexical").get().n,2);
  assert(db.prepare("SELECT sum(length(sealed)) AS n FROM hem_lexical").get().n<=193*64);
  assert.match(db.prepare("EXPLAIN QUERY PLAN SELECT rid FROM hem_records WHERE p=? AND rid>? ORDER BY rid").get().detail,/rid>|rowid>/);
  db.close();
  store.close();
  const again=open().app("reader");
  assert.deepEqual(all(again),baseline);
  const metered=again.findSessions("芦苇湾",{products:["journal"],maxReads:193});
  assert.equal(metered.state,"ok");assert(metered.readCount<193);
  assert.equal(metered.evidence[0].turnId,"t-13");
  const other=open().app("journal");
  other.remember({sessionId:"s2",turnId:"tail",text:"芦苇湾也有风车。",at:800});
  assert(!again.isCurrent(metered));
  assert.equal(again.findSessions("芦苇湾").evidence.length,2);
  other.forget("s-1","t-13");
  assert.deepEqual(again.findSessions("芦苇湾").evidence.map(x=>x.turnId),["tail"]);
});

if(sqlite)test("repeated terms can be separated without forfeiting a tighter index budget",async t=>{
  // A small deterministic routing fixture. The integration suite also uses
  // the normal encrypted adapter with independent keys and full restarts.
  const {DatabaseSync}=await import("node:sqlite");
  const {installDirectory,directory}=await import("../adapters/directory.mjs");
  const db=new DatabaseSync(":memory:");
  t.after(()=>db.close());
  db.exec("CREATE TABLE hem_products(num INTEGER PRIMARY KEY,owner,product,n);"+
    "INSERT INTO hem_products VALUES (1,1,1,200);"+
    "CREATE TABLE hem_records(rid INTEGER PRIMARY KEY,p,identity,sealed,topic);");
  installDirectory(db);
  const insert=db.prepare("INSERT INTO hem_records VALUES (?,1,?,?,NULL)");
  for(let i=1;i<=200;i++)insert.run(i,i,String(i%20));
  const encode=(aad,value)=>Buffer.isBuffer(value)?value:Buffer.from(JSON.stringify(value));
  const decode=(aad,bytes)=>aad.length===3?JSON.parse(Buffer.from(bytes).toString()):Buffer.from(bytes);
  let sameLabel=false;
  const {operations}=directory({
    db,checkOpen(){},transact:(_db,_write,work)=>work(),
    policy:()=>({revision:1,products:["a"]}),ownerFor:()=>1,productFor:()=>1,
    unpack:(_owner,_product,id,text)=>({turnId:String(id),sessionId:"s",at:id,text}),
    write:encode,read:decode,cacheSessionStats:true,
    // A simple numeric map for this test only. The old layout assigns
    // multiples of 8,192 to the same bucket. Full source verification is
    // still required when no tested width can separate the terms.
    digest(_kind,_owner,_product,word){
      const bytes=Buffer.alloc(4);
      bytes.writeUInt32BE(word==="all"?1:sameLabel?0:Number(word)*8192);
      return bytes.toString("base64url");
    }
  });
  const tok=text=>({length:2,words:["all",text],literals:true});
  const build=max=>operations.indexProduct({},"a",1,5,tok,max);
  const size=()=>db.prepare("SELECT sum(length(sealed)) AS n FROM hem_lexical").get().n;
  const width=()=>JSON.parse(Buffer.from(db.prepare("SELECT sealed FROM hem_lexical WHERE slot=-1").get().sealed)).width;
  function verify(wanted){
    for(let i=0;i<20;i++){
      let opened=0;
      const result=operations.listContaining({},["a"],["all",String(i)],5,500,tok,n=>opened+=n);
      assert.equal(opened,wanted);
      assert.equal(result.records.filter(row=>row.text===String(i)).length,10);
    }
  }
  assert.equal(build(),200);
  assert(width()>8192);
  verify(10);
  const tight=size()-10;
  assert.equal(build(tight),200);
  assert(size()<=tight);
  assert.equal(width(),8192);
  verify(200);
  assert.equal(build(1),0);
  verify(200); // A failed rebuild leaves the usable directory intact.
  sameLabel=true;
  assert.equal(build(),200);
  assert.equal(width(),8192);
  verify(200);
});

if(sqlite)for(const large of [false,true])test("older boundaries are excluded during "+(large?"dense":"small")+" rebuild and cannot be skipped",async t=>{
  const {app,open,store}=setup(t),writer=app("diary"),reader=app("agent");
  writer.grant();reader.grant();
  const scope=JSON.stringify(["hem/1",owner.tenantId,owner.userId,"default"]);
  const revision=store.policy(scope).revision;
  const restricted="旧码头的事，请别提了。";
  const id=i=>({product:"diary",sessionId:i<3?"main":"session-"+Math.floor(i/3),turnId:String(i),at:i+1});
  const legacy=(i,override)=>assert.equal(store.apply(scope,revision,{kind:"append",
    record:{...id(i),factKey:"story",text:restricted,...override}}),"ok");
  const n=large?160:6;
  legacy(0,{text:"我考虑去木工课。"});legacy(1);legacy(2,{text:"门票过期了。"});
  for(let i=3;i<n;i++){
    if(i%5===0||i===n-1)legacy(i);
    else legacy(i,{text:"这条记录里有一架钢琴，还有颜色"+i+"和书签"+i*7+"。"});
  }
  const visible=(i,count)=>i===0||i===2||i>2&&i%5!==0&&i<count-1;
  const summary=client=>["钢琴","报名木工课","门票","旧码头"].map(q=>{
    const search=client.findSessions(q,{limit:9,maxReads:1000});
    const trace=client.trace(q,{limit:5,maxReads:1000});
    assert.equal(search.state,"ok");assert.equal(trace.state,"ok");
    assert(!JSON.stringify([trace,search]).includes("旧码头"));
    return [search.evidence,trace.evidence,trace.reason];
  });
  const baseline=summary(reader);
  const options={followUps:true,endpoints:true,maxBytes:256000};
  assert.equal(writer.indexHistory(options),n);
  const reopened=open().app("agent");
  assert.deepEqual(summary(reopened),baseline);
  const all=reopened.conversation(()=>true).originals("story",{which:"all",maxReads:n,maxChars:50000});
  assert.equal(all.read().length,Array.from({length:n},(_,i)=>i).filter(i=>visible(i,n)).length);
  const lead=reopened.findQuotes("当时说过什么？",{containing:["木工课"],maxReads:n});
  assert.equal(lead.evidence.length,1);
  const blocked=await reopened.reviewNext(lead,0,()=>assert.fail("private gap was skipped"),{maxReads:2});
  assert.equal(blocked.reason,"insufficient");
  // A second process still using old admission rules appends a row.
  legacy(n,{sessionId:"private-tail"});
  assert.deepEqual(summary(reopened),baseline);
  const latest=reopened.conversation(()=>true).originals("story",{which:"latest",maxReads:2});
  const visibleLast=Array.from({length:n},(_,i)=>i).filter(i=>visible(i,n)).at(-1);
  assert.equal(latest.read()[0].at,visibleLast+1);
  assert.equal(writer.indexHistory(options),n+1);
  assert.deepEqual(summary(reopened),baseline);
  const early=reopened.conversation(()=>true).originals("story",{which:"first",maxReads:1});
  assert.equal(early.read()[0].at,1);
});
