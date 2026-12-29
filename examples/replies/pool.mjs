// Offline experiment ONLY for the frozen synthetic / public corpus. Run with
// Node 24 and --experimental-transform-types. Never inspect a user's snapshot.
import {PackedPassages,normalized} from "../../src/packing.ts";
import assert from "node:assert/strict";

export function compactPool(passages){
  const width=512;
  const index=new PackedPassages(width,"streaming",2);
  index.append(passages.map((_,i)=>i+1),passages.map(p=>normalized(p,width)));
  const data=index.serialize(index.length,index.length,0);
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const center=Float32Array.from({length:width},(_,j)=>view.getFloat32(48+4*j,true));
  // Avoid including similarity to other test questions or any gold labels.
  // For each query decode the prefixes again. This is deliberately a slow
  // experimental control. Do not confuse its cost with normal SDK search.
  function decode(list){
    const slot=new Set(list.map(r=>r.ref)),result=new Map();
    const mean=new Float32Array(width);
    let cursor=48+4*width;
    for(let i=1;i<=index.length;i++){
      assert.equal(i,view.getFloat64(cursor,true));
      const scale=view.getFloat32(cursor+8,true),multiplier=view.getFloat32(cursor+12,true);
      cursor+=16;
      const x=slot.has(i)?new Float32Array(width):null;
      for(let j=0;j<width;j++){
        const level=(data[cursor+(j>>2)]>>(2*(j%4)))&3;
        const v=(mean[j]+Math.fround(scale*(2*level-3)))*multiplier;
        mean[j]+=(v-mean[j])/i;
        if(x)x[j]=v-center[j];
      }
      if(x)result.set(i,x);
      cursor+=width/4;
    }
    assert.equal(result.size,list.length);
    return list.map(r=>result.get(r.ref));
  }
  function select(input){
    const q=normalized(input,width);
    const raw=index.nearest(q.slice(),96);
    const queryLength=Math.hypot(...q.map((v,i)=>v-center[i]));
    const residuals=decode(raw);
    const lengths=residuals.map(r=>Math.hypot(...r));
    const vectors=residuals.map((v,i)=>v.map(x=>x/Math.max(lengths[i],1e-10)));
    const overlaps=raw.map(()=>[]);
    for(const [i,u] of vectors.entries())for(let j=0;j<i;j++){
      const v=vectors[j];
      let sum=0;
      for(let k=0;k<width;k++)sum+=u[k]*v[k];
      overlaps[i].push(sum);overlaps[j].push(sum);
    }
    const adjust=overlaps.map(r=>r.sort((a,b)=>b-a).slice(0,12).reduce((a,b)=>a+b,0)/12);
    const sorted=adjust.slice().sort((a,b)=>a-b);
    const median=(sorted[47]+sorted[48])/2;
    const alt=raw.map(({score,ref},i)=>({ref,score:score-0.35*(adjust[i]-median)*queryLength*lengths[i]}))
      .sort((a,b)=>b.score-a.score||a.ref-b.ref);
    const result=new Set(raw.slice(0,2).map(r=>r.ref));
    for(let j=0;j<6;j++){
      const next=(j%2?raw:alt).find(item=>!result.has(item.ref));
      result.add(next.ref);
    }
    return {baseline:raw.slice(0,8).map(r=>r.ref-1),extra:[...result].map(n=>n-1)};
  }
  return {select,close(){index.clear();data.fill(0);center.fill(0);}};
}
