// Local ranking support diagnostic. Run 'fit' once on the pinned, same-language dev
// questions. The other modes can evaluate only the bundled, frozen coefficients.
import {identify,dev,questions,when} from "./corpus.mjs";
import {readFileSync} from "node:fs";
import {strict as assert} from "node:assert";
import {measurements,checkLeads,linear} from "../../examples/support/features.mjs";
import {createAgentMemory} from "../../dist/agent.js";

const [file,mode]=process.argv.slice(2);
const language=await identify(file);
const fit=mode==="fit";
if(!["fit","dev","holdout"].includes(mode))throw Error("Expected pinned input and fit|dev|holdout");
const model=fit?null:JSON.parse(readFileSync(new URL("../../examples/support/weights-"+language+".json",import.meta.url)));
const examples=[];
const out={language,mode,supported:0,unsupported:0,removed:0,methods:{}};
const search={limit:5,maxChars:1000000};
const levels=["light","cautious","strict"];
for await(const c of questions(file,language)){
  if(dev(c.question_id)!==(mode!=="holdout"))continue;
  const dates=c.haystack_dates.map(when);
  const clock=()=>Math.max(when(c.question_date),...dates);
  const t=clock();
  const target=new Set(c.answer_session_ids.map(id=>String(c.haystack_session_ids.indexOf(id))));
  const negative=c.question_id.endsWith("_abs");
  for(const removed of negative?[false]:[false,true]){
    const group=removed?"removed":negative?"unsupported":"supported";
    out[group]++;
    const memory=createAgentMemory({clock:()=>t});
    const handle=product=>memory.forProduct({tenantId:"public",userId:"question",product});
    const writer=handle("writer"),reader=handle("reader");
    writer.grant();reader.grant();
    for(const [s,session] of c.haystack_sessions.entries()){
      if(removed&&target.has(String(s)))continue;
      for(const [i,v] of session.entries())if(v.role==="user")
        writer.remember({sessionId:String(s),turnId:String(i),text:v.content,at:dates[s]});
    }
    const r=reader.findSessions(c.question,search);
    assert(["ok","private"].includes(r.state));
    const all=!negative&&!removed&&[...target].every(id=>r.evidence.some(x=>x.sessionId===id));
    const some=!negative&&!removed&&r.evidence.some(x=>target.has(x.sessionId));
    if(fit){
      examples.push({x:measurements(c.question,r.evidence.map(x=>x.text)),positive:some,group});
      continue;
    }
    function assess(name,pass){
      const row=out.methods[name]??={all5:0,any5:0,noLead:0,removedEmpty:0,lostAll:0,supportedEmpty:0};
      if(pass){if(all)row.all5++;if(some)row.any5++;}
      else if(removed)row.removedEmpty++;
      else if(negative)row.noLead++;
      else{row.supportedEmpty++;if(all)row.lostAll++;}
    }
    assess("search",r.evidence.length>0);
    const detail=reader.screen(r,{inferDetails:true});
    const details=detail.evidence.length>0;
    assess("details",details);
    for(const level of levels){
      const pass=checkLeads(reader,c.question,r,model,level)==="review";
      assess(level,pass);
      assess(level+"WithDetails",pass&&details);
    }
  }
}
if(fit){
  assert.deepEqual([out.supported,out.unsupported,out.removed],language==="en"?[105,7,105]:[99,7,99]);
  const weights=examples[0].x.map(()=>0);
  let bias=0;
  // Binary logistic loss, L2 regularization. Only aggregate coefficients
  // leave this process. Never ingest optional labels from a test question.
  for(let step=0;step<1200;step++){
    const gradient=weights.map(v=>-v*0.01);
    let delta=0;
    for(const {x,positive} of examples){
      const error=(Number(positive)-1/(1+Math.exp(-linear(x,{bias,weights}))))/examples.length;
      delta+=error;
      for(const [i,v] of x.entries())gradient[i]+=v*error;
    }
    for(let i=0;i<weights.length;i++)weights[i]+=gradient[i];
    bias+=delta;
  }
  const round=v=>+v.toFixed(7);
  const result={language,bias:round(bias),weights:weights.map(round),thresholds:{}};
  const supported=examples.filter(e=>e.group==="supported").map(e=>linear(e.x,result)).sort((a,b)=>a-b);
  // Fixed before the evaluation run. Keep the thresholds for all three trade-offs.
  for(const [i,p] of [0.05,0.15,0.30].entries())result.thresholds[levels[i]]=Math.floor(supported[Math.floor(p*supported.length)]*1e7)/1e7;
  console.log(JSON.stringify(result,null,2));
}else console.log(JSON.stringify(out,null,2));
