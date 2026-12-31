import type {AgentRecord} from "./rank.js";
import type {Recall} from "./agent.js";
import {rankSources,rerank,type SearchWeights} from "./retrieval.js";
import {normalized,PackedPassages,type LocalVector,type Similarity} from "./packing.js";

export type EncodeLocal = (batch:Readonly<{
  kind:"passage"|"query";texts:readonly string[];
}>) => readonly LocalVector[] | Promise<readonly LocalVector[]>;

export type LocalFinderOptions = Readonly<{
  /** Explicit, nonempty set of source products. All must remain granted. */
  products:readonly string[];
  /** Synchronous authenticated login check bound to this user AND this login. */
  isActive:()=>boolean;
  /** Trusted on-device encoder. Do not forward passages to another service. */
  encode:EncodeLocal;
  dimensions:number;
  batchSize?:number;
  /** Defaults to 4 bits. 2 bits is experimental for dense 384/512-wide embeddings. */
  bits?:2|4;
  /** Default cosine. Adaptive and streaming are experimental for 384/512
   * dimensions. Streaming defaults to one passage per local encoding batch. */
  similarity?:Similarity;
  /** Fixed inclusive UTC observation window. No date inference from query text. */
  since?:number;
  asOf?:number;
  /** Opt in to encrypted checkpoints on supported stores. Use a stable,
   * versioned model, tokenizer and preprocessing identifier. No auto-save. */
  snapshot?:Readonly<{encoderId:string;maxBytes:number}>;
}>;
export type FinderBuild = Readonly<{
  state:"ok"|"stale"|"refine";
  /** Original rows reserved, even if omitted by the fixed time window. */
  readCount:number;
  added:number;
  restored:number;
  indexed:number;
  /** Allocated numeric arrays only. Excludes encoder, source store and runtime overhead. */
  arrayBytes:number;
}>;
export type LocalFindOptions = Readonly<{
  maxReads:number;
  limit?:number;
  maxChars?:number;
  /** Keep up to two independently ranked hits in a product/session. The
   * global limit, character and read budgets still count individual turns.
   * Unlike findSessions, this preserves the local ranking, including ties. */
  turnsPerSession?:1|2;
  /** Optional second pass. Only the already opened turns contribute BM25
   * and session statistics. No extra source reads or encoder calls. */
  weights?:SearchWeights;
  /** Reserve some space for less repetitive leads in a streaming index.
   * No additional encoder calls, snapshot bytes or original reads. */
  diversify?:boolean;
  /** For a question about the speaker's own actions. Move probable
   * third-person reports later in the selected list. This is a heuristic,
   * not an identity check. Do not use it to authorize a fact. */
  preferSpeaker?:boolean;
}>;
export type FinderCheckpoint = Readonly<{state:"ok"|"stale"|"refine";bytes:number}>;
export type LocalFinder = Readonly<{
  /** Explicit warm-up. Call again after new turns to encode additions only. */
  prepare:(options:Readonly<{maxReads:number}>)=>Promise<FinderBuild>;
  /** Historical leads for explicit review. Another search retires the previous receipt. */
  find:(query:string,options:LocalFindOptions)=>Promise<Recall>;
  /** Explicitly replace the saved snapshot for this reader in this scope. */
  save:()=>FinderCheckpoint;
  /** Remove the matching saved copy. Live in-process vectors remain until close. */
  dropSaved:()=>FinderCheckpoint;
  /** Call on logout, disconnect, account switch, revocation or timeout. */
  close:()=>void;
}>;
export type LocalRead = Readonly<{after:number}|{pick:readonly number[]}>;
export type LocalRows = {
  /** Count of all permitted rows, including those before "after". */
  count:number;
  rows:{pointer:number;record:AgentRecord}[];
};
export type LocalSnapshot = Readonly<{
  encoder:string;
  maxBytes:number;
  products:readonly string[];
  op:"load"|"save"|"drop";
  bytes?:Uint8Array;
}>;
type Captured = {
  revision:number;
  products:string[];
  permitted:()=>boolean;
  count:()=>number;
  read:(request:LocalRead,charge:(n:number)=>void)=>LocalRows|undefined;
  track:(value:Recall,query:string,since:number,asOf:number,maxChars:number,count:number,valid:()=>boolean)=>void;
  snapshot?:(request:LocalSnapshot)=>Uint8Array|boolean;
  clock:()=>number;
  blocked:(query:string)=>"private"|"refine"|undefined;
  admit:(row:AgentRecord)=>boolean;
  unregister:()=>void;
};
function positive(x:number) {
  if(!Number.isSafeInteger(x)||x<=0)throw new RangeError("Expected a positive integer");
  return x;
}
function date(x:number){
  if(!Number.isSafeInteger(x)||x<0||x>8640000000000000)throw new RangeError("Invalid timestamp");
  return x;
}
const over=Symbol("local read budget");
function budget(max:number){
  const cap=max===0?0:positive(max);
  let used=0;
  return {
    charge(n:number){
      if(!Number.isSafeInteger(n)||n<0||n>cap-used)throw over;
      used+=n;
    },
    get used(){return used;}
  };
}

