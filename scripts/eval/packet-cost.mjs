// Public, pinned histories only. No labels in retrieval, packing or token counting.
// The deliberately permissive review passes every lead to measure the upper bound
// on evidence available for inspection. It is not a reviewer for production.
import {dev,identify,questions,when} from "./corpus.mjs";
import {createAgentMemory} from "../../dist/agent.js";
import {strict as assert} from "node:assert";
import {spawn} from "node:child_process";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {fitted} from "../../examples/local-search/index.mjs";
import {once} from "node:events";
import {choosePacket} from "../../examples/citations/budget.mjs";
import {createInterface} from "node:readline";

const [file,split="dev",depth="1",dir]=process.argv.slice(2);
if(!["1","2"].includes(depth))throw Error("Expected one or two turns per session");
const turnsPerSession=Number(depth);
const cache=dir?JSON.parse(readFileSync(join(dir,split+".json"))):null;
if(!file||!["dev","holdout"].includes(split))throw Error("Expected DATA and dev|holdout");
const language=await identify(file);
const encoder=spawn(process.env.TOKEN_PYTHON||"python3",["-B","-u","-c",[
  "import json, sys, tiktoken",
  "codec=tiktoken.get_encoding('o200k_base')",
  "print(json.dumps([codec.name,tiktoken.__version__]))",
  "for line in sys.stdin:",
  "  print(json.dumps([len(codec.encode_ordinary(text)) for text in json.loads(line)]))"
].join("\n")],{stdio:["pipe","pipe","inherit"]});
const exited=once(encoder,"exit");
const lines=createInterface({input:encoder.stdout})[Symbol.asyncIterator]();
async function receive(){
  const line=await lines.next();
  if(line.done)throw Error("Cache o200k_base and install tiktoken before running");
  return JSON.parse(line.value);
}

