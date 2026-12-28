/** Cross-session agent memory. Identities, consent decisions and times come from the trusted host. */
import { rankMemories, type AgentRecord } from "./rank.js";
export { rankMemories, type AgentRecord } from "./rank.js";

import {rankSources, type SearchOptions} from "./retrieval.js";
import {renderEvidence, traceSources, briefSources, type Brief, type BriefOptions, type Trace, type TraceOptions} from "./trace.js";
export {defaultSearchWeights, type SearchOptions, type SearchWeights} from "./retrieval.js";
export {extractSignals, type Signal, type Trace, type TraceOptions, type TraceReason, type Observation, type Brief, type BriefOptions, type Thread} from "./trace.js";

export interface MemoryPolicy { revision: number; products: string[]; erasedThrough?: number }
export type MemoryMutation =
  | { kind: "append"; record: AgentRecord }
  | { kind: "grant" | "clear" | "revoke"; product: string; at?: number }
  | { kind: "forget"; product: string; sessionId: string; turnId: string; at?: number }
  | { kind: "forgetTopic"; factKey: string; at: number }
  | { kind: "link"; factKey: string | null; at: number;
      // An owner-selected subset of whole turns from the same live read.
      targets: readonly Pick<AgentRecord,"product"|"sessionId"|"turnId">[];
      permitted: readonly string[]; count: number }
  | { kind: "purge" };
export type WriteResult = "ok" | "duplicate" | "stale" | "conflict";
export interface MemoryStore {
  policy(scope: string): MemoryPolicy;
  list(scope: string, products: readonly string[]): AgentRecord[];
  /** One authorized snapshot. count includes ALL permitted turns, even outside the requested topics. */
  listTopics?(scope:string, products:readonly string[], topics:readonly string[]):
    {records:AgentRecord[];count:number};
  /** Optional fast count for checking additions during generation. Same visibility as list(). */
  count?(scope: string, products: readonly string[]): number;
  /** Compare the revision and apply in ONE transaction. Never recycle a revision on erasure. */
  apply(scope: string, expected: number, mutation: MemoryMutation): WriteResult;
}
export interface AgentIdentity { tenantId: string; userId: string; product: string; space?: string }
export interface AgentTurn {
  sessionId: string; turnId: string; text: string; at?: number; factKey?: string;
  role?: "user"; private?: boolean;
}
export type RecallOptions = NonNullable<Parameters<typeof rankMemories>[2]> & {
  maxChars?: number; products?: readonly string[];
};
export interface Recall {
  readonly state: "ok" | "disabled" | "private" | "stale";
  readonly revision: number;
  readonly evidence: readonly Readonly<AgentRecord>[];
  readonly scanned: number;
  readonly omittedForBudget: number;
}
/** Trusted local scorer. May see all permitted text in the requested time and product scope. */
export type BatchScorer = (batch: Readonly<{question:string; passages:readonly string[]}>) =>
  readonly number[] | Promise<readonly number[]>;
export type AsyncSearchOptions = Omit<SearchOptions,"semanticScore"> & {
  /** Number of texts passed to the scorer at once. Default 32. */
  batchSize?:number;
};
export type EvidenceReviewer = (input: Readonly<{
  question:string;
  candidates:readonly Readonly<{index:number;at:number;text:string}>[];
}>) => readonly number[] | Promise<readonly number[]>;
export interface Review extends Recall {
  readonly reason: "selected" | "insufficient" | "unavailable" | "invalid" | "stale";
}
export interface MemoryOptions {
  store?: MemoryStore;
  clock?: () => number;
  /** A host can reject additional material, never override explicit opt-out. */
  allow?: (record: Readonly<AgentRecord>) => boolean;
}

