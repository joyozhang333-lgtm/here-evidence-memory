import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomBytes} from "node:crypto";
import {createAgentMemory} from "here-evidence-memory/agent";
import {openSQLiteStore} from "here-evidence-memory/sqlite";
import {createHistoryPicker} from "./choose.mjs";
import {rows,positions,stories,person,names,clock} from "./fixture.mjs";

const [early,later,other,query]=stories[18];
function fixture(store){
  const memory=createAgentMemory({store,clock});
  const apps=Object.fromEntries(names.map(product=>[product,memory.forProduct({...person,product})]));
  for(const app of Object.values(apps))app.grant();
  for(const i of positions(18)){
    const {product,...row}=rows[i];
    assert.equal(apps[product].remember(row),"ok");
  }
  const login={current:true};
  const active=()=>login.current;
  const picker=createHistoryPicker(apps.planner,active);
  return {memory,apps,login,active,picker,found:()=>picker.search(query)};
}
const choose=(menu,text)=>menu.choose(menu.read().findIndex(row=>row.text===text));
const words=q=>q.endpoints?.map(row=>row.text);

test("two applications and the cousin yield separate stories, with no automatic selection",()=>{
  const {found}=fixture();
  const menu=found();
  assert.equal(menu.action,"choose");
  assert.equal(menu.read()[0].text,other);
  assert.deepEqual(Object.keys(menu.read()[0]).sort(),["at","product","text"]);
  assert.throws(()=>{menu.read()[0].text="changed"},TypeError);
  const cousin=choose(menu,other);
  assert.deepEqual(words(cousin.read()),[other]);
  const mine=choose(menu,early);
  assert.equal(cousin.read(),null);
  assert.deepEqual(words(mine.read()),[early,later]);
  assert.equal(mine.read().selected.text,early);
});

test("a narrow source selection cannot expand into a second product",()=>{
  const {apps,active}=fixture(),products=["notebook"];
  const flow=createHistoryPicker(apps.planner,active,{products});
  products.push("companion");
  const menu=flow.search(query);
  assert.deepEqual(menu.read().map(x=>x.text),[early]);
  assert.deepEqual(words(menu.choose(0).read()),[early]);
  assert.equal(createHistoryPicker(apps.planner,active,{products:[]}).search(query).action,"empty");
});

test("a single unlinked memory cannot acquire a follow-up by reusing a name",()=>{
  const {apps,active}=fixture();
  const text="同事提到调动申请在路上。";
  apps.notebook.remember({sessionId:"s",turnId:"new",text});
  const one=choose(createHistoryPicker(apps.planner,active).search(query),text);
  assert.equal(one.action,"single");
  assert.equal(one.read().selected.text,text);
  assert.equal(one.read().endpoints,null);
});

test("an invalid choice cancels the previous display and cannot inject an ID",()=>{
  const {found}=fixture();
  const menu=found();
  for(const id of [-1,1.2,5,NaN,"0",null,{factKey:"x"}]){
    const view=choose(menu,early);
    assert(view.read());
    assert.equal(menu.choose(id),null);
    assert.equal(view.read(),null);
  }
});

test("private, listen-only and empty turns discard the pending result without a new read",()=>{
  const {picker,apps,active}=fixture();
  let calls=0;
  const wrapped={...apps.planner,findSessions(...args){calls++;return apps.planner.findSessions(...args)}};
  const flow=createHistoryPicker(wrapped,active);
  for(const [q,p] of [[query,{private:true}],[query,{listenOnly:true}],["",{}],[query,null]]){
    const menu=flow.search(query),view=choose(menu,early),count=calls;
    assert.equal(flow.search(q,p),null);
    assert.equal(menu.read(),null);
    assert.equal(view.read(),null);
    assert.equal(calls,count);
  }
  picker.close();flow.close();
});

test("cancel allows a fresh search while logout permanently retires that handle",()=>{
  const {found,picker,login}=fixture();
  const first=found();
  picker.cancel();
  assert.equal(first.read(),null);
  const next=found();
  const view=choose(next,early);
  login.current=false;
  assert.equal(view.read(),null);
  login.current=true;
  assert.equal(next.read(),null);
  assert.equal(view.read(),null);
  assert.equal(found(),null);
});

test("logout checks fail closed on exceptions",()=>{
  const {apps}=fixture();
  let throws=false;
  const flow=createHistoryPicker(apps.planner,()=>{if(throws)throw Error("session");return true;});
  const menu=flow.search(query),view=choose(menu,early);
  throws=true;
  assert.throws(()=>view.read(),/session/);
  throws=false;
  assert.equal(flow.search(query),null);
  assert.equal(menu.read(),null);
});

test("new evidence or revocation in another SQLite connection expires pending results",t=>{
  const dir=mkdtempSync(join(tmpdir(),"choose-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const conf={key:randomBytes(32),filename:join(dir,"example.db"),layout:"compact"};
  const one=openSQLiteStore(conf);
  const {found,apps}=fixture(one);
  const two=openSQLiteStore(conf);
  try{
    for(const app of Object.values(apps))app.indexHistory({endpoints:true});
    const writer=createAgentMemory({store:two,clock}).forProduct({...person,product:"companion"});
    let menu=found(),view=choose(menu,early);
    assert.equal(view.read().endpoints.length,2);
    assert.equal(writer.remember({sessionId:"today",turnId:"m1",text:stories[18][6],factKey:rows[positions(18)[0]].factKey}),"ok");
    assert.equal(view.read(),null);
    assert.equal(menu.read(),null);
    menu=found();view=choose(menu,early);
    assert.deepEqual(words(view.read()),[early,stories[18][6]]);
    writer.revoke();
    assert.equal(view.read(),null);
    assert.equal(menu.choose(0),null);
    writer.grant();
    assert.equal(menu.read(),null);
    assert.deepEqual(words(choose(found(),early).read()),[early]);
  }finally{two.close();one.close()}
});

test("budget exhaustion asks for clarification and never falls back to stale quotes",()=>{
  const {apps,active}=fixture();
  const flow=createHistoryPicker(apps.planner,active,{maxReads:1});
  assert.deepEqual(flow.search(query),{action:"refine"});
  const narrow=createHistoryPicker(apps.planner,active,{endpointReads:1});
  assert.deepEqual(choose(narrow.search(query),early),{action:"refine"});
  assert.throws(()=>createHistoryPicker(apps.planner,active,{limit:6}));
  assert.throws(()=>createHistoryPicker(apps.planner,active,{maxReads:0}));
});

test("unrelated user, space, or organization sees no earlier result",()=>{
  const {memory,active}=fixture();
  for(const change of [{userId:"b"},{space:"b"},{tenantId:"b"}]){
    const reader=memory.forProduct({...person,...change,product:"planner"});
    const picker=createHistoryPicker(reader,active);
    assert.equal(picker.search(query),null);
    reader.grant();
    assert.deepEqual(picker.search(query),{action:"empty"});
  }
});
