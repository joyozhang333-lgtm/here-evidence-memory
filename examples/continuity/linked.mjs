// This arm is deliberately separate from unlabelled retrieval. The host knows
// *which statements were linked*, never which subject a test query requests.
import assert from "node:assert/strict";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";
import {names,ref,person,clock} from "../which-story/fixture.mjs";
import {digest} from "../replies/fixture.mjs";

export async function linked({description,records,labels,qs,background="repeated"},encode,dense){
  const store=createMemoryStore({endpointIndex:true});
  const memory=createAgentMemory({store,clock});
  const apps=names.map(product=>memory.forProduct({...person,product}));
  for(const a of apps)a.grant();
  // Synthetic source-side confirmations only. In the dense stress control
  // *every* distractor also has a section. Section membership is arbitrary.
  const tags=new Map();
  for(const [i,group]of labels.entries()){
    const key="story-"+i;
    tags.set(group[0],key);
    tags.set(group.at(-2),key);
  }
  const admitted=new Map();
  for(const [i,{product,factKey:ignored,...r}] of records.entries()){
    const factKey=tags.get(i)??(dense?"section-"+Math.floor(i/8):undefined);
    const state=apps[names.indexOf(product)].remember({...r,factKey});
    assert(["ok","skipped"].includes(state));
    if(state==="ok")admitted.set(ref(records[i]),i);
  }
  // Start a new handle, as on another login.
  const reader=createAgentMemory({store,clock}).forProduct({...person,product:names[1]});
  const finder=reader.localFinder({products:names,dimensions:512,encode,similarity:"streaming",bits:2,batchSize:1,isActive:()=>true});
  const chat=reader.conversation(()=>true);
  const lists=[],durations=[],budgets=[];
  try{
    const built=await finder.prepare({maxReads:5000});
    assert.equal(built.indexed,admitted.size);
    for(const q of qs.slice(0,72)){
      await encode({kind:"query",texts:[q]});
      const start=performance.now();
      const leads=await finder.find(q,{maxReads:8,limit:5,diversify:true,preferSpeaker:true});
      const out=chat.reconnect(leads,{maxReads:12,maxTopics:2});
      const picks=out.read();
      durations.push(performance.now()-start);
      assert.equal(!!picks,out.action==="show");
      assert(out.readCount<=12);
      const seed=leads.evidence.map(row=>admitted.get(ref(row)));
      const pairs=(picks??[]).map(pair=>[pair.first,pair.latest].map(e=>admitted.get(ref(e))));
      assert([...seed,...pairs.flat()].every(Number.isInteger));
      assert(pairs.length<=2);
      const readCount=leads.state==="ok"?Math.max(leads.readCount,out.readCount):leads.readCount;
      assert(readCount<=12);
      budgets.push(readCount);
      lists.push({seed,pairs,action:out.action});
    }
  }finally{chat.close();finder.close()}
  // Nothing before this point selects a topic based on the question number.
  const flags=lists.slice(0,48).map(({seed,pairs},i)=>{
    const group=labels[i>>1];
    const both=p=>!!p&&p.includes(group[0])&&p.includes(group.at(-2));
    return {seeds:both(seed),either:seed.includes(group[0])||seed.includes(group.at(-2)),
      first:both(pairs[0]),any:pairs.some(both),anyOther:pairs.some(p=>!both(p)),unrelated:pairs.length>0&&!pairs.some(both)};
  });
  const percentile=(arr,p)=>+arr.slice().sort((a,b)=>a-b)[Math.ceil(p*arr.length)-1].toFixed(3);
  const counts=Object.fromEntries(Object.keys(flags[0]).map(k=>[k,flags.filter(r=>r[k]).length]));
  const result={description,background,dense,provided:records.length,admitted:admitted.size,pairQuestions:48,
    ...counts,paraphrase:flags.filter((r,i)=>i%2&&r.any).length,
    noAnswer:lists.length-48,unsupportedWithCandidates:lists.slice(48).filter(r=>r.pairs.length).length,
    readMedian:percentile(budgets,.5),readMax:Math.max(...budgets),p50Ms:percentile(durations,.5),p95Ms:percentile(durations,.95),
    rankingDigest:digest(JSON.stringify(lists))};
  console.log(description,background,dense?"dense":"linked",counts.seeds,counts.either,counts.first,counts.any,counts.anyOther,result.unsupportedWithCandidates,result.readMax);
  return result;
}
