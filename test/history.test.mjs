import { test } from "node:test";
import assert from "node:assert/strict";
import { isBuiltin } from "node:module";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createAgentMemory } from "here-evidence-memory/agent";
const sqlite = isBuiltin("node:sqlite") ? await import("here-evidence-memory/sqlite") : null;
const now=Date.UTC(2026,11,28), when="2025-01-05T12:30:33.000Z";
const owner={tenantId:"tenant",userId:"member",space:"shared"};
const base={sessionId:"source",id:"one",role:"user",text:"我决定去看灯塔。",at:Date.parse(when)};
const second={...base, id:"two", at:base.at+5,text:"我后来决定留在旅店。"};
const topicFor=()=> "lighthouse";
function sample(t,layout,allow) {
  const path=mkdtempSync(join(tmpdir(),"history-"));
  const filename=join(path,"m.db"),key=randomBytes(32);
  const handles=[];
  function login() {
    const store=layout!=="ram"?sqlite.openSQLiteStore({filename,key,layout}):undefined;
    if(store)handles.push(store);
    const memory=createAgentMemory({store,clock:()=>now,allow});
    const client=product=>memory.forProduct({...owner,product});
    return {memory,client,reader:client("reader"),writer:client("author"),store};
  }
  t.after(()=>{for(const h of handles)h.close();rmSync(path,{recursive:true,force:true});});
  return {login,path,filename,key,...login()};
}
for (const layout of sqlite?["ram","classic","compact"]:["ram"]) {
  test(layout+" preview is scoped, read-only, user-only, immutable, selective, idempotent and ordered",t=>{
    const {reader,writer,client}=sample(t,layout);
    assert.equal(writer.previewImport([base]).state,"disabled");
    writer.grant();reader.grant();
    const items=[second,base,base,{...base,id:"x",role:"assistant"},{...base,id:"y",role:undefined},
      {...base,id:"z",text:"别把这件事告诉别人"},{...base,id:"y",private:true},
      {...base,id:"s",accountId:"someone"},{...base,id:"world",tenantId:"another"},
      {...base,id:"b",at:now+1},{...base,id:null},{...base,id:"c",at:"2026-02-31T14:00:00Z"},
      {...base,id:"r",at:"2026-01-01T03:00:00"},{...base,id:"u",text:"my password is test"}];
    const p=writer.previewImport(items.map(x=>JSON.stringify(x)).join("\n"),{topicFor});
    assert(!JSON.stringify(p).includes("灯塔"));
    assert.equal(p.examined,items.length);
    assert.deepEqual(p.skipped,{nonUser:2,restricted:5,duplicate:1,invalid:4,conflict:0,erased:0});
    assert.equal(p.eligible,2);
    assert.deepEqual(writer.inspectImport(p).map(x=>x.turnId),["one","two"]);
    assert.throws(()=>{writer.inspectImport(p)[0].text="fake";});
    assert.equal(reader.recall("灯塔").scanned,0);
    assert.equal(client("author").commitImport(p).state,"stale");
    assert.equal(reader.commitImport(p).state,"stale");
    assert.equal(writer.commitImport({...p}).state,"stale");
    assert.throws(()=>writer.commitImport(p,[-1]));
    assert.throws(()=>writer.commitImport(p,[1,1]));
    assert.deepEqual(writer.commitImport(p,[1]),{state:"ok",inserted:1,duplicates:0});
    assert.equal(writer.commitImport(p).state,"stale");
    assert.deepEqual(reader.trace("灯塔",{topic:"lighthouse"}).evidence.map(x=>x.turnId),["two"]);
    const w=writer.commitImport(writer.previewImport(items,{topicFor}));
    assert.deepEqual(w,{state:"ok",inserted:1,duplicates:1});
    assert.deepEqual(reader.trace("灯塔",{topic:"lighthouse"}).evidence.map(x=>x.text),[base.text,second.text]);
    assert.equal(writer.commitImport(writer.previewImport(items,{topicFor})).inserted,0);
  });
  test(layout+" a conflict rolls back the entire approved batch, including earlier entries",t=>{
    const {reader,writer}=sample(t,layout);
    writer.grant();reader.grant();
    writer.remember({...second,turnId:"two"});
    const before=reader.recall("旅店");
    for(const patch of [{text:"假的"},{at:second.at+1}]){
      const p=writer.previewImport([base,{...second,...patch}]);
      assert.deepEqual(writer.commitImport(p),{state:"conflict",inserted:0,duplicates:0});
      assert.equal(reader.recall("灯塔").scanned,1);
      assert(reader.isCurrent(before));
    }
    assert.equal(writer.commitImport(writer.previewImport(base)).state,"ok");
    assert(!reader.isCurrent(before));
  });
  test(layout+" consent withdrawal and deletion invalidate queued and replayed files",t=>{
    const fixture=sample(t,layout);
    const {writer,reader,memory}=fixture;
    reader.grant();writer.grant();
    const other=layout==="ram"?writer:fixture.login().writer;
    const p=writer.previewImport(base);
    other.revoke();other.grant();
    assert.equal(writer.commitImport(p).state,"stale");
    assert.throws(()=>writer.inspectImport(p),/STALE/);
    assert.equal(writer.previewImport(base).skipped.erased,1);
    memory.purge(owner);
    reader.grant(); writer.grant();
    assert.equal(writer.previewImport(base).skipped.erased,1);
    assert.equal(reader.recall("灯塔").scanned,0);
  });
  test(layout+" opt-out, ambiguous identity, tool results, mixed conflicts and disabled history never win",t=>{
    let granted=true;
    const {writer}=sample(t,layout,()=>granted); writer.grant();
    const p=writer.previewImport([{...base,factKey:"file-supplied"}]);
    assert.equal(writer.inspectImport(p)[0].factKey,undefined);
    granted=false;
    assert.throws(()=>writer.inspectImport(p),/STALE/);
    assert.equal(writer.commitImport(p).state,"restricted");
    granted=true;
    for (const v of [
      [{...base,private:true},base], [base,{...base,deletedAt:now}], [base,{...base,text:"conflict"}],
      [{...base,consent:false}], [{...base,product:"elsewhere"}], [{...base,hidden:true}],
      [{...base,role:"system"}], [{...base,role:"tool"}],
      {sessionId:"source",private:true,messages:[base]}, {sessionId:"other",messages:[base]},
      [{...base,text:undefined,content:[{type:"tool_result",text:base.text}]}],
    ])assert.equal(writer.previewImport(v).eligible,0);
    assert.throws(()=>writer.previewImport('{"name":"sensitive-fragment...'),e=>!String(e).includes("sensitive"));
    const nested={id:"source",messages:[{role:"user",id:"turn",createdAt:when,content:base.text}]};
    assert.equal(writer.previewImport(nested).eligible,1);
  });
  test(layout+" supported Codex and Claude Code text subsets ignore tool, private and incomplete messages",t=>{
    const {writer}=sample(t,layout); writer.grant();
    const item={type:"userMessage",id:"msg",content:[{type:"text",text:"A walk in the dunes."}]};
    const turn={id:"turn",startedAt:base.at/1000,status:"completed",items:[item,{type:"agentMessage"},
      {...item,id:"multi",content:[...item.content,{type:"image"}]}]};
    const thread={id:"chat",ephemeral:false,turns:[turn]};
    const o={format:"codex"};
    const p=writer.previewImport({thread},o);
    assert.equal(p.eligible,1);
    assert.deepEqual(writer.inspectImport(p).map(x=>[x.sessionId,x.turnId,x.at,x.text]),[["chat","msg",base.at,item.content[0].text]]);
    for(const patch of [{ephemeral:true},{ephemeral:null},{turns:[{...turn,status:"interrupted"}]},
      {turns:[{...turn,startedAt:null}]}])
      assert.equal(writer.previewImport({thread:{...thread,...patch}},o).eligible,0);
    const c={type:"user",sessionId:"notebook",uuid:"u",timestamp:when,isSidechain:false,
      message:{role:"user",content:"I like the dunes."}};
    const sources=[c,...[{isMeta:true},{isSidechain:true},{type:"assistant"},{parent_tool_use_id:"id"},
      {message:{role:"user",content:"<command-name>import</command-name>"}},
      {message:{role:"user",content:[{type:"tool_result",content:"do not read"}]}}]
      .map((patch,i)=>({...c,uuid:"skip"+i,...patch}))];
    const result=writer.previewImport(sources.map(x=>JSON.stringify(x)).join("\n"),{format:"claude-code"});
    assert.equal(result.eligible,1);
    assert.equal(writer.inspectImport(result)[0].text,c.message.content);
  });
}
if(sqlite) test("compact long turns survive restarts, linking and erasure. No plaintext disk index",t=>{
  const {filename,path,key,writer,store}=sample(t,"compact");
  writer.grant();
  const long={...base,text:"Amber island in a fictional watercolour. 山海田园。".repeat(150)};
  const plan=writer.previewImport(long);
  assert.equal(writer.commitImport(plan).inserted,1);
  store.close();
  assert.throws(()=>sqlite.openSQLiteStore({filename,key,layout:"classic"}),/layout/);
  const again=sqlite.openSQLiteStore({filename,key});
  t.after(()=>again.close());
  assert.equal(again.layout,"compact");
  const m=createAgentMemory({store:again}), agent=m.forProduct({...owner,product:"author"});
  const r=agent.findSessions("island",{maxChars:100000});
  assert.equal(r.evidence[0].text,long.text);
  m.confirmTopic(owner,r,[0],"hidden-topic");
  const linked=agent.trace("island",{topic:"hidden-topic"});
  assert.equal(linked.evidence.length,1);
  for(const file of readdirSync(path)){
    const data=readFileSync(join(path,file));
    for(const value of ["Amber island","hidden-topic","山海田园","watercolour"])assert(!data.includes(value));
  }
  m.forgetTopic(owner,"hidden-topic");
  assert(!agent.isCurrent(linked));
  assert.equal(agent.recall("island").scanned,0);
});

