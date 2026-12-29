// An owner-facing host example for MeetAnew 0.7.0-rc.3. The authenticated
// host supplies one unchanged login, one scope and a direct, bidirectional
// index of author-selected replies. Neither callbacks nor addresses are tools.
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const instant=n=>integer(n)&&n<=8640000000000000;
const id=s=>typeof s==="string"&&s.trim()===s&&s.length>0&&s.length<=256&&!/[\u0000-\u001f\u007f]/u.test(s);
const sync=value=>{
  if(value instanceof Promise){void value.catch(()=>{});throw Error("Expected synchronous host metadata");}
  return value;
};
export const address=({product,sessionId,turnId,at})=>Object.freeze({product,sessionId,turnId,at});
const sameKey=(a,b)=>a.product===b.product&&a.sessionId===b.sessionId&&a.turnId===b.turnId;
const same=(a,b)=>sameKey(a,b)&&a.at===b.at;
const display=({product,at,text})=>Object.freeze({product,at,text});

// The caller must version edits and authorization changes, and close the
// handle before a logout or account/app switch. Never reuse an ID after edits.
export function replyReader({memory,identity,products,signedIn,version,resolve,clock=Date.now,
  since=0,asOf=8640000000000000,index}){
  if(!Array.isArray(products)||!products.length||!products.every(id)||
     new Set(products).size!==products.length||!instant(since)||!instant(asOf)||asOf<since||
     ![signedIn,version,resolve,clock].every(f=>typeof f==="function"))throw RangeError("Invalid reply reader");
  const {tenantId,userId,space="default",product}=identity;
  if(![tenantId,userId,space,product].every(id))throw RangeError("Invalid login");
  const login=Object.freeze({tenantId,userId,space,product});
  const inside=v=>v?.tenantId===tenantId&&v?.userId===userId&&v?.space===space;
  const sources=[...products];
  let closed=false,checking=false,testing=false,ticket,activeIndex;
  function close(){
    closed=true;ticket=undefined;activeIndex?.close();
  }
  function active(){
    if(closed||checking){close();return false;}
    checking=true;
    try{if(sync(signedIn(login))===true&&!closed)return true;}
    catch{ /* retire */ }
    finally{checking=false;}
    close();return false;
  }
  if(!active())throw Error("Login required");
  const reader=memory.forProduct(login);
  const grant=reader.status();
  if(!grant.enabled)throw Error("Reader disabled");
  // Pin only product names for this policy revision, never the text or a
  // permission decision across requests. Validate live SDK receipts at each
  // boundary. Host liveness checks must be fast synchronous local reads.
  const allowed=new Set(sources.filter(name=>name===product||
    memory.forProduct({...login,product:name}).status().enabled));
  const generation=sync(version(login));
  if(!integer(generation))throw Error("Expected a monotone source version");
  function valid(){
    if(testing||!active()){close();return false;}
    testing=true;
    try{
      if(sync(version(login))===generation&&active())return true;
    }
    catch{ /* retire */ }
    finally{testing=false;}
    close();return false;
  }
  if(!valid())throw Error("Login required");
  const finder=index?reader.localFinder({...index,products:sources,since,asOf,isActive:valid}):null;
  activeIndex=finder;
  // The trusted resolver returns a unique, still-visible edge in either
  // direction. Its revision covers both messages, order and mutual visibility.
  const eligible=(t,through)=>id(t.sessionId)&&id(t.turnId)&&allowed.has(t.product)&&
    instant(t.at)&&t.at>=since&&t.at<=through;
  function resolveAt(origin,through){
    const answer=sync(resolve(login,address(origin)));
    if(!answer)return;
    const {parent,reply}=answer;
    if(!inside(parent)||!inside(reply))return;
    const a=address(parent),b=address(reply);
    if(!eligible(a,through)||!eligible(b,through))return;
    if(a.at>=b.at||sameKey(a,b))return;
    return same(a,origin)?b:same(b,origin)?a:undefined;
  }
  function paired(from,through,test){
    if(!test())return;
    const to=resolveAt(from,through);
    if(!to||!test())return;
    const back=resolveAt(to,through);
    return back&&same(back,from)&&test()?to:undefined;
  }

  const unavailable=(state,reads=0)=>Object.freeze({state,reads:()=>reads,read:()=>null,open:()=>false});
  function start(maxChars){
    const request=ticket={};
    if(!integer(maxChars)||maxChars<1||maxChars>24000)throw RangeError("Invalid character budget");
    if(!valid())return;
    const now=sync(clock());
    if(instant(now)&&valid()&&ticket===request&&reader.status().revision===grant.revision)return {request,now,through:Math.min(asOf,now),maxChars};
  }
  async function search(query,{leads=4,maxChars=2400}={}){
    const frame=start(maxChars);
    if(!frame)return unavailable("stale");
    if(!finder||typeof query!=="string"||!integer(leads)||leads<1||leads>12)
      throw RangeError("Missing index or invalid search");
    const hits=await finder.find(query,{maxReads:leads,limit:leads,maxChars});
    return view(frame,hits);
  }
  // For an explicit original selected by the owner in an authenticated
  // document list. The host supplies the row, never an address from a model.
  function inspect(selection,{maxChars=2400}={}){
    const frame=start(maxChars);
    if(!frame)return unavailable("stale");
    if(!inside(selection))return unavailable("refine");
    const from=address(selection);
    if(!eligible(from,frame.through))return unavailable("refine");
    if(!valid()||ticket!==frame.request)return unavailable("stale");
    const hits=reader.revisit(from,{signedIn:()=>valid()&&ticket===frame.request,maxChars});
    if(hits.state==="ok"&&(hits.evidence.length!==1||!same(hits.evidence[0],from)))
      return unavailable("refine",hits.readCount);
    return view(frame,hits);
  }
  function view({request,through,now,maxChars},hits){
    let count=hits.readCount??0;
    if(ticket!==request||!valid())return unavailable("stale",count);
    if(hits.state!=="ok")return unavailable(hits.state,count);
    if(hits.revision!==grant.revision)return unavailable("stale",count);
    let retired=false,busy=false;
    const tried=new Set(),opened=new Map();
    let remaining=maxChars-hits.evidence.reduce((n,row)=>n+row.text.length,0);
    const current=()=>{
      if(retired||request!==ticket||!valid())return false;
      const t=sync(clock());
      return instant(t)&&t>=now&&request===ticket&&!retired&&!closed;
    };
    function live(){
      if(!current())return false;
      for(const [i,item] of opened){
        const to=paired(hits.evidence[i],through,current);
        if(!to||!same(to,item.row))return false;
      }
      for(const {receipt} of opened.values())
        if(receipt!==hits&&!reader.isCurrent(receipt))return false;
      return hits.evidence.every(r=>eligible(r,through))&&current()&&reader.isCurrent(hits)&&
        request===ticket&&!retired&&!closed;
    }
    function guarded(work,fail,mutating=false){
      if(busy||retired){retired=true;return fail;}
      busy=true;
      try{
        if(live()){
          const value=work();
          // Reading only copies frozen strings, with no callbacks.
          if(!mutating||live())return value;
        }
      }catch{ /* no exception detail or partial result crosses this boundary */ }
      finally{busy=false;}
      retired=true;return fail;
    }
    // The only input from the UI is a position in THIS search. No arbitrary
    // target ID, no chain, at most one attempted extra read per original.
    function open(i){
      return guarded(()=>{
        if(!integer(i)||i>=hits.evidence.length||tried.has(i))return false;
        tried.add(i);
        const from=hits.evidence[i],to=paired(from,through,current);
        if(!to||!current()||!reader.isCurrent(hits))return false;
        const matches=row=>!from.factKey||!row.factKey||from.factKey===row.factKey;
        // If both ends are on screen already, reference the second position
        // rather than opening or charging for it twice.
        const j=hits.evidence.findIndex(row=>same(to,row));
        if(j>=0){
          if(!matches(hits.evidence[j]))return false;
          opened.set(i,{receipt:hits,row:hits.evidence[j],j});
          return true;
        }
        if(remaining<=0)return false;
        // Reserve the extra read even if the store subsequently throws.
        count++;
        const other=reader.revisit(to,{signedIn:current,maxChars:remaining});
        if(other.readCount===0)count--;
        if(other.state!=="ok"||other.revision!==hits.revision||other.readCount!==1||
           other.evidence.length!==1)return false;
        const row=other.evidence[0];
        if(!same(row,to)||row.text.length>remaining||!matches(row))return false;
        // The final live() must attest this exact reciprocal edge again.
        remaining-=row.text.length;
        opened.set(i,{receipt:other,row});
        return true;
      },false,true);
    }
    function read(){
      return guarded(()=>Object.freeze(hits.evidence.map((entry,i)=>{
        const other=opened.get(i);
        return Object.freeze({original:display(entry),...(other?{
          relation:entry.at<other.row.at?"response":"in-reply-to",
          ...(other.j===undefined?{other:display(other.row)}:{otherIndex:other.j})
        }:{})});
      })),null);
    }
    return Object.freeze({state:"ok",reads:()=>count,read,open});
  }
  return Object.freeze({
    ...(finder?{prepare:options=>{ticket=undefined;return finder.prepare(options);},search}:{}),
    inspect,close
  });
}
