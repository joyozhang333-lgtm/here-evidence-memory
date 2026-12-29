// Only pinned, public fixtures. Measure the *same* SDK path with bounded or
// exhaustive local encoder work. The cached controls use the same frozen E5
// similarity for identical text within a question. No generated answers.
import {identify,dev,questions,when} from "./corpus.mjs";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {strict as assert} from "node:assert";
import {createAgentMemory} from "../../dist/agent.js";
import {fitted,openLocalSearch} from "../../examples/local-search/index.mjs";

const [file,dir,split="dev",modelDir]=process.argv.slice(2);
if(!file||!dir||!["dev","holdout"].includes(split))throw Error("Pass DATA SCORES_DIR dev|holdout [E5_DIR]");
const language=await identify(file);
const cached=JSON.parse(readFileSync(join(dir,split+".json")));
const bound=16;
const byLength=process.env.GROUP_BY_LENGTH==="1";
const run=modelDir?openLocalSearch({directory:modelDir,byLength,python:process.env.LOCAL_PYTHON||"python3"}):null;
const stats={language,split,bound,supported:0,unsupported:0,labeled:0,passages:0,passageBytes:0,
             sourcesScored:0,bytesScored:0,largestBatch:0,rankings:{},paired:{}};
const times=[];
const whenReady=async (fn)=>{
  const start=performance.now();
  const value=await fn();
  times.push(performance.now()-start);
  return value;
};
let n=-1;
try{
  for await(const c of questions(file,language)){
    n++;
    if(dev(c.question_id)!==(split==="dev"))continue;
    const dates=c.haystack_dates.map(when),now=Math.max(when(c.question_date),...dates);
    const memory=createAgentMemory({clock:()=>now});
    const writer=memory.forProduct({tenantId:"public",userId:"one",product:"source"});
    const app=memory.forProduct({tenantId:"public",userId:"one",product:"reader"});
    writer.grant();app.grant();
    const similarity=new Map(),labeled=new Set();
    const key=row=>row.sessionId+":"+row.turnId;
    for(const [s,session] of c.haystack_sessions.entries())for(const [t,v] of session.entries()){
      if(v.role!=="user")continue;
      const row={sessionId:String(s),turnId:String(t),at:dates[s],text:v.content};
      if(v.has_answer)labeled.add(key(row));
      if(writer.remember(row)!=="ok")continue;
      stats.passages++;
      stats.passageBytes+=Buffer.byteLength(v.content);
      const score=cached[n][key(row)];
      assert(Number.isFinite(score));
      if(similarity.has(v.content))assert.equal(similarity.get(v.content),score);
      similarity.set(v.content,score);
    }
    const abs=c.question_id.endsWith("_abs");
    if(abs)stats.unsupported++;
    else{
      stats.supported++;
      if(labeled.size)stats.labeled++;
    }
    const opts={limit:5,maxChars:1000000};
    const weighted={...opts,semanticThreshold:0.82,weights:fitted};
    const bounded={...weighted,rerankLimit:bound};
    const snip=({passages})=>{
      stats.largestBatch=Math.max(stats.largestBatch,passages.length);
      stats.sourcesScored+=passages.length;
      stats.bytesScored+=passages.reduce((sum,v)=>sum+Buffer.byteLength(v),0);
      return passages.map(p=>similarity.get(p));
    };
    const lead=app.findSessions(c.question,opts);
    const all=app.findSessions(c.question,{...weighted,semanticScore:r=>similarity.get(r.text)});
    const top=await app.findSessionsAsync(c.question,snip,bounded);
    assert((top.scored??0)<=bound);
    const results={local:lead,full:all,bounded:top};
    if(run)results.localModel=await whenReady(()=>app.findSessionsAsync(c.question,run.score,bounded));
    const target=new Set(c.answer_session_ids.map(id=>String(c.haystack_session_ids.indexOf(id))));
    let reference;
    for(const [name,r] of Object.entries(results)){
      assert(["ok","private"].includes(r.state));
      const a=stats.rankings[name]??={top1:0,any5:0,all5:0,turn5:0,noLead:0,empty:0};
      if(abs){if(!r.evidence.length)a.noLead++;continue;}
      const ids=r.evidence.map(v=>v.sessionId);
      const all5=[...target].every(id=>ids.includes(id));
      if(!ids.length)a.empty++;
      if(target.has(ids[0]))a.top1++;
      if(ids.some(id=>target.has(id)))a.any5++;
      if(all5)a.all5++;
      if(r.evidence.some(row=>labeled.has(key(row))))a.turn5++;
      if(name==="local")reference=all5;
      else{
        const pair=stats.paired[name]??={gains:0,losses:0};
        if(all5&&!reference)pair.gains++;
        if(!all5&&reference)pair.losses++;
      }
    }
  }
  if(run){
    const first=times[0];
    times.sort((a,b)=>a-b);
    stats.byLength=byLength;
    stats.runtimeMs={n:times.length,first:+first.toFixed(1),p50:+times[Math.ceil(times.length/2)-1].toFixed(1),
      p95:+times[Math.ceil(times.length*.95)-1].toFixed(1)};
  }
  assert(stats.largestBatch<=bound);
  console.log(JSON.stringify(stats,null,2));
}finally{run?.close();}