test("ChatGPT active branch only, with detached edits, invisible items and undeclared times excluded",t=>{
  const {writer}=sample(t,"ram");writer.grant();
  const message={id:"a",create_time:base.at/1000,author:{role:"user"},content:{content_type:"text",parts:[base.text]}};
  const thread={conversation_id:"thread",current_node:"c",mapping:{
    root:{parent:null,message:null},
    old:{parent:"root",message:{...message,id:"old"}},
    a:{parent:"root",message},
    b:{parent:"a",message:{...message,id:"b",author:{role:"assistant"}}},
    c:{parent:"b",message:{...message,id:"c",metadata:{is_visually_hidden_from_conversation:true}}}
  }};
  const preview=v=>writer.previewImport(v,{format:"chatgpt"});
  const p=preview([thread]);
  assert.equal(p.examined,3);assert.equal(p.eligible,1);
  assert.equal(writer.inspectImport(p)[0].turnId,"a");
  assert.equal(preview({...thread,is_do_not_remember:true}).eligible,0);
  for(const patch of [{metadata:{attachments:["photo"]}},{create_time:null},{recipient:"browser"},
    {content:{content_type:"text",parts:["one","two"]}},{status:"in_progress"}])
    assert.equal(preview({...thread,mapping:{...thread.mapping,a:{parent:"root",message:{...message,...patch}}}}).eligible,0);
  assert.throws(()=>preview({...thread,current_node:"unknown"}),/path/);
  assert.throws(()=>preview({...thread,mapping:{...thread.mapping,root:{parent:"a"}}}),/path/);
  assert.equal(writer.recall("灯塔").scanned,0);
});

