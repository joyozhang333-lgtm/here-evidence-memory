// Owner-only review. One index per verified login. No automatic conversation
// lookup, profile writes, model tool, reply or reminder. The host clears any
// rendered quotes and closes this handle and its encoder on sign-out.
import {fixedDirection} from "./coefficients.mjs";
import {personalEncoder} from "./direction.mjs";

const options=Object.freeze({maxReads:5,limit:5,maxChars:2400,diversify:true,preferSpeaker:true});
const address=({product,sessionId,turnId,at})=>({product,sessionId,turnId,at});
const key=row=>JSON.stringify(address(row));
const session=row=>JSON.stringify([row.product,row.sessionId]);
const validInput=text=>typeof text==="string"&&!!text.trim()&&text.length<=512;

export function openRecheck({reader,products,encoder,direction=fixedDirection(),isActive}) {
  if(typeof isActive!=="function")throw new TypeError("Bind one authenticated login");
  const index=reader.localFinder({products,dimensions:512,similarity:"streaming",batchSize:1,bits:2,
    encode:personalEncoder(encoder,direction),isActive});
  let closed=false,busy=false,checking=false,ticket={},current;
  function retire(){
    current=undefined;
    return ticket={};
  }
  function close(){
    if(closed)return;
    closed=true;
    retire();
    index.close();
  }
  const live=id=>!closed&&ticket===id;
  const viable=(id,receipts)=>live(id)&&receipts.every(r=>reader.isCurrent(r))&&live(id);
  function read(id){
    if(!live(id)||busy||checking||!current)return null;
    checking=true;
    try{
      const {receipts,items}=current;
      if(!viable(id,receipts)){
        if(live(id))retire();
        return null;
      }
      // A display copy cannot be retracted. The host must clear it on
      // navigation, expiry, withdrawal, new input and any failed read.
      return Object.freeze(items.map(({row,via})=>Object.freeze({...address(row),text:row.text,via})));
    }catch{close();return null}
    finally{checking=false}
  }
  const view=(id,state,reads)=>Object.freeze({state,reads,read:()=>read(id)});
  const stale=(id,reads=0)=>view(id,"stale",reads);
  function publish(id,reads,receipts,items,prompt,stage){
    if(!viable(id,receipts))return stale(id,reads);
    const handle=view(id,"ok",reads);
    current={handle,receipts,items,prompt,stage};
    return handle;
  }
  async function prepare({maxReads}){
    const id=retire();
    if(closed||busy||checking)throw Error("Review unavailable");
    busy=true;
    try{
      const result=await index.prepare({maxReads});
      if(!live(id))throw Error("Review interrupted");
      return result;
    }catch{close();throw Error("Review preparation failed")}
    finally{busy=false}
  }
  async function ask(question){
    const id=retire();
    if(closed||busy||checking)return stale(id);
    if(!validInput(question))return view(id,"refine",0);
    busy=true;
    try{
      const hit=await index.find(question,options);
      if(!live(id))return stale(id,hit.readCount);
      if(hit.state!=="ok")return view(id,hit.state,hit.readCount);
      return publish(id,hit.readCount,[hit],hit.evidence.map(row=>({row,via:"question"})),question);
    }catch{close();throw Error("Review failed")}
    finally{busy=false}
  }
  // The owner explicitly chooses "keep the first two and compare". A detail
  // is a search term they offer, never a new fact. A second lookup retires the
  // first receipt. Only its first two addresses are used to reopen missing rows.
  async function compare(first,detail){
    const prior=current,id=retire();
    if(closed||busy||checking||!prior||prior.handle!==first||!prior.prompt)return stale(id);
    busy=true;
    let reads=first.reads;
    try{
      if(!validInput(detail))return view(id,"refine",reads);
      if(!viable(id,prior.receipts))return stale(id,reads);
      const keep=prior.items.slice(0,2).map(({row})=>address(row));
      const hit=await index.find(detail+"\n"+prior.prompt,options);
      reads+=hit.readCount;
      if(!live(id))return stale(id,reads);
      if(hit.state!=="ok")return view(id,hit.state,reads);
      const receipts=[hit],items=[],seen=new Set();
      if(!viable(id,receipts))return stale(id,reads);
      let chars=0;
      for(const loc of keep){
        let row=hit.evidence.find(e=>key(e)===key(loc));
        const via=row?"both":"question";
        if(!row){
          const reopened=reader.revisit(loc,{signedIn:isActive,maxChars:options.maxChars});
          reads+=reopened.readCount;
          receipts.push(reopened);
          if(reopened.revision!==hit.revision||!viable(id,receipts))return stale(id,reads);
          row=reopened.evidence[0];
          if(!row||key(row)!==key(loc))return stale(id,reads);
        }
        if(!live(id)||chars+row.text.length>options.maxChars)return stale(id,reads);
        items.push({row,via});
        seen.add(session(row));
        chars+=row.text.length;
      }
      for(const row of hit.evidence){
        if(items.length===5)break;
        if(seen.has(session(row))||chars+row.text.length>options.maxChars)continue;
        items.push({row,via:"detail"});
        chars+=row.text.length;
        seen.add(session(row));
      }
      if(reads>12)throw Error("Read budget exceeded");
      return publish(id,reads,receipts,items,undefined,"compared");
    }catch{close();throw Error("Comparison failed")}
    finally{busy=false}
  }
  // Supply a trusted host UI callback, never an answer model. Positions are
  // zero based. A choice relates two quotes for this review only. It makes
  // no claim about chronology, outcomes or the person's current wishes.
  async function choose(compared,requestChoice){
    const prior=current,id=retire();
    if(closed||busy||checking||prior?.stage!=="compared"||prior.handle!==compared)return stale(id);
    const reads=compared.reads,deny=()=>view(id,"unconfirmed",reads);
    if(typeof requestChoice!=="function")return deny();
    busy=true;
    try{
      if(!viable(id,prior.receipts))return stale(id,reads);
      const shown=Object.freeze(prior.items.map(({row})=>Object.freeze({...address(row),text:row.text})));
      const answer=await requestChoice(shown);
      if(!viable(id,prior.receipts))return stale(id,reads);
      if(!Array.isArray(answer)||answer.length!==2)return deny();
      const a=answer[0],b=answer[1];
      if(a===b||![a,b].every(i=>Number.isSafeInteger(i)&&i>=0&&i<prior.items.length))return deny();
      return publish(id,reads,prior.receipts,[prior.items[a],prior.items[b]],undefined,"selected");
    }catch{close();throw Error("Selection failed")}
    finally{busy=false}
  }
  return Object.freeze({prepare,ask,compare,choose,close});
}
