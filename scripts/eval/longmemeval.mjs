/** Public LongMemEval-S source retrieval diagnostic. No answer generator, no network.
 * Use only the pinned cleaned fixture. See docs/longmemeval.md for denominators.
 */
import {createHash} from "node:crypto";
import {createReadStream,readFileSync} from "node:fs";
import {join} from "node:path";
import {crossLanguageSearch} from "../../examples/local-search/index.mjs";
import {createAgentMemory} from "../../dist/agent.js";

const [dataset,split="dev",scoresDir,weightsFile]=process.argv.slice(2);
if(!dataset||!["dev","holdout"].includes(split))throw Error("Expected DATASET_JSON dev|holdout [SCORES_DIR|-] [WEIGHTS]");
const pinned={
  en:"d6f21ea9d60a0d56f34a05b609c79c88a451d2ae03597821ea3d5a9678c3a442",
  zh:"94bfa0a214aa86ca901e364b8e67c327e833914a197a1012a2e1cee186b14af3"
};
async function identify(file) {
  const hash=createHash("sha256");
  for await(const buf of createReadStream(file))hash.update(buf);
  const digest=hash.digest("hex");
  for(const [language,sha] of Object.entries(pinned))if(sha===digest)return language;
  throw Error("Unexpected dataset revision");
}
const corpus=await identify(dataset);
const otherFile=process.env.PAIRED_QUESTIONS;
const language=otherFile?await identify(otherFile):corpus;
if(otherFile&&corpus===language)throw Error("Expected the other language for cross-language search");
const paired=new Map();
if(otherFile)for await(const c of questions(otherFile,language))paired.set(c.question_id,c.question);
const scores=scoresDir&&scoresDir!=="-"?JSON.parse(readFileSync(join(scoresDir,split+".json"),"utf8")):null;
const fitted=weightsFile?JSON.parse(readFileSync(weightsFile,"utf8")):null;
const train=process.env.FIT_SEARCH==="1";
if(train&&(split!=="dev"||corpus!=="en"||otherFile))throw Error("The evaluation split is never used to fit weights");
let learn;
if(train){
  const {build}=await import("esbuild");
  const bundle=await build({entryPoints:["src/retrieval.ts"],write:false,bundle:true,format:"esm"});
  learn=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
}
const reviewer=process.env.LOCAL_QA_DIR?(await import("../../examples/local-reader/index.mjs")).openLocalReviewer({
  directory:process.env.LOCAL_QA_DIR,python:process.env.LOCAL_PYTHON||"python3",
  threshold:Number(process.env.LOCAL_QA_THRESHOLD??0)
}):null;
const pairs=[];
const ids=["passage","session","coverage","semantic"];
// Nonnegative pairwise logistic ranker. Only four aggregate search features survive.
// Each positive session contributes at most three hard negatives.
function fit(samples){
  const weights=[0.4,0.4,0.2,0];
  for(let step=0;step<500;step++){
    const grad=weights.map(x=>-0.012*x);
    for(const pair of samples){
      const diff=pair.reduce((s,x,i)=>s+x*weights[i],0);
      const loss=1/(1+Math.exp(diff));
      pair.forEach((x,i)=>{grad[i]+=x*loss/samples.length;});
    }
    weights.forEach((w,i)=>{weights[i]=Math.max(0,w+0.8*grad[i]);});
  }
  return Object.fromEntries(ids.map((k,i)=>[k,+weights[i].toFixed(5)]));
}
function dev(id){return createHash("sha256").update("hem/"+id).digest().readUInt32BE()%5===0;}
// Iterate one question at a time on small machines. English uses indentation and Chinese is compact.
async function* questions(file,lang){
  let row="";
  const delimiter=lang==="en"?"\n    },\n    {":'}, {"question_id": ';
  for await(const chunk of createReadStream(file,{encoding:"utf8"})){
    row+=chunk;
    let at;
    while((at=row.indexOf(delimiter))!==-1){
      yield JSON.parse(row.slice(0,at).replace(/^\[\s*/,"")+"}");
      row=(lang==="en"?"{":'{"question_id": ')+row.slice(at+delimiter.length);
    }
  }
  yield JSON.parse(row.replace(/\]\s*$/,""));
}
function when(s){
  const ms=Date.parse(s.replace(/\s+\(.+?\)\s+/,"T").replaceAll("/","-")+":00Z");
  if(!Number.isFinite(ms))throw Error("Invalid timestamp");
  return ms;
}
const result={split,corpus,language,pairedAll5:{},questions:0,answerable:0,abstention:0,unavailable:0,byType:{},systems:{}};
process.on("exit",()=>reviewer?.close());
let n=-1;
const LIMIT=5;
for await(const c of questions(dataset,corpus)){
  n++;
  if(dev(c.question_id)!==(split==="dev"))continue;
  if(otherFile&&!paired.has(c.question_id))continue;
  result.questions++;
  // Session identifiers are opaque ordinals. No answer labels or assistant turns reach the index.
  const dates=c.haystack_dates.map(when);
  const clock=Math.max(...dates,when(c.question_date));
  const store=createAgentMemory({clock:()=>clock});
  const reader=store.forProduct({tenantId:"public",userId:"case",product:"reader"});
  const writer=store.forProduct({tenantId:"public",userId:"case",product:"writer"});
  reader.grant();writer.grant();
  const admitted=[];
  const goldTurns=new Set();
  for(const [s,session] of c.haystack_sessions.entries()){
    for(const [t,turn] of session.entries()){
      if(turn.role!=="user")continue;
      const row={sessionId:String(s),turnId:String(t),text:turn.content,at:dates[s]};
      if(writer.remember(row)==="ok")admitted.push({...row,product:"writer"});
      if(turn.has_answer)goldTurns.add(s+":"+t);
    }
  }
  const question=otherFile?paired.get(c.question_id):c.question;
  const abs=c.question_id.endsWith("_abs");
  if(abs)result.abstention++;else result.answerable++;
  const target=new Set(c.answer_session_ids.map(id=>String(c.haystack_session_ids.indexOf(id))));
  if(!abs&&(!target.size||target.has("-1")))throw Error("Missing target session");
  if(!abs&&!admitted.some(x=>target.has(x.sessionId)))result.unavailable++;
  const opts={limit:LIMIT,maxChars:1000000};
  const score=scores?(row)=>{
    const x=scores[n][row.sessionId+":"+row.turnId];
    if(!Number.isFinite(x))throw Error("Incomplete score cache");
    return x;
  }:undefined;
  const semantic=score?{semanticScore:score,semanticThreshold:0.82}:{};
  if(train&&!abs){
    const seen=new Set();
    const hits=learn.rankSources(admitted,question,semantic).filter(h=>{
      if(seen.has(h.record.sessionId))return false;
      seen.add(h.record.sessionId);return true;
    });
    const negatives=hits.filter(h=>!target.has(h.record.sessionId)).slice(0,3);
    for(const hit of hits.filter(h=>target.has(h.record.sessionId))){
      for(const other of negatives)pairs.push(ids.map(k=>{
        const scale=k==="semantic"?10:1;
        return scale*(hit.features[k]-other.features[k]);
      }));
    }
  }
  const prior=reader.recall(question,{...opts,history:true,limit:Math.max(1,admitted.length)});
  const visited=new Set();
  const control=prior.evidence.filter(r=>{
    if(visited.has(r.sessionId))return false;
    visited.add(r.sessionId);return true;
  }).slice(0,LIMIT);
  const systems={
    previous:control,
    local:reader.findSessions(question,opts).evidence,
    ...(score?{hybrid:reader.findSessions(question,{...opts,...semantic}).evidence}:{}),
    ...(fitted?{fitted:reader.findSessions(question,{...opts,...semantic,weights:fitted}).evidence}:{})
  };
  if(otherFile&&score){
    systems.crossLanguage=reader.findSessions(question,{...opts,semanticScore:score,...crossLanguageSearch}).evidence;
  }
  if(process.env.EXPLORE_LANG_ONLY_DEV==="1"){
    if(!fitted||!otherFile||split!=="dev"||!score)throw Error("Scoring variants only on paired development data");
    for(const threshold of [0.8,0.775,0.75,0.7])for(const factor of [0,0.125,0.25,0.5,1]){
      const weights=Object.fromEntries(Object.entries(fitted).map(([k,v])=>[k,k==="semantic"?v:v*factor]));
      systems[threshold+"/"+factor]=reader.findSessions(question,{...opts,weights,semanticScore:score,semanticThreshold:threshold}).evidence;
    }
  }
  if(reviewer){
    const candidates=reader.findSessions(question,{...opts,...semantic,...(fitted?{weights:fitted}:{})});
    const reviewed=await reader.review(candidates,reviewer.review);
    if(!["selected","insufficient"].includes(reviewed.reason))throw Error("Local review failed at row "+n);
    systems.reviewed=reviewed.evidence;
  }
  const controlFound=[...target].every(id=>control.some(row=>row.sessionId===id));
  for(const [name,rows] of Object.entries(systems)){
    if(!abs&&name!=="previous"){
      const pair=result.pairedAll5[name]??={gain:0,loss:0,bothHit:0,bothMiss:0};
      const found=[...target].every(id=>rows.some(row=>row.sessionId===id));
      pair[found?(controlFound?"bothHit":"gain"):(controlFound?"loss":"bothMiss")]++;
    }
    function collect(groups) {
      const stats=groups[name]??={queries:0,top1:0,any5:0,all5:0,turn5:0,withUserLabels:0,answerableEmpty:0,abstentionEmpty:0};
      if(abs){if(!rows.length)stats.abstentionEmpty++;return;}
      stats.queries++;
      if(!rows.length)stats.answerableEmpty++;
      const ids=rows.map(r=>r.sessionId);
      if(target.has(ids[0]))stats.top1++;
      if(ids.some(id=>target.has(id)))stats.any5++;
      if([...target].every(id=>ids.includes(id)))stats.all5++;
      if(goldTurns.size){
        stats.withUserLabels++;
        if(rows.some(r=>goldTurns.has(r.sessionId+":"+r.turnId)))stats.turn5++;
      }
    }
    collect(result.systems);
    collect(result.byType[c.question_type]??={});
  }
}
reviewer?.close();
const expectedSize=corpus==="zh"||otherFile?{dev:106,holdout:364}:{dev:112,holdout:388};
if(n!==(corpus==="zh"?469:499) || result.questions!==expectedSize[split])throw Error("Unexpected question count");
if(train){
  const weights=fit(pairs);weights.semantic*=10;
  console.error(JSON.stringify({devQuestions:result.questions,pairs:pairs.length}));
  console.log(JSON.stringify(weights));
} else console.log(JSON.stringify(result,null,2));