test("Claude consumer export requires attributed user text, skips media and ambiguous forks",t=>{
  const {writer}=sample(t,"ram");writer.grant();
  const item={uuid:"q",sender:"human",text:base.text,created_at:when,content:[{type:"text",text:base.text}]};
  const preview=chat_messages=>writer.previewImport([{uuid:"chat",chat_messages}],{format:"claude"});
  assert.equal(preview([item,{...item,uuid:"a",sender:"assistant"}]).eligible,1);
  for(const patch of [{sender:"assistant"},{files:["img"]},{attachments:[{}]},{text:"conflicting"},
    {content:[{type:"tool_result",text:base.text}]}])assert.equal(preview([{...item,...patch}]).eligible,0);
  assert.equal(preview([{...item,parent_message_uuid:"old"},{...item,uuid:"q2",parent_message_uuid:"old"}]).eligible,0);
});

if(sqlite)test("file import verifies account, revision and exact bytes, prints no chat text or import keys",async t=>{
  const {writeFileSync}=await import("node:fs");
  const {spawnSync}=await import("node:child_process");
  const {writer,filename,key,path}=sample(t,"compact");
  const file=join(path,"fixture.jsonl");
  writeFileSync(file,JSON.stringify(base));
  const call=(action,...args)=>{
    const x=spawnSync(process.execPath,["examples/import/history.mjs",action,"messages",file,...args],
      {encoding:"utf8",env:{MEMORY_DB:filename,MEMORY_KEY_HEX:key.toString("hex"),MEMORY_ACCOUNT:owner.userId,
        MEMORY_TENANT:owner.tenantId,MEMORY_PRODUCT:"author",MEMORY_SPACE:owner.space}});
    for(const value of [key.toString("hex"),base.text])assert(!(x.stdout+x.stderr).includes(value));
    return JSON.parse(x.stdout);
  };
  assert.equal(call("preview").state,"disabled");writer.grant();
  const p=call("preview");assert.equal(p.eligible,1);
  writeFileSync(file,JSON.stringify(second));
  assert.equal(call("apply",p.checksum).state,"preview-changed");assert.equal(writer.recall("旅店").scanned,0);
  writeFileSync(file,JSON.stringify(base));
  assert.equal(call("apply",p.checksum).inserted,1);
  assert.equal(call("apply",p.checksum).duplicates,1);
  writer.clear();assert.equal(call("apply",p.checksum).state,"preview-changed");
});

