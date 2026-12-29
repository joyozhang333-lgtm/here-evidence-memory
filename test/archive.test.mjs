import test from "node:test";
import assert from "node:assert/strict";
import {File} from "node:buffer";
import {createAgentMemory} from "../dist/agent.js";
import {previewArchive,limits} from "../examples/import/archive.mjs";
import {part,fixture,conversation,archive} from "../scripts/export-fixture.mjs";
const file=({name,data})=>new File([data],name);
const raw=bytes=>new File([bytes],"example.zip");
const zip=(parts=fixture(),comment="")=>raw(archive(parts,comment));
function handle(){
  const app=createAgentMemory().forProduct({userId:"alice",tenantId:"t",product:"reader"});
  app.grant();return app;
}
const preview=(r,files,o={})=>previewArchive(r,files,{authorize:()=>true,...o});
const no=async (files,code,app=handle())=>{
  await assert.rejects(preview(app,files),e=>e.code===code&&e.message===code);
  assert.equal(app.findSessions("Train").evidence.length,0);
};
test("one ZIP, a directory prefix and a numbered export have the same active user path",async()=>{
  const extra={name:"voice/never.wav",method:0,data:"private audio"};
  for(const files of [fixture().map(file),[zip()],[zip([extra,...fixture().map(p=>({...p,name:"导出/"+p.name,method:0}))],"note")],
      [zip(fixture().map((p,i)=>({...p,descriptor:i===0?12:16})))]]){
    const r=handle(),v=await preview(r,files);
    assert.equal(v.report.format,"chatgpt");
    assert.equal(v.report.eligible,3);
    assert.equal(v.report.skipped.restricted,1);
    assert.equal(v.parts,2);assert.equal(v.duplicates,1);
    assert(!JSON.stringify(v).includes("Train"));
    assert.deepEqual(r.inspectImport(v.report).map(x=>x.text),["渡轮 · Dinner","火车票 · Train","最后的车票 · Last train"]);
    assert.equal(r.findSessions("Train").evidence.length,0);
    assert.equal(r.commitImport(v.report,[1]).inserted,1);
    assert.equal(r.findSessions("Train").evidence[0].text,"火车票 · Train");
    const replay=await preview(r,files);
    assert.equal(r.commitImport(replay.report,[1]).duplicates,1);
  }
});
test("read only directory and chosen conversation member, without extracting siblings",async()=>{
  const f=zip([{name:"account.json",method:0,data:"X".repeat(10_000)},...fixture()]);
  const spans=[];
  const blob={name:f.name,size:f.size,slice(a,b){spans.push([a,b]);return f.slice(a,b);}};
  const result=await preview(handle(),[blob]);
  assert.equal(result.parts,2);
  assert(spans.every(([a])=>a>10000));
});
test("one Claude array in conversations.json and a single arbitrary user file",async()=>{
  const r=handle();
  const data=[{uuid:"c",chat_messages:[{sender:"human",uuid:"m",created_at:"2025-01-05T00:00:01Z",text:"hello"}]}];
  const v=await preview(r,[zip([{name:"conversations.json",data:JSON.stringify(data)}])]);
  assert.equal(v.report.format,"claude");
  assert.equal(r.inspectImport(v.report)[0].text,"hello");
  const one=file({name:"an-export.jsonl",data:'{"sessionId":"s","turnId":"t","role":"user","text":"hi","at":1}\n'});
  assert.equal((await preview(r,[one])).report.eligible,1);
});
test("mixed owners, edits, archives, numbering and unsupported paths do not silently join",async()=>{
  const [a,b]=fixture();
  const c=conversation("ferry","another edit",1600000000);
  for(const cp of [c,{...c,current_node:"abandoned"},{...c,userId:"bob"},{...c,private:true}]){
    await no([file(b),file(part(2,[cp]))],"conflict");
    await no([zip([b,part(2,[cp])])],"conflict");
  }
  const bad={...a,name:"conversations-4.json"};
  for(const set of [[b,b],[b,bad],[b,{...a,name:"conversations.json"}],
    [b,{...a,name:"other/"+a.name}],[b,{...a,name:"conversations_2.json"}],
    [{...a,name:"conversations-000002.json"},a]]){
    await no([zip(set)],"parts");
    await no(set.map(file),"parts");
  }
  await no([zip(),file(b)],"parts");
  await no([zip([{name:"../conversations.json",data:a.data}])],"archive");
  await no([zip([{name:"history.txt",data:"Train"}])],"missing");
  await no([zip([a,part(1,[{uuid:"a",chat_messages:[]}])])],"format");
  const r=handle();
  const own=conversation("train","Train",1600000000,{user_id:"bob"});
  const v=await preview(r,[zip([part(1,[own])])]);
  assert.equal(v.report.eligible,0);
  assert.equal(v.report.skipped.restricted,1);
});
test("corrupt or unsupported input leaves no partial report",async()=>{
  const [a,b]=fixture();
  for(const change of [{flags:1},{method:12},{mode:0xa1ff0000},{crc:0},{method:0,reportSize:23},
    {reportSize:2},{reportSize:a.data.length*4}]){
    await no([zip([b,{...a,...change}])],"archive");
  }
  const h=archive(fixture());h[30]=0x21;
  await no([raw(h)],"archive");
  await no([raw(h.subarray(0,80))],"archive");
  await no([zip([b,{...a,data:"a private text"}])],"format");
  await no([zip([b,{...a,data:Buffer.from([0xfa])}])],"format");
  await no([zip([b,{...a,reportSize:limits.bytes}])],"limit");
  await no([zip([b,{...a,data:"[".repeat(150)}])],"limit");
  await no([{name:"file.json",size:limits.bytes+1}],"limit");
  await no(Array(limits.parts+1).fill(file(a)),"limit");
});
test("abort, logout, regrant or withdrawal invalidates work, including an in-flight file",async()=>{
  const r=handle(),files=[zip()];
  for(const options of [undefined,{authorize:async()=>true},{authorize:()=>false}]){
    await assert.rejects(previewArchive(r,files,options),/expired/u);
  }
  const signal=new AbortController();
  const work=preview(r,files,{signal:signal.signal});
  signal.abort();await assert.rejects(work,/expired/u);
  const old=preview(r,files);
  r.revoke();r.grant();
  await assert.rejects(old,/expired/u);
  const plan=await preview(r,files);
  r.revoke();
  assert.equal(r.commitImport(plan.report,[0]).state,"stale");
  await assert.rejects(preview(r,files),/expired/u);
});

