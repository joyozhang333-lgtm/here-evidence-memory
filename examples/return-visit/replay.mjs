// Reuse the published five-result rankings. Only fictional stories and
// optionally the pinned public distractors. No timing claims from this test.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash,randomBytes} from "node:crypto";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";
import {names,person,clock,ref} from "../which-story/fixture.mjs";
import {fixture,digest} from "../replies/fixture.mjs";
import {openEncoder} from "../compact-search/encoder.mjs";
import {fixedDirection} from "../personal-search/coefficients.mjs";
import {personalEncoder} from "../personal-search/direction.mjs";
import {openRecheck} from "../personal-search/recheck.mjs";
import {openShelf} from "./shelf.mjs";

const [directory,output,source,cache]=process.argv.slice(2);
assert(directory&&output&&!!source===!!cache,"Pass the encoder, a new output file and optionally both public data and cache");
const read=name=>readFileSync(new URL(name,import.meta.url));
const cases=JSON.parse(read("../personal-search/cases.json"));
const prior=JSON.parse(read("../personal-search/observed.json"));
for(const [name,hash] of Object.entries(prior.files))assert.equal(digest(read("../personal-search/"+name)),hash,name);
function distractors(){
  const raw=readFileSync(join(source,"input.jsonl"));
  assert.equal(digest(raw),"e86325a33c6abc372fd033a4775d65090ac578e5a0835ab3df0f80547bd858bc");
  const byId=new Map();
  for(const line of raw.toString().trim().split("\n"))
    for(const [,text] of JSON.parse(line).rows)byId.set(digest("passage: "+text),text);
  assert.equal(byId.size,70373);
  // Match the exact previously published inputs, including the precomputed
  // public passage vectors. A fresh encoding can change the ranking digest.
  const db=new DatabaseSync(join(cache,"public-bge.sqlite"),{readOnly:true});
  try{
    const lookup=db.prepare("SELECT embedding FROM v WHERE key=?");
    const sha=createHash("sha256");
    const rows=[...byId.keys()].sort().slice(60100,60100+4928).map(id=>{
      const text=byId.get(id),bytes=lookup.get(Buffer.from(id,"hex")).embedding;
      assert.equal(bytes.byteLength,2048);
      sha.update(bytes);
      const raw=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      passage.set(text,Float32Array.from({length:512},(_,i)=>raw.getFloat32(i*4,true)));
      return text;
    });
    return {rows,vectorDigest:sha.digest("hex")};
  }finally{db.close()}
}
const references={
  f251d721a299e3afa6468363af1429e3dbeca6687e50d70ff5f53905aaf23e58:
    prior.results.find(r=>r.name==="similar"&&r.background==="mixed"),
  f73688656bcd4fbe1d721fa0a551afcf35295ae123d79ef9e073548b049ef2c6:{
    admitted:5000,
    firstLook:{rankingDigest:"9e92390ef35a44ebb8d3f2d57c5390aa2b7df49d3c67f6e1d647161b1eb5b91b"},
    compareWithDetail:{rankingDigest:"2abd048d9c965345f3a3e966ca395b56ee0d1d57daa47b644d93a8950a05c6df"}
  }
};
const worker=openEncoder({directory,model:"bge-zh",python:process.env.PYTHON??"python3"});
const passage=new Map(),query=new Map();
const encoder={encoderId:worker.encoderId,async encode(batch){
  assert.equal(batch.texts.length,1);
  const table=batch.kind==="passage"?passage:query;
  const [text]=batch.texts;
  if(!table.has(text))table.set(text,(await worker.encode(batch))[0]);
  return [table.get(text)];
}};
function score(rows){
  const count=key=>rows.filter(r=>r[key]).length;
  return {asked:rows.length,complete:count("complete"),clean:count("clean"),competing:count("competing"),
    additionalCompetitor:count("added"),opened:count("opened"),fromDifferentStory:count("unrelated"),
    gained:count("gain"),maxOriginalReads:Math.max(...rows.map(r=>r.reads)),totalReads:rows.reduce((a,b)=>a+b.reads,0)};
}
async function replay(background){
  const data=background==="mixed"?distractors():{};
  const reference=background==="mixed"?references[data.vectorDigest]:
    prior.results.find(r=>r.name==="similar"&&r.background===background);
  assert(reference,"Unknown public vector build. Recheck compare.mjs on the exact same inputs.");
  const {x,positions}=fixture(data.rows);
  for(const [i,ids] of positions.entries())for(const [j,id] of ids.entries())x[id].text=cases[i][j];
  const memory=createAgentMemory({clock,store:createMemoryStore()});
  const apps=names.map(product=>memory.forProduct({...person,product}));
  for(const app of apps)app.grant();
  const ids=new Map(),at=new Map();
  for(const [i,{product,...r}] of x.entries()){
    const state=apps[names.indexOf(product)].remember(r);
    if(state==="ok"){
      ids.set(ref(x[i]),i);
      assert(!at.has(r.at));
      at.set(r.at,i);
    }
    else assert.equal(state,"skipped");
  }
  assert.equal(ids.size,reference.admitted);
  const reader=apps[1];
  const review=openRecheck({reader,products:names,encoder,isActive:()=>true});
  const control=reader.localFinder({products:names,dimensions:512,similarity:"streaming",bits:2,batchSize:1,
    encode:personalEncoder(encoder,fixedDirection()),isActive:()=>true});
  const original=[],compared=[],broad=[];
  const indexes=rows=>(rows??[]).map(r=>{
    const i=ids.get(ref(r));assert(Number.isInteger(i));return i;
  });
  try{
    assert.equal((await review.prepare({maxReads:5000})).indexed,ids.size);
    assert.equal((await control.prepare({maxReads:5000})).indexed,ids.size);
    const questions=cases.flatMap(r=>r.slice(3,5)).concat(cases.map(r=>r[5]));
    for(const [i,q] of questions.entries()){
      const first=await review.ask(q),base=first.read();
      assert(first.state!=="stale"&&first.reads<=5);
      original.push({ids:indexes(base),reads:first.reads});
      if(i<48){
        const comparison=base?await review.compare(first,cases[i>>1][7]):null;
        assert(comparison?.state!=="stale");
        compared.push(indexes(comparison?.read()));
      }
      const hit=await control.find(q,{maxReads:7,limit:7,maxChars:2400,diversify:true,preferSpeaker:true});
      assert(["ok","refine","private"].includes(hit.state));
      assert(hit.readCount<=7);
      if(hit.state==="ok")assert(reader.isCurrent(hit));
      broad.push({ids:indexes(hit.evidence),reads:hit.readCount});
    }
  }finally{review.close();control.close()}
  const initial=digest(JSON.stringify(original.slice(0,48).map(v=>v.ids)));
  const firstVisit=digest(JSON.stringify(compared));
  assert.equal(initial,reference.firstLook.rankingDigest);
  assert.equal(firstVisit,reference.compareWithDetail.rankingDigest);
  const results=[];
  for(const [first,order] of ["cue-first","paraphrase-first"].entries()){
    // Only the simulated first reviewer and the scorer know the labels.
    const eligible=positions.map(([a,b],i)=>[a,b].every(v=>compared[2*i+first].includes(v)));
    const route={order,saved:eligible.filter(Boolean).length};
    for(const arm of ["five","seven","confirmed","mistake","topConfirmed","topMistake"]){
      const save=arm!=="five"&&arm!=="seven";
      const top=arm.startsWith("top");
      const mistake=arm==="mistake"||arm==="topMistake";
      const shelf=openShelf({filename:":memory:",key:randomBytes(32)});
      const login=product=>shelf.forLogin({owner:person,memory,product,products:names,isActive:()=>true});
      const before=login(names[0]);
      const journal=[];
      try{
        if(save)for(const [i,[a,b,c]] of positions.entries()){
          if(!eligible[i])continue;
          const view=before.inspect([x[a],x[mistake?c:b]]);
          assert.equal((await before.keep(view,names,()=>true)).state,"saved");
        }
        before.close();
        const visit=login(names[2]);
        // The return path gets only retrieved addresses. Never pick by label.
        function display(index){
          const base=(arm==="seven"?broad:original)[index];
          const shown=new Set(base.ids);
          let reads=base.reads,opened=[];
          if(save)for(const n of base.ids.slice(0,top?1:5)){
            const view=visit.fromSource(x[n]);
            reads+=view.reads;
            if(view.state==="show"){
              // The shelf deliberately withholds stable identifiers. This
              // fixture has distinct timestamps. Only the scorer maps them.
              opened=view.read().map(r=>{
                const i=at.get(r.at);
                assert.equal(r.text,x[i].text);assert.equal(r.product,x[i].product);
                return i;
              });
              assert.equal(opened.length,2);assert(opened.includes(n));
              opened.forEach(k=>shown.add(k));break;
            }
            if(view.state==="ambiguous"||view.reads>0)break;
          }
          assert(reads<=7);
          return {shown,reads,opened};
        }
        for(const mode of ["return","unsupported"]){
          const scores=[];
          for(const [i,[a,b,c]] of positions.entries()){
            const index=mode==="return"?2*i+1-first:48+i;
            const {shown,reads,opened}=display(index);
            const base=original[index].ids;
            const complete=shown.has(a)&&shown.has(b);
            const competing=shown.has(c);
            const item={complete,competing,clean:complete&&!competing,added:competing&&!base.includes(c),
              opened:opened.length>0,unrelated:opened.some(n=>![a,b,c].includes(n)),
              gain:complete&&!(base.includes(a)&&base.includes(b)),reads};
            scores.push(item);
            journal.push([[...shown],opened,reads]);
          }
          if(mode==="return")route[arm]=score(scores);
          else route[arm].unsupported={asked:scores.length,pairOpened:scores.filter(v=>v.opened).length,
            differentStory:scores.filter(v=>v.unrelated).length,bothPresent:scores.filter(v=>v.complete).length};
        }
        visit.close();
        route[arm].digest=digest(JSON.stringify(journal));
      }finally{before.close();shelf.close()}
    }
    results.push(route);
    console.log(background,order,"saved",route.saved,"complete",["five","seven","confirmed","mistake"].map(k=>route[k].complete),
      "wrong adds",route.mistake.additionalCompetitor);
  }
  return {background,vectorDigest:data.vectorDigest,initial,firstVisit,results};
}
try{
  const files=Object.fromEntries(["PROTOCOL.md","replay.mjs","rebuild.mjs","baselines.mjs","shelf.mjs","../personal-search/observed.json"].map(n=>[n,digest(read(n))]));
  const results=[await replay("repeated")];
  if(source)results.push(await replay("mixed"));
  writeFileSync(output,JSON.stringify({sdk:prior.sdk,node:process.version,encoder:encoder.encoderId,files,results},null,2)+"\n",{flag:"wx"});
}finally{worker.close()}