// Explicit opt-in, limited to transparent sentence openings. A reference
// to a relative inside a first-person statement is not a subject change.
const startsWithOther=/^(?:(?:上次|昨天|上周|今天|现在|后来|之前|那天|这回|其实|不过|最近|但是)[，, ]*)?(?:(?:我的?|我们家|朋友的|她的|他的|一个|隔壁|那位|小|老)?(?:朋友|同事|同学|室友|同桌|老师|同伴|伴侣|家人|对象|老公|老婆|太太|丈夫|妻子|邻居|师兄|师姐|姐姐|哥哥|妹妹|弟弟|[堂表][兄弟姐妹哥]|爸(?:爸)?|妈(?:妈)?|父亲|母亲|爷爷|奶奶|外婆|外公|姑姑|叔叔|舅舅|阿姨|女儿|儿子|侄子|外甥|他|她)(?!们?和我|跟我|陪我|问我|让我|帮我|对我说|[，,])|[^，,。！？ ]{1,5}的(?:哥哥|弟弟|妈妈|爸爸|姐姐|妹妹|女儿|儿子))/u;
const thirdParty=/^(?:(?:yesterday|last (?:night|week)|today|now|later|actually)[, ]+)?(?:(?:my|our|her|his|their|a|the) (?:friend|colleague|coworker|roommate|classmate|partner|wife|husband|cousin|sister|brother|mum|mom|mother|dad|father|grandma|grandpa|aunt|uncle|nephew|niece|child|daughter|son|neighbou?r)|he|she|they)\b(?! (?:and I|helped me|asked me|told me)\b)/iu;
function likelyOther(r:AgentRecord){
  const start=r.text.slice(0,128).normalize("NFKC").trimStart();
  return startsWithOther.test(start)||thirdParty.test(start);
}

