// Internal experiments with synthetic cases and optional pinned public distractors.
// Run with a local model only. Diagnostics contain counts and hashes, never passages.
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";
import {names,person,clock,ref} from "../which-story/fixture.mjs";
import {openEncoder} from "../compact-search/encoder.mjs";
import {fixture,digest} from "../replies/fixture.mjs";
import {fixedDirection} from "./coefficients.mjs";
import {openRecheck} from "./recheck.mjs";
import {calibrate,personalEncoder} from "./direction.mjs";

const [directory,output,source,cache]=process.argv.slice(2);
if(!directory||!output||!!source!==!!cache)
  throw Error("Expected a model directory, new output path and optionally both public inputs and cache");
const read=name=>readFileSync(new URL(name,import.meta.url));
const input=name=>JSON.parse(read(name));
const paths=["coefficients.mjs","precompute.mjs","RECHECK.md","recheck.mjs","PROTOCOL.md","direction.mjs","cases.json","compare.mjs","../continuity/stories.json",
  "../which-story/cases.json","../replies/cases.json","../next-original/vignettes.json",
  "../replies/fixture.mjs","../../src/finder.ts","../../src/packing.ts","../../src/agent.ts"];
const files=Object.fromEntries(paths.map(path=>[path,digest(read(path))]));
assert.equal(files["direction.mjs"],"808717656ee074f34604f5a022b76dd3eb4ccabc5c06ad10351d4a8ea7d66433");
assert.equal(files["PROTOCOL.md"],"3c034b8a5d5e8a70569653b43d451cedacce3e53be364661b6f52e599e8f4126");
const sets=[
  {name:"additional",offset:48000,stories:input("../continuity/stories.json")},
  {name:"similar",offset:60100,stories:input("cases.json")}
];
const previous=input("../continuity/observed.json").results;
const passage=new Map(),question=new Map();
if(source){
  const {DatabaseSync}=await import("node:sqlite");
  const raw=readFileSync(join(source,"input.jsonl"));
  assert.equal(digest(raw),"e86325a33c6abc372fd033a4775d65090ac578e5a0835ab3df0f80547bd858bc");
  const byId=new Map();
  for(const line of raw.toString().trim().split("\n"))
    for(const [,text] of JSON.parse(line).rows)byId.set(digest("passage: "+text),text);
  assert.equal(byId.size,70373);
  const keys=[...byId.keys()].sort();
  const db=new DatabaseSync(join(cache,"public-bge.sqlite"),{readOnly:true});
  try{
    const row=db.prepare("SELECT embedding FROM v WHERE key=?");
    for(const set of sets){
      set.mixed=keys.slice(set.offset,set.offset+4928).map(id=>{
        const text=byId.get(id);
        const bytes=row.get(Buffer.from(id,"hex")).embedding;
        assert.equal(bytes.byteLength,2048);
        const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
        passage.set(text,Float32Array.from({length:512},(_,i)=>view.getFloat32(4*i,true)));
        return text;
      });
    }
  }finally{db.close()}
}
const worker=openEncoder({directory,model:"bge-zh",python:process.env.PYTHON??"python3"});
// Hold the exact same encoder outputs fixed for each comparison. No user data.
const local={encoderId:worker.encoderId,async encode(batch){
  assert.equal(batch.texts.length,1);
  const table=batch.kind==="passage"?passage:question;
  const text=batch.texts[0];
  if(!table.has(text))table.set(text,(await worker.encode(batch))[0]);
  return [table.get(text)];
}};
const n=bits=>bits.filter(Boolean).length;
function summarize(lists,labels,base=lists){
  const stats=lists.map((entry,i)=>{
    const [a,b,c]=labels[i>>1];
    const includes=x=>entry.includes(x);
    return {pair:includes(a)&&includes(b),was:base[i].includes(a)&&base[i].includes(b),
      firstOnly:includes(a)&&!includes(b),laterOnly:includes(b)&&!includes(a),
      conflict:includes(c),conflictFirst:entry[0]===c};
  });
  const count=test=>n(stats.map(test));
  return {questions:stats.length,complete:count(r=>r.pair),
    cue:count((r,i)=>i%2===0&&r.pair),paraphrase:count((r,i)=>i%2&&r.pair),
    bothWordings:count((r,i)=>i%2===0&&r.pair&&stats[i+1].pair),
    gained:count(r=>r.pair&&!r.was),lost:count(r=>r.was&&!r.pair),
    firstOnly:count(r=>r.firstOnly),laterOnly:count(r=>r.laterOnly),
    conflict:count(r=>r.conflict),conflictFirst:count(r=>r.conflictFirst),
    clean:count(r=>r.pair&&!r.conflict)};
}
async function replay({name,stories,offset,mixed},background,adjusted){
  const extended=name==="similar";
  assert.equal(stories.length,24);
  assert(stories.every(x=>x.length===(extended?9:7)));
  const {x,positions}=fixture(background==="mixed"?mixed:undefined);
  for(const [i,ids] of positions.entries())for(const [j,id] of ids.entries())x[id].text=stories[i][j];
  assert.equal(new Set(x.map(v=>v.text)).size,5000);
  const memory=createAgentMemory({clock,store:createMemoryStore()});
  const apps=names.map(product=>memory.forProduct({...person,product}));
  for(const a of apps)a.grant();
  const ids=new Map();
  for(const [i,{product,factKey:ignored,...record}] of x.entries()){
    const state=apps[names.indexOf(product)].remember(record);
    if(state==="ok")ids.set(ref(x[i]),i);
    else assert.equal(state,"skipped");
  }
  const app=apps[1];
  const finders=[local.encode,adjusted].map(encode=>app.localFinder({
    products:names,encode,dimensions:512,bits:2,similarity:"streaming",batchSize:1,isActive:()=>true
  }));
  const review=extended?openRecheck({reader:app,products:names,encoder:local,isActive:()=>true}):null;
  const report={name,background,...(background==="mixed"?{offset}:{}),provided:x.length,admitted:ids.size,
    omittedSources:positions.flat().filter(i=>!ids.has(ref(x[i]))).length};
  const lists={};
  if(extended&&background==="repeated")report.illustrations=[];
  try{
    for(const finder of finders){
      const built=await finder.prepare({maxReads:x.length});
      assert.equal(built.indexed,ids.size);
      if(report.indexBytes)assert.equal(built.arrayBytes,report.indexBytes);
      report.indexBytes=built.arrayBytes;
    }
    if(review)assert.equal((await review.prepare({maxReads:5000})).arrayBytes,report.indexBytes);
    function record(arm,ranks,reference,blocked,reads){
      const pairs=lists[arm]=ranks.slice(0,48);
      const control=lists[reference];
      const result=report[arm]={reference,...summarize(pairs,positions,control),blocked,maxReads:Math.max(...reads),
        rankingDigest:digest(JSON.stringify(ranks))};
      if(extended){
        result.samePerson=summarize(pairs.slice(0,24),positions.slice(0,12),control.slice(0,24));
        result.otherPerson=summarize(pairs.slice(24),positions.slice(12),control.slice(24));
      }
      console.log(name,background,arm,[result.complete,result.gained,result.lost,result.conflictFirst,result.clean].join("/"));
      return result;
    }
    async function run(arm,useDirection,clue=0,reference="plain"){
      const finder=finders[+useDirection];
      const questions=stories.flatMap(item=>item.slice(3,5).map(q=>clue?item[clue]+"\n"+q:q));
      if(!clue)questions.push(...stories.map(v=>v[5]),...stories.map(v=>v[6]));
      const ranks=[],blocked=[],reads=[];
      for(const [i,q] of questions.entries()){
        const hit=await finder.find(q,{maxReads:12,limit:5,diversify:true,preferSpeaker:i<72});
        assert(["ok","private","refine"].includes(hit.state));
        if(hit.state==="ok")assert(app.isCurrent(hit)&&hit.readCount===12&&hit.evidence.length<=5);
        else{
          assert(!hit.readCount&&!hit.evidence.length);
          blocked.push({i,state:hit.state});
        }
        reads.push(hit.readCount);
        const indexes=hit.evidence.map(e=>ids.get(ref(e)));
        assert(indexes.every(Number.isInteger));
        ranks.push(indexes);
      }
      const result=record(arm,ranks,reference,blocked,reads);
      if(!clue){
        result.unsupportedWithLeads=n(ranks.slice(48,72).map(p=>p.length));
        result.alternativeFound=n(ranks.slice(72).map((p,i)=>p.includes(positions[i][2])));
        result.alternativeFirst=n(ranks.slice(72).map((p,i)=>p[0]===positions[i][2]));
      }
      if(!extended&&arm==="plain"){
        const prior=previous.find(r=>r.description===name&&r.background===background);
        assert.equal(result.rankingDigest,prior.combined.rankingDigest);
      }
    }
    async function compareDetail(arm,column){
      const ranks=[],heads=[],blocked=[],reads=[],firstReads=[],firstBlocked=[];
      for(const [i,q] of stories.flatMap(s=>s.slice(3,5)).entries()){
        const first=await review.ask(q);
        firstReads.push(first.reads);
        assert.notEqual(first.state,"stale");
        const prompt=first.read();
        if(!prompt){
          firstBlocked.push({i,state:first.state});
          blocked.push({i,state:first.state});
          reads.push(first.reads);
          heads.push([]);ranks.push([]);continue;
        }
        const asPositions=items=>items.map(item=>ids.get(ref(item)));
        const before=asPositions(prompt);
        heads.push(before);
        const checked=await review.compare(first,stories[i>>1][column]);
        assert.notEqual(checked.state,"stale");
        assert.equal(first.read(),null);
        const rows=checked.read();
        if(!rows)blocked.push({i,state:checked.state});
        else{
          assert.deepEqual(asPositions(rows.slice(0,2)),before.slice(0,2));
          assert(rows.length<=5&&asPositions(rows).every(Number.isInteger));
          assert.equal(rows.length,new Set(rows.map(r=>JSON.stringify([r.product,r.sessionId]))).size);
        }
        // Chosen fictional examples only. Never export the mixed-background fixtures.
        if(report.illustrations&&[5,22].includes(i)){
          assert(rows);
          const view=(values,reads)=>({positions:asPositions(values),via:values.map(r=>r.via),reads});
          const original=view(prompt,first.reads);
          // Only the two curated illustrations simulate the owner selecting
          // quotes or declining. This does not enter the retrieval score.
          const action=await review.choose(checked,visible=>{
            assert.deepEqual(asPositions(visible),asPositions(rows));
            return column===7?[0,i===5?3:2]:null;
          });
          assert.equal(action.reads,checked.reads);
          assert.equal(checked.read(),null);
          if(column===7)assert.deepEqual(asPositions(action.read()),positions[i>>1].slice(0,2));
          else assert.equal(action.read(),null);
          if(column===7)report.illustrations.push({question:i,original,detail:view(rows,checked.reads)});
          else{
            const trace=report.illustrations.find(r=>r.question===i);
            assert.deepEqual(trace.original,original);
            trace.mistaken=view(rows,checked.reads);
          }
        }
        ranks.push(rows?asPositions(rows):[]);
        assert(checked.reads<=12);
        reads.push(checked.reads);
      }
      if(!lists.firstLook)record("firstLook",heads,"personal",firstBlocked,firstReads);
      else assert.deepEqual(heads,lists.firstLook);
      const result=record(arm,ranks,"firstLook",blocked,reads);
      result.totalReads=reads.reduce((a,b)=>a+b,0);
      result.firstChangedWhenReturned=n(ranks.map((r,i)=>r.length&&r[0]!==heads[i][0]));
    }
    await run("plain",false);
    await run("personal",true);
    if(extended){
      await run("plainWithDetail",false,7);
      await run("personalWithDetail",true,7,"personal");
      await run("personalWithWrongDetail",true,8,"personal");
      await compareDetail("compareWithDetail",7);
      await compareDetail("compareWithWrongDetail",8);
    }
    return report;
  }finally{for(const finder of finders)finder.close();review?.close()}
}
try{
  const delta=await calibrate(local);
  assert.deepEqual(delta,fixedDirection(),"Unexpected calibration output. Check pinned dependencies before publishing.");
  const adjusted=personalEncoder(local,delta);
  const results=[];
  for(const item of sets)for(const bg of source?["repeated","mixed"]:["repeated"])
    results.push(await replay(item,bg,adjusted));
  const report={sdk:input("../../package.json").version,node:process.version,encoder:worker.encoderId,
    adjustmentBytes:delta.byteLength,adjustmentDigest:digest(Buffer.from(delta.buffer)),files,results};
  writeFileSync(output,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
}finally{worker.close()}
