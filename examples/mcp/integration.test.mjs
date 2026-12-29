import test from "node:test";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {Client, InMemoryTransport} from "@modelcontextprotocol/client";
import {StdioClientTransport} from "@modelcontextprotocol/client/stdio";
import {createAgentMemory} from "here-evidence-memory/agent";
import {createMemoryServer} from "./server.mjs";

const client=()=>new Client({name:"memory-test",version:"1.0.0"});
const call=(connection,question,extra={})=>connection.callTool({name:"trace_memory",arguments:{question,...extra}});

test("a different process can discover a single tool and read the example",async t=>{
  const c=client();
  const io=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL("./demo.mjs",import.meta.url)),"--show-synthetic-ids"]});
  t.after(()=>c.close());
  await c.connect(io);
  const {tools}=await c.listTools();
  assert.deepEqual(tools.map(x=>x.name),["trace_memory"]);
  assert.equal(tools[0].annotations.readOnlyHint,true);
  const result=await call(c,"读书会");
  assert.equal(result.structuredContent.evidence.length,3);
  assert.match(result.structuredContent.evidence.at(-1).quote,/十分钟/);
  assert.equal(result.structuredContent.evidence.at(-1).source.product,"notebook");
  const en=await call(c,"book club");
  assert.match(en.structuredContent.evidence.at(-1).quote,/short talk/);
});

test("the host can deny requests and changing accounts or grants invalidates pending approval",async t=>{
  const memory=createAgentMemory();
  const scope={tenantId:"test",userId:"member",space:"reading"};
  const reader=memory.forProduct({...scope,product:"journal"});
  reader.grant();
  reader.remember({text:"The bookmark was saffron.",sessionId:"s",turnId:"1"});
  const c=client();
  let approval=()=>false,valid=true;
  const server=createMemoryServer({reader,signedIn:()=>valid,approve:q=>approval(q)});
  const [left,right]=InMemoryTransport.createLinkedPair();
  t.after(async()=>{await c.close();await server.close();});
  await server.connect(right);
  await c.connect(left);
  async function deny(q="bookmark",opts={}) {
    const result=await call(c,q,opts);
    assert.equal(result.isError,true);
    assert(!JSON.stringify(result).includes("saffron"));
  }
  await deny();
  approval=()=>true;
  assert.match((await call(c,"bookmark")).content[0].text,/saffron/);
  await deny("bookmark",{userId:"someone-else"});
  await deny("This is off the record. Bookmark?");
  approval=()=>{throw Error("saffron");};
  await deny();
  approval=async()=>{valid=false;return true;};
  await deny();
  valid=true;
  approval=async()=>{reader.revoke();reader.grant();return true;};
  await deny();
  reader.revoke();
  await deny();
});

test("the default tool sends one compact payload and no identifiers, even if a source changes mid-flight",async t=>{
  const memory=createAgentMemory();
  const reader=memory.forProduct({tenantId:"demo",userId:"person",product:"private-product"});
  reader.grant();
  const key={sessionId:"private-session",turnId:"private-turn",factKey:"private-topic"};
  reader.remember({...key,text:"I decided to stop renting the shop. Then I changed my mind."});
  let captured;
  let drop=false;
  const c=client();
  const server=createMemoryServer({reader,signedIn:()=>true,approve:()=>true,onSources:async receipt=>{
    captured=receipt;
    if(drop)reader.clear();
  }});
  const [left,right]=InMemoryTransport.createLinkedPair();
  t.after(async()=>{await c.close();await server.close();});
  await server.connect(right);await c.connect(left);
  const answer=await call(c,"shop");
  assert.equal(answer.content.length,1);
  assert.equal(answer.content[0].text,captured.text);
  assert.match(answer.content[0].text,/Then I changed my mind/);
  assert.doesNotMatch(JSON.stringify(answer),/private-|sessionId|turnId/);
  assert.equal(captured.evidence[0].sessionId,key.sessionId);
  assert.equal(captured.evidence[0].ref,1);
  assert(reader.isCurrent(captured));
  const today=await call(c,"Actually I no longer want this shop.");
  assert.doesNotMatch(JSON.stringify(today),/renting|changed my mind/);
  assert((await call(c,"今天不想聊店铺。")).isError);
  drop=true;
  assert.equal((await call(c,"shop")).isError,true);
  assert.equal(reader.isCurrent(captured),false);
});

test("broad queries can ask for a clue but never leak a partial source",async t=>{
  const reader=createAgentMemory().forProduct({tenantId:"demo",userId:"fiction",product:"reader"});
  reader.grant();
  for(const id of ["a","b"])reader.remember({sessionId:id,turnId:id,text:"A red bicycle."});
  const c=client(),server=createMemoryServer({reader,signedIn:()=>true,approve:()=>true,maxReads:1});
  const [left,right]=InMemoryTransport.createLinkedPair();
  t.after(async()=>{await c.close();await server.close();});
  await server.connect(right);await c.connect(left);
  const result=await call(c,"bicycle");
  assert.match(result.content[0].text,/specific clue/);
  assert.doesNotMatch(JSON.stringify(result),/red bicycle/);
  assert((await call(c,"bicycle",{maxReads:512})).isError);
});
