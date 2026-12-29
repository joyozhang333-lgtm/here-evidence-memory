import {test} from "node:test";
import assert from "node:assert/strict";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";
import {isBuiltin} from "node:module";
import {randomBytes} from "node:crypto";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
const sqlite=isBuiltin("node:sqlite")?await import("here-evidence-memory/sqlite"):null;
const scope={tenantId:"organization",userId:"one"};
const query="我之前怎么提到木工课的？";
const filters={containing:["报名","木工课"]};
function openMemory(options={}){
  const memory=createAgentMemory({clock:()=>100000,...options});
  const app=(product,who=scope)=>memory.forProduct({...who,product});
  const [writer,reader,other]=["notes","agent","log"].map(name=>app(name));
  for(const x of [writer,reader,other])if(!x.status().enabled)x.grant();
  const add=(turnId,at,text,to=writer)=>assert.equal(to.remember({turnId,at,text,sessionId:"s"}),"ok");
  const find=(containing,opts={})=>reader.findQuotes(query,{containing,...opts});
  return {memory,writer,reader,other,add,find,app};
}
const ids=r=>r.evidence.map(v=>v.turnId);
test("literal clues must coexist in one original. Keep spelling, spacing, boundaries and order",()=>{
  const {add,find,other}=openMemory();
  add("1",13,"我报名了木工课。");
  add("2",25,"我报名了水彩课。");
  add("3",37,"木工课的海报上还有个工课表。");
  add("4",54,"木工课的报名延期到了周三。",other);
  add("5",69,"我买了　‘ＭＡＰＬＥ’ 的工具。");
  add("6",70,"My maplewood bowl is old.");
  add("7",77,"I’m trying a Maple bowl.");
  add("8",81,"I chose 🍃 and A + B.");
  add("9",83,"I have 工课, and 木工.");
  assert.deepEqual(ids(find(filters.containing)),["4","1"]);
  assert.deepEqual(ids(find(["木工课","报名","报名"],{order:"earliest"})),["1","4"]);
  assert.deepEqual(ids(find(["木工课"])),["4","3","1"]);
  assert.deepEqual(ids(find(["MAPLE","bowl"])),["7"]);
  assert.deepEqual(ids(find(["maple"])),["7","5"]);
  assert.deepEqual(ids(find(["I'm","a"])),["7"]);
  assert.deepEqual(ids(find(["A + B","🍃"])),["8"]);
  assert.deepEqual(ids(find(["i'm  trying"])),[]);
  assert.deepEqual(ids(find(["报名","海报"])),[]);
  const result=find(["ｍａｐｌｅ","工具"]);
  assert.equal(result.evidence[0].text,"我买了　‘ＭＡＰＬＥ’ 的工具。");
  assert(Object.isFrozen(result.evidence[0]));
  assert.deepEqual(ids(find(filters.containing,{since:14,asOf:58})),["4"]);
  assert.deepEqual(ids(find(filters.containing,{asOf:11})),[]);
  const bounded=find(filters.containing,{limit:1});
  assert.deepEqual(ids(bounded),["4"]);assert.equal(bounded.omittedForBudget,1);
  const short=find(filters.containing,{maxChars:10});
  assert.deepEqual(ids(short),[]);assert.equal(short.omittedForBudget,2);
  assert.deepEqual(ids(find(filters.containing,{products:["notes"]})),["1"]);
  assert.equal(find(filters.containing,{maxReads:2}).state,"refine");
});
test("phrase validation, privacy and account ownership precede every disclosure",async()=>{
  const {writer,reader,find,app,add}=openMemory();
  for(const bad of [null,[],[""],[null],"one",["word"," "],new Array(3),["a".repeat(129)],Array(9).fill("b")])
    assert.throws(()=>find(bad));
  for(const bad of [false,"desc",0,null])assert.throws(()=>find(["text"],{order:bad}));
  assert.throws(()=>find(["ok"],{maxReads:0}));
  for(const n of [Infinity,-5,0.3,NaN])assert.throws(()=>find(["ok"],{limit:n}));
  for(const who of [{...scope,userId:"other"},{...scope,space:"elsewhere"},{...scope,tenantId:"other"}]){
    const foreign=app("notes",who);foreign.grant();
    add("foreign",8,"我报名了木工课。",foreign);
  }
  assert.deepEqual(ids(find(filters.containing)),[]);
  add("mine",7,"我报名了木工课。");
  for(const part of ["别记住这件事","密码","My password","暂时不聊木工课"]){
    const skipped=find([part,"木工课"]);
    assert.equal(skipped.state,"private");
    assert.deepEqual(ids(skipped),[]);
    assert.equal(reader.findQuotes(part,filters).state,"private");
  }
  const changed=reader.findQuotes("其实我改主意了。",filters);
  let calls=0;
  assert.equal((await reader.review(changed,()=>{calls++;return [0]})).reason,"insufficient");
  assert.equal(calls,0);
  const leads=find(filters.containing);
  const approved=await reader.review(leads,()=>[0]);
  const packet=reader.packet(approved);
  assert.equal(packet.evidence[0].use,"historical");
  writer.revoke();
  assert.equal(reader.cite(packet,[1]).reason,"stale");
  assert.equal(reader.packet(approved).reason,"stale");
  assert.deepEqual(ids(find(filters.containing)),[]);
  reader.revoke();assert.equal(find(filters.containing).state,"disabled");
});
test("unmetered stores and review callbacks cannot bypass the search contract",()=>{
  const store=createMemoryStore();delete store.supportsReadBudget;
  const {add,find}=openMemory({store});
  add("a",5,"我报名了木工课。");
  store.list=()=>{throw Error("unbounded")};
  assert.equal(find(filters.containing).state,"refine");
});

