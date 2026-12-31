// Synthetic turns only. Optionally use the existing public background fixture.
// See PROTOCOL.md for groups, controls and interpretation.
import {readFileSync,writeFileSync} from "node:fs";
import {linked} from "./linked.mjs";
import {join} from "node:path";
import assert from "node:assert/strict";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";
import {openEncoder} from "../compact-search/encoder.mjs";
import {names,rows,ref,clock,person,stories,positions,unknown} from "../which-story/fixture.mjs";
import {history,vignettes} from "../next-original/fixture.mjs";
import {fixture,digest,cases} from "../replies/fixture.mjs";

const [directory,output,source,cache,diagnosticPrefix]=process.argv.slice(2);
if(!directory||!output||!!source!==!!cache)throw Error("Pass a local model, output file and optional public input and vector cache directories");
const own=name=>readFileSync(new URL("./"+name,import.meta.url));
const extra=JSON.parse(own("stories.json"));
assert.equal(extra.length,24);
assert(extra.every(r=>r.length===7));
const known=stories.map((_,i)=>positions(i));
const explicit=c=>c.map(r=>r.slice(3,5)).flat();
const questions=c=>explicit(c).concat(c.map(r=>r[5]));
const paired=(description,records,labels,qs)=>({description,records,labels,qs});
const more=bg=>{
  const {x,positions:labels}=fixture(bg);
  for(const [i,list] of labels.entries())for(const [j,id] of list.entries())x[id].text=extra[i][j];
  return paired("additional",x,labels,questions(extra).concat(extra.map(r=>r[6])));
};
const replies=bg=>{
  const {x,positions:labels}=fixture(bg);
  return paired("replies",x,labels,questions(cases));
};
const far=history(false);
const sets=[
  paired("growth",rows,known,stories.flatMap(r=>[r[3],r[5]]).concat(unknown)),
  replies(),paired("separate",far.x,far.positions,vignettes.flatMap(v=>v.slice(4,6)).concat(vignettes.map(v=>v[6]))),
  more()
];
const vectors=new Map();
if(source){
  const {DatabaseSync}=await import("node:sqlite");
  const input=readFileSync(join(source,"input.jsonl"));
  assert.equal(digest(input),"e86325a33c6abc372fd033a4775d65090ac578e5a0835ab3df0f80547bd858bc");
  const map=new Map();
  for(const line of input.toString().trim().split("\n"))
    for(const [,text] of JSON.parse(line).rows)map.set(digest("passage: "+text),text);
  assert.equal(map.size,70373);
  const db=new DatabaseSync(join(cache,"public-bge.sqlite"),{readOnly:true});
  try{
    const read=db.prepare("SELECT embedding FROM v WHERE key=?");
    for(const [start,assemble] of [[31415,replies],[48000,more]]){
      const texts=[...map.keys()].sort().slice(start,start+4928).map(id=>{
        const text=map.get(id);
        const value=read.get(Buffer.from(id,"hex")).embedding;
        assert.equal(value.byteLength,2048);
        const view=new DataView(value.buffer,value.byteOffset,value.byteLength);
        vectors.set(text,Float32Array.from({length:512},(_,i)=>view.getFloat32(4*i,true)));
        return text;
      });
      sets.push({...assemble(texts),background:"mixed",offset:start});
    }
  }finally{db.close()}
}
const encoder=openEncoder({model:"bge-zh",directory,python:process.env.PYTHON??"python3"});
const encode=async batch=>{
  assert.equal(batch.texts.length,1);
  const key=batch.texts[0];
  if(!vectors.has(key))vectors.set(key,(await encoder.encode(batch))[0]);
  return [vectors.get(key)];
};
const modes={base:{},diverse:{diversify:true},speaker:{preferSpeaker:true},combined:{diversify:true,preferSpeaker:true}};
const measure=(lists,labels,base)=>{
  const got=[],any=[],other=[],otherFirst=[];
  for(let i=0;i<48;i++){
    const group=labels[i>>1],p=lists[i];
    const success=p.includes(group[0])&&p.includes(group.at(-2));
    got.push(+success);
    any.push(+(p.includes(group[0])||p.includes(group.at(-2))));
    other.push(+p.includes(group.at(-1)));
    otherFirst.push(+(p[0]===group.at(-1)));
  }
  const n=list=>list.reduce((a,b)=>a+b,0);
  const b=base?.flags??got;
  return {complete:n(got),cue:n(got.filter((v,i)=>i%2===0)),paraphrase:n(got.filter((v,i)=>i%2)),
    bothWordings:got.filter((v,i)=>i%2===0&&v&&got[i+1]).length,any:n(any),other:n(other),otherFirst:n(otherFirst),
    gained:got.filter((v,i)=>v&&!b[i]).length,lost:got.filter((v,i)=>!v&&b[i]).length,
    unanswerable:lists.slice(48,72).length,unanswerableWithLeads:lists.slice(48,72).filter(p=>p.length).length,
    ...(lists.length>72?{otherQuestionsTopFive:lists.slice(72).filter((p,i)=>p.includes(labels[i].at(-1))).length}:{}),
    flags:got,rankingDigest:digest(JSON.stringify(lists))};
};
// Optional local-only fixture for reader.py. Never publish raw passages.
const diagnostics=new Map([[5,[]],[12,[]]]);
const sorted=(a,b)=>a-b;
async function replay({description,records,labels,qs,background="repeated",offset}){
  const memory=createAgentMemory({store:createMemoryStore(),clock});
  const apps=names.map(product=>memory.forProduct({...person,product}));
  for(const a of apps)a.grant();
  const ids=new Map();
  assert.equal(records.length,5000);
  for(const [i,{product,factKey:ignored,...record}] of records.entries()){
    const state=apps[names.indexOf(product)].remember(record);
    assert(["skipped","ok"].includes(state));
    if(state==="ok")ids.set(ref(records[i]),i);
  }
  const app=apps[1];
  const finder=app.localFinder({products:names,dimensions:512,encode,similarity:"streaming",bits:2,batchSize:1,isActive:()=>true});
  try{
    const built=await finder.prepare({maxReads:5000});
    assert.equal(built.indexed,ids.size);
    const report={description,background,offset,provided:5000,admitted:ids.size,
      pairQuestions:48,stories:24,arrays:built.arrayBytes};
    const runs=Object.fromEntries(Object.keys(modes).map(k=>[k,{lists:[],ms:[],reads:[],blocked:[]}]));
    for(const [i,q] of qs.entries()){
      // Same cached query embedding for every arm. Rotate the measured order.
      await encode({kind:"query",texts:[q]});
      const modesHere=Object.keys(modes);
      for(let j=0;j<modesHere.length;j++){
        const key=modesHere[(i+j)%modesHere.length],result=runs[key];
        const options={maxReads:12,limit:5,...modes[key]};
        if(i>=72)options.preferSpeaker=false;
        const start=performance.now();
        const hit=await finder.find(q,options);
        result.ms.push(performance.now()-start);
        assert(["ok","refine","private"].includes(hit.state));
        if(hit.state==="ok")assert(app.isCurrent(hit)&&hit.readCount===12&&hit.evidence.length<=5);
        else {
          assert(hit.evidence.length===0&&hit.readCount===0);
          result.blocked.push({index:i,state:hit.state});
        }
        result.reads.push(hit.readCount);
        const picks=hit.evidence.map(r=>ids.get(ref(r)));
        assert(picks.every(Number.isInteger));
        result.lists.push(picks);
      }
      for(const [a,b] of [["base","speaker"],["diverse","combined"]])
        assert.deepEqual(runs[a].lists[i].slice().sort(sorted),runs[b].lists[i].slice().sort(sorted));
    }
    if(diagnosticPrefix)for(const [limit,captured] of diagnostics){
      for(const [i,q] of qs.slice(0,72).entries()){
        const hit=await finder.find(q,{maxReads:12,limit,diversify:true,preferSpeaker:true});
        const indexes=hit.evidence.map(r=>ids.get(ref(r)));
        if(limit===5)assert.deepEqual(indexes,runs.combined.lists[i]);
        captured.push({description,background,i,q,ids:indexes,texts:hit.evidence.map(r=>r.text),
          at:hit.evidence.map(r=>r.at),label:i<48?labels[i>>1]:null});
      }
    }
    for(const [key,{lists,ms,reads,blocked}] of Object.entries(runs)){
      const stats=measure(lists,labels,report.base);
      ms.sort(sorted);
      const percentile=p=>Number(ms[Math.ceil(ms.length*p)-1].toFixed(3));
      report[key]={...stats,blocked,p50Ms:percentile(.50),p95Ms:percentile(.95),maxReads:Math.max(...reads)};
    }
    for(const key of Object.keys(modes))delete report[key].flags;
    const str=([k])=>{const m=report[k];return [m.complete,m.gained,m.lost,m.otherFirst,m.paraphrase,m.p50Ms].join("/")};
    console.log(description,background,...Object.entries(modes).map(str));
    return report;
  }finally{finder.close()}
}
try{
  const results=[],assisted=[];
  for(const set of sets){
    results.push(await replay(set));
    for(const dense of [false,true])assisted.push(await linked(set,encode,dense));
  }
  if(diagnosticPrefix)for(const [limit,items]of diagnostics)
    writeFileSync(diagnosticPrefix+"-"+limit+".local",JSON.stringify(items),{flag:"wx",mode:0o600});
  const hash=name=>digest(own(name));
  writeFileSync(output,JSON.stringify({version:"0.7.0-rc.4",node:process.version,encoder:encoder.encoderId,
    files:Object.fromEntries(["PROTOCOL.md","stories.json","replay.mjs","linked.mjs","../../src/agent.ts","../../src/finder.ts","../../src/packing.ts"].map(name=>[name,hash(name)])),
    cachedQuery:true,results,assisted},null,2)+"\n",{flag:"wx"});
}finally{encoder.close()}