function id(value: string): string {
  if (typeof value !== "string" || !value || value.trim() !== value || value.length > 256 ||
      /[\u0000-\u001f\u007f]/u.test(value)) throw new TypeError("Expected a non-empty identifier");
  return value;
}
function time(ms: number) {
  if (!Number.isSafeInteger(ms) || ms < 0 || ms > 8640000000000000) throw new RangeError("Invalid timestamp");
  return ms;
}
function positive(n: number) {
  if (!Number.isSafeInteger(n) || n < 1) throw new RangeError("Expected a positive integer");
  return n;
}
function source(row: Pick<AgentRecord, "product" | "sessionId" | "turnId">) {
  return JSON.stringify([row.product, row.sessionId, row.turnId]);
}
const refuse = /(?:别|不要|不必|不用|不想|不准|不允许|拒绝|不希望|禁止|请勿|不能|停止).{0,12}(?:记|分享|保存|共享|记录|同步|保留|传给|记入|泄露)|只告诉你|只限本次|保密|不外传|忘掉|请忘记|(?:donot|don['’]?t|never|stop|avoid)(?:ever|please)?(?:remember|save|keep|share|retain|record|store|memorize|log|sync|usemymemor)|offtherecord|forgetthis/u;
const restricted = /(?:别|不要|不愿|不许|请勿|禁止|不能|不希望|不允许|不想|不必|不可以|不用).{0,18}(?:告诉|传给|同步|带到|看到|知道|留存|外传|透露|发给|共享|告知|存下来|用到)|仅限|只(?:能|想|可以)?(?:限|留在|放在|在这里|在这次|在本次|在这个|给你|告诉你)|不外传|不记入|私下说|就咱俩|仅本次|就这一次|这次不要用|(?:donot|don['’]?t|never|pleaseavoid).{0,14}(?:tell|disclose|share|remember|save|store|keep|record|retain|sync|log|usememory)|(?:between(?:thetwoof)?us|justbetweenyouandme|offtherecord|(?:stay|keep(?:this|it)?|remain)private|(?:this|one)(?:chat|session|conversation|app)only|only(?:for|in)this(?:chat|session|conversation|app)|no(?:memory|sharing|recording))/u;
const sensitive = /验证码|银行卡|密码|身份证|私钥|口令|\d{7}|@[^\s@]+\.\S+|https?:\/\/|(?:api[ _-]?key|password|passcode|secret[ _-]?key|bearer\s|private[ _-]?key)/iu;
function privateText(text: string) {
  if (typeof text !== "string") throw new TypeError("Expected text");
  const plain = text.normalize("NFKC").toLowerCase();
  const compact = plain.replace(/[\s\u200b-\u200f\ufeff]/gu, "");
  return !compact || refuse.test(compact) || restricted.test(compact) || sensitive.test(plain);
}

/** Ephemeral store for tests, browser demos and short-lived agents. */
export function createMemoryStore(): MemoryStore {
  type Bucket = { revision: number; erasedThrough?: number; products: Set<string>; rows: Map<string, AgentRecord> };
  const buckets = new Map<string, Bucket>();
  return {
    policy(scope) {
      const b = buckets.get(scope);
      return { revision: b?.revision ?? 0, products: [...(b?.products ?? [])].sort(),...(b?.erasedThrough===undefined?{}:{erasedThrough:b.erasedThrough}) };
    },
    list(scope, products) {
      const b = buckets.get(scope);
      if (!b) return [];
      const allowed = new Set(products.filter(p => b.products.has(p)));
      return [...b.rows.values()].filter(row => allowed.has(row.product)).map(row => ({...row}));
    },
    count(scope, products) {
      const b = buckets.get(scope);
      if (!b) return 0;
      const allowed = new Set(products.filter(p => b.products.has(p)));
      let total = 0;
      for (const row of b.rows.values()) if (allowed.has(row.product)) total++;
      return total;
    },
    apply(scope, expected, m) {
      const b: Bucket = buckets.get(scope) ?? { revision: 0, products: new Set(), rows: new Map() };
      if (b.revision !== expected) return "stale";
      if (m.kind === "append") {
        const row = m.record;
        if (!b.products.has(row.product)) return "stale";
        const key = source(row);
        const old = b.rows.get(key);
        if (old) return old.text === row.text && old.factKey === row.factKey ? "duplicate" : "conflict";
        b.rows.set(key, {...row});
        return "ok";
      }
      if (b.revision >= Number.MAX_SAFE_INTEGER) throw new RangeError("Revision exhausted");
      if (m.kind==="link") {
        const allowed=new Set(m.permitted.filter(name=>b.products.has(name)));
        let count=0;
        for(const row of b.rows.values())if(allowed.has(row.product))count++;
        if(count!==m.count||!m.targets.length)return "stale";
        if(m.factKey!==null) id(m.factKey);
        const edits:AgentRecord[]=[];
        for(const target of m.targets){
          const row=b.rows.get(source(target));
          if(!row||!allowed.has(row.product))return "stale";
          if(m.factKey!==null && row.factKey!==undefined && row.factKey!==m.factKey)return "conflict";
          if(m.factKey===null && row.factKey===undefined)return "conflict";
          edits.push(row);
        }
        if(m.factKey===null)b.erasedThrough=Math.max(b.erasedThrough??0,time(m.at));
        for(const row of edits) {
          if(m.factKey===null)delete row.factKey;
          else row.factKey=m.factKey;
        }
      }
      if ((m.kind==="clear"||m.kind==="revoke"||m.kind==="forget"||m.kind==="forgetTopic") && m.at!==undefined)
        b.erasedThrough=Math.max(b.erasedThrough??0,time(m.at));
      if (m.kind === "purge") { b.products.clear(); b.rows.clear(); delete b.erasedThrough; }
      else if (m.kind === "forgetTopic") {
        for (const [key,row] of b.rows) if (row.factKey === m.factKey) b.rows.delete(key);
      }
      else if (m.kind === "forget") b.rows.delete(source(m));
      else if (m.kind === "grant") b.products.add(m.product);
      else if (m.kind === "clear" || m.kind === "revoke") {
        if (m.kind === "revoke") b.products.delete(m.product);
        for (const [key, row] of b.rows) if (row.product === m.product) b.rows.delete(key);
      } else if (m.kind!=="link") throw new TypeError("Invalid mutation");
      b.revision++;
      buckets.set(scope, b);
      return "ok";
    }
  };
}

export function createAgentMemory({store = createMemoryStore(), clock = Date.now, allow}: MemoryOptions = {}) {
  function identity(i: Omit<AgentIdentity, "product">) {
    return JSON.stringify(["hem/1", id(i.tenantId), id(i.userId), id(i.space === undefined ? "default" : i.space)]);
  }
  function change(scope: string, m: MemoryMutation, expected = store.policy(scope).revision) {
    if (store.apply(scope, expected, m) !== "ok") throw new Error("STALE_MEMORY_POLICY");
    return store.policy(scope);
  }
  type ReceiptInfo = {question:string; permitted:string[]; count:number; expires?:number; originals:AgentRecord[]};
  const liveReads=new WeakMap<Recall,{scope:string; info:ReceiptInfo; verify:()=>boolean}>();
  function confirmTopic(owner:Omit<AgentIdentity,"product">, receipt:Recall, indices:readonly number[],
      topic:string|null) {
    const scope=identity(owner);
    const read=liveReads.get(receipt);
    if(!read||read.scope!==scope)throw new Error("STALE_MEMORY_POLICY");
    if(!Array.isArray(indices)||!indices.length||new Set(indices).size!==indices.length)
      throw new TypeError("Choose distinct whole turns");
    const factKey=topic===null?null:id(topic);
    const targets=Array.from(indices,index=>{
      if(!Number.isSafeInteger(index)||index<0||index>=receipt.evidence.length)
        throw new RangeError("Invalid source index");
      const row=receipt.evidence[index];
      if("start" in row)throw new TypeError("Choose a whole source from recall or findSessions");
      const {product,sessionId,turnId}=row;
      return {product,sessionId,turnId};
    });
    const at=time(clock());
    if(!read.verify())throw new Error("STALE_MEMORY_POLICY");
    const {permitted,count}=read.info;
    const result=store.apply(scope,receipt.revision,{kind:"link",factKey,targets,at,permitted,count});
    if(result==="conflict")throw new Error("TOPIC_CONFLICT");
    if(result!=="ok")throw new Error("STALE_MEMORY_POLICY");
    return store.policy(scope).revision;
  }
  function forProduct(identityInput: AgentIdentity) {
    const scope = identity(identityInput);
    const product = id(identityInput.product);
    const receipts=new WeakMap<Recall,ReceiptInfo>();
    function track(receipt:Recall,info:ReceiptInfo) {
      receipts.set(receipt,info);
      liveReads.set(receipt,{scope,info,verify:()=>isCurrent(receipt)});
    }
    function size(permitted: string[]) {
      return store.count?.(scope, permitted) ?? store.list(scope, permitted).length;
    }
    function policy() { return store.policy(scope); }
    function status() {
      const p = policy();
      return { enabled: p.products.includes(product), revision: p.revision };
    }
    function control(kind: "grant" | "clear" | "revoke", expected?: number) {
      const p = change(scope, {kind, product,...(kind==="grant"?{}:{at:time(clock())})}, expected);
      return {enabled: p.products.includes(product), revision: p.revision};
    }
    function remember(turn: AgentTurn, expected?: number): WriteResult | "disabled" | "skipped" {
      const p = policy();
      if (expected !== undefined && p.revision !== expected) return "stale";
      if (!p.products.includes(product)) return "disabled";
      if ((turn.role !== undefined && turn.role !== "user") ||
          (turn.private !== undefined && turn.private !== false) || privateText(turn.text)) return "skipped";
      const now = time(clock());
      const at = turn.at === undefined ? now : time(turn.at);
      if (at > now) return "skipped";
      const row: AgentRecord = Object.freeze({
        product, sessionId: id(turn.sessionId), turnId: id(turn.turnId), at, text: turn.text,
        ...(turn.factKey === undefined ? {} : { factKey: id(turn.factKey) })
      });
      if (allow && allow(row) !== true) return "skipped";
      return store.apply(scope, p.revision, {kind:"append", record:row});
    }
    /**
     * One authorization and receipt path for ordinary recall, past sessions and change traces.
     * All projectors run after the host filter. A later mutation rejects the entire result.
     */
    function project<T extends Recall>(
      query:string, options:SearchOptions,
      empty:(base:Recall)=>T,
      collect:(rows:AgentRecord[], safe:SearchOptions, now:number, erasedThrough?:number, restricted?:boolean)=>
        {evidence:readonly AgentRecord[];omittedForBudget:number;expires?:number;details?:object},
      chooseTopics?:()=>readonly string[]|undefined
    ):T {
      const {revision,products,erasedThrough}=policy();
      const invalid=(state:Recall["state"]):T=>empty(Object.freeze({
        state,revision,evidence:Object.freeze([]),scanned:0,omittedForBudget:0
      }));
      if(!products.includes(product))return invalid("disabled");
      if(privateText(query))return invalid("private");
      const now=time(clock());
      const limit=positive(options.limit??6);
      const maxChars=positive(options.maxChars??2400);
      const asOf=Math.min(now,time(options.asOf??now));
      const since=time(options.since??0);
      if(options.products!==undefined&&!Array.isArray(options.products))throw new TypeError("Expected products array");
      const filter=options.products===undefined?undefined:new Set(options.products.map(id));
      const permitted=products.filter(name=>!filter||filter.has(name));
      const topics=chooseTopics?.();
      const selected=topics&&store.listTopics?.(scope,permitted,topics);
      const raw=selected?.records??store.list(scope,permitted);
      const count=selected?.count??raw.length;
      const wanted=topics?new Set(topics):undefined;
      const rows:AgentRecord[]=[];
      let restricted=false;
      for(const item of raw) {
        if(wanted && (!item.factKey||!wanted.has(item.factKey)))continue;
        if(!permitted.includes(item.product)||item.at>asOf||item.at<since||privateText(item.text))continue;
        const row=Object.freeze({...item});
        if(allow) {
          if(policy().revision!==revision)return invalid("stale");
          if(allow(row)!==true){restricted=true;continue;}
        }
        rows.push(row);
      }
      if(policy().revision!==revision)return invalid("stale");
      const scorer=options.semanticScore;
      let stale=false;
      const safe:SearchOptions={...options,limit,maxChars,asOf,
        semanticScore:scorer?(record,q)=>{
          if(stale||policy().revision!==revision){stale=true;return 0;}
          return scorer(record,q);
        }:undefined};
      const output=collect(rows,safe,now,erasedThrough,restricted);
      if(stale||size(permitted)!==count||policy().revision!==revision)return invalid("stale");
      const evidence=Object.freeze(output.evidence.map(row=>Object.freeze({...row})));
      const receipt=Object.freeze({state:"ok",revision,evidence,scanned:rows.length,
        omittedForBudget:output.omittedForBudget,...output.details}) as unknown as T;
      const included=allow?new Set(evidence.map(source)):undefined;
      const originals=included?rows.filter(row=>included.has(source(row))):[];
      track(receipt,{question:query,permitted,count,expires:output.expires,originals});
      return receipt;
    }
    function budget(rows:readonly AgentRecord[],opts:SearchOptions) {
      const evidence:AgentRecord[]=[];
      let used=0;
      for(const row of rows) {
        if(evidence.length>=opts.limit!)break;
        if(used+row.text.length>opts.maxChars!)continue;
        evidence.push(row);
        used+=row.text.length;
      }
      return {evidence,omittedForBudget:rows.length-evidence.length};
    }
    function recall(query:string,options:RecallOptions={}):Recall {
      return project(query,options,x=>x,(rows,safe)=>budget(rankMemories(rows,query,{
        limit:Math.max(rows.length,1),asOf:safe.asOf,history:options.history,
        aliases:safe.aliases,semanticScore:safe.semanticScore
      }),safe));
    }
    function sessions(rows:readonly AgentRecord[],query:string,options:SearchOptions) {
      const seen=new Set<string>();
      const winners:AgentRecord[]=[];
      for(const {record} of rankSources(rows,query,options)){
        const session=JSON.stringify([record.product,record.sessionId]);
        if(seen.has(session))continue;
        seen.add(session);winners.push(record);
      }
      return budget(winners,options);
    }
    /** Explore earlier sessions. The best matching user turn is a citation, not a current fact. */
    function findSessions(query:string,options:SearchOptions={}):Recall {
      return project(query,options,x=>x,(rows,safe)=>sessions(rows,query,safe));
    }
    /** Local async scoring, including per-batch revalidation and strict binding to the original rows. */
    async function findSessionsAsync(query:string,score:BatchScorer,options:AsyncSearchOptions={}):Promise<Recall> {
      let settings:SearchOptions={};
      const snapshot=project(query,options,x=>x,(rows,safe)=>{
        settings={...safe,aliases:safe.aliases?.map(a=>[...a]),weights:safe.weights?{...safe.weights}:undefined};
        return {evidence:rows,omittedForBudget:0};
      });
      if(snapshot.state!=="ok"||!snapshot.evidence.length)return snapshot;
      const batchSize=positive(options.batchSize??32);
      const stale=():Recall=>Object.freeze({state:"stale",revision:snapshot.revision,evidence:Object.freeze([]),
        scanned:0,omittedForBudget:0});
      const semantic=new Map<Readonly<AgentRecord>,number>();
      const all=snapshot.evidence;
      for(let offset=0;offset<all.length;offset+=batchSize){
        const rows=all.slice(offset,offset+batchSize);
        const passages=Object.freeze(rows.map(row=>row.text));
        if(!isCurrent(snapshot))return stale();
        let scores:unknown;
        try {
          scores=await score(Object.freeze({question:query,passages}));
        }catch{
          if(!isCurrent(snapshot))return stale();
          throw new Error("LOCAL_SCORING_FAILED");
        }
        if(!isCurrent(snapshot))return stale();
        if(!Array.isArray(scores)||scores.length!==rows.length)throw new Error("INVALID_LOCAL_SCORES");
        for(let i=0;i<rows.length;i++){
          const value:unknown=scores[i];
          if(typeof value!=="number"||!Number.isFinite(value)||value<0||value>1)throw new Error("INVALID_LOCAL_SCORES");
          semantic.set(rows[i],value);
        }
      }
      if(!isCurrent(snapshot))return stale();
      const ranked=sessions(all,query,{...settings,semanticScore:row=>semantic.get(row)??0});
      if(!isCurrent(snapshot))return stale();
      const receipt=Object.freeze({...snapshot,...ranked,evidence:Object.freeze(ranked.evidence)});
      const state=receipts.get(snapshot)!;
      const included=new Set(receipt.evidence.map(source));
      track(receipt,{...state,originals:state.originals.filter(row=>included.has(source(row)))});
      return receipt;
    }
    function trace(query:string,options:TraceOptions={}):Trace {
      let topic:string|undefined;
      return project<Trace>(query,options,
        base=>Object.freeze({...base,evidence:Object.freeze([]),next:"abstain",reason:"missing"}),
        (rows,safe,now,erasedThrough,restricted)=>{
          const result=traceSources(rows,query,{...safe,topic,freshForMs:options.freshForMs,questionKind:options.questionKind},{now,erasedThrough,restricted});
          const {next,reason}=result;
          return {...result,details:{next,reason}};
        },()=>{
          topic=options.topic===undefined?undefined:id(options.topic);
          return topic===undefined?undefined:[topic];
        });
    }
    /** Assemble independently dated histories relevant to one question. Never store a profile. */
    function brief(query:string,options:BriefOptions={}):Brief {
      let topics:string[]|undefined;
      return project<Brief>(query,options,
        base=>Object.freeze({...base,evidence:Object.freeze([]),threads:Object.freeze([])}),
        (rows,safe,now,erasedThrough,restricted)=>{
          const maxTopics=positive(options.maxTopics??3);
          return briefSources(rows,query,{...safe,topics,maxTopics,freshForMs:options.freshForMs,questionKind:options.questionKind},
            {now,erasedThrough,restricted});
        },()=>{
          if(options.topics!==undefined&&!Array.isArray(options.topics))throw new TypeError("Expected topics array");
          topics=options.topics?.map(id);
          return topics;
        });
    }
    /** Recheck the verified login separately. A receipt only covers this handle and this read. */
    function isCurrent(receipt:Recall) {
      const snapshot=receipts.get(receipt);
      if(!snapshot||receipt.state!=="ok"||policy().revision!==receipt.revision)return false;
      if(snapshot.expires!==undefined&&time(clock())>=snapshot.expires)return false;
      if(allow)for(const row of snapshot.originals) {
        if(policy().revision!==receipt.revision||allow(row)!==true)return false;
      }
      if(size(snapshot.permitted)!==snapshot.count)return false;
      const p=policy();
      return p.revision===receipt.revision&&p.products.includes(product);
    }
    /**
     * A second, optional pass for question answering. Indexes select full, unaltered source
     * records. No text emitted by a judge is accepted as user evidence.
     */
    async function review(receipt:Recall, decide:EvidenceReviewer):Promise<Review> {
      const state=receipts.get(receipt);
      const empty=(reason:Review["reason"]):Review=>Object.freeze({
        state:reason==="stale"?"stale":"ok",revision:state?receipt.revision:0,scanned:state?receipt.scanned:0,
        evidence:Object.freeze([]),omittedForBudget:0,reason
      });
      if(!state||!isCurrent(receipt))return empty("stale");
      if(receipt.evidence.length===0)return empty("insufficient");
      const candidates=Object.freeze(receipt.evidence.map(({at,text},index)=>Object.freeze({index,at,text})));
      let verdict: unknown;
      try {
        verdict=await decide(Object.freeze({question:state.question,candidates}));
      } catch {
        return empty(isCurrent(receipt)?"unavailable":"stale");
      }
      if(!isCurrent(receipt))return empty("stale");
      if(!Array.isArray(verdict)||verdict.length>candidates.length)return empty("invalid");
      if(!verdict.length)return empty("insufficient");
      const indices=new Set<number>();
      for(const index of verdict) {
        if(!Number.isSafeInteger(index)||index<0||index>=candidates.length||indices.has(index))return empty("invalid");
        indices.add(index);
      }
      if(!isCurrent(receipt))return empty("stale");
      const approved:Review=Object.freeze({
        state:"ok",revision:receipt.revision,scanned:receipt.scanned,reason:"selected",
        omittedForBudget:receipt.omittedForBudget,
        evidence:Object.freeze(receipt.evidence.filter((_,index)=>indices.has(index)))
      });
      track(approved,state);
      return approved;
    }
    function context(result:Trace|Brief,language:"en"|"zh"="en") {
      if(!isCurrent(result) || !("next" in result||"threads" in result))return "";
      return renderEvidence(result,language);
    }
    function beginTurn() {
      const {revision,enabled} = status();
      return Object.freeze({revision, enabled, commit: (turn: AgentTurn) =>
        enabled ? remember(turn,revision) : "disabled" as const});
    }
    return Object.freeze({
      status, beginTurn, remember, recall, findSessions, findSessionsAsync, trace, brief, context, review, isCurrent,
      grant: (expected?: number) => control("grant", expected),
      revoke: (expected?: number) => control("revoke", expected),
      clear: (expected?: number) => control("clear", expected),
      forget: (sessionId: string, turnId: string, expected?: number) =>
        change(scope, {kind:"forget", at:time(clock()), product, sessionId:id(sessionId), turnId:id(turnId)}, expected).revision,
    });
  }
  return Object.freeze({
    forProduct,
    /** Owner-only relation changes and erasure intentionally live outside product handles. */
    confirmTopic,
    forgetTopic: (owner:Omit<AgentIdentity,"product">,factKey:string,expected?:number) =>
      change(identity(owner), {kind:"forgetTopic",factKey:id(factKey),at:time(clock())},expected).revision,
    purge: (owner: Omit<AgentIdentity, "product">, expected?: number) =>
      change(identity(owner), {kind:"purge"}, expected).revision,
  });
}