function file(t,layout="compact"){
  const path=mkdtempSync(join(tmpdir(),"quote-test-"));
  const filename=join(path,"database"),key=randomBytes(32);
  const sessions=[];
  function connect(options={},cacheSessionStats=true){
    const store=sqlite.openSQLiteStore({filename,key,layout,cacheSessionStats});
    sessions.push(store);
    return {...openMemory({...options,store}),store};
  }
  t.after(()=>{for(const store of sessions)store.close();rmSync(path,{recursive:true,force:true})});
  return {filename,connect,...connect()};
}

if(sqlite)test("5,000 turns across connected apps. Intersect two common clues before decrypting, verify order after reopening",async t=>{
  const {writer,other,store,filename,connect}=file(t);
  const first="我报名了木工课。",last="其实我最后没去。";
  for(const [j,to] of [writer,other].entries()){
    const rows=Array.from({length:2500},(_,i)=>({role:"user",turnId:"m"+i,at:10*i+j+10,sessionId:"s",
      text:!j&&i<2?[first,last][i]:i%2?"木工课搬去了另一间教室。":"绘画班报名的人很多。"}));
    assert.equal(to.commitImport(to.previewImport(rows)).inserted,2500);
    assert.equal(to.indexHistory({followUps:true}),2500);
  }
  store.close();
  assert(!readFileSync(filename).includes(Buffer.from("木工课")));
  const {reader,find,add}=connect({},false);
  const options={isAdjacent:({product,before,after})=>product==="notes"&&before.turnId==="m0"&&after.turnId==="m1",maxReads:2};
  for(const term of filters.containing)assert.equal(find([term]).state,"refine");
  const hit=find(filters.containing);
  assert.equal(hit.state,"ok");assert.deepEqual(ids(hit),["m0"]);
  assert.equal(hit.readCount,1);assert.equal(hit.scanned,1);
  const review=await reader.reviewAdjacent(hit,0,()=>[0,1],options);
  assert.equal(review.reason,"selected");assert.equal(review.readCount,2);
  assert.deepEqual(review.evidence.map(r=>r.text),[first,last]);
  const packet=reader.packet(review,{language:"zh",format:"history"});
  assert.equal(reader.cite(packet,[1]).reason,"incomplete");
  assert.equal(reader.cite(packet,[1,2]).reason,"resolved");
  const denied=connect({allow:r=>r.turnId!=="m0"});
  assert.deepEqual(ids(denied.find(filters.containing)),[]);
  const blocked=connect({allow:r=>r.turnId!=="m1"});
  let calls=0;
  const unavailable=await blocked.reader.reviewAdjacent(blocked.find(filters.containing),0,()=>[0,1],
    {...options,isAdjacent:()=>{calls++;return true}});
  assert.equal(unavailable.reason,"insufficient");assert.equal(calls,0);
  add("c",15,"木工课报名那件事，等我说完。",connect().writer);
  assert(!reader.isCurrent(packet));
  assert.equal(reader.cite(packet,[1,2]).reason,"stale");
  assert.deepEqual(ids(find(filters.containing)),["c","m0"]);
  assert.equal(find(filters.containing,{maxReads:1}).state,"refine");
  assert.deepEqual(ids(find(filters.containing,{asOf:10})),["m0"]);
  assert.deepEqual(ids(find(filters.containing,{since:11})),["c"]);
  const earlier=find(filters.containing,{order:"earliest"});
  const next=await reader.reviewAdjacent(earlier,0,()=>[0,1],{...options,maxReads:3});
  assert.equal(next.reason,"insufficient");
  connect().writer.forget("s","c");
  assert.equal(find(filters.containing).state,"refine");
  assert.equal(connect().writer.indexHistory({followUps:true}),2500);
  assert.deepEqual(ids(find(filters.containing)),["m0"]);
});

