import test from "node:test";
import assert from "node:assert/strict";
import {isBuiltin} from "node:module";
import {randomBytes} from "node:crypto";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {mkdtempSync,rmSync} from "node:fs";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";
import {replyReader} from "../examples/replies/reader.mjs";

const sqlite=isBuiltin("node:sqlite")?await import("here-evidence-memory/sqlite"):undefined;
const products=["journal","companion","agent"];
const owner={tenantId:"t",userId:"u",space:"home"};
const identity=Object.freeze({...owner,product:"agent"});
const row=(product,at)=>Object.freeze({...owner,product,sessionId:"shared",turnId:"same",at});
const parent=row("journal",100),reply=row("companion",200);
const words=["我说想唱给家人听。","临到家门口，我把琴留在车上了。","弟弟给大家唱了一首歌。"];
const resolve=()=>({parent,reply});
const axis=t=>t===words[1]?[.4,1,0,0]:t===words[2]?[0,0,1,0]:[1,0,0,0];
const index={dimensions:4,encode:({texts})=>texts.map(axis)};
const prompt="想唱给家人听那次，后来怎么样了？";
const add=(reader,row,text,options={})=>reader.remember({sessionId:row.sessionId,turnId:row.turnId,at:row.at,text,...options});
function setup({store=createMemoryStore(),seed={},later={},skip=false}={}){
  const clock=()=>999;
  const memory=createAgentMemory({clock,store});
  const as=(product,who={})=>memory.forProduct({...owner,product,...who});
  const [journal,companion,agent]=products.map(p=>as(p));
  for(const handle of [journal,companion,agent])handle.grant();
  assert.equal(add(journal,parent,words[0],seed),"ok");
  if(!skip)assert.equal(add(companion,reply,words[1],later),"ok");
  assert.equal(add(agent,row("agent",300),words[2]),"ok");
  return {memory,as,journal,companion,agent,build:opts=>replyReader({memory,identity,
    signedIn:()=>true,version:()=>7,products,resolve,clock,...opts})};
}
function inspect(view,which=0){
  assert.equal(view.state,"ok");
  assert.equal(view.reads(),1);
  const [a,b]=[words[which],words[1-which]];
  assert.equal(view.read()[0].original.text,a);
  assert(view.open(0));
  assert.equal(view.reads(),2);
  assert.equal(view.read()[0].other.text,b);
  assert.equal(view.read()[0].relation,which?"in-reply-to":"response");
  assert(!view.open(0));
  assert.equal(view.reads(),2);
}
test("host selected original works without a search, model, raw addresses or topic change",()=>{
  const {build,agent}=setup();
  let seen=0;
  const handle=build({resolve:(login,at)=>{
    assert(Object.isFrozen(login)&&Object.isFrozen(at));
    assert.deepEqual(login,identity);
    assert.deepEqual(Object.keys(at).sort(),["at","product","sessionId","turnId"]);
    seen++;return {parent,reply};
  }});
  assert.equal(handle.search,undefined);
  const first=handle.inspect(parent);
  inspect(first);assert(seen>=2);
  assert(!JSON.stringify(first).includes("琴"));
  assert(!JSON.stringify(first.read()).includes("turnId"));
  assert(Object.isFrozen(first.read()[0].other));
  const second=handle.inspect(reply);
  assert.equal(first.read(),null);
  inspect(second,1);
  assert(!agent.isCurrent(second));
  assert(!second.open(-1)&&!second.open(1)&&!second.open("0"));
  handle.close();
  assert.equal(second.read(),null);
  assert.equal(handle.inspect(parent).state,"stale");
  assert(!agent.revisit(parent,{signedIn:()=>true}).evidence[0].factKey);
});
for(const key of ["tenantId","userId","space"]){
  test("reply in a different "+key+" cannot be resolved even with identical source IDs",()=>{
    const {build,as}=setup();
    const stranger=as("companion",{[key]:"foreign"});
    stranger.grant();
    assert.equal(add(stranger,reply,"文字不应出现"),"ok");
    const foreign={...reply,[key]:"foreign"};
    for(const remote of [{parent,reply:foreign},{parent:{...parent,[key]:"foreign"},reply}]){
      const handle=build({resolve:()=>remote});
      assert.equal(handle.inspect(foreign).reads(),0);
      const view=handle.inspect(parent);
      assert(!view.open(0));
      assert.equal(view.reads(),1);
      assert(!view.read()[0].other);
      handle.close();
    }
  });
}
test("missing, malformed, one-sided and out-of-window relationships cannot trigger broad search",()=>{
  const {build}=setup();
  for(const opts of [
    {resolve:()=>null},{resolve:()=>({parent:{...parent,at:80},reply})},
    {resolve:(_,t)=>t.at===100?{parent,reply}:null},
    {resolve:()=>({parent,reply:{...reply,turnId:"\u0007"}})},
    {resolve:()=>({parent,reply:{...reply,at:100}})},
    {resolve:()=>({parent,reply:{...reply,at:99}})},
    {resolve:()=>({parent:reply,reply:parent})},
    {resolve:()=>({parent,reply:{...parent,at:200}})},
    {resolve:()=>({parent,reply:{...reply,at:2000}})},
    {products:["journal"]},{asOf:150}
  ]){
    const browser=build(opts);
    const view=browser.inspect(parent);
    assert(!view.open(0));assert.equal(view.reads(),1);assert(!view.read()[0].other);
    browser.close();
  }
  const late=build({since:150});
  assert.equal(late.inspect(parent).reads(),0);
  const v=late.inspect(reply);
  assert(!v.open(0));assert.equal(v.reads(),1);
  assert.equal(build().inspect({...parent,at:150}).state,"refine");
});
test("a reply cannot bypass a conflict, an admission filter or the complete quote budget",()=>{
  const handle=setup().build();
  const maxChars=words[0].length+words[1].length;
  const short=handle.inspect(parent,{maxChars:maxChars-1});
  assert(!short.open(0));
  assert.equal(short.reads(),2);assert(!short.read()[0].other);
  inspect(handle.inspect(parent,{maxChars}));
  const bare=handle.inspect(parent,{maxChars:words[0].length});
  assert(!bare.open(0));assert.equal(bare.reads(),1);
  const split=setup({seed:{factKey:"a"},later:{factKey:"b"}}).build().inspect(parent);
  assert(!split.open(0));assert.equal(split.reads(),2);
  const {build,companion}=setup({skip:true});
  assert.equal(add(companion,reply,"这件事请别记住。"),"skipped");
  const absent=build().inspect(parent);
  assert(!absent.open(0));assert(absent.reads()<=2);assert(!absent.read()[0].other);
});
test("logout, source changes, writes or a policy change retire the open view",()=>{
  for(const action of ["logout","revision","withdraw","append","reroute","lost","time"]){
    const {build,companion}=setup();
    let ok=true,generation=1,edge={parent,reply},now=999;
    const handle=build({signedIn:()=>ok,version:()=>generation,resolve:()=>edge,clock:()=>now});
    const view=handle.inspect(parent);
    inspect(view);
    if(action==="logout")ok=false;
    if(action==="revision")generation++;
    if(action==="withdraw")companion.revoke();
    if(action==="append")assert.equal(add(companion,{...reply,turnId:"m2",at:350},"后来我又回去了。"),"ok");
    if(action==="reroute")edge={parent,reply:{...reply,turnId:"different"}};
    if(action==="lost")edge=null;
    if(action==="time")now--;
    assert.equal(view.read(),null,action);
    ok=true;generation=1;edge={parent,reply};now=999;
    assert.equal(view.read(),null,action);
  }
});
test("re-entrant, throwing and async resolvers never yield partial pairs",()=>{
  const {build,companion}=setup();
  assert.throws(()=>build({version:()=>Promise.resolve(7)}));
  assert.throws(()=>build({signedIn:()=>Promise.reject(Error("offline"))}));
  const callbacks=[
    ()=>{throw Error("do not reflect this");},
    ()=>Promise.reject(Error("not synchronous")),
    view=>{view.read();return {parent,reply};},
    ()=>{companion.revoke();return {parent,reply};}
  ];
  for(const task of callbacks){
    const handle=build({resolve:()=>task(view)});
    const view=handle.inspect(parent);
    assert(!view.open(0));assert.equal(view.read(),null);assert.equal(view.reads(),1);
  }
});
test("a local search gives one place to click, no arbitrary lookup or extra charge for a visible reply",async()=>{
  const handle=setup().build({index});
  assert.equal((await handle.prepare({maxReads:3})).indexed,3);
  const all=await handle.search(prompt,{leads:3});
  assert.equal(all.reads(),3);
  const before=all.read().map(e=>e.original.text);
  const a=before.indexOf(words[0]),b=before.indexOf(words[1]);
  assert(all.open(a));assert.equal(all.read()[a].otherIndex,b);
  assert(all.open(b));assert.equal(all.read()[b].otherIndex,a);
  assert(!all.open({index:a}));assert(!all.open(30));assert.equal(all.reads(),3);
  assert(!all.read()[a].other);assert(!all.read()[b].other);
  const solo=await handle.search(prompt,{leads:1});
  assert.equal(all.read(),null);
  inspect(solo);
  const paused=await handle.search("请别提了");
  assert.notEqual(paused.state,"ok");assert.equal(paused.reads(),0);assert.equal(solo.read(),null);
  const next=await handle.search(prompt,{leads:1});
  handle.inspect(parent);assert.equal(next.read(),null);
  await assert.rejects(handle.search(prompt,{leads:13}));
  handle.close();
});
test("disable during encoding invalidates a queued reply, including repeated login",async()=>{
  let n=1;
  const handle=setup().build({version:()=>n,index:{...index,encode:batch=>{
    if(batch.kind==="query")n++;return index.encode(batch);
  }}});
  assert.equal((await handle.prepare({maxReads:3})).indexed,3);
  const v=await handle.search(prompt);
  assert.equal(v.read(),null);assert.equal(v.reads(),0);assert(!v.open(0));
  n=1;assert.equal(handle.inspect(parent).read(),null);
});
if(sqlite)for(const layout of ["classic","compact"]){
  test("cross-product reply survives an encrypted SQLite restart and fails after remote withdrawal / "+layout,t=>{
    const dir=mkdtempSync(join(tmpdir(),"reply-example-")),filename=join(dir,"memo.db"),key=randomBytes(32);
    let store;
    const open=()=>sqlite.openSQLiteStore({filename,key,layout});
    t.after(()=>{store?.close();key.fill(0);rmSync(dir,{recursive:true,force:true});});
    store=open();setup({store});store.close();store=open();
    const memory=createAgentMemory({store,clock:()=>999});
    const host=replyReader({memory,identity,products,signedIn:()=>true,version:()=>1,resolve,clock:()=>999});
    const view=host.inspect(parent);
    inspect(view);
    const second=open();
    try{createAgentMemory({store:second}).forProduct({...owner,product:"companion"}).revoke();}
    finally{second.close();}
    assert.equal(view.read(),null);
    assert(!host.inspect(parent).open(0));
    host.close();
  });
}