export function createLocalFinder(host:Captured,options:LocalFinderOptions):LocalFinder {
  const {encode,isActive,dimensions,similarity="cosine",batchSize=similarity==="streaming"?1:32,bits=4}=options;
  const since=date(options.since??0),asOf=date(options.asOf??8640000000000000);
  if(typeof encode!=="function"||typeof isActive!=="function")throw new TypeError("Provide local encoding and a login check");
  if(positive(dimensions)>4096||dimensions%2||positive(batchSize)>512||asOf<since||
     (similarity!=="cosine"&&similarity!=="adaptive"&&similarity!=="streaming")||(bits!==2&&bits!==4)||
     ((similarity!=="cosine"||bits===2)&&dimensions!==384&&dimensions!==512))
    throw new RangeError("Invalid local finder settings");
  const persist=options.snapshot===undefined?undefined:{...options.snapshot};
  if(persist){
    const name=persist.encoderId;
    if(typeof name!=="string"||!name||name.length>256||name.trim()!==name||/[\u0000-\u001f\u007f]/u.test(name)||
       !Number.isSafeInteger(persist.maxBytes)||persist.maxBytes<=0||persist.maxBytes>64*1024*1024)throw new RangeError("Invalid local snapshot settings");
    if(!host.snapshot)throw new Error("LOCAL_SNAPSHOT_UNAVAILABLE");
  }
  // Bump the format on any admission, packing, or pointer-contract change.
  const schema=similarity==="streaming"?"finder/stream/1/"+bits:bits===4?"finder/2":"finder/two/1";
  const encoder=JSON.stringify([schema,persist?.encoderId,dimensions,similarity,since,asOf,host.products,
    ...(similarity==="streaming"?[batchSize]:[])]);
  function checkpoint(op:LocalSnapshot["op"],bytes?:Uint8Array){
    if(!persist||!host.snapshot)throw new Error("LOCAL_SNAPSHOT_UNAVAILABLE");
    return host.snapshot({encoder,products:host.products,maxBytes:persist.maxBytes,op,bytes});
  }
  const index=new PackedPassages(dimensions,similarity,bits);
  let last=0,total=0,latest=0,restoring=0,ready=false,busy=false,closed=false,checking=false;
  let ticket:object={};
  function close(){
    if(closed)return;
    closed=true;ticket={};index.clear();host.unregister();
  }
  function active(){
    if(closed||checking)return false;
    checking=true;
    try{
      const ok:unknown=isActive();
      if(ok instanceof Promise)void ok.catch(()=>{});
      if(ok===true&&!closed&&host.permitted()&&!closed)return true;
    }catch{ /* A failed login check retires this handle. */ }
    finally{checking=false;}
    close();return false;
  }
  function current(n:number){
    return !closed&&host.clock()>=latest&&active()&&host.count()===n&&host.permitted()&&!closed;
  }
  function validRow(row:AgentRecord,now:number){
    return host.products.includes(row.product)&&Number.isSafeInteger(row.at)&&row.at>=since&&
      row.at<=asOf&&row.at<=now&&host.admit(row);
  }
  async function run(kind:"passage"|"query",texts:string[],valid:()=>boolean){
    if(!valid())return;
    const vectors:Float32Array[]=[];
    try{
      const encoded=await encode(Object.freeze({kind,texts:Object.freeze(texts)}));
      if(!valid())return;
      if(!Array.isArray(encoded)||encoded.length!==texts.length)throw new Error();
      for(let i=0;i<texts.length;i++)vectors.push(normalized(encoded[i],dimensions));
      if(valid())return vectors;
    }catch{
      for(const v of vectors)v.fill(0);
      if(!valid())return;
      // Never propagate an exception that could contain originals or model inputs.
      throw new Error("LOCAL_ENCODING_FAILED");
    }
    for(const v of vectors)v.fill(0);
  }
  async function prepare({maxReads}:{maxReads:number}):Promise<FinderBuild>{
    const meter=budget(maxReads);
    const empty=(state:FinderBuild["state"]):FinderBuild=>Object.freeze({
      state,readCount:meter.used,added:0,restored:0,indexed:0,arrayBytes:0
    });
    if(busy)return empty("refine");
    busy=true;
    const data:Float32Array[]=[];
    let finish:((commit:boolean)=>void)|undefined,success=false;
    try{
      if(!active())return empty("stale");
      const now=host.clock();
      if(!active())return empty("stale");
      if(persist&&!ready&&!restoring){
        const saved=checkpoint("load");
        if(saved===false)return empty("stale");
        if(saved instanceof Uint8Array){
          try{
            if(saved.byteLength>persist.maxBytes)throw new Error("INVALID_LOCAL_INDEX");
            ({total,last,latest}=index.restore(saved));
            restoring=index.length;
          }catch{close();throw new Error("INVALID_LOCAL_INDEX");}
          finally{saved.fill(0);}
        }
      }
      if(now<latest)return empty("stale");
      const batch=host.read({after:last},meter.charge);
      if(!batch||batch.count!==total+batch.rows.length||meter.used!==batch.rows.length)return empty("stale");
      const {count,rows}=batch;
      const refs:number[]=[],texts:string[]=[];
      let tail=last,maxTime=latest;
      for(const {pointer,record} of rows){
        if(!Number.isSafeInteger(pointer)||pointer<=tail||record.at>now)return empty("stale");
        tail=pointer;
        if(!validRow(record,now))continue;
        refs.push(pointer);texts.push(record.text);maxTime=Math.max(maxTime,record.at);
      }
      const valid=()=>host.clock()>=maxTime&&current(count);
      function pack(ids:number[],vectors:Float32Array[]){
        try{index.append(ids,vectors);}catch{close();throw new Error("LOCAL_INDEX_FAILED");}
      }
      if(similarity==="streaming"&&texts.length>batchSize)finish=index.startAppend();
      for(let i=0;i<texts.length;i+=batchSize){
        const part=await run("passage",texts.slice(i,i+batchSize),valid);
        if(!part)return empty("stale");
        if(finish){
          try{
            if(closed)return empty("stale");
            pack(refs.slice(i,i+part.length),part);
          }
          finally{for(const vector of part)vector.fill(0);}
        }else data.push(...part);
      }
      if(!valid())return empty("stale");
      if(!finish)pack(refs,data);
      success=true;
      last=tail;total=count;latest=maxTime;ready=true;
      const restored=restoring;restoring=0;
      return Object.freeze({state:"ok",readCount:meter.used,added:refs.length,restored,indexed:index.length,arrayBytes:index.bytes});
    }catch(e){
      if(e===over)return empty(active()?"refine":"stale");
      throw e;
    }finally{
      // close() has already erased the whole index. Never revive its prefix.
      finish?.(success||closed);
      for(const v of data)v.fill(0);
      busy=false;
    }
  }
  async function find(query:string,options:LocalFindOptions):Promise<Recall>{
    const call=ticket={};
    const limit=positive(options.limit??5),maxChars=positive(options.maxChars??2400);
    const maxReads=positive(options.maxReads),meter=budget(maxReads);
    const revision=host.revision,depth=options.turnsPerSession;
    const {diversify=false,preferSpeaker=false}=options;
    if(typeof diversify!=="boolean"||typeof preferSpeaker!=="boolean")throw new TypeError("Expected boolean retrieval options");
    if(diversify&&similarity!=="streaming")throw new RangeError("Diversification requires a streaming index");
    if(depth!==undefined&&depth!==1&&depth!==2)throw new RangeError("Expected one or two turns per session");
    const weights=options.weights===undefined?undefined:{...options.weights};
    if(weights)rankSources([],"validate",{weights});
    const empty=(state:Recall["state"]):Recall=>Object.freeze({
      state,revision,evidence:Object.freeze([]),scanned:0,readCount:meter.used,omittedForBudget:0
    });
    const blocked=host.blocked(query);
    if(blocked)return empty(blocked);
    if(busy)return empty("refine");
    busy=true;
    let q:Float32Array|undefined;
    try{
      if(!active())return empty("stale");
      if(!ready)return empty("refine");
      const count=total;
      const valid=()=>call===ticket&&current(count)&&call===ticket;
      if(!valid())return empty("stale");
      const now=host.clock();
      if(!index.length){
        const result=empty("ok");
        if(!valid())return empty("stale");
        host.track(result,query,since,Math.min(asOf,now),maxChars,count,valid);
        return result;
      }
      const vectors=await run("query",[query],valid);
      if(!vectors)return empty("stale");
      q=vectors[0];
      const neighbors=diversify?index.diverse(q,maxReads):index.nearest(q,maxReads);
      const pointers=neighbors.map(x=>x.ref);
      if(!valid())return empty("stale");
      const batch=host.read({pick:pointers},meter.charge);
      if(!batch||batch.count!==count||batch.rows.length!==pointers.length||meter.used!==pointers.length)
        return empty("stale");
      let ordered=batch.rows.map(r=>r.record);
      for(const [i,{pointer,record}] of batch.rows.entries()){
        if(pointer!==pointers[i]||!validRow(record,now))return empty("stale");
      }
      if(weights){
        // Accept every neighbor *as a lead*. Rerank with the unclipped relative
        // score, whose query-dependent constant cancels in pair comparisons.
        const scores=new Map(ordered.map((row,i)=>[row,neighbors[i].score]));
        const hits=rankSources(ordered,query,{weights,semanticScore:()=>1});
        ordered=rerank(hits,hits.map(h=>scores.get(h.record)!),weights).map(h=>h.record);
      }
      const sessions=new Map<string,number>(),evidence:AgentRecord[]=[];
      let chars=0,eligible=0;
      for(const record of ordered){
        const session=JSON.stringify([record.product,record.sessionId]);
        const previous=sessions.get(session)??0;
        if(previous>=(depth??1))continue;
        sessions.set(session,previous+1);
        eligible++;
        if(evidence.length>=limit||chars+record.text.length>maxChars)continue;
        chars+=record.text.length;
        evidence.push(Object.freeze({...record}));
      }
      // Reorder only the chosen set. A false positive should not evict
      // a source, silently increase prompt size, or hide someone's words.
      if(preferSpeaker)evidence.sort((a,b)=>Number(likelyOther(a))-Number(likelyOther(b)));
      if(!valid())return empty("stale");
      const result:Recall=Object.freeze({
        state:"ok",revision,evidence:Object.freeze(evidence),scanned:batch.rows.length,readCount:meter.used,
        scored:index.length,omittedForBudget:eligible-evidence.length
      });
      host.track(result,query,since,Math.min(asOf,now),maxChars,count,valid);
      return result;
    }catch(e){
      if(e===over)return empty(active()?"refine":"stale");
      throw e;
    }finally{q?.fill(0);busy=false;}
  }
  function commit(op:"save"|"drop"):FinderCheckpoint {
    const result=(state:FinderCheckpoint["state"],bytes=0):FinderCheckpoint=>Object.freeze({state,bytes});
    if(!persist)throw new Error("LOCAL_SNAPSHOT_UNAVAILABLE");
    if(busy)return result("refine");
    busy=true;
    let payload:Uint8Array|undefined;
    try{
      if(!active())return result("stale");
      if(op==="save"){
        if(!ready||!index.length||index.savedBytes>persist.maxBytes)return result("refine");
        if(!current(total))return result("stale");
        payload=index.serialize(total,last,latest);
      }
      if(checkpoint(op,payload)!==true||!active())return result("stale");
      return result("ok",payload?.byteLength);
    }finally{payload?.fill(0);busy=false;}
  }
  return Object.freeze({prepare,find,close,save:()=>commit("save"),dropSaved:()=>commit("drop")});
}