if(sqlite)for(const mode of ["classic","sparse","dense","large"])test(mode+" matches the literal scan for mixed text, tails, old indexes, ties and clipped budgets",t=>{
  const {writer,reader,store,connect}=file(t,mode==="classic"?"classic":"compact");
  const samples=[
    "Café window. 蓝山咖啡和芦苇湾。","我没去过芦苇湾，想看航拍。","Я修表铺，今天去逛了。",
    "Δwoodwork class is next door.","The NOTES about the Clock’s spring.", "Clock's spring! 海边散步。",
    "A boat tied to an old pier.","A boat tied to a blue pier.","Ａ　Ｂ，小船上的书。",
    "👩🏼‍🔧 時計。上次一起去的。","我们骑车去河边。","I'm trying watercolors.",
    "冬天的米饭真好吃。","小提琴，和中提琴。","我在写毛笔字。","老照片藏在海图里。","An antique shopkeeper.",
    "I like the shop. It's been there a while.","새로운 악보를 찾았어요.","味噌と玄米，とても良い香り。"
  ];
  const n=mode==="dense"?197:mode==="large"?1450:101;
  const rows=Array.from({length:n},(_,i)=>{
    const dense=mode==="dense"?Array.from({length:28},(_,j)=>String.fromCodePoint(0x5000+(i*29+j)%8000)).join("")+" ":"";
    return {role:"user",turnId:"m"+i,sessionId:"session-"+Math.floor(i/11),at:Math.floor(i/2)*3+3,text:dense+samples[i%samples.length]};
  });
  assert.equal(writer.commitImport(writer.previewImport(rows)).inserted,n);
  const requests=[["Café"],["木工","报名"],["字"],["古董"],["芦苇湾","航拍"],["芦苇湾","咖啡"],["芦苇湖"],
    ["修表铺"],["woodwork","class"],["CLOCK'S","SPRING"],["tied to","pier"],["蓝山咖啡"],["琴，和"],
    ["a boat","blue"],["the shop"],["👩🏼‍🔧"],["時計"],["小船","A B"],["새로운","찾았어요"],
    ["修表", "我"],["米饭"],["味噌","玄米"],["watercolors"],["I’m"],["shop"],["とても良い"],["课堂"],["我没去","去过"]];
  for(let i=0;i<samples.length;i++)requests.push([samples[i]]);
  if(mode==="dense")for(const i of [0,1,7,14,24,98,196])requests.push([rows[i].text.slice(0,3),samples[i%samples.length]]);
  const measure=reader=>requests.map((containing,i)=>{
    const r=reader.findQuotes("Find the original words.",{containing,order:i%2?"latest":"earliest",maxReads:n+5,limit:60,maxChars:5000});
    assert.equal(r.state,"ok");return [ids(r),r.omittedForBudget];
  });
  const baseline=measure(reader);
  assert(baseline[7][0].length>0&&baseline[8][0].length>0);
  if(mode!=="classic"){
    const adapted={...store,indexProduct(...args){
      const encode=args[4];args[4]=text=>{const {literals,...before}=encode(text);return before};
      return store.indexProduct(...args);
    }};
    const legacy=openMemory({store:adapted});
    assert.equal(legacy.writer.indexHistory(),n);
    assert.deepEqual(measure(reader),baseline);
    assert.equal(reader.findQuotes(query,{containing:["修表铺"],maxReads:2}).state,"refine");
    assert.equal(writer.indexHistory(),n);
  }
  store.close();
  const reopened=connect();
  assert.deepEqual(measure(reopened.reader),baseline);
  if(mode==="dense"){
    const a=reopened.find(["芦苇湾","航拍"],{order:"earliest",limit:60,maxChars:5000,maxReads:48});
    assert.deepEqual(ids(a),baseline[4][0]);assert(a.readCount<=48);
  }
  reopened.add("new",99999,"我在芦苇湾听见了航拍器。");
  assert.equal(reopened.find(["芦苇湾","航拍"],{maxReads:n+1}).evidence[0].turnId,"new");
});

if(sqlite)test("a broad clue in a second product cannot double-charge the first",t=>{
  const {reader,writer,other}=file(t);
  for(const app of [writer,other]){
    const rows=Array.from({length:400},(_,i)=>({role:"user",turnId:"t"+i,sessionId:"s",at:i+50,
      text:app===other||!i?"I would like more time for the maple desk.":"I have to leave the studio."}));
    assert.equal(app.commitImport(app.previewImport(rows)).inserted,400);
    assert.equal(app.indexHistory(),400);
  }
  const result=reader.findQuotes("Old message?",{containing:["maple","would"],maxReads:800});
  assert.equal(result.state,"ok");
  assert(result.readCount<=800);
  assert.equal(result.scanned,401);
  assert.equal(reader.findQuotes("Old message?",{containing:["maple","would"],maxReads:64}).state,"refine");
});
test("a supplied adjacency check never silently falls back to the retained neighbor",async()=>{
  const {reader,find,add}=openMemory();
  add("a",3,"我报名了木工课。");add("b",4,"其实我最后没去。");
  const leads=find(filters.containing);
  await assert.rejects(reader.reviewNext(leads,0,()=>[0,1],{isAdjacent:undefined}),TypeError);
  assert.equal((await reader.reviewNext(leads,0,()=>[0,1],{isAdjacent:()=>false})).reason,"insufficient");
});
