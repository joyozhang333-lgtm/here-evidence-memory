import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {isBuiltin} from "node:module";
import {mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";

const sqlite=isBuiltin("node:sqlite")?await import("here-evidence-memory/sqlite"):undefined;
const person={tenantId:"workshop",userId:"owner",space:"shared"};
const topic="thread-71";
const first="把周三晚上留给我练琴。",middle="我换了夜班，先停一阵。";
const again=first;
const turn=(text,at,id="a")=>({text,sessionId:"s",turnId:id,at});
const options={signedIn:()=>true,topic};
const query="当时说的原话是什么？";
const fail=/STALE_MEMORY_POLICY/;
const all={which:"all"};
const texts=view=>view.read()?.map(row=>row.text);

function setup(t,layout="memory",extra={}){
  const handles=[],key=randomBytes(32);
  const dir=layout==="memory"||layout==="indexed"?null:mkdtempSync(join(tmpdir(),"meetanew-connect-"));
  t.after(()=>{
    for(const h of handles)h.close();
    if(dir)rmSync(dir,{recursive:true,force:true});
  });
  const backing=createMemoryStore({topicIndex:layout==="indexed"});
  const open=(owner=person)=>{
    const store=dir?sqlite.openSQLiteStore({filename:join(dir,"demo.sqlite"),layout,key}):backing;
    if(dir)handles.push(store);
    const memory=createAgentMemory({clock:()=>100,store,...extra});
    const product=name=>memory.forProduct({...owner,product:name});
    const [a,b,r]=["journal","companion","planner"].map(product);
    return {a,b,r,memory,store,chat:r.conversation(()=>true)};
  };
  const group=open();
  for(const app of [group.a,group.b,group.r])app.grant();
  group.a.remember(turn(first,10));
  group.b.remember(turn(middle,20));
  group.r.remember(turn(again,30));
  group.b.remember(turn("姐姐也说，先停一阵。",15,"relative"));
  return {...group,open};
}
function pick(reader,text,products){
  const receipt=reader.findQuotes(query,{containing:[text],products});
  assert.equal(receipt.state,"ok");
  const index=receipt.evidence.findIndex(e=>e.text===text);
  assert(index>=0);
  return {receipt,index};
}
const pair=r=>[pick(r,first,["journal"]),pick(r,middle,["companion"])];
const match=(m,rows,opt=options)=>m.confirmConnection(person,rows,opt);

for(const layout of sqlite?["memory","indexed","classic","compact"]:["memory","indexed"]){
  test(layout+" combine two authorized searches, reopen, add a return, and keep the middle",t=>{
    const {memory,r,open}=setup(t,layout);
    const picks=pair(r);
    // All three products reuse exactly the same sessionId and turnId.
    assert.equal(match(memory,picks),picks[0].receipt.revision+1);
    assert(picks.every(({receipt})=>!r.isCurrent(receipt)));
    const later=open();
    const current=later.chat.originals(topic,all);
    assert.deepEqual(texts(current),[first,middle]);
    const overlap=pick(later.r,again); // latest across all products
    assert.equal(overlap.receipt.evidence[overlap.index].product,"planner");
    match(later.memory,[overlap,pick(later.r,middle,["companion"])]);
    assert.equal(current.read(),null);
    assert.deepEqual(texts(later.chat.originals(topic)),[first,again]);
    const timeline=later.chat.originals(topic,all);
    if(layout==="compact"||layout==="indexed")assert.equal(timeline.readCount,3);
    assert.deepEqual(timeline.read(),[
      {text:first,at:10,product:"journal"},{text:middle,at:20,product:"companion"},
      {text:again,at:30,product:"planner"}
    ]);
    assert(!JSON.stringify(timeline).includes("夜班"));
    assert.equal("packet" in timeline,false);
    assert.deepEqual(texts(later.chat.originals(topic,{...all,products:["companion"]})),[middle]);
    for(const cap of [{maxReads:2},{maxChars:first.length+middle.length+again.length-1}]){
      const tooSmall=later.chat.originals(topic,{...all,...cap});
      assert.equal(tooSmall.action,"refine");assert.equal(tooSmall.read(),null);
    }
    const visible=later.chat.originals(topic,all);
    open().b.revoke();
    assert.equal(visible.read(),null);
    assert.deepEqual(texts(later.chat.originals(topic,all)),[first,again]);
    later.b.grant();
    assert.deepEqual(texts(later.chat.originals(topic,all)),[first,again]);
    const alien=open({...person,userId:"other"});
    alien.r.grant();
    assert.equal(alien.chat.originals(topic,all).action,"empty");
  });

  test(layout+" replay skips unchanged untagged exports without dropping an owner edit",t=>{
    const {memory,r,a,b,chat}=setup(t,layout);
    match(memory,pair(r));
    const old={role:"user",sessionId:"s",id:"a",text:first,at:10};
    const extra={...old,id:"b",text:"我找到了车站。",at:11};
    for(const [change,topicFor] of [[{text:middle}],[{at:11}],[{},()=>"another-thread"]]){
      const approved=a.previewImport([extra,{...old,...change}],{topicFor});
      assert.equal(a.commitImport(approved).state,"conflict");
    }
    assert.deepEqual(a.commitImport(a.previewImport([old,extra])),{state:"ok",duplicates:1,inserted:1});
    assert.deepEqual(texts(chat.originals(topic,all)),[first,middle]);
    assert.equal(a.remember(turn(first,10)),"conflict"); // normal live writes still require the same key
    const part=pick(r,middle);
    memory.confirmTopic(person,part.receipt,[part.index],null);
    assert.deepEqual(texts(chat.originals(topic,all)),[first]);
    assert.equal(b.previewImport([{...old,text:middle,at:20}]).skipped.erased,1);
  });

  test(layout+" conflict or an append during confirmation cannot partially connect a pair",t=>{
    const {r,chat,memory,open}=setup(t,layout);
    const [a,b]=pair(r);
    memory.confirmTopic(person,b.receipt,[b.index],"existing");
    assert.throws(()=>match(memory,[a,b]),fail);
    assert.throws(()=>match(memory,pair(r)),/TOPIC_CONFLICT/);
    assert.equal(chat.originals(topic,all).action,"empty");
    assert.deepEqual(texts(chat.originals("existing",all)),[middle]);
    const alternate=open();
    const rows=[pick(r,first,["journal"]),pick(r,again,["planner"])];
    let n=0;
    assert.throws(()=>match(memory,rows,{topic,signedIn(){
      if(++n===2)alternate.a.remember(turn("车站旁边开了面包店。",40,"other"));
      return true;
    }}),fail);
    assert.equal(n,2);
    assert.equal(chat.originals(topic,all).action,"empty");
  });
}

test("bind to the original reader, login, owner, selected source and grant",t=>{
  const {r,chat,memory,open,store}=setup(t);
  const [a,b]=pair(r);
  for(const patch of [{userId:"else"},{tenantId:"else"},{space:"else"}])
    assert.throws(()=>memory.confirmConnection({...person,...patch},[a,b],options),fail);
  for(const other of [open().r,memory.forProduct({...person,product:"planner"}),
    createAgentMemory({store,clock:()=>100}).forProduct({...person,product:"planner"})])
    assert.throws(()=>match(memory,[a,pair(other)[1]]),fail);
  for(const receipt of [{...a.receipt},r.trace(query),r.recall(query),r.brief(query)])
    assert.throws(()=>match(memory,[{receipt,index:0},b]),fail);
  assert.throws(()=>match(memory,[a]),/at least two/);
  assert.throws(()=>match(memory,[a,pair(r)[0]]),/distinct/);
  for(const index of [1,-1,.5,"0",NaN])assert.throws(()=>match(memory,[{...a,index},b]),/index/);
  for(const signedIn of [()=>false,()=>1,async()=>true,async()=>{throw Error("expired");}]){
    assert.throws(()=>match(memory,[a,b],{topic,signedIn}),fail);
  }
  let calls=0;
  assert.throws(()=>match(memory,[a,b],{topic,signedIn:()=>++calls===1}),fail);
  assert.throws(()=>match(memory,[a,b],{topic}),/login/);
  assert.equal(chat.originals(topic,all).action,"empty");
  open().b.revoke();
  assert.throws(()=>match(memory,[a,b]),fail);
  assert.equal(chat.originals(topic,all).action,"empty");
});

test("a tie inside the history never becomes an invented sequence",t=>{
  const {memory,r,a,chat}=setup(t);
  match(memory,[...pair(r),pick(r,again,["planner"])]);
  a.remember({...turn("那天我又有点犹豫。",20,"conflict"),factKey:topic});
  assert.deepEqual(texts(chat.originals(topic)),[first,again]);
  const result=chat.originals(topic,all);
  assert.equal(result.action,"clarify");assert.equal(result.read(),null);
});

test("host eligibility must still hold for each selected original, including on delivery",t=>{
  let visible=true;
  const {memory,r,chat}=setup(t,"memory",{allow:row=>visible||row.text!==middle});
  const selected=pair(r);visible=false;
  assert.throws(()=>match(memory,selected),fail);
  assert.equal(chat.originals(topic,all).action,"empty");
  visible=true;
  match(memory,pair(r));
  const check=chat.originals(topic,all);
  visible=false;
  assert.equal(check.read(),null);
  assert.deepEqual(texts(chat.originals(topic,all)),[first]);
});

test("a semantic lead and a separate literal selection may connect only while live",async t=>{
  const {memory,r,chat}=setup(t);
  const finder=r.localFinder({
    products:["journal"],isActive:()=>true,dimensions:4,encode:({texts})=>texts.map(()=>[1,0,0,0])
  });
  await finder.prepare({maxReads:3});
  const lookup=()=>finder.find("以前想做什么？",{maxReads:1,limit:1});
  const receipt=await lookup();
  assert.equal(receipt.evidence[0]?.text,first);
  const b=pair(r)[1];
  const refreshed=await lookup();
  assert.throws(()=>match(memory,[{receipt,index:0},b]),fail);
  match(memory,[{receipt:refreshed,index:0},b]);
  assert.equal(r.isCurrent(refreshed),false);
  assert.deepEqual(texts(chat.originals(topic,all)),[first,middle]);
  finder.close();
});

const revisit=(reader,target,settings)=>reader.revisit(target,{signedIn:options.signedIn,...settings});
const addr=(product="journal",at=10)=>({product,at,sessionId:"s",turnId:"a"});
for(const layout of sqlite?["memory","indexed","classic","compact"]:["memory","indexed"]){
  test(layout+" revisit a specific visible message and never use it as a model submission",async t=>{
    const {memory,r,a,b,open,chat}=setup(t,layout);
    for(let j=1;j<=40;j++)a.remember(turn("上周去买了东西。",j,"u"+j));
    const left=revisit(r,addr());
    const right=revisit(r,addr("companion",20));
    assert.equal(left.readCount,1);
    assert.equal(right.readCount,1);
    assert.equal(left.evidence[0].text,first);
    assert.equal(right.evidence[0].text,middle);
    let calls=0;
    assert.equal((await r.review(left,()=>{calls++;return [0];})).reason,"insufficient");
    assert.equal(r.packet(left,{countTokens:()=>++calls}).reason,"insufficient");
    assert.equal(r.screen(left).action,"withhold");assert.equal(calls,0);
    assert.deepEqual(revisit(r,{...addr(),at:20}).evidence,[]);
    assert.deepEqual(revisit(r,{...addr(),sessionId:"other"}).evidence,[]);
    assert.deepEqual(revisit(r,{...addr(),turnId:"gone"}).evidence,[]);
    const short=revisit(r,addr(),{maxChars:2});
    assert.equal(short.state,"refine");assert.deepEqual(short.evidence,[]);
    const alien=open({...person,space:"other"});
    alien.a.grant();alien.r.grant();
    assert.deepEqual(revisit(alien.r,addr()).evidence,[]);
    assert.throws(()=>revisit(r,{...addr(),at:undefined}),/timestamp/);
    match(memory,[left,right].map(receipt=>({receipt,index:0})));
    const keyed=layout==="compact"||layout==="indexed";
    if(!keyed)assert.equal(chat.originals(topic,all).action,"refine");
    const view=chat.originals(topic,{...all,maxReads:keyed?2:44});
    assert.equal(view.readCount,keyed?2:44);
    assert.deepEqual(texts(view),[first,middle]);
    const previous=revisit(r,addr("companion",20));
    b.revoke();
    assert(!r.isCurrent(previous));
    assert.equal(revisit(r,addr("companion",20)).state,"disabled");
    b.grant();
    assert.deepEqual(revisit(r,addr("companion",20)).evidence,[]);
  });
}

test("an unsupported source lookup cannot fall back to a full scan",()=>{
  const store={...createMemoryStore(),listSource:undefined,list:()=>assert.fail("unexpected scan")};
  const memory=createAgentMemory({store,clock:()=>100});
  const app=memory.forProduct({...person,product:"journal"});
  app.grant();
  const result=revisit(app,addr());
  assert.equal(result.state,"refine");assert.equal(result.readCount,0);
});

test("reopening respects host visibility and checks the original scope and date",t=>{
  let visible=false;
  const {r}=setup(t,"memory",{allow:()=>visible});
  assert.deepEqual(revisit(r,addr()).evidence,[]);
  visible=true;
  const a=setup(t,"memory",{allow:row=>visible||row.text!==middle});
  const previous=revisit(a.r,addr("companion",20));
  assert.equal(previous.evidence[0].text,middle);
  visible=false;
  const denied=revisit(a.r,addr("companion",20));
  assert.deepEqual(denied.evidence,[]);
  assert.equal(denied.readCount,1);
  assert(!a.r.isCurrent(previous));
});

test("a logged-out source selection makes no read and cannot revive when the person returns",t=>{
  const {r,memory}=setup(t);
  let online=false;
  const sign={signedIn:()=>online};
  const denied=revisit(r,addr(),sign);
  assert.equal(denied.state,"stale");assert.equal(denied.readCount,0);
  const unsafe=revisit(r,addr(),{signedIn:async()=>true});
  assert.equal(unsafe.state,"stale");assert.equal(unsafe.readCount,0);
  online=true;
  const live=revisit(r,addr(),sign);
  assert.equal(live.evidence[0].text,first);
  online=false;
  assert(!r.isCurrent(live));
  online=true;
  assert(!r.isCurrent(live));
  assert.throws(()=>match(memory,[{receipt:live,index:0},pair(r)[1]]),fail);
  let calls=0;
  const expired=revisit(r,addr(),{signedIn:()=>++calls<=1});
  assert.equal(expired.state,"stale");
  assert.equal(expired.readCount,1);
  assert.deepEqual(expired.evidence,[]);
});