test("named single-file snapshots receive the same whole-conversation conflict check",async()=>{
  const first=conversation("branch","Train",1619827200);
  const name="conversations.json";
  const data=JSON.stringify([first,{...first,current_node:"abandoned"}]);
  await no([file({name,data})],"conflict");
  const v=await preview(handle(),[file({name,data:JSON.stringify([first,first])})]);
  assert.equal(v.duplicates,1);assert.equal(v.report.eligible,1);
});
test("losing authorization during an awaited read yields no preview or private error",async()=>{
  const f=zip(),r=handle();
  let current=true;
  const input={name:f.name,size:f.size,slice(a,b){
    return {async arrayBuffer(){
      const bytes=await f.slice(a,b).arrayBuffer();
      current=false;return bytes;
    }};
  }};
  await assert.rejects(preview(r,[input],{authorize:()=>current}),/expired/u);
  await assert.rejects(preview(r,[f],{authorize:()=>{throw Error("private host details");}}),
    e=>e.code==="format"&&!e.message.includes("private"));
  assert.equal(r.findSessions("Train").evidence.length,0);
});
test("a local export cannot re-enable an excluded product or override the source role",async()=>{
  const r=handle();
  const row=conversation("s","Train",1619827200);
  const pending=preview(r,[file(part(0,[row]))]);
  r.revoke();await assert.rejects(pending,/expired/u);
  r.grant();
  const mismatched={...row,product:"other"};
  const view=await preview(r,[zip([part(0,[mismatched])])]);
  assert.equal(view.report.eligible,0);
  assert.equal(view.report.skipped.nonUser,1);
  assert.equal(r.findSessions("Train").evidence.length,0);
});
