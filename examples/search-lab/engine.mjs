// Experiment for ONE fixed set of invented records, not a persistence adapter.
// All assets, including the answers, are public. No customer data or credentials.
import {createAgentMemory,createMemoryStore} from "../../dist/agent.js";
import {labShape,products,observationTime,packetFor} from "./shared.mjs";

const owner={tenantId:"illustration",space:"personal",userId:"demo"};
const assert=ok=>{if(!ok)throw Error("Invalid synthetic fixture or expired selection");};
function bytes(s){return Uint8Array.from(atob(s),ch=>ch.charCodeAt(0));}
function queryVector(text){
  const b=bytes(text),view=new DataView(b.buffer);
  assert(b.length===1536);
  return Float32Array.from({length:384},(_,i)=>view.getFloat32(4*i,true));
}
export async function decode(s){
  const stream=new Blob([bytes(s)]).stream().pipeThrough(new DecompressionStream("gzip"));
  const out=await new Response(stream).json();
  assert(out.format===1&&out.raw.length===5000&&out.costs.length===5000&&out.queries.length===60&&out.questions.length===60);
  return out;
}
function ref({product,sessionId,turnId}){return product+"/"+sessionId+"/"+turnId;}
export function lab(dataset){
  const originals=labShape(dataset.raw);
  const index=new Map(originals.map((o,i)=>[ref(o),i]));
  const ordinal=o=>{const n=index.get(ref(o));assert(originals[n]?.text===o.text&&originals[n].at===o.at);return n;};
  const queries=new Map(dataset.questions.map((text,i)=>[text,i]));
  assert(index.size===5000&&queries.size===60);
  let online=true,epoch=0,finder,active,latest;
  const store=createMemoryStore();
  store.localSnapshot=(scope,revision,reader,request)=>{
    const conf=dataset.configuration;
    assert(online&&scope===conf.scope&&revision===conf.revision&&reader===conf.reader&&request.op==="load");
    assert(request.encoder===conf.encoder&&JSON.stringify(request.products)===JSON.stringify(conf.products));
    const p=store.policy(scope);
    assert(p.revision===revision&&products.every(name=>p.products.includes(name)));
    return bytes(dataset.checkpoint);
  };
  const app=createAgentMemory({store,clock:()=>observationTime});
  const writers=products.map(product=>app.forProduct({...owner,product}));
  for(const w of writers)w.grant();
  for(const {product,...row} of originals)assert(writers[products.indexOf(product)].remember(row)==="ok");
  const reader=writers[1];
  function cancel(){epoch++;active=latest=undefined;}
  function revoke(){
    if(!online)return;
    online=false;
    cancel();
    for(const w of writers)w.revoke();
    finder?.close();
    assert(writers.every(w=>!w.status().enabled));
  }
  async function prepare(){
    assert(online);
    finder=reader.localFinder({
      products,dimensions:384,similarity:"adaptive",isActive:()=>online,
      encode({kind,texts}){
        assert(kind==="query"&&texts.length===1&&queries.has(texts[0]));
        return [queryVector(dataset.queries[queries.get(texts[0])])];
      },
      snapshot:{encoderId:"meetanew-fiction/e5-small-761b726/trunc256/mean/q8/v1",maxBytes:2_000_000}
    });
    const restored=await finder.prepare({maxReads:0});
    if(!online)return false;
    assert(restored.state==="ok"&&restored.restored===5000&&restored.readCount===0);
    return true;
  }
  // Ranking depends on the query text, never on the answer key or topic.
  async function search(question,semantic){
    assert(online&&typeof question==="string"&&question.trim()&&question.length<=180);
    cancel();
    const call=epoch;
    const run=semantic===true;
    if(run){
      assert(queries.has(question));
      if(!finder&&!await prepare())return;
      if(call!==epoch)return;
    }
    const t=performance.now();
    const leads=run?await finder.find(question,{maxReads:12,limit:5}):
      reader.findSessions(question,{maxReads:5000,limit:5});
    const ms=performance.now()-t;
    if(!online||call!==epoch)return;
    const eligible=reader.isCurrent(leads);
    const candidates=eligible?leads.evidence.map(ordinal):[];
    const current=()=>online&&epoch===call&&eligible&&reader.isCurrent(leads);
    if(eligible&&run)assert(leads.scored===5000&&leads.readCount===12);
    const result=Object.freeze({candidates:Object.freeze(candidates),reads:leads.readCount??0,
      state:leads.state,ms,current});
    if(eligible)active={result,leads};
    return result;
  }
  // The reference chart is separate. A user chooses a single historical
  // quote, or null, before seeing any hand-authored expected positions.
  async function pick(result,slot,cap=64){
    if(!result?.current()||active?.result!==result)return;
    assert(slot===null||Number.isInteger(slot)&&slot>=0&&slot<result.candidates.length);
    const choice={};
    latest=choice;
    const {leads}=active;
    const reviewed=await reader.review(leads,()=>slot===null?[]:[slot]);
    const current=()=>latest===choice&&result.current();
    if(!current())return;
    if(slot===null){
      assert(reviewed.reason==="insufficient");
      return {current,packet:null,reason:"none",tokens:0};
    }
    assert(reviewed.reason==="selected");
    const n=result.candidates[slot],row=originals[n];
    const packet=reader.packet(reviewed,{format:"history",language:"zh",maxQuotes:1,requireFirst:true,
      maxTokens:cap,countTokens:text=>{
        assert(text===packetFor(row));
        const count=dataset.costs[n];
        assert(Number.isInteger(count)&&count>0);
        return count;
      }});
    if(packet.reason==="budget")return {current,reason:"budget",packet:null,tokens:0};
    assert(packet.reason==="ready"&&packet.text===packetFor(row)&&packet.tokens<=cap);
    const cited=reader.cite(packet,[1]);
    assert(cited.reason==="resolved"&&ordinal(cited.evidence[0])===n);
    const display=()=>current()&&reader.isCurrent(cited);
    return {current:display,reason:"ready",packet:packet.text,tokens:packet.tokens};
  }
  function listen(text){
    assert(online);
    cancel();
    finder?.close();finder=undefined;
    const chat=reader.conversation(()=>online);
    try{
      const now=chat.receive(text,{listenOnly:true});
      assert(now.isCurrent()&&!now.packet&&["listen","pause"].includes(now.action));
    }finally{chat.close();}
  }
  return {prepare,search,pick,listen,cancel,revoke};
}

// Only the teaching UI uses this key, after the learner has chosen a source.
// First, later and third-party turns are in separate conversations and apps.
export function compare(questionIndex,candidates,slot){
  if(questionIndex===null)return {kind:"free",references:[]};
  if(questionIndex>=48)return {kind:"unknown",references:[]};
  const i=Math.floor(questionIndex/2);
  const references=[6+10*i,496+10*i,746+10*i];
  const target=candidates.indexOf(references[1]);
  const kind=slot===null?"none":(["early","later","other"][references.indexOf(candidates[slot])]??"unrelated");
  return {kind,references,target};
}
