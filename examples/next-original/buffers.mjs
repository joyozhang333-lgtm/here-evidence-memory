// Descriptive diagnostics for Node only. No model or personal data.
// Counts live ArrayBuffer bytes observed at sample points after a forced GC.
// This is neither total memory nor a bound on peak allocations.
import {createAgentMemory} from "here-evidence-memory/agent";
import assert from "node:assert/strict";

const [mode="streaming",size="5000",pack="2"]=process.argv.slice(2);
const n=Number(size),bits=Number(pack);
assert(global.gc,"Run with node --expose-gc");
assert(["adaptive","streaming"].includes(mode)&&[2,4].includes(bits)&&[1000,5000,50000].includes(n));
const dimensions=512;
const owner={tenantId:"sample",userId:"one",space:"demo",product:"journal"};
const client=createAgentMemory({clock:()=>n+9}).forProduct(owner);
client.grant();
for(let i=0;i<n;i++){
  assert.equal(client.remember({sessionId:"s"+Math.floor(i/10),turnId:String(i),text:"Line "+i,at:i+1}),"ok");
}
function sizeAfterGC(){
  global.gc();global.gc();
  return process.memoryUsage().arrayBuffers;
}
const input=Float32Array.from({length:dimensions},(_,i)=>Math.sin(i/4));
let baseline=0,observed=0,last=0,count=0;
const finder=client.localFinder({products:[owner.product],dimensions,similarity:mode,batchSize:1,bits,isActive:()=>true,
  encode:({texts})=>{
    assert.equal(texts.length,1);
    count++;
    if(count%1000===0||count===n){
      last=sizeAfterGC()-baseline;
      observed=Math.max(observed,last);
    }
    // One reusable input. The finder normalizes into private buffers.
    return [input];
  }
});
try{
  baseline=sizeAfterGC();
  const state=await finder.prepare({maxReads:n});
  assert.equal(state.state,"ok");assert.equal(count,n);assert.equal(state.indexed,n);
  const end=sizeAfterGC()-baseline;
  console.log(JSON.stringify({node:process.version,mode,n,bits,dimensions,observed,last,end,index:state.arrayBytes}));
}finally{
  finder.close();
  input.fill(0);
}
