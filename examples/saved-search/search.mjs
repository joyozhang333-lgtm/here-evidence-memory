// Trusted backend example, never an agent tool. Search only the private set the
// owner has selected. A fresh choice is needed even if just one pair matches.
import {createAgentMemory} from "../../dist/agent.js";

const stop=Object.freeze({state:"unavailable",read:()=>null});
const freeze=Object.freeze;
const label=rows=>freeze(rows.map(({at,product})=>freeze({at,product})));
const dayKey=rows=>JSON.stringify(rows.map(({at,product})=>[Math.floor(at/86400000),product]));
const limit=192,width=512;
const encoderId="bge-small-zh-v1.5/75c43b0/onnx_q8/trunc256/cls/plain/v1";
const halted=/(?:不要|不想|别|停止|不许|不准|先不|不用)(?:再|替我|给我|去|帮我){0,3}(?:翻|查|看|提|搜|找|回看|调取|回忆)|(?:don['’]?t|do not|never|stop) (?:look|retriev|search|open|recall|read)/iu;

// Use the SDK's query privacy check without touching the host's archive.
// This disposable reader has no data, storage adapter or external callbacks.
function accepts(text){
  if(typeof text!=="string"||!text.trim()||text.length>512||halted.test(text.normalize("NFKC")))return false;
  const gate=createAgentMemory().forProduct({tenantId:"scratch",space:"empty",userId:"local",product:"filter"});
  gate.grant();
  return gate.recall(text,{maxReads:1}).state==="ok";
}
function pack(a,b){
  const v=new Int8Array(width);
  let maximum=0,length=0;
  for(let i=0;i<width;i++)maximum=Math.max(maximum,Math.abs(a[i]+b[i]));
  if(!(maximum>1e-6))throw Error("Invalid pair");
  for(let i=0;i<width;i++){
    const n=Math.round(127*(a[i]+b[i])/maximum);
    v[i]=n;length+=n*n;
  }
  return {v,scale:1/Math.sqrt(length)};
}
function score({v,scale},q){
  let similarity=0;
  for(let i=0;i<width;i++)similarity+=q[i]*v[i];
  return similarity*scale;
}
async function encode(worker,kind,text){
  const batch=await worker.encode({kind,texts:[text]});
  const v=batch?.[0];
  if(!Array.isArray(batch)||batch.length!==1||!(v instanceof Float32Array)||
     v.length!==width||!v.every(Number.isFinite)||Math.abs(v.reduce((a,x)=>a+x*x,0)-1)>.001)
    throw Error("Unexpected local vector");
  return v.slice();
}

// session comes from a verified host login, slots from the same person's
// confidential server-side selections. Do not accept either from a URL.
export function savedSearch({shelf,session,createEncoder,ttlMs=300000}){
  if(!Number.isSafeInteger(ttlMs)||ttlMs<1||ttlMs>900000||
     typeof session?.isActive!=="function"||typeof shelf?.forLogin!=="function"||
     (createEncoder!==undefined&&typeof createEncoder!=="function"))throw TypeError("Check login and viewer options");
  const binding=freeze({...session,owner:freeze({...session.owner}),products:freeze([...session.products])});
  const entries=[];
  let worker,closed=false,ready=false,busy=false,checking=false,pending;
  let token={};
  const until=performance.now()+ttlMs;
  const timer=setTimeout(close,ttlMs);
  timer.unref?.();
  function retire(){
    pending=undefined;
    return token={};
  }
  function close(){
    if(closed)return;
    closed=true;clearTimeout(timer);retire();
    for(const entry of entries){
      entry.vector?.v.fill(0);
      entry.client.close();
      entry.view=entry.client=entry.vector=undefined;
    }
    entries.length=0;
    try{worker?.close()}catch{}
    worker=undefined;
  }
  function active(){
    if(closed||checking||performance.now()>=until)return false;
    checking=true;
    try{
      const yes=binding.isActive();
      if(yes instanceof Promise)void yes.catch(()=>{});
      return yes===true&&!closed;
    }catch{return false}
    finally{checking=false}
  }
  function fail(){
    close();
    return stop;
  }
  function current(id,visit){
    if(id!==token||!active()||closed||id!==token)return false;
    checking=true;
    try{
      // Validate every saved pair, including the candidates that did not
      // win. Do not let a deleted item influence a live ranking.
      for(let i=0;i<entries.length;i++){
        const rows=entries[i].view.read();
        if(!rows)return false;
        visit?.(rows,i);
      }
      return !closed&&id===token&&performance.now()<until;
    }catch{return false}
    finally{checking=false}
  }
  async function prepare(slots,{maxReads,approve}={}){
    if(busy||checking||ready||closed)return fail();
    busy=true;
    try{
      if(!active()||!Array.isArray(slots)||!slots.length||slots.length>limit||
         !Number.isSafeInteger(maxReads)||maxReads<2*slots.length||typeof approve!=="function")return fail();
      const requested=Array.from(slots);
      if(new Set(requested).size!==requested.length||requested.some(s=>typeof s!=="string"))return fail();
      const ok=await approve(freeze({product:binding.product,pairs:requested.length,
        localEncoding:!!createEncoder,ttlMs}));
      if(ok!==true||!active())return fail();
      const id=retire();
      // One live, short-lived viewer per pair. Never persist this index.
      for(const slot of requested){
        const client=shelf.forLogin(binding);
        const view=client.open(slot);
        if(closed||view.state!=="show"||view.reads!==2){
          client.close();
          return fail();
        }
        entries.push({client,view});
      }
      if(!current(id))return fail();
      if(createEncoder){
        const created=createEncoder();
        if(closed){created?.close?.();return stop}
        worker=created;
        if(!worker||worker.encoderId!==encoderId||typeof worker.close!=="function")return fail();
        for(const entry of entries){
          const rows=entry.view.read();
          if(!rows)return fail();
          const a=await encode(worker,"passage",rows[0].text);
          let b;
          try{
            if(!entry.view.read()||closed)return fail();
            b=await encode(worker,"passage",rows[1].text);
            if(!entry.view.read()||closed)return fail();
            entry.vector=pack(a,b);
          }finally{a.fill(0);b?.fill(0)}
        }
      }
      if(!current(id))return fail();
      ready=true;
      return freeze({state:"ready",pairs:entries.length,originalReads:entries.length*2,
        packedVectorBytes:worker?entries.length*width:0});
    }catch{return fail()}
    finally{busy=false}
  }
  // These optional fields come from an explicit history search, never from
  // passive monitoring of chat. An exact fragment is always a hard filter.
  async function find({question,fragment}={}){
    if(!ready||busy||checking||closed)return fail();
    busy=true;
    const id=retire();
    let q;
    try{
      if(!active())return fail();
      if(question===undefined&&fragment===undefined)return stop;
      if(question!==undefined&&(!worker||!accepts(question)))return stop;
      if(fragment!==undefined&&(!accepts(fragment)||[...fragment.trim()].length<2||fragment.length>96))return stop;
      const options=[];
      // Derive the date key and apply the exact constraint during the same
      // verified pass. Keep no copies of the original text in the result.
      if(!current(id,(rows,i)=>{
        if(fragment===undefined||rows.some(r=>r.text.includes(fragment.trim())))
          options.push({entry:entries[i],i,day:dayKey(rows)});
      }))return fail();
      if(options.length&&question!==undefined){
        q=await encode(worker,"query",question);
        if(!current(id))return fail();
        for(const option of options)option.score=score(option.entry.vector,q);
        options.sort((a,b)=>b.score-a.score||a.i-b.i);
      }
      if(!options.length)return freeze({state:"none",read:()=>null});
      if(options.length>3&&(question===undefined||options[2].score===options[3].score))
        return freeze({state:"refine",read:()=>null});
      // Refuse indistinguishable date cards. The host displays both complete
      // UTC dates and both origin apps, including the year.
      const cards=options.map(o=>o.day);
      if(cards.slice(0,3).some((key,n)=>cards.indexOf(key)!==n||cards.lastIndexOf(key)!==n))
        return freeze({state:"refine",read:()=>null});
      options.splice(3);
      const view=freeze({state:"options",read(){
        if(closed||id!==token||busy||checking)return null;
        const dates=[];
        if(!current(id,(rows,i)=>{
          const index=options.findIndex(o=>o.i===i);
          if(index!==-1)dates[index]=label(rows);
        })){close();return null}
        return freeze(dates);
      }});
      pending={id,view,options};
      return view;
    }catch{return fail()}
    finally{q?.fill(0);busy=false}
  }
  async function choose(view,select){
    if(!pending||pending.view!==view||typeof select!=="function"||busy||checking||closed)return stop;
    const {id,options}=pending;
    const dates=view.read();
    if(!dates||closed||id!==token)return fail();
    pending=undefined;
    busy=true;
    try{
      // Only a fresh, explicit selection by the owner. No selection,
      // default index or inferred intent is substituted by the viewer.
      const chosen=await select(dates);
      if(!current(id))return fail();
      const index=dates.indexOf(chosen);
      const next=retire();
      if(index===-1)return stop;
      const selected=options[index].i;
      return freeze({state:"quotes",read(){
        if(next!==token||busy||checking||closed)return null;
        let choice;
        if(!current(next,(rows,i)=>{if(i===selected)choice=rows})){close();return null}
        return choice??null;
      }});
    }catch{return fail()}
    finally{busy=false}
  }
  return freeze({prepare,find,choose,close});
}
