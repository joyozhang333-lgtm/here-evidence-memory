// This program uses ONLY generated conversations. Never derive canonical
// source order from a filtered archive, adjacent timestamps, or parsed turn IDs.
import {createAgentMemory} from "here-evidence-memory/agent";
import {openEncoder} from "../compact-search/encoder.mjs";
import {names,person,clock,ref} from "../which-story/fixture.mjs";
import {prompts,history} from "./fixture.mjs";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";

const [folder,out,choice]=process.argv.slice(2);
if(!folder||!out||choice!==undefined&&!["1","32"].includes(choice))
  throw new Error("Expected path to local BGE model, new result JSON, optional 1 or 32 batch size");
const batchSize=Number(choice??1);
const sum=x=>createHash("sha256").update(x).digest("hex");
const digest=file=>sum(readFileSync(new URL(file,import.meta.url)));
const signedIn=()=>true;
const encoder=openEncoder({model:"bge-zh",directory:folder,python:process.env.PYTHON??"python3"});
const run=async connected=>{
  const app=createAgentMemory({clock}),apps=names.map(product=>app.forProduct({...person,product}));
  for(const a of apps)a.grant();
  const {x,positions}=history(connected),numbers=new Map(),after=new Map();
  // In this simulation we ARE the source app. Record metadata before any
  // memory selection. No question or answer labels are part of this map.
  for(const [i,v] of x.entries()){
    numbers.set(ref(v),i);
    const {product,...turn}=v;
    const prev=x[i-1];
    if(prev&&prev.product===product&&prev.sessionId===turn.sessionId) {
      const {turnId,sessionId,at}=turn;
      after.set(ref(prev),Object.freeze({product,turnId,sessionId,at}));
    }
    assert.equal(apps[names.indexOf(product)].remember(turn),"ok");
  }
  const reader=apps[2];
  const nextUserTurn=from=>{
    const index=numbers.get(ref(from));
    if(index===undefined||x[index].at!==from.at)return null;
    return after.get(ref(from))??null;
  };
  const finder=reader.localFinder({products:names,isActive:signedIn,bits:2,
    similarity:"adaptive",dimensions:encoder.dimensions,batchSize,encode:encoder.encode});
  const before=performance.now();
  try{
    const build=await finder.prepare({maxReads:x.length});
    const seconds=Number(((performance.now()-before)/1000).toFixed(3));
    assert.equal(build.indexed,x.length);
    const systems={};
    async function evaluate(label,cap,depth,expand,lexical=false){
      const tally={both:0,change:0,clueAndChange:0,other:0,otherFirst:0,unknownWithLeads:0,
        reads:0,extraReads:0,maximum:0,refined:[],results:[]};
      systems[label]=tally;
      for(const [j,prompt] of prompts.entries()){
        const started=performance.now();
        const depthLimit=expand?cap/2:cap;
        const options={limit:depthLimit,maxReads:lexical?x.length:depthLimit,turnsPerSession:depth};
        const hit=lexical?reader.findSessions(prompt,options):await finder.find(prompt,options);
        assert(["ok","refine"].includes(hit.state));
        if(hit.state==="ok")assert(reader.isCurrent(hit));
        else {assert(!hit.evidence.length);tally.refined.push(j);}
        const hits=hit.evidence.map(v=>numbers.get(ref(v)));
        let reads=hit.readCount??0,extra=0;
        const following=[];
        if(expand)for(let i=0;i<hit.evidence.length;i++){
          const neighbor=reader.nextOriginal(hit,i,{signedIn,nextUserTurn});
          assert(["ok","refine"].includes(neighbor.state));
          assert(neighbor.readCount<=1);
          if(neighbor.state==="ok"){
            assert(reader.isCurrent(neighbor));
            assert.equal(neighbor.evidence.length,1);
            following.push(numbers.get(ref(neighbor.evidence[0])));
          }
          extra+=neighbor.readCount;
        }
        const all=hits.concat(following);
        reads+=extra;
        assert(reads<=(lexical?x.length+depthLimit:cap));
        assert(all.length<=cap && new Set(all).size===all.length&&all.every(Number.isInteger));
        tally.reads+=reads;tally.extraReads+=extra;tally.maximum=Math.max(tally.maximum,reads);
        tally.results.push({hits,following,reads,ms:Number((performance.now()-started).toFixed(3))});
        const [prior,clue,change,other]=positions[Math.floor(j/3)];
        if(j%3===2){tally.unknownWithLeads+=Number(all.length>0);continue;}
        tally.both+=Number(all.includes(prior)&&all.includes(change));
        tally.change+=Number(all.includes(change));
        tally.clueAndChange+=Number(all.includes(change)&&all.includes(clue));
        tally.other+=Number(all.includes(other));
        tally.otherFirst+=Number(all[0]===other);
      }
      const {results,...report}=tally;
      console.log(connected?"together":"separate",label,JSON.stringify(report));
    }
    for(const k of [8,12]){
      await evaluate("one"+k,k,1,false);
      await evaluate("two"+k,k,2,false);
      await evaluate("next"+k,k,1,true);
    }
    await evaluate("text8",8,1,false,true);
    await evaluate("textTwo8",8,2,false,true);
    await evaluate("textNext8",8,1,true,true);
    return {seconds,build,systems};
  }finally{finder.close();}
};
try{
  const report={
    node:process.version,encoderId:encoder.encoderId,batchSize,
    data:digest("vignettes.json"),fixture:digest("fixture.mjs"),program:digest("comparison.mjs"),
    together:await run(true),separate:await run(false)
  };
  writeFileSync(out,JSON.stringify(report,null,2)+"\n",{flag:"wx"});
}finally{encoder.close();}
