import {rows,names} from "../which-story/fixture.mjs";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";

export const vignettes=JSON.parse(readFileSync(new URL("./vignettes.json",import.meta.url)));
export const prompts=vignettes.flatMap(s=>s.slice(4));
const order=(a,b)=>a<b?-1:a>b?1:0;
const sha=x=>createHash("sha256").update("Unmarked conversations 2026 revision 1/"+x).digest("hex");
const sessions=Array.from({length:500},(_,i)=>i)
  .filter(s=>!rows.slice(s*10,s*10+10).some(r=>r.factKey))
  .sort((a,b)=>order(sha(a),sha(b)));
assert(vignettes.length===24 && prompts.length===72);
assert.equal(new Set(vignettes.flat()).size,168);

// Leave the naturally confusing content in the background. Vary every slot,
// including the product and the position of the anchor inside a conversation.
export function history(connected=true){
  let pool=sessions.slice();
  const take=rule=>{
    const n=pool.findIndex(rule);
    assert(n!==-1);
    return pool.splice(n,1)[0];
  };
  const x=rows.map(({product,at,sessionId,turnId,text})=>({product,at,sessionId,turnId,text}));
  const positions=[];
  for(const [j,list] of vignettes.entries()){
    const prior=take(n=>n<180),hint=take(n=>n>=210 && n<380 && n%3!==prior%3);
    const person=take(n=>n>=180&&n<430&&n%3!==prior%3&&n%3!==hint%3);
    const far=take(n=>n>=440&&n%3===hint%3);
    const turn=(session,limit=10)=>10*session+parseInt(sha("place/"+session).slice(0,6),16)%limit;
    const h=turn(hint,9);
    const index=[turn(prior),h,connected?h+1:turn(far),turn(person)];
    for(const [i,p] of index.entries())x[p].text=list[i];
    // Preserve the exact multiset in the broken-context control.
    if(!connected)x[h+1].text=rows[turn(far)].text;
    positions.push(index);
  }
  assert(x.every(r=>!r.factKey&&names.includes(r.product)));
  assert.equal(new Set(x.map(r=>r.text)).size,x.length);
  return {x,positions};
}
