/** Prepare only pinned public data. Never put the output folder under source control. */
import {identify,dev,questions,when} from "../corpus.mjs";
import {readFileSync,writeFileSync,appendFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {createAgentMemory} from "../../../dist/agent.js";
const [file,split,cache,scratch,limit]=process.argv.slice(2);
if(!scratch||!["dev","holdout"].includes(split)||limit&&(split!=="dev"||!(Number(limit)>0)))
  throw Error("Expected DATASET_JSON dev|holdout CACHE_DIR EMPTY_SCRATCH_DIR [dev_limit]");
const lang=await identify(file);
const weights=JSON.parse(readFileSync(new URL("../../../examples/local-search/weights.json",import.meta.url)));
const scores=JSON.parse(readFileSync(join(cache,split+".json")));
mkdirSync(scratch,{recursive:true,mode:0o700});
const cases=join(scratch,"input.jsonl"),answers=join(scratch,"labels.jsonl");
for(const path of [cases,answers])writeFileSync(path,"",{flag:"wx",mode:0o600});
let n=-1,count=0;
for await(const c of questions(file,lang)){
  n++;
  if(dev(c.question_id)!==(split==="dev"))continue;
  const dates=c.haystack_dates.map(when),clock=Math.max(...dates,when(c.question_date));
  const db=createAgentMemory({clock:()=>clock});
  const product=name=>db.forProduct({tenantId:"public",userId:"case",product:name});
  const reader=product("reader"),writer=product("writer");
  reader.grant();writer.grant();
  const rows=[],gold=[];
  let total=0;
  for(const [s,session] of c.haystack_sessions.entries()){
    for(const [t,turn] of session.entries()){
      if(turn.role!=="user")continue;
      total++;
      const row={sessionId:String(s),turnId:String(t),text:turn.content,at:dates[s]};
      const key=s+":"+t;
      if(writer.remember(row)==="ok")rows.push([key,row.text]);
      if(turn.has_answer)gold.push(key);
    }
  }
  const question=c.question;
  const abs=c.question_id.endsWith("_abs");
  const target=[...new Set(c.answer_session_ids.map(id=>String(c.haystack_session_ids.indexOf(id))))];
  if(!abs&&(!target.length||target.includes("-1")))throw Error("Missing target session");
  const opts={limit:5,maxChars:1000000};
  const id=row=>row.sessionId+":"+row.turnId;
  const semanticScore=row=>{
    const x=scores[n][id(row)];
    if(!Number.isFinite(x))throw Error("Incomplete score cache");
    return x;
  };
  const find=options=>reader.findSessions(question,{...opts,...options}).evidence.map(id);
  const semantic={semanticScore,semanticThreshold:0.82};
  const systems={local:find({}),hybrid:find(semantic),fitted:find({...semantic,weights})};
  appendFileSync(cases,JSON.stringify({n,question,rows})+"\n");
  appendFileSync(answers,JSON.stringify({n,lang,split,total,target,gold,abs,kind:c.question_type,systems})+"\n");
  count++;
  if(limit&&count>=Number(limit))break;
}
console.log({lang,split,count});