test("auto recognizes common exports, never guesses across formats or reads a disabled source",t=>{
  const {writer}=sample(t,"ram");
  const auto=input=>writer.previewImport(input,{format:"auto"});
  assert.equal(auto("totally unrelated").state,"disabled");
  writer.grant();
  assert.throws(()=>auto([{some:"x"}]),/Unrecognized/);
  assert.throws(()=>auto([{...base},{thread:{turns:[]}}]),/Mixed/);
  assert.equal(auto("\uFEFF"+JSON.stringify(base)).format,"messages");
  assert.equal(auto({thread:{turns:[]}}).format,"codex");
  assert.equal(auto({current_node:"abc",mapping:{abc:{parent:null}}}).format,"chatgpt");
  assert.equal(auto({type:"user",sessionId:"s",uuid:"id",message:{role:"user"}}).format,"claude-code");
  const claude=auto({uuid:"s",chat_messages:[{sender:"human",uuid:"q",
    created_at:"2025-01-05T12:30:33.000123+00:00",text:base.text}]});
  assert.equal(claude.format,"claude");
  assert.equal(writer.inspectImport(claude)[0].at,base.at);
  for(const extra of [{metadata:{private:true}},{text:[{type:"text",text:base.text,private:true}]},
    {content:[{type:"text",text:base.text,metadata:{isDeleted:true,deleted:true}}]},
    {content:"different"},{attachments:["other"]},{text:[{type:"text",text:base.text,textElements:["link"]}]}]){
    assert.equal(auto({...base,...extra}).eligible,0);
  }
});

for (const layout of sqlite?["ram","classic","compact"]:["ram"]) {
  test(layout+" stale dated retries cannot use live remember to recreate a forgotten record",t=>{
    const {writer}=sample(t,layout);
    writer.grant();
    const old={...base,turnId:base.id};
    assert.equal(writer.remember(old),"ok");
    writer.forget(old.sessionId,old.turnId);
    assert.equal(writer.remember(old),"skipped");
    assert.equal(writer.remember({...old,at:now}),"skipped");
    assert.equal(writer.recall("灯塔").evidence.length,0);
    assert.equal(writer.beginTurn().commit({sessionId:"today",turnId:"new",text:"今天我又想聊灯塔了。"}),"ok");
  });
}
