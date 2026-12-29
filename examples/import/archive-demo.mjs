// Node 24. No real chat files, model, network, API keys or user identifiers.
import assert from "node:assert/strict";
import {File} from "node:buffer";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomBytes} from "node:crypto";
import {openSQLiteStore} from "here-evidence-memory/sqlite";
import {createAgentMemory} from "here-evidence-memory/agent";
import {previewArchive} from "./archive.mjs";
import {archive,part} from "../../scripts/export-fixture.mjs";

const story=[
  "我想带外婆再坐一次渡轮。",
  "外婆说她现在容易晕船，我们改坐火车了。",
  "外婆还留着那两张火车票。"
];
function example(){
  const at=new Map([[7,story[0]],[2300,story[1]],[4999,story[2]]]);
  const files=[2,0,3,1].map(group=>{
    const conversations=Array.from({length:125},(_,offset)=>{
      const s=125*group+offset;
      const mapping={};
      let parent=null;
      for(let i=0;i<10;i++){
        const k=10*s+i;
        for(const role of ["user","assistant"]){
          const id=role+i,create_time=1640995200+k*3600+(role==="assistant"?1:0);
          const text=role==="user"?(at.get(k)??"第 "+k+" 天，我去小区门口看了玉兰花。"):"这是虚构的助手发言，不应导入。".repeat(68);
          mapping[id]={id,parent,message:{id,create_time,author:{role},content:{content_type:"text",parts:[text]}}};
          parent=id;
        }
      }
      return {conversation_id:"s"+s,current_node:parent,mapping};
    });
    return part(String(group).padStart(3,"0"),conversations);
  });
  const bytes=files.reduce((n,p)=>n+Buffer.byteLength(p.data),0);
  assert(bytes>16*1024**2&&bytes<=32*1024**2);
  const file=new File([archive([...files,{name:"index.html",data:"not conversation data"}])],"synthetic.zip");
  return {file,bytes};
}

const {file,bytes}=example();
const root=mkdtempSync(join(tmpdir(),"meetanew-archive-")),key=randomBytes(32);
// The service has already verified the owner of the source export and
// all three logins. The names below are fictional host-side lookup results.
const owner={tenantId:"example",space:"personal",userId:"linked"};
let store,epoch=0;
function login(){
  epoch++;store?.close();
  const current=epoch;
  store=openSQLiteStore({filename:join(root,"test.db"),key,layout:"compact"});
  const memory=createAgentMemory({store});
  const app=(product,subject=owner)=>memory.forProduct({...subject,product});
  const approved=()=>current===epoch;
  return {original:app("archive"),companion:app("companion"),assistant:app("assistant"),
    unrelated:app("assistant",{...owner,userId:"other"}),approved};
}
const lookup=app=>app.findQuotes("当时和外婆怎么走？",{containing:["外婆"],order:"earliest",limit:5,maxReads:32});
try{
  const first=login();
  // Separate explicit actions in the fictional settings screen.
  for(const app of [first.original,first.companion,first.unrelated])app.grant(app.status().revision);
  const {report,parts}=await previewArchive(first.original,[file],{authorize:first.approved});
  assert.equal(parts,4);assert.equal(report.examined,10000);assert.equal(report.eligible,5000);
  assert.equal(report.skipped.nonUser,5000);assert.equal(report.sessions,500);
  assert.equal(lookup(first.companion).evidence.length,0);
  // The owner approved every eligible turn in this exact fictional preview.
  assert(first.approved());
  assert.equal(first.original.commitImport(report).inserted,5000);
  assert.equal(first.original.indexHistory(),5000);
  assert.equal(lookup(first.assistant).evidence.length,0);
  const seen=lookup(first.companion);
  assert.deepEqual(seen.evidence.map(r=>r.text),story);
  assert(seen.readCount<=32);

  const next=login();
  assert(!first.approved());
  next.assistant.grant(next.assistant.status().revision);
  const repeated=await previewArchive(next.original,[file],{authorize:next.approved});
  assert(next.approved());
  const again=next.original.commitImport(repeated.report);
  assert.equal(again.inserted,0);assert.equal(again.duplicates,5000);
  const reopened=lookup(next.assistant);
  assert.deepEqual(reopened.evidence.map(r=>r.text),story);
  assert.equal(lookup(next.unrelated).evidence.length,0);

  const pending=await previewArchive(next.original,[file],{authorize:next.approved});
  next.original.revoke(next.original.status().revision);
  assert(!next.assistant.isCurrent(reopened));
  assert.equal(next.original.commitImport(pending.report).state,"stale");
  assert.equal(lookup(next.assistant).evidence.length,0);
  const last=login();
  last.original.grant(last.original.status().revision);
  const old=await previewArchive(last.original,[file],{authorize:last.approved});
  assert.equal(old.report.eligible,0);
  assert.equal(old.report.skipped.erased,5000);
  console.log({parts,bytes,checked:report.examined,eligible:report.eligible,
    replayed:again.duplicates,readAtReopen:reopened.readCount,withheld:old.report.skipped.erased});
}finally{
  epoch++;store?.close();key.fill(0);rmSync(root,{recursive:true,force:true});
}
