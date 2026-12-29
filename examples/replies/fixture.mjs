import {person} from "../which-story/fixture.mjs";
import {history} from "../next-original/fixture.mjs";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {address} from "./reader.mjs";

export const digest=data=>createHash("sha256").update(data).digest("hex");
const words=readFileSync(new URL("./cases.json",import.meta.url));
assert.equal(digest(words),"9ff0e2ed6d9dafa0698c977ecac0af8c5a13dc68c8d418ff26fe5b4118049152");
export const cases=JSON.parse(words);
assert.equal(cases.length,24);
assert.equal(new Set(cases.flat()).size,144);
export const prompts=cases.flatMap(row=>row.slice(3));
const sortBySeed=(a,b)=>digest("A new chat/"+a).localeCompare(digest("A new chat/"+b),"en");
const addressKey=({product,sessionId,turnId,at})=>JSON.stringify([product,sessionId,turnId,at]);

export function fixture(background){
  const {x,positions:old}=history(false);
  const avoid=new Set(old.flat().map(n=>Math.floor(n/10)));
  for(let i=0;i<24;i++)for(const base of [6,496,746])avoid.add(Math.floor((base+10*i)/10));
  const choices=Array.from({length:500},(_,i)=>i).filter(i=>!avoid.has(i)).sort(sortBySeed);
  function pick(min,max,deny=[]){
    const n=choices.findIndex(s=>s>=min&&s<max&&!deny.includes(s%3));
    assert(n>=0);
    const [v]=choices.splice(n,1);
    return 10*v+parseInt(digest("A new turn/"+v).slice(0,6),16)%10;
  }
  const positions=[],chosen=new Set();
  for(const story of cases){
    const p=pick(0,158);
    const prod=i=>Math.floor(i/10)%3;
    const c=pick(255,500,[prod(p)]);
    const o=pick(159,500,[prod(p),prod(c)]);
    positions.push([p,c,o]);
    for(const [j,i] of [p,c,o].entries()){
      x[i].text=story[j];chosen.add(i);
    }
  }
  if(background){
    let n=0;
    for(const [i,row] of x.entries())if(!chosen.has(i))row.text=background[n++];
    assert.equal(n,background.length);
  }
  assert.equal(chosen.size,72);
  assert.equal(new Set(x.map(row=>row.text)).size,5000);
  assert(x.every(r=>!r.factKey));
  return {x,chosen,positions};
}

// Simulate writing direct replies. Only this SOURCE fixture knows how it
// placed the words in each condition. The reader receives a pair of addresses.
export function simulatedSource({x,positions,chosen},admitted,condition){
  const book=new Map();
  function add(i,j){
    if(!admitted.has(i)||!admitted.has(j))return;
    const parent=address(x[Math.min(i,j)]),reply=address(x[Math.max(i,j)]);
    for(const item of [parent,reply]){
      const key=addressKey(item);
      assert(!book.has(key));
      book.set(key,Object.freeze({parent:{...person,...parent},reply:{...person,...reply}}));
    }
  }
  // About one in five ordinary messages participates in an unrelated reply.
  const pool=[...admitted].filter(i=>!chosen.has(i)).sort(sortBySeed);
  for(let i=0;i+1<pool.length;i+=10)add(pool[i],pool[i+1]);
  assert(["none","half","all","different"].includes(condition));
  for(const [i,[p,c,o]] of positions.entries()){
    if(condition==="none"||condition==="half"&&i%2)continue;
    add(p,condition==="different"?o:c);
  }
  return Object.freeze({pairs:book.size/2,resolve:(_login,origin)=>book.get(addressKey(origin))??null});
}
