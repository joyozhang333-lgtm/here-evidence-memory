/** A source lookup, not a comprehension score. Two literal clues, one
 * occurrence together, one following user turn. No topic IDs or model. */
import {mkdtempSync,rmSync,statSync} from "node:fs";
import {tmpdir,cpus} from "node:os";
import {join} from "node:path";
import {randomBytes} from "node:crypto";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {openSQLiteStore} from "here-evidence-memory/sqlite";
import {createAgentMemory} from "here-evidence-memory/agent";

const dir=mkdtempSync(join(tmpdir(),"meetanew-quotes-"));
const repeat=process.argv.includes("--repeat")?3:1;
const sizes=process.argv.includes("--extended")?[1000,5000,100000]:[1000,5000];
const start=Date.UTC(2020,3,10,7,10), clock=()=>Date.UTC(2026,11,1);
const names=["journal","companion","planner"];
const owner={tenantId:"fixture",userId:"one",space:"personal"};
const round=n=>Math.round(n*1000)/1000;
const dataset={
  zh:{
    q:"我报名的木工课，后来我去了吗？",clues:["木工课","报名"],
    lines:["我报名了木工课。","其实我最后没去。","木工课搬去了另一间教室。","绘画班报名的人很多。",
      "木工课换了张海报。","读书会可以报名了。"]
  },
  en:{
    q:"I signed up for woodwork. Did I go?",clues:["woodwork","signed up"],
    lines:["I signed up for woodwork.","I didn’t go in the end.","Woodwork moved to a new room.",
      "Many people signed up for drawing.","The woodwork poster changed.","I signed up for the book club."]
  }
};
function fileSize(file){
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    const bytes=table=>db.prepare("SELECT COALESCE(sum(length(sealed)),0) AS total FROM "+table).get().total;
    return {fileBytes:statSync(file).size,indexBytes:bytes("hem_lexical"),bodyBytes:bytes("hem_records")};
  }finally{db.close();}
}
function stats(first,samples){
  samples.sort((a,b)=>a-b);
  const pct=p=>round(samples[Math.ceil(samples.length*p)-1]);
  return {firstMs:round(first),n:samples.length,p50Ms:pct(.5),p95Ms:pct(.95)};
}
async function trial(n,language,run){
  const fixture=dataset[language];
  const filename=join(dir,[n,language,run].join("-")+".sqlite"),key=randomBytes(32);
  const login=()=>{
    const store=openSQLiteStore({filename,key,layout:"compact"});
    const memory=createAgentMemory({store,clock});
    return {apps:names.map(product=>memory.forProduct({...owner,product})),close:()=>store.close()};
  };
  const author=login(),begun=performance.now();
  // In this synthetic ledger every 20 original user turns form a session.
  // A server must assign positions before dropping private or unselected turns.
  const row=i=>({sessionId:"day-"+Math.floor(i/20),turnId:"msg-"+i,at:start+i*60000,
    role:"user",text:fixture.lines[i<2?i:2+(i%4)]});
  try{
    for(const app of author.apps)app.grant();
    for(let start=0;start<n;start+=1000){
      const batches=names.map(()=>[]);
      for(let i=start;i<Math.min(start+1000,n);i++)batches[Math.floor(i/20)%3].push(row(i));
      for(const [j,items] of batches.entries()){
        const handle=author.apps[j],page=handle.previewImport(items);
        assert.equal(handle.commitImport(page).inserted,items.length);
      }
    }
  }finally{author.close();}
  const importMs=round(performance.now()-begun),data=fileSize(filename);
  function build(followUps){
    const session=login(),begin=performance.now();
    try{assert.equal(session.apps.reduce((sum,a)=>sum+a.indexHistory({followUps}),0),n);}
    finally{session.close();}
    return {...fileSize(filename),ms:round(performance.now()-begin)};
  }
  function isAdjacent({product,sessionId,before,after}){
    function sourceIndex(ref){
      const i=Number(ref.turnId.slice(4));
      if(!Number.isInteger(i)||i<0||i>=n)return -1;
      const expected=row(i);
      return names[Math.floor(i/20)%3]===product&&expected.sessionId===sessionId&&
        expected.turnId===ref.turnId&&expected.at===ref.at?i:-1;
    }
    const a=sourceIndex(before);
    return a>=0&&sourceIndex(after)===a+1;
  }
  async function lookup(indexed){
    const session=login(),reader=session.apps[2];
    const samples=[],reps=indexed?101:5;
    let first,reads,bytes,text;
    try{
      for(let i=0;i<=reps;i++){
        const begin=performance.now();
        const leads=reader.findQuotes(fixture.q,{containing:fixture.clues,maxReads:indexed?64:n});
        // Accept both to measure the evidence ceiling. No answer or actor
        // is inferred. No hidden labels, alternate message IDs or dates.
        const review=await reader.reviewAdjacent(leads,0,()=>[0,1],{isAdjacent,maxReads:indexed?2:n});
        const packet=reader.packet(review,{format:"history",language,maxBytes:256});
        const checked=reader.cite(packet,[1,2]);
        const elapsed=performance.now()-begin;
        assert.equal(leads.evidence.length,1);
        assert.equal(review.reason,"selected");
        assert.equal(checked.reason,"resolved");
        assert.deepEqual(checked.evidence.map(v=>[v.turnId,v.text]),[0,1].map(i=>[row(i).turnId,row(i).text]));
        if(i===0){
          first=elapsed;reads=[leads.readCount,review.readCount];bytes=packet.bytes;text=packet.text;
          if(indexed){assert(reads[0]<=64);assert.equal(reads[1],2);}
        }else{assert.equal(packet.text,text);samples.push(elapsed);}
      }
      const single=fixture.clues.map(word=>reader.findQuotes(fixture.q,{containing:[word]}).state);
      assert.deepEqual(single,["refine","refine"]);
      if(indexed){
        const leads=reader.findQuotes(fixture.q,{containing:fixture.clues});
        const gap=await reader.reviewAdjacent(leads,0,()=>assert.fail("reviewed a gap"),{isAdjacent:()=>false,maxReads:2});
        assert.equal(gap.reason,"insufficient");assert.equal(gap.evidence.length,0);
        const absent=reader.findQuotes(fixture.q,{containing:[...fixture.clues,language==="zh"?"长笛":"flute"]});
        assert.equal(absent.state,"ok");assert.equal(absent.evidence.length,0);
      }
      return {...stats(first,samples),reads,bytes,text,single};
    }finally{session.close();}
  }
  const scan=await lookup(false);
  const base=build(false),plus=build(true);
  const indexed=await lookup(true);
  assert.equal(base.bodyBytes,plus.bodyBytes);assert.equal(indexed.text,scan.text);
  console.error("Verified",language,n,run,scan.p50Ms,indexed.p50Ms,indexed.p95Ms,indexed.firstMs,indexed.reads.join("+"),indexed.bytes);
  return {run,n,language,importMs,data,base,plus,scan,indexed};
}
try{
  const runs=[];
  for(let run=1;run<=repeat;run++)for(const n of sizes)for(const language of ["zh","en"])runs.push(await trial(n,language,run));
  console.log(JSON.stringify({description:"Whole authorized source pair, not generated answers. First after reopening, OS cache uncontrolled.",
    node:process.version,sqlite:process.versions.sqlite,cpu:cpus()[0]?.model,platform:process.platform,
    modelCalls:0,products:names.length,topicKeys:0,turnsPerSession:20,readBudget:[64,2],runs},null,2));
}finally{rmSync(dir,{recursive:true,force:true});}
