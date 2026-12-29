// Offline only. See changes.md for sampling, exact targets, limits and caveats.
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import assert from "node:assert/strict";
import {createAgentMemory} from "../../../dist/agent.js";
import {openEncoder} from "../../../examples/compact-search/encoder.mjs";
const [source,cache,directory,out,model]=process.argv.slice(2);
const zh=model==="--bge-zh",dimensions=zh?512:384,bits=zh?2:4;
assert(!model||zh);
if(!out)throw Error("Expected Chinese holdout folder, public embedding cache folder, model and new output JSON");
const digest=s=>createHash("sha256").update(s).digest("hex");
const cases=readFileSync(new URL("./changes.json",import.meta.url));
assert.equal(digest(cases),"197d8a3c3cd12a2023830e6060b53fc0424744c8f20892cc778d54ba3e8b330f");
const stories=JSON.parse(cases);
assert.equal(stories.length,16);
const input=readFileSync(join(source,"input.jsonl"));
assert.equal(digest(input),"e86325a33c6abc372fd033a4775d65090ac578e5a0835ab3df0f80547bd858bc");
const lookup=new Map();
for(const s of input.toString().trim().split("\n")){
  for(const [,text] of JSON.parse(s).rows)lookup.set(digest("passage: "+text),text);
}
const order=[...lookup.keys()].sort();
assert.equal(order.length,70373);
const items=order.slice(-4952);
const db=new DatabaseSync(join(cache,zh?"public-bge.sqlite":"public-e5-v1.sqlite"),{readOnly:true});
const one=db.prepare("SELECT embedding FROM v WHERE key=?");
const vectors=new Map();
for(const id of items){
  const bytes=one.get(Buffer.from(id,"hex")).embedding;
  assert.equal(bytes.byteLength,dimensions*4);
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  vectors.set(lookup.get(id),Float32Array.from({length:dimensions},(_,j)=>view.getFloat32(j*4,true)));
}
db.close();
const slots=i=>[62+90*i,1695+90*i,3358+90*i];
const custom=new Map();
const questions=new Map();
for(const [i,list] of stories.entries()){
  assert.equal(list.length,7);
  for(const [j,p] of slots(i).entries()){
    assert(!vectors.has(list[j]));
    custom.set(p,list[j]);
  }
}
const sdk=createAgentMemory({clock:()=>Date.UTC(2026,11,10)});
const products=["diary","agent","planner"];
const apps=products.map(product=>sdk.forProduct({tenantId:"fixture",space:"demo",userId:"one",product}));
for(const app of apps)app.grant();
const reader=apps[1],positions=new Map();
const textList=[];
let admitted=0,remaining=0,customAdmitted=0;
for(let i=0;i<5000;i++){
  const session=Math.floor(i/10),p=session%3;
  const text=custom.get(i)??lookup.get(items[remaining++]);
  const row={sessionId:"s"+Math.floor(session/3),turnId:"m"+(i%10),text,at:Date.UTC(2025,0,1)+session*86400000+i%10};
  const status=apps[p].remember(row);
  assert(["ok","skipped"].includes(status));
  if(status==="ok"){
    admitted++;
    if(custom.has(i)){customAdmitted++;textList.push(text);}
    positions.set([products[p],row.sessionId,row.turnId].join("/"),i);
  }
}
assert.equal(remaining,4952);
const local=openEncoder({directory,model:zh?"bge-zh":"e5",python:process.env.PYTHON??"python3"});
try{
  for(let i=0;i<textList.length;i+=32){
    const texts=textList.slice(i,i+32);
    const vs=await local.encode({kind:"passage",texts});
    texts.forEach((s,j)=>vectors.set(s,vs[j]));
  }
  const encode=async({kind,texts})=>{
    if(kind==="query"){
      const q=texts[0];
      if(!questions.has(q))questions.set(q,(await local.encode({kind,texts}))[0]);
      return [questions.get(q)];
    }
    return texts.map(s=>vectors.get(s));
  };
  const weights={...JSON.parse(readFileSync(new URL("../../../examples/local-search/weights.json",import.meta.url))),semantic:50};
  const systems={text:q=>reader.findSessions(q,{limit:5,maxReads:5000,maxChars:1000000})};
  const finders=[];
  for(const similarity of (process.env.MEETANEW_STREAMING==="1"?["cosine","adaptive","streaming"]:["cosine","adaptive"])){
    const finder=reader.localFinder({products,dimensions,bits,encode,isActive:()=>true,similarity});
    finders.push(finder);
    assert.equal((await finder.prepare({maxReads:5000})).indexed,admitted);
    for(const mixed of [false,true]){
      systems[similarity+(mixed?"Text":"")]=q=>finder.find(q,{maxReads:12,limit:5,maxChars:1000000,...(mixed?{weights}:{})});
    }
  }
  const summary={input:5000,admitted,customAdmitted,systems:{},ranks:{}};
  for(const [name,search] of Object.entries(systems)){
    const stats=summary.systems[name]={};
    const replay=summary.ranks[name]={};
    for(const [k,category] of ["prior","changed","other","unknown"].entries()){
      const ranks=replay[category]=[];
      const metrics=stats[category]=k===3?{withLeads:0}:{first:0,any5:0,sameStoryWrongFirst:0,empty:0};
      for(const [i,story] of stories.entries()){
        const r=await search(story[k+3]);
        if(r.state==="ok")assert(reader.isCurrent(r));
        else assert(r.evidence.length===0);
        const ids=r.evidence.map(v=>positions.get([v.product,v.sessionId,v.turnId].join("/")));
        assert(ids.every(Number.isInteger)&&ids.length<=5);
        if(name!=="text")assert(r.readCount<=12);
        // Only positions of this fictional story. Never return the background,
        // original turn IDs, scores or any user's text.
        ranks.push({reads:r.readCount,n:ids.length,positions:slots(i).map(id=>ids.indexOf(id)+1)});
        if(k===3){metrics.withLeads+=Number(ids.length>0);continue;}
        const all=slots(i),goal=all[k];
        metrics.first+=Number(ids[0]===goal);
        metrics.any5+=Number(ids.includes(goal));
        metrics.sameStoryWrongFirst+=Number(all.includes(ids[0])&&ids[0]!==goal);
        metrics.empty+=Number(!ids.length);
      }
    }
  }
  for(const f of finders)f.close();
  writeFileSync(out,JSON.stringify(summary,null,2)+"\n",{flag:"wx"});
  console.log(JSON.stringify({admitted,customAdmitted}));
}finally{local.close();}