test("a source cannot change an edge, throttle permission or re-enter during expansion",()=>{
  for(const attack of ["version","swap","replacement","grant","login","other"]){
    let n=0,session=true,version=1;
    const {build,companion,as}=setup();
    const handle=build({signedIn:()=>session,version:()=>version,resolve:()=>{
      n++;
      if(n===2){
        if(attack==="grant"){companion.revoke();companion.grant();}
        if(attack==="login")session=false;
        if(attack==="version")version++;
        if(attack==="replacement")handle.inspect(parent);
        if(attack==="other")as("fourth").grant();
      }
      return attack==="swap"&&n>2?{parent,reply:row("agent",300)}:{parent,reply};
    }});
    const view=handle.inspect(parent);
    assert(!view.open(0),attack);
    assert.equal(view.read(),null,attack);
    assert.equal(view.reads(),attack==="swap"?2:1,attack);
    handle.close();
  }
});
test("measuring a paired view includes metadata checks without re-reading a passage",()=>{
  const base=createMemoryStore(),counter={};
  const store={...base};
  for(const k of Object.keys(store))if(typeof base[k]==="function"){
    store[k]=(...args)=>{counter[k]=(counter[k]??0)+1;return base[k](...args);};
  }
  const {build}=setup({store});
  for(const k of Object.keys(counter))delete counter[k];
  const handle=build();
  const v=handle.inspect(parent);
  assert(v.open(0));
  assert.equal(v.read()[0].other.text,words[1]);
  assert.equal(counter.listSource,2);
  assert(!counter.list);
  assert(counter.policy<=32&&counter.count<=12,JSON.stringify(counter));
  handle.close();
});
test("all three products, two stories, both languages and both withdrawal states",async()=>{
  const {solo}=await import("../site/solo.js");
  for(const lang of ["zh","en"])for(const variant of ["self","other"]){
    for(const step of ["pause","unsure","once"])for(const withdraw of [false,true]){
      const story=solo(createAgentMemory,replyReader,lang,variant);
      assert.equal(story.read().original.product,"journal");
      const opened=story.action("expand");
      assert.equal(opened.other.product,"companion");
      const room=/室友|roommate/;
      assert.equal(room.test(opened.other.text),variant==="other");
      if(withdraw)assert.equal(story.action("withdraw").other,undefined);
      const last=story.action(step);
      if(step==="pause")assert.equal(last,null);
      else{
        assert.equal(last.original.product,"assistant");
        assert.equal(last.original.text,last.thought);
        assert.equal(last.other,undefined);
        assert.equal(/还没想好|haven’t decided/.test(last.original.text),step==="unsure");
      }
      story.close();assert.equal(story.read(),null);
    }
  }
});
