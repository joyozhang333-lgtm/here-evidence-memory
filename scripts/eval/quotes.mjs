/** Literal lookup on public text. A deduplicated load fixture only: no
 * answer labels, original authors, timestamps, generated answers or logs
 * of queries or source text. See docs/quotes.md for the interpretation. */
import {createAgentMemory} from "here-evidence-memory/agent";
import {openSQLiteStore} from "here-evidence-memory/sqlite";
import {DatabaseSync} from "node:sqlite";
import {questions,identify} from "./corpus.mjs";
import {mkdtempSync,statSync,rmSync} from "node:fs";
import {tmpdir,cpus} from "node:os";
import {join} from "node:path";
import {randomBytes} from "node:crypto";
import assert from "node:assert/strict";
const [, , file,requested="1000,5000,50000"]=process.argv;
const sizes=requested.split(",").map(Number);
if(!sizes.every(n=>Number.isSafeInteger(n)&&n>=1000&&n<=100000))throw Error("Choose 1000 to 100000 records");
const language=await identify(file);
const owner={tenantId:"public-load-test",userId:"collection"};
const products=["a","b","c"],clock=()=>Date.UTC(2026,11,1);
function row(i,text){return {role:"user",sessionId:"s"+Math.floor(i/20),turnId:"m"+i,at:10000+i,text};}
async function collect(count){
  const gate=createAgentMemory({clock}).forProduct({...owner,product:"admission"});
  gate.grant();
  const rows=[],seen=new Set(),batch=[];
  function flush(){
    for(const {text} of gate.inspectImport(gate.previewImport(batch))){
      if(seen.has(text))continue;
      seen.add(text);
      rows.push(row(rows.length,text));
    }
    batch.length=0;
  }
  for await(const item of questions(file,language)){
    for(const session of item.haystack_sessions)for(const turn of session){
      if(turn.role!=="user"||seen.has(turn.content))continue;
      batch.push(row(batch.length,turn.content));
      if(batch.length===512)flush();
    }
    if(rows.length>=count)return rows.slice(0,count);
  }
  if(batch.length)flush();
  if(rows.length<count)throw Error("Insufficient distinct admitted text");
  return rows.slice(0,count);
}
const compact=text=>text.normalize("NFKC").toLowerCase().replace(/’/gu,"'");
function clues(text){
  const words=language==="zh"?[...text.matchAll(/(?=(\p{Script=Han}{2}))/gu)].map(m=>m[1]):
    [...text.matchAll(/(?<![a-z0-9])[a-z]{4,}(?![a-z0-9])/gu)].map(m=>m[0]).filter(v=>v.length<=64);
  const keys=[...new Set(words)];
  if(keys.length<2)return;
  const pair=[keys[Math.floor(keys.length/4)],keys[Math.floor(keys.length*3/4)]];
  // A person may remember another fragment. Use the first different
  // word, never a choice based on corpus frequency, rank or answer labels.
  const extra=keys.find(k=>!pair.includes(k));
  return extra?[...pair,extra]:pair;
}
function requests(rows,clueCount){
  const normalized=rows.map(r=>compact(r.text));
  const eligible=normalized.map((s,i)=>({i,parts:clues(s)})).filter(r=>r.parts);
  const tests=Array.from({length:128},(_,j)=>eligible[Math.floor((j+.5)*eligible.length/128)]);
  for(const query of tests){
    query.parts=query.parts.slice(0,clueCount);
    const [one,two,third]=query.parts;
    const exact=language==="en"?query.parts.map(key=>new RegExp("(?<![a-z0-9])"+key+"(?![a-z0-9])","u")):[];
    let n=0;
    query.expected=[];
    for(let i=rows.length-1;i>=0;i--){
      const s=normalized[i];
      if(s.includes(one)&&s.includes(two)&&(!third||s.includes(third))&&exact.every(r=>r.test(s))){
        if(n<5)query.expected.push("m"+i);
        n++;
      }
    }
    query.matches=n;
    assert(n>0);
  }
  return {eligible:eligible.length,tests};
}
const round=n=>Math.round(n*1000)/1000;
function pct(values,p){
  const sorted=[...values].sort((a,b)=>a-b);
  return sorted.length?round(sorted[Math.ceil(sorted.length*p)-1]):null;
}
function size(file){
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    const bytes=table=>db.prepare("SELECT COALESCE(sum(length(sealed)),0) AS n FROM "+table).get().n;
    return {fileBytes:statSync(file).size,indexBytes:bytes("hem_lexical"),bodyBytes:bytes("hem_records")};
  }finally{db.close();}
}
const dir=mkdtempSync(join(tmpdir(),"meetanew-public-lookup-"));
async function trial(rows){
  const n=rows.length,filename=join(dir,"data-"+n),key=randomBytes(32);
  const {eligible,tests}=requests(rows,2);
  const extra=requests(rows,3).tests;
  assert.deepEqual(tests.map(x=>x.i),extra.map(x=>x.i));
  const login=()=>{
    const store=openSQLiteStore({filename,key,layout:"compact"});
    const memory=createAgentMemory({clock,store});
    return {apps:products.map(product=>memory.forProduct({...owner,product})),close:()=>store.close()};
  };
  const author=login();
  const start=performance.now();
  try{
    for(const app of author.apps)app.grant();
    for(let offset=0;offset<n;offset+=1000){
      const batches=products.map(()=>[]);
      rows.slice(offset,offset+1000).forEach((r,j)=>batches[Math.floor((offset+j)/20)%products.length].push(r));
      for(const [j,items] of batches.entries()){
        const handle=author.apps[j];
        assert.equal(handle.commitImport(handle.previewImport(items)).inserted,items.length);
      }
    }
  }finally{author.close();}
  const importMs=round(performance.now()-start),before=size(filename);
  function build(maxBytes){
    const author=login(),begin=performance.now();
    let built=0;
    try{for(const app of author.apps)built+=app.indexHistory({maxBytes});}
    finally{author.close();}
    return {built,ms:round(performance.now()-begin),...size(filename)};
  }
  const q=language==="zh"?"找原话。":"Find original words.";
  function lookup(readLimit,total,set=tests){
    const reader=login(),durations=[],reads=[],success=[];
    const states={};
    let found=0,top=0,unique=0,checked=0;
    try{
      for(const {parts,i,expected,matches} of set.slice(0,total)){
        const begin=performance.now();
        const got=reader.apps[2].findQuotes(q,{containing:parts,maxReads:readLimit,limit:5,maxChars:1000000});
        const ms=performance.now()-begin;
        durations.push(ms);
        states[got.state]=(states[got.state]??0)+1;
        if(got.state!=="ok"){
          assert(["refine","private"].includes(got.state));
          assert.equal(got.evidence.length,0);
          continue;
        }
        assert(got.readCount<=readLimit);
        reads.push(got.readCount);
        success.push(ms);
        assert(got.evidence.map(r=>r.turnId).join("|")===expected.join("|"),"Mismatch with literal scan");
        assert.equal(got.omittedForBudget+got.evidence.length,matches);
        checked++;
        if(matches===1)unique++;
        if(expected[0]==="m"+i)top++;
        if(expected.includes("m"+i))found++;
      }
    }finally{reader.close();}
    return {readLimit,total,states,checked,found,top,unique,
      firstMs:round(durations[0]),p50Ms:pct(durations,.5),p95Ms:pct(durations,.95),
      completedP50Ms:pct(success,.5),completedP95Ms:pct(success,.95),
      p50Reads:pct(reads,.5),p95Reads:pct(reads,.95)};
  }
  const scan=lookup(n,7);
  const normal=build();
  const bounded=lookup(64,128);
  const three=lookup(64,128,extra);
  const generous=lookup(256,128);
  const roomy=normal.built===n?null:build(Math.ceil(n/3+20)*384);
  const extended=roomy?lookup(64,128):null;
  const moreReads=roomy?lookup(256,128):generous;
  const summary={n,eligible,unambiguous:tests.filter(t=>t.matches===1).length,
    available:tests.filter(t=>t.expected.includes("m"+t.i)).length,importMs,before,scan,normal,bounded,
    withThird:extra.filter(t=>t.parts.length===3).length,availableThree:extra.filter(t=>t.expected.includes("m"+t.i)).length,
    three,generous,roomy,extended,moreReads};
  console.error("verified",language,n,"built",normal.built,"default",bounded.checked,bounded.found,bounded.completedP50Ms,
    "third",three.checked,three.found,three.completedP50Ms,"256",generous.checked,generous.found,generous.completedP50Ms);
  return summary;
}
try{
  const rows=await collect(Math.max(...sizes)),runs=[];
  for(const n of sizes)runs.push(await trial(rows.slice(0,n)));
  console.log(JSON.stringify({language,node:process.version,sqlite:process.versions.sqlite,cpu:cpus()[0]?.model,
    generator:"two or three remembered literal clues in one distinct user turn; not a QA test",runs},null,2));
}finally{rmSync(dir,{recursive:true,force:true});}