// For unlinked returns, at most five turns can fit. Precount all ordered
// subsets, including changed reference numbers. Assert that every actual SDK
// request and the final text are covered by a complete-payload count.
async function measure(full){
  const [lead,...rows]=full.text.split("\n");
  assert(rows.length<=5);
  const variants=[];
  for(let mask=1;mask<(1<<rows.length);mask++){
    const selected=rows.filter((v,i)=>mask&(1<<i));
    const numbered=selected.map((line,i)=>line.replace(/^\[\d+,/u,"["+(i+1)+","));
    variants.push([lead,...numbered].join("\n"));
  }
  const local=new Map([["",0]]);
  if(variants.length){
    encoder.stdin.write(JSON.stringify(variants)+"\n");
    const lengths=await receive();
    assert.equal(variants.length,lengths.length);
    variants.forEach((text,i)=>local.set(text,lengths[i]));
  }
  return text=>{
    const n=local.get(text);
    if(!Number.isSafeInteger(n))throw Error("Unexpected packet layout");
    return n;
  };
}
const mean=values=>+(values.reduce((a,b)=>a+b,0)/values.length).toFixed(2);
const quantile=(values,q)=>values[Math.ceil(values.length*q)-1];
const report={language,split,turnsPerSession,method:cache?"e5-cached-16":"lexical",supported:0,unsupported:0,labeled:0,fullyLabeled:0,sourceAll:0,sourceTurn:0,sourceAllTurns:0,encoder:null,plans:{}};
const counts={};
try{
  report.encoder=await receive();
  let example=-1;
  for await(const c of questions(file,language)){
    example++;
    if(dev(c.question_id)!==(split==="dev"))continue;
    const dates=c.haystack_dates.map(when);
    const now=Math.max(when(c.question_date),...dates);
    const memory=createAgentMemory({clock:()=>now});
    const app=name=>memory.forProduct({tenantId:"demo",userId:"subject",product:name});
    const put=app("archive"),reader=app("assistant");
    put.grant();reader.grant();
    const annotated=new Set(),scores=new Map();
    for(const [s,session] of c.haystack_sessions.entries())for(const [t,v] of session.entries()){
      if(v.role!=="user")continue;
      if(v.has_answer)annotated.add(s+":"+t);
      const status=put.remember({sessionId:String(s),turnId:String(t),text:v.content,at:dates[s]});
      if(cache&&status==="ok"){
        const score=cache[example][s+":"+t];
        assert(Number.isFinite(score));
        if(scores.has(v.content))assert.equal(scores.get(v.content),score);
        scores.set(v.content,score);
      }
    }
    const opts={limit:5,maxChars:1000000,turnsPerSession};
    const leads=cache?await reader.findSessionsAsync(c.question,
      ({passages})=>passages.map(text=>scores.get(text)),
      {...opts,rerankLimit:16,semanticThreshold:0.82,weights:fitted}):reader.findSessions(c.question,opts);
    const reviewed=await reader.review(leads,({candidates})=>candidates.map(item=>item.index));
    const plans={};
    const tokenCost=new Map([["",0]]);
    for(const format of ["labeled","history"]){
      const key=format==="history"?"history":"labeled";
      const generous={language,maxQuotes:5,maxBytes:1000000,format};
      const full=reader.packet(reviewed,generous);
      if(full.evidence.length)assert.equal(full.evidence.length,reviewed.evidence.length);
      const measureText=await measure(full);
      const countTokens=text=>{
        const n=measureText(text);
        tokenCost.set(text,n);
        return n;
      };
      function add(id,params) {
        const value=reader.packet(reviewed,{...generous,...params,countTokens});
        if(value.text&&params.maxTokens&&countTokens(value.text)>params.maxTokens)throw Error("Over budget");
        plans[key+id]=value;
      }
      add("All",{});
      add("Default",{maxQuotes:3,maxBytes:512});
      for(const maxTokens of [64,96,128,192,256,384,512,1024,2048]){
        add(maxTokens,{maxTokens});
        if(maxTokens<=512)add("Keep"+maxTokens,{maxTokens,requireFirst:true});
      }
      for(const maxQuotes of [1,2,3])add("First"+maxQuotes,{maxQuotes});
      if(format==="history"){
        const policy=reviewed.reason==="selected"?choosePacket(reader,reviewed,c.question,{language,countTokens}):full;
        assert(countTokens(policy.text)<=384);
        plans.adaptive=policy;
      }
    }
    // Labels are used only after retrieval and all packing decisions.
    const unsupported=c.question_id.endsWith("_abs");
    const targets=c.answer_session_ids.map(id=>String(c.haystack_session_ids.indexOf(id)));
    const all=rows=>!unsupported&&targets.every(id=>rows.some(row=>row.sessionId===id));
    const turn=rows=>!unsupported&&rows.some(row=>annotated.has(row.sessionId+":"+row.turnId));
    // Stronger test for questions with an annotated user utterance in
    // every required session. A right session with the wrong turn fails.
    const fullyLabeled=!unsupported&&targets.length>0&&targets.every(sid=>
      [...annotated].some(id=>id.startsWith(sid+":")));
    const allTurns=rows=>fullyLabeled&&targets.every(sid=>rows.some(row=>
      row.sessionId===sid&&annotated.has(row.sessionId+":"+row.turnId)));
    if(unsupported)report.unsupported++;
    else {
      report.supported++;
      if(annotated.size)report.labeled++;
      if(fullyLabeled)report.fullyLabeled++;
      if(allTurns(leads.evidence))report.sourceAllTurns++;
      if(all(leads.evidence))report.sourceAll++;
      if(turn(leads.evidence))report.sourceTurn++;
    }
    for(const [key,p] of Object.entries(plans)){
      const stat=report.plans[key]??={all:0,turn:0,allTurns:0,supportedEmpty:0,unsupportedEmpty:0,skippedTop:0,allWhenSkipped:0};
      const n=tokenCost.get(p.text);
      assert(Number.isSafeInteger(n));
      (counts[key]??=[]).push(n);
      if(!p.evidence.length){
        if(unsupported)stat.unsupportedEmpty++;else stat.supportedEmpty++;
        assert.equal(n,0);
        continue;
      }
      if(p.tokens!==undefined)assert.equal(p.tokens,n);
      const resolved=reader.cite(p,p.evidence.map(row=>row.ref));
      assert.equal(resolved.reason,"resolved");
      const rows=resolved.evidence;
      if(unsupported)continue;
      if(all(rows))stat.all++;
      if(turn(rows))stat.turn++;
      if(allTurns(rows))stat.allTurns++;
      if(rows[0].sessionId!==leads.evidence[0].sessionId||rows[0].turnId!==leads.evidence[0].turnId){
        stat.skippedTop++;
        if(all(rows))stat.allWhenSkipped++;
      }
    }
  }
}finally{
  encoder.stdin.end();
  const [code]=await exited;
  assert.equal(code,0);
}
for(const [key,values] of Object.entries(counts)){
  values.sort((a,b)=>a-b);
  const tokens={mean:mean(values),median:quantile(values,0.5),p95:quantile(values,0.95),max:values.at(-1)};
  report.plans[key].tokens=tokens;
}
console.log(JSON.stringify(report,null,2));
