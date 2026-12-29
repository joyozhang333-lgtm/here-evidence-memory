// Rebuild an empty, single-user encrypted DB for each public question. Never publish input text.
import { identify, dev, questions, when } from "./corpus.mjs";
import {createAgentMemory} from "../../dist/agent.js";
import {openSQLiteStore} from "../../adapters/sqlite.mjs";
import {randomBytes} from "node:crypto";
import {mkdtempSync, rmSync, statSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import assert from "node:assert/strict";

const [file,split="dev"]=process.argv.slice(2);
const language=await identify(file);
assert(["dev","holdout"].includes(split));
const root=mkdtempSync(join(tmpdir(),"replay-"));
const agg={language,split,cases:0,withEvidence:0,withoutEvidence:0,admitted:0,all5:0,noLead:0,exactRankings:0,
  classicBytes:0,compactBytes:0,indexBytes:0,sourceBytes:0,indexBuilt:0,usedIndex:0,fewerRows:0};
const latencies={scan:[],index:[],build:[]};
function run(key,fn) {
  const start=performance.now();
  const result=fn();
  latencies[key].push(performance.now()-start);
  return result;
}
function summary(times){
  const arr=times.slice().sort((a,b)=>a-b);
  return {p50:+arr[Math.ceil(arr.length*.5)-1].toFixed(3),p95:+arr[Math.ceil(arr.length*.95)-1].toFixed(3)};
}
try {
  for await(const c of questions(file,language)){
    if(dev(c.question_id)!==(split==="dev"))continue;
    const dates=c.haystack_dates.map(when),now=Math.max(when(c.question_date),...dates);
    const auth={tenantId:"public",userId:"fixture"};
    const input=[];
    for(const [s,session] of c.haystack_sessions.entries())for(const [t,turn] of session.entries()){
      if(turn.role==="user")input.push({role:turn.role,sessionId:String(s),turnId:String(t),text:turn.content,at:dates[s]});
    }
    const k=randomBytes(32);
    const options={limit:5,maxChars:1000000};
    const scratch=join(root,"q"+agg.cases);
    let scan;
    function login(layout){
      const filename=scratch+"-"+layout;
      const store=openSQLiteStore({filename,key:k,layout});
      const measured=store.listMatches?{...store,listMatches(...args){
        const value=store.listMatches(...args);
        if(value)agg.usedIndex++;
        return value;
      }}:store;
      const m=createAgentMemory({store:measured,clock:()=>now});
      return {filename,store,reader:m.forProduct({...auth,product:"reader"}),writer:m.forProduct({...auth,product:"writer"})};
    }
    for(const layout of ["classic","compact"]){
      const {filename,writer,reader,store}=login(layout);
      reader.grant();writer.grant();
      const report=writer.previewImport(input);
      if(layout==="classic")agg.sourceBytes+=writer.inspectImport(report).reduce((n,e)=>n+Buffer.byteLength(e.text),0);
      assert.equal(writer.commitImport(report).state,"ok");
      if(layout==="classic"){
        agg.admitted+=report.eligible;
        scan=run("scan",()=>reader.findSessions(c.question,options));
      }
      store.close();
      agg[layout+"Bytes"]+=statSync(filename).size;
    }
    {
      const {writer,store,filename}=login("compact");
      if(run("build",()=>writer.indexHistory()))agg.indexBuilt++;
      store.close();
      agg.indexBytes+=statSync(filename).size;
    }
    const {reader,store}=login("compact");
    const indexed=run("index",()=>reader.findSessions(c.question,options));
    const ids=r=>r.evidence.map(e=>e.sessionId+"-"+e.turnId);
    assert.deepEqual(ids(indexed),ids(scan),"Ranking changed on case "+agg.cases);
    agg.exactRankings++;if(indexed.scanned<scan.scanned)agg.fewerRows++;
    store.close();
    for(const layout of ["classic","compact"])rmSync(scratch+"-"+layout);
    if(c.question_id.endsWith("_abs")){
      agg.withoutEvidence++;if(!indexed.evidence.length)agg.noLead++;
    }else{
      agg.withEvidence++;
      const target=new Set(c.answer_session_ids.map(id=>String(c.haystack_session_ids.indexOf(id))));
      if([...target].every(id=>indexed.evidence.some(e=>e.sessionId===id)))agg.all5++;
    }
    agg.cases++;
    if(agg.cases%50===0)console.error(language,split,agg.cases);
  }
  assert.equal(agg.cases,language==="en"?(split==="dev"?112:388):(split==="dev"?106:364));
  console.log(JSON.stringify({...agg,ms:Object.fromEntries(Object.entries(latencies).map(([k,v])=>[k,summary(v)]))},null,2));
} finally {rmSync(root,{recursive:true,force:true});}
