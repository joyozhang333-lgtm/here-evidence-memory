/** Cross-session agent memory. Identities, consent decisions and times come from the trusted host. */
import {createLocalFinder,type LocalFinder,type LocalFinderOptions,type LocalRead,type LocalRows,type LocalSnapshot} from "./finder.js";
export type {LocalFinder,LocalFinderOptions,LocalFindOptions,FinderBuild,EncodeLocal,LocalRead,LocalRows,LocalSnapshot,FinderCheckpoint} from "./finder.js";
export type {LocalVector,Similarity} from "./packing.js";
import { latestFirst, rankMemories, type AgentRecord } from "./rank.js";
export { rankMemories, type AgentRecord } from "./rank.js";

import {chooseSeed, cues, related, trailQuery, type Trail, type TrailOptions} from "./trail.js";
export type {Trail, TrailLink, TrailOptions} from "./trail.js";
import {detailCheck, type ScreenedSources, type ScreenOptions} from "./screen.js";
export type {ScreenedSources, ScreenOptions} from "./screen.js";
import {assemble, noPacket, type Citation, type ContextPacket, type PacketOptions} from "./packet.js";
export type {ContextPacket, PacketOptions, Citation} from "./packet.js";
import {backfill,type ReadPage,type BackfillOptions} from "./backfill.js";
export type {BackfillReport, ReadPage, BackfillOptions} from "./backfill.js";
import {prepareHistory, outcome, type ImportReport, type ImportOptions, type ImportResult} from "./history.js";
export type {ImportReport, ImportOptions, ImportResult, HistoryFormat, ImportRow} from "./history.js";
import {rankSources, shortlist, rerank, indexDocument, indexWithLiterals, quoteFilter, indexQuery, lexiconVersion, type Corpus, type Tokenized, type SearchOptions} from "./retrieval.js";
import {withhold, forIntent, livePriority, turnPriority, renderEvidence, traceSources, briefSources, type Brief, type BriefOptions, type Trace, type TraceOptions} from "./trace.js";
export {defaultSearchWeights, type SearchOptions, type SearchWeights} from "./retrieval.js";
export {timeFocus, type TimeFocus, extractSignals, type Signal, type Trace, type TraceOptions, type TraceReason, type Observation, type Brief, type BriefOptions, type Thread} from "./trace.js";

export type RecallMode = "automatic" | "on-request";
export interface MemoryPolicy { revision: number; products: string[]; erasedThrough?: number; onRequest?:true }
export type MemoryMutation =
  | { kind: "append"; record: AgentRecord }
  | { kind: "recallMode"; mode: RecallMode }
  | { kind: "grant" | "clear" | "revoke"; product: string; at?: number }
  | { kind: "forget"; product: string; sessionId: string; turnId: string; at?: number }
  | { kind: "forgetTopic"; factKey: string; at: number }
  | { kind: "link"; factKey: string | null; at: number;
      // Owner-selected whole turns from one or more live reads.
      targets: readonly Pick<AgentRecord,"product"|"sessionId"|"turnId">[];
      permitted: readonly string[]; count: number }
  | { kind: "purge"; at?:number };
export type WriteResult = "ok" | "duplicate" | "stale" | "conflict";
type Charge=(records:number)=>void;
export interface MemoryStore {
  /** A store opting in must call the meter BEFORE reading sources and propagate
   * its exception unchanged. Counts, permissions and directory metadata are free. */
  supportsReadBudget?:true;
  /** Return an on-request policy only to a reader which understands that boundary.
   * All writers must preserve the setting across grants, deletes and restarts. */
  supportsRecallMode?:true;
  policy(scope: string, reader?:"on-request-v1"): MemoryPolicy;
  list(scope: string, products: readonly string[], charge?:Charge): AgentRecord[];
  /** One authorized snapshot. count includes ALL permitted turns, even outside the requested topics. */
  listTopics?(scope:string, products:readonly string[], topics:readonly string[],charge?:Charge):
    {records:AgentRecord[];count:number};
  /** Reopen one known source in a single authorized snapshot. Verify the revision and
   * grant, charge before reading text, count every turn of that product. Never scan. */
  listSource?(scope:string, revision:number, target:SourceAddress, charge:Charge):
    {records:AgentRecord[];count:number}|undefined;
  /** Optional fast count for checking additions during generation. Same visibility as list(). */
  count?(scope: string, products: readonly string[]): number;
  /** Optional pointer reads for a volatile local finder. In one snapshot, verify
   * the current revision and all grants. Return strictly increasing positive
   * pointers for additions, or in the exact requested order for picks. A row
   * must be immutable at a pointer until the revision changes. Charge each
   * original before opening it. Return undefined for an invalid snapshot. */
  localRows?(scope:string,revision:number,products:readonly string[],request:LocalRead,charge:Charge):LocalRows|undefined;
  /** Optional protected checkpoint. Verify revision, reader and products
   * atomically. A missing checkpoint returns true, a stale request false.
   * Drop all owner's checkpoints on every policy revision change. */
  localSnapshot?(scope:string,revision:number,product:string,request:LocalSnapshot):Uint8Array|boolean;
  /** Optional encrypted lexical directory. Installing it is a host choice. */
  indexProduct?(scope:string, product:string, revision:number, version:number, tokenize:(text:string)=>Tokenized|undefined,maxBytes?:number,followUps?:boolean,endpoints?:boolean):number;
  /** One topic, projected to its authorized first/last sources, including ties.
   * May return a superset. count includes every authorized row, not just the topic. */
  listEndpoints?(scope:string, products:readonly string[], topic:string, which:OriginalPosition,
    now:number,version:number,charge:Charge):{records:AgentRecord[];count:number}|undefined;
  /** Include the anchor and the next retained turn, including ties on either.
   * Return undefined before charging to request a bounded per-product scan. */
  listFollowing?(scope:string, seed:Readonly<AgentRecord>, charge:Charge):AgentRecord[]|undefined;
  dropIndex?(scope:string, product:string, revision:number):void;
  /** A superset of sources matching all required posting keys. The SDK
   * verifies every literal separately. count covers all visible sources. */
  listContaining?(scope:string,products:readonly string[],terms:readonly string[],version:number,
      now:number,tokenize:(text:string)=>Tokenized|undefined,charge?:Charge):
    {records:AgentRecord[];count:number}|undefined;
  listMatches?(scope:string, products:readonly string[], terms:readonly string[], version:number,
      now:number, includeRevisions:boolean, tokenize:(text:string)=>Tokenized|undefined, charge?:Charge):
    {records:AgentRecord[];count:number;corpus:Corpus}|undefined;
  /** Atomic history backfill. Reject stale grants, conflicting sources and erased ranges. */
  importBatch?(scope:string, expected:number, product:string, records:readonly AgentRecord[], admissionVersion?:number):ImportResult;
  /** Compare the revision and apply in ONE transaction. Never recycle a revision on erasure. */
  /** Only SDK-admitted appends carry a version. Unversioned writers may not advance a date index. */
  apply(scope: string, expected: number, mutation: MemoryMutation, admissionVersion?:number): WriteResult;
}
export interface AgentIdentity { tenantId: string; userId: string; product: string; space?: string }
export interface AgentTurn {
  sessionId: string; turnId: string; text: string; at?: number; factKey?: string;
  role?: "user"; private?: boolean;
}
export type RecallOptions = NonNullable<Parameters<typeof rankMemories>[2]> & {
  maxChars?: number; products?: readonly string[]; maxReads?: number;
};
export type QuoteSearchOptions = Pick<SearchOptions,"products"|"since"|"asOf"|"limit"|"maxReads"|"maxChars"> & {
  /** Require all phrases in the SAME user turn. No inferred aliases. */
  containing:readonly string[];
  /** Observation order. Does not date the event the user described. */
  order?:"earliest"|"latest";
};
export interface Recall {
  readonly state: "ok" | "disabled" | "private" | "stale" | "refine";
  /** Source record reservations during a metered search. Separate from rows ranked. */
  readonly readCount?:number;
  /** Number of passages processed with the optional bounded reranker. */
  readonly scored?:number;
  readonly revision: number;
  readonly evidence: readonly Readonly<AgentRecord>[];
  readonly scanned: number;
  readonly omittedForBudget: number;
}
/** Trusted local scorer. May see all permitted text in the requested time and product scope. */
export type BatchScorer = (batch: Readonly<{question:string; passages:readonly string[]}>) =>
  readonly number[] | Promise<readonly number[]>;
export type SessionOptions = SearchOptions & {
  /** Keep one lead per product-session (default), or admit one corroborating turn.
   * The global limit always counts turns. Neither lead is automatically evidence. */
  turnsPerSession?:1|2;
};
export type AsyncSearchOptions = Omit<SessionOptions,"semanticScore"> & {
  /** Number of texts passed to the scorer at once. Default 32. */
  batchSize?:number;
  /** Score at most this many lexical hits, up to three per session. May miss paraphrases.
   * Omit for full semantic discovery across every allowed record. */
  rerankLimit?:number;
};
export type EvidenceReviewer = (input: Readonly<{
  question:string;
  candidates:readonly Readonly<{index:number;at:number;text:string}>[];
}>) => readonly number[] | Promise<readonly number[]>;
type TurnRef = Readonly<Pick<AgentRecord,"turnId"|"at">>;
/** Keys only. Resolve these against the source app's canonical *user* sequence,
 * scoped to the verified tenant, person and space. Do not renumber after filtering. */
export type TurnPair = Readonly<{
  product:string; sessionId:string; before:TurnRef; after:TurnRef;
}>;
export type FollowingOptions = {maxReads?:number;maxGapMs?:number};
export type AdjacentOptions = FollowingOptions & {
  /** Cheap synchronous metadata check. Repeated before use, even after review.
   * Return true only for consecutive user turns in one authorized source segment. */
  isAdjacent:(turns:TurnPair)=>boolean;
};
export interface Review extends Recall {
  readonly reason: "selected" | "insufficient" | "unavailable" | "invalid" | "stale";
}
/** Resolution proves where a quote came from, never the model's interpretation of it. */
export interface CitationResult extends Recall {
  readonly reason:"resolved"|"invalid"|"incomplete"|"stale";
  readonly evidence:readonly Citation[];
}
/** Only for the host that already knows the authenticated source and its original timestamp. */
export type SourceAddress=Readonly<Pick<AgentRecord,"product"|"sessionId"|"turnId"|"at">>;
export type NextOriginalOptions = Readonly<{
  /** Current authenticated session only. Retire this handle on logout. */
  signedIn:()=>boolean;
  /** Synchronous trusted host metadata lookup, within the same user,
   * product, conversation and uninterrupted source segment. Return null on a
   * tie, edit, denied/missing user turn or unverifiable sequence. No text. */
  nextUserTurn:(seed:SourceAddress)=>SourceAddress|null;
  maxGapMs?:number;
}>;
/** A whole search result the account holder explicitly selected. Never accept serialized lookalikes. */
export type SourcePick=Readonly<{receipt:Recall;index:number}>;
/** A host-only bookmark. Persist confidentially with the approved task.
 * No quote text. Never let a model, browser or tool supply this object. */
export type HistoryMark=Readonly<{
  version:1;
  scope:string;
  reader:string;
  revision:number;
  checkedAt:number;
  sources:readonly Readonly<SourceAddress & {topic:string}>[];
}>;
export type ComparisonOptions=Readonly<{
  /** Complete set of user-confirmed subjects, in the trusted host's order. */
  topics:readonly string[];
  /** Omit for the first view. Later pass the exact saved mark from that view. */
  from?:HistoryMark;
  /** The shared budget covers every topic and previously approved source. */
  maxReads?:number;
  maxChars?:number;
}>;
export type Comparison=Readonly<{
  mark:HistoryMark;
  /** Reports a change of source, not a change in intent or permission to act. */
  changed:boolean;
  entries:readonly Readonly<{
    topic:string;
    latest:Readonly<AgentRecord>;
    /** Included only if it differs from the latest source. */
    previous?:Readonly<AgentRecord>;
  }>[];
}>;
export type ComparisonView=Readonly<{
  action:"show"|"empty"|"clarify"|"refine"|"unavailable";
  readCount:number;
  /** Check immediately before use. A new message retires this view. */
  read:()=>Comparison|null;
}>;
/** Check a previously approved basis, without returning text, a new mark or
 * permission to act. maxAgeMs starts at the previous owner's review. */
export type GuardOptions=Readonly<{
  topics:readonly string[];
  from:HistoryMark|null;
  maxAgeMs:number;
  maxReads?:number;
}>;
export type GuardView=Readonly<{
  action:"unchanged"|"recheck"|"unavailable";
  readCount:number;
  /** False on timeout, a new message, logout or any other invalidation. */
  isCurrent:()=>boolean;
}>;
/** Owner-facing navigation from a current search hit to a previously
 * confirmed topic. No new relation is inferred and no prompt is issued. */
export type ReconnectOptions=Readonly<{
  /** Includes prior reads by the search that supplied the leads. */
  maxReads:number;
  maxTopics?:number;
  maxChars?:number;
}>;
export type LinkedPair=Readonly<{
  match:number;
  first:Readonly<AgentRecord>;
  latest:Readonly<AgentRecord>;
}>;
export type ReconnectView=Readonly<{
  action:"show"|"empty"|"clarify"|"refine"|"unavailable";
  readCount:number;
  read:()=>readonly LinkedPair[]|null;
}>;
export type OriginalPosition="first"|"latest"|"both";
export type OriginalOptions=Readonly<{
  /** "all" returns every permitted quote for this exact topic, or none if over budget. */
  which?:OriginalPosition|"all";
  products?:readonly string[];
  maxReads?:number;
  maxChars?:number;
}>;
export type OriginalQuote=Readonly<{product:string;at:number;text:string}>;
/** A direct, authenticated source view. No question, prompt, generated claim or tool instructions. */
export type OriginalView=Readonly<{
  action:"show"|"empty"|"clarify"|"refine"|"unavailable";
  readCount:number;
  /** Call immediately before display. Returns null after invalidation or an unsuccessful lookup. */
  read:()=>readonly OriginalQuote[]|null;
}>;
// Keep caller-defined budgets (including prototype getters). Read each value
// once so a tokenizer or getter cannot change the citation policy mid-request.
function packetSettings(options:PacketOptions):PacketOptions {
  const {language,format,requireFirst,requireAll,maxBytes,maxQuotes,maxTokens,countTokens}=options;
  return {language,format,requireFirst,requireAll,maxBytes,maxQuotes,maxTokens,countTokens} as PacketOptions;
}
export type LiveOptions = {
  private?:boolean;
  /** Explicitly skip history this turn. Does not authorize storage. */
  listenOnly?:boolean;
  trace?:TraceOptions;
  packet?:PacketOptions;
};
export type LiveTurn = Readonly<{
  action:"listen"|"pause"|"clarify"|"refine"|"unavailable"|"empty"|"recall";
  /** Only ready, currently authorized memory is attached. Check again after asynchronous work. */
  packet?:ContextPacket;
  isCurrent:()=>boolean;
}>;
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
// Only an explicit synchronous result from the host authorizes this login.
// Once it fails, the same receipt cannot come back on a later login.
function loginGuard(check:()=>boolean) {
  if(typeof check!=="function")throw new TypeError("Provide a current-login check");
  let live=true;
  return ()=>{
    if(!live)return false;
    live=false;
    const answer:unknown=check();
    if(answer instanceof Promise)void answer.catch(()=>{});
    live=answer===true;
    return live;
  };
}
function positive(n: number) {
  if (!Number.isSafeInteger(n) || n < 1) throw new RangeError("Expected a positive integer");
  return n;
}
const exhausted=Symbol("Read budget exhausted");
function meterFor(limit?:number){
  if(limit===undefined)return;
  const maximum=positive(limit);
  let count=0;
  return {
    charge(request:number){
      if(!Number.isSafeInteger(request)||request<0||request>maximum-count)throw exhausted;
      count+=request;
    },
    get readCount(){return count;}
  };
}
function source(row: Pick<AgentRecord, "product" | "sessionId" | "turnId">) {
  return JSON.stringify([row.product, row.sessionId, row.turnId]);
}
const refuse = /(?:别|不要|不必|不用|不想|不准|不允许|拒绝|不希望|禁止|请勿|不能|停止).{0,12}(?:记|分享|保存|共享|记录|同步|保留|传给|记入|泄露)|只告诉你|只限本次|保密|不外传|忘掉|请忘记|(?:donot|don['’]?t|never|stop|avoid)(?:ever|please)?(?:remember|save|keep|share|retain|record|store|memorize|log|sync|usemymemor)|offtherecord|forgetthis/u;
const restricted = /(?:别|不要|不愿|不许|请勿|禁止|不能|不希望|不允许|不想|不必|不可以|不用).{0,18}(?:告诉|传给|同步|带到|看到|知道|留存|外传|透露|发给|共享|告知|存下来|用到)|仅限|只(?:能|想|可以)?(?:限|留在|放在|在这里|在这次|在本次|在这个|给你|告诉你)|不外传|不记入|私下说|就咱俩|仅本次|就这一次|这次不要用|(?:donot|don['’]?t|never|pleaseavoid).{0,14}(?:tell|disclose|share|remember|save|store|keep|record|retain|sync|log|usememory)|(?:between(?:thetwoof)?us|justbetweenyouandme|offtherecord|(?:stay|keep(?:this|it)?|remain)private|(?:this|one)(?:chat|session|conversation|app)only|only(?:for|in)this(?:chat|session|conversation|app)|no(?:memory|sharing|recording))/u;
const sensitive = /验证码|银行卡|密码|身份证|私钥|口令|\d{7}|@[^\s@]+\.\S+|https?:\/\/|(?:api[ _-]?key|password|passcode|secret[ _-]?key|bearer\s|private[ _-]?key)/iu;
// A boundary for this conversation is neither a permanent trait nor an
// instruction to delete old sources. Stay out of the way on this turn only.
const pause = /(?:不想|不愿意?|不打算|不希望|别|不要|不用|先不|暂时不|今天不|能不能不|可以不)(?:跟你|和你|再|继续|主动|总是|老是|跟我|和我|对我|来|去|让你|跟别人){0,4}(?:聊|谈|提到|提起|提及|提这|提我|提他|提她|提爸|提妈|提以前|提过去|翻旧账|说这个|说这事|说了|问我|问了|回顾|回忆|追问)|换个话题|今天先到这|到此为止|\b(?:(?:i(?:'d| would) (?:rather|prefer) not|i (?:do not|don't|don’t) want|please (?:do not|don't|don’t)|let(?:'s|’s| us) not|can we not|do not|don't|don’t) (?:to )?(?:talk|speak|ask|discuss|mention|bring (?:it |that )?up|go into|revisit|refer to)|change (?:the )?subject|let(?:'s|’s| us) leave it (?:there|at that))\b/iu;
// "Please leave it here" can follow a real question in the same turn.
// Catch the boundary before any read or admission. A request to stop is
// local to this turn. It does not withdraw a grant or delete an older quote.
const stopQuestion=/(?:能不|能不能不|能否不|可不可以不|可以不|不必|先不|暂时不|今天不|不想|不愿意?|不希望|(?<!更)别|(?<!要)不要|不用|请勿)(?:你|您|再|继续|主动|跟我|来|追着|一直|反复|老是){0,3}(?:提|问|被追?问)(?:了吧?|吧|吗|好吗|行吗|可以吗|行不行|好不好|好么|这件事|这个话题|从前的事)?(?:[。,.!?:;…]|$)/u;
const stopTopic=/(?:这|那)(?:个)?话题(?:咱们|我们)?(?:先|今天)?(?:到这|到此|放一放|打住|跳过)|(?:先|今天|暂时)?(?:到这儿|就到这|说到这)(?:吧|了|为止)(?:[。,.!?…]|$)|(?:先别|不想|不愿意?|今天不|暂时不|别再|请别|不必再|不用再)继续(?:这|那)(?:件事|个话题|一段)|(?:能不|能不能不|可以不|先别|今天不|我不想|我不愿意?|别再|请别|请不要|暂时别|今天别)(?:再|继续)?提(?!前|早|醒|高|交|供|升|问|议|取|示|款|多|有多|案|纲|速|出)[^。,.!?;:\n]{1,32}(?:[。,.!?:;…]|$)/u;
const leaveIt=/(?:^|[,.!?;:。…]\s*)(?:(?:let's|let us|can we|could we|please) (?:just )?(?:stop (?:discussing|talking|asking|bringing)|leave (?:this|that|it|the subject) (?:here|there|alone|for now)|(?:drop|skip|pause|end) (?:it|this|that|the (?:topic|subject|conversation)))|(?:drop|skip|pause|end) (?:(?:the|this|that) (?:topic|subject|conversation)|it for now)|(?:stop|quit) (?:asking me|bringing (?:it|that|this) up|talking about (?:it|that|this)))\b/iu;
function privateText(text: string) {
  if (typeof text !== "string") throw new TypeError("Expected text");
  const plain = text.normalize("NFKC").toLowerCase().replace(/[\p{Cf}\u034f\ufe0f]/gu,"");
  const compact = plain.replace(/\s/gu,"");
  const words=plain.replace(/’/gu,"'").replace(/\s+/gu," ");
  return !compact || pause.test(compact) || pause.test(words) || stopQuestion.test(compact) || stopTopic.test(compact) || leaveIt.test(words.trim()) ||
    refuse.test(compact) || restricted.test(compact) || sensitive.test(plain);
}

// "When I say we're done, how should you reply?" asks about a closing
// preference. Permit this narrow, complete question only for lookup. Keep
// unqualified closings, extra clauses and every write on the strict path.
const asksHowToRespond=/^(?:(?:如果|当|假如|下次|以后)?我(?:说|说了|说过))[:“"]?(?:今天)?(?:先|就)?到这(?:儿|里)?吧[”"]?(?:时|的时候)?[, ]?(?:那)?(?:你|你当时)?(?:要|该|应该|会)?怎么(?:回|回答|回应|回复)(?:我|才好)?\?$/u;

// "I don't remember" is not an instruction to forget. Only recognize a
// complete first-person uncertainty clause following a specific question.
// Recheck every part before it. Storage always uses the full-text rules.
function privateQuery(text:string) {
  if(!privateText(text))return false;
  const input=text.trim().normalize("NFKC").replace(/’/gu,"'");
  if(asksHowToRespond.test(input))return false;
  const question=forIntent(input);
  return question===input||!/^i (?:just )?(?:don't|do not) remember\b/iu.test(input.slice(question.length).trim())||
    privateText(question);
}

/** Ephemeral store for tests, browser demos and short-lived agents. */
export function createMemoryStore({topicIndex=false,endpointIndex=false}:{
  /** Keep a directory for named topics without copying message text. Off by default. */
  topicIndex?:boolean;
  /** Optional timestamp pointers for first/latest comparisons. Independent of the full topic index. */
  endpointIndex?:boolean;
}={}): MemoryStore {
  if(typeof topicIndex!=="boolean"||typeof endpointIndex!=="boolean")throw new TypeError("Invalid in-memory topic index option");
  type Pointer={at:number;key:string};
  // Find the first timestamp >= when (upper=false) or > when (upper=true).
  function bound(pointers:Pointer[],when:number,upper:boolean){
    let lo=0,hi=pointers.length;
    while(lo<hi){
      const m=Math.floor((lo+hi)/2),at=pointers[m].at;
      if(at<when||upper&&at===when)lo=m+1;
      else hi=m;
    }
    return lo;
  }
  type Bucket = { revision: number; onRequest?:true; erasedThrough?: number; products: Set<string>; rows: Map<string, AgentRecord>;
    counts:Map<string,number>; topics?:Map<string,Set<string>>; dates?:Map<string,Pointer[]> };
  const buckets = new Map<string, Bucket>();
  const pair=(product:string,key:string)=>JSON.stringify([product,key]);
  function count(b:Bucket,products:Set<string>){
    let n=0;
    for(const product of products)if(b.products.has(product))n+=b.counts.get(product)??0;
    return n;
  }
  function addKey(b:Bucket,key:string,row:AgentRecord){
    if((!b.topics&&!b.dates)||row.factKey===undefined)return;
    const group=pair(row.product,row.factKey);
    if(b.dates&&!privateText(row.text)){
      const list=b.dates.get(group)??[];
      const n=list.length;
      const i=n&&list[n-1].at>row.at?bound(list,row.at,true):n;
      list.splice(i,0,{at:row.at,key});
      b.dates.set(group,list);
    }
    if(!b.topics)return;
    let set=b.topics.get(group);
    if(!set)b.topics.set(group,set=new Set());
    set.add(key);
  }
  function removeKey(b:Bucket,key:string,row:AgentRecord){
    if((!b.topics&&!b.dates)||row.factKey===undefined)return;
    const group=pair(row.product,row.factKey);
    const list=b.dates?.get(group);
    if(list){
      let i=bound(list,row.at,false);
      while(i<list.length&&list[i].at===row.at&&list[i].key!==key)i++;
      if(list[i]?.key===key)list.splice(i,1);
      if(!list.length)b.dates!.delete(group);
    }
    if(!b.topics)return;
    const set=b.topics.get(group)!;
    set.delete(key);
    if(!set.size)b.topics.delete(group);
  }
  function insert(b:Bucket,key:string,row:AgentRecord){
    b.rows.set(key,row);
    b.counts.set(row.product,(b.counts.get(row.product)??0)+1);
    addKey(b,key,row);
  }
  function remove(b:Bucket,key:string){
    const row=b.rows.get(key);
    if(!row)return;
    removeKey(b,key,row);
    b.rows.delete(key);
    const n=b.counts.get(row.product)!;
    if(n===1)b.counts.delete(row.product);
    else b.counts.set(row.product,n-1);
  }
  const listEndpoints:NonNullable<MemoryStore["listEndpoints"]>=(scope,products,topic,which,now,_version,charge)=>{
    const b=buckets.get(scope),records:AgentRecord[]=[];
    if(!b)return {count:0,records};
    const visible=new Set(products.filter(p=>b.products.has(p)));
    const ranges:{list:Pointer[];end:number}[]=[];
    let first=Infinity,last=-Infinity;
    // Determine the account-wide boundary across products before opening text.
    for(const product of visible){
      const list=b.dates!.get(pair(product,topic));
      if(!list)continue;
      const end=bound(list,now,true);
      if(!end)continue;
      ranges.push({list,end});
      first=Math.min(first,list[0].at);
      last=Math.max(last,list[end-1].at);
    }
    const open=(ptr:Pointer)=>{
      charge(1);
      const row=b.rows.get(ptr.key);
      if(!row||row.at!==ptr.at||!visible.has(row.product)||row.factKey!==topic)
        throw new Error("Stale in-memory date index");
      records.push({...row});
    };
    // Keep *every* tie or let the meter stop the whole operation.
    for(const {list,end} of ranges){
      if(which!=="latest")for(let i=0;i<end&&list[i].at===first;i++)open(list[i]);
      if(which==="latest"||which==="both"&&first!==last)
        for(let i=end-1;i>=0&&list[i].at===last;i--)open(list[i]);
    }
    return {records,count:count(b,visible)};
  };
  const listTopics:NonNullable<MemoryStore["listTopics"]>=(scope,products,topics,charge)=>{
    const b=buckets.get(scope),records:AgentRecord[]=[];
    if(!b)return {count:0,records};
    const visible=new Set(products.filter(p=>b.products.has(p)));
    const wanted=new Set(topics);
    for(const product of visible)for(const topic of wanted){
      const keys=b.topics!.get(pair(product,topic));
      if(!keys)continue;
      for(const key of keys){
        charge?.(1);
        const row=b.rows.get(key);
        if(!row||row.product!==product||row.factKey!==topic)throw new Error("Stale in-memory topic index");
        records.push({...row});
      }
    }
    // Every authorized append must retire the receipt, even outside this topic.
    return {records,count:count(b,visible)};
  };
  return {
    ...(topicIndex?{listTopics}:{}),...(endpointIndex?{listEndpoints}:{}),
    supportsRecallMode:true,
    policy(scope,reader) {
      const b = buckets.get(scope);
      if(b?.onRequest&&reader!=="on-request-v1")throw new Error("MEMORY_READER_UPGRADE_REQUIRED");
      return { ...(b?.onRequest?{onRequest:true as const}:{}),revision: b?.revision ?? 0, products: [...(b?.products ?? [])].sort(),...(b?.erasedThrough===undefined?{}:{erasedThrough:b.erasedThrough}) };
    },
    supportsReadBudget:true,
    list(scope, products, charge) {
      const b = buckets.get(scope);
      if (!b) return [];
      const allowed = new Set(products.filter(p => b.products.has(p)));
      const rows:AgentRecord[]=[];
      for(const row of b.rows.values())if(allowed.has(row.product)){
        charge?.(1);
        rows.push({...row});
      }
      return rows;
    },
    count(scope, products) {
      const b = buckets.get(scope);
      if (!b) return 0;
      return count(b,new Set(products));
    },
    listSource(scope,revision,target,charge){
      const b=buckets.get(scope);
      if(!b||b.revision!==revision||!b.products.has(target.product))return;
      const count=b.counts.get(target.product)??0;
      const key=source(target);
      if(!b.rows.has(key))return {count,records:[]};
      charge(1);
      return {count,records:[{...b.rows.get(key)!}]};
    },
    localRows(scope,revision,products,request,charge){
      const b=buckets.get(scope);
      if(!b||b.revision!==revision||products.some(p=>!b.products.has(p)))return;
      const allowed=new Set(products);
      const picked="pick" in request?new Set(request.pick):undefined;
      const keys=new Map<number,string>();
      let pointer=0,count=0;
      // Insertion order is stable during append-only changes. A grant,
      // relink or removal changes the revision and retires every pointer.
      for(const key of b.rows.keys()){
        pointer++;
        if(!allowed.has(JSON.parse(key)[0]))continue;
        count++;
        if("after" in request?pointer>request.after:picked!.has(pointer))keys.set(pointer,key);
      }
      const order="pick" in request?request.pick:[...keys.keys()];
      if(order.length!==keys.size)return;
      charge(order.length);
      const rows=order.map(pointer=>({pointer,record:{...b.rows.get(keys.get(pointer)!)!}}));
      return {rows,count};
    },
    importBatch(scope, expected, product, records) {
      const b=buckets.get(scope);
      if(!b||b.revision!==expected||!b.products.has(product))return outcome("stale");
      const pending=new Map<string,AgentRecord>();
      for(const row of records){
        if(row.product!==product||(b.erasedThrough!==undefined&&row.at<=b.erasedThrough))return outcome("stale");
        const key=source(row);
        const old=b.rows.get(key)??pending.get(key);
        if(old){
          // Replaying an untagged export must keep an association confirmed later.
          // A host explicitly supplying a different key is still a conflict.
          if(old.at!==row.at||old.text!==row.text||
              (row.factKey!==undefined&&old.factKey!==row.factKey))return outcome("conflict");
        }else pending.set(key,{...row});
      }
      for(const [key,row] of pending)insert(b,key,row);
      return outcome("ok",pending.size,records.length-pending.size);
    },
    apply(scope, expected, m) {
      const b: Bucket = buckets.get(scope) ?? {revision:0,products:new Set(),rows:new Map(),
        counts:new Map(),topics:topicIndex?new Map():undefined,dates:endpointIndex?new Map():undefined};
      if (b.revision !== expected) return "stale";
      if (m.kind === "append") {
        const row = m.record;
        if (!b.products.has(row.product)) return "stale";
        const key = source(row);
        const old = b.rows.get(key);
        if (old) return old.text === row.text && old.factKey === row.factKey ? "duplicate" : "conflict";
        insert(b,key,{...row});
        return "ok";
      }
      if (b.revision >= Number.MAX_SAFE_INTEGER) throw new RangeError("Revision exhausted");
      if (m.kind==="link") {
        const allowed=new Set(m.permitted.filter(name=>b.products.has(name)));
        if(count(b,allowed)!==m.count||!m.targets.length)return "stale";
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
          if(m.factKey===null){
            removeKey(b,source(row),row);
            delete row.factKey;
          }else if(row.factKey!==m.factKey){
            row.factKey=m.factKey;
            addKey(b,source(row),row);
          }
        }
      }
      if ((m.kind==="clear"||m.kind==="revoke"||m.kind==="forget"||m.kind==="forgetTopic") && m.at!==undefined)
        b.erasedThrough=Math.max(b.erasedThrough??0,time(m.at));
      if (m.kind==="recallMode") {
        if(m.mode==="on-request")b.onRequest=true;
        else if(m.mode==="automatic")delete b.onRequest;
        else throw new TypeError("Invalid recall mode");
      }
      else if (m.kind === "purge") { b.products.clear(); b.rows.clear(); b.counts.clear(); b.topics?.clear(); b.dates?.clear(); if(m.at===undefined)delete b.erasedThrough; else b.erasedThrough=Math.max(b.erasedThrough??0,time(m.at)); }
      else if (m.kind === "forgetTopic") {
        for (const [key,row] of b.rows) if (row.factKey === m.factKey) {
          // Remove the entire group once instead of shifting its sorted
          // date list once per source in a bulk erase.
          b.dates?.delete(pair(row.product,m.factKey));
          remove(b,key);
        }
      }
      else if (m.kind === "forget") remove(b,source(m));
      else if (m.kind === "grant") b.products.add(m.product);
      else if (m.kind === "clear" || m.kind === "revoke") {
        if (m.kind === "revoke") b.products.delete(m.product);
        for (const [key, row] of b.rows) if (row.product === m.product) {
          if(row.factKey!==undefined)b.dates?.delete(pair(row.product,row.factKey));
          remove(b,key);
        }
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
  // The registry never owns a finder, a scope string or any of its vectors.
  // In-process erasure/disconnect drops the buffers immediately. Other store
  // connections are checked on every operation and before delivery.
  const finders=new Set<WeakRef<(target:string)=>void>>();
  function retire(scope:string) {
    for(const ref of finders){
      const end=ref.deref();
      if(end)end(scope);
      else finders.delete(ref);
    }
  }
  function change(scope: string, m: MemoryMutation, expected = store.policy(scope,"on-request-v1").revision) {
    if (store.apply(scope, expected, m) !== "ok") throw new Error("STALE_MEMORY_POLICY");
    retire(scope);
    return store.policy(scope,"on-request-v1");
  }
  /** Trusted account settings only. Automatic retrieval pauses for every product in
   * this space. It remains possible to save text and deliberately inspect originals. */
  function setRecallMode(owner:Omit<AgentIdentity,"product">,mode:RecallMode,expected:number){
    if(mode!=="automatic"&&mode!=="on-request")throw new TypeError("Invalid recall mode");
    if(!Number.isSafeInteger(expected)||expected<0)throw new TypeError("Expected the current policy revision");
    if(store.supportsRecallMode!==true)throw new Error("RECALL_MODE_UNSUPPORTED");
    return change(identity(owner),{kind:"recallMode",mode},expected).revision;
  }
  type ReceiptInfo = {
    question:string; permitted:string[]; count:number; expires?:number;
    originals:AgentRecord[]; newInput?:boolean; maxChars:number; since?:number; asOf:number; together?:boolean; validPair?:()=>boolean; validFinder?:()=>boolean; literal?:boolean;
    required?:readonly string[]; selectionOnly?:()=>boolean; trace?:Trace|Brief; checks?:readonly ReturnType<typeof detailCheck>[];
  };
  type ReadBinding = {
    scope:string; info:ReceiptInfo; verify:()=>boolean;
    // The WeakSet is local to this exact product handle, not to the whole account.
    discoveries:WeakSet<Recall>;
  };
  const liveReads=new WeakMap<Recall,ReadBinding>();
  function applyLinks(scope:string,revision:number,edit:Extract<MemoryMutation,{kind:"link"}>) {
    const result=store.apply(scope,revision,edit);
    if(result==="conflict")throw new Error("TOPIC_CONFLICT");
    if(result!=="ok")throw new Error("STALE_MEMORY_POLICY");
    retire(scope);
    return store.policy(scope,"on-request-v1").revision;
  }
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
    return applyLinks(scope,receipt.revision,{kind:"link",factKey,targets,at,permitted,count});
  }
  /** Owner-only. Bind one fresh reader to one authenticated session. Let the
   * person inspect and select whole messages, possibly from separate searches.
   * The server supplies an opaque topic and a synchronous check of that login.
   * Never expose this operation to a model or accept topic IDs from an archive. */
  function confirmConnection(owner:Omit<AgentIdentity,"product">,picks:readonly SourcePick[],
      options:Readonly<{topic:string;signedIn:()=>boolean}>) {
    const scope=identity(owner);
    const {topic,signedIn}=options;
    const factKey=id(topic);
    const active=loginGuard(signedIn);
    if(!active())throw new Error("STALE_MEMORY_POLICY");
    if(!Array.isArray(picks)||picks.length<2)throw new TypeError("Choose at least two distinct turns");
    const reads=new Set<ReadBinding>(), keys=new Set<string>(), products=new Set<string>();
    let handle:WeakSet<Recall>|undefined, revision:number|undefined;
    const targets=Array.from(picks,({receipt,index}:SourcePick)=>{
      const read=liveReads.get(receipt);
      if(!read||read.scope!==scope||(!read.discoveries.has(receipt)&&!read.info.selectionOnly)||read.info.newInput||
         (handle&&handle!==read.discoveries)||(revision!==undefined&&revision!==receipt.revision))
        throw new Error("STALE_MEMORY_POLICY");
      handle=read.discoveries;
      revision=receipt.revision;
      if(!Number.isSafeInteger(index)||index<0||index>=receipt.evidence.length)
        throw new RangeError("Invalid source index");
      const row=receipt.evidence[index];
      const key=source(row);
      if("start" in row||keys.has(key))throw new TypeError("Choose distinct whole turns");
      keys.add(key);
      if(!reads.has(read)){
        reads.add(read);
        for(const name of read.info.permitted)products.add(name);
      }
      const {product,sessionId,turnId}=row;
      return {product,sessionId,turnId};
    });
    if(!store.count||targets.length<2||revision===undefined)throw new Error("STALE_MEMORY_POLICY");
    const at=time(clock()),permitted=[...products];
    // Counts for disjoint or overlapping searches cannot simply be added.
    // Pin the union before rechecking each read. The transaction compares
    // both revision and count again to catch concurrent grants and appends.
    const count=store.count(scope,permitted);
    for(const read of reads)if(!read.verify())throw new Error("STALE_MEMORY_POLICY");
    if(!active())throw new Error("STALE_MEMORY_POLICY");
    for(const {info} of reads)if(info.validFinder&&!info.validFinder())throw new Error("STALE_MEMORY_POLICY");
    return applyLinks(scope,revision,{kind:"link",factKey,targets,at,permitted,count});
  }
  function forProduct(identityInput: AgentIdentity) {
    const owner=Object.freeze({tenantId:identityInput.tenantId,userId:identityInput.userId,
      space:identityInput.space,product:identityInput.product});
    const scope = identity(owner);
    const product = id(owner.product);
    const imports=new WeakMap<ImportReport, readonly Readonly<AgentRecord>[]>();
    const receipts=new WeakMap<Recall,ReceiptInfo>();
    const discoveries=new WeakSet<Recall>();
    function track(receipt:Recall,info:ReceiptInfo) {
      receipts.set(receipt,info);
      liveReads.set(receipt,{scope,info,discoveries,verify:()=>isCurrent(receipt)});
    }
    const tokenize=(text:string)=>privateText(text)?undefined:indexDocument(text);
    const literalTokens=(text:string)=>privateText(text)?undefined:indexWithLiterals(text);
    /** A trusted backend may prepare a reusable lexical directory for this product.
     * Snapshot filters that depend on time, aliases or a host callback still scan. */
    function indexHistory(options:{maxBytes?:number;followUps?:boolean;endpoints?:boolean}={}){
      if(options.endpoints!==undefined&&typeof options.endpoints!=="boolean")throw new TypeError("Invalid endpoints option");
      if(options.followUps!==undefined&&typeof options.followUps!=="boolean")throw new TypeError("Invalid follow-up option");
      const maxBytes=options.maxBytes===undefined?undefined:positive(options.maxBytes);
      const p=status();
      if(!p.enabled)return 0;
      if(!store.indexProduct||allow||(options.endpoints&&!store.listEndpoints))throw new Error("INDEX_UNAVAILABLE");
      return store.indexProduct(scope,product,p.revision,lexiconVersion,literalTokens,maxBytes,options.followUps,options.endpoints);
    }
    function dropIndex(){
      const p=status();
      if(p.enabled)store.dropIndex?.(scope,product,p.revision);
    }
    function size(permitted: string[]) {
      return store.count?.(scope, permitted) ?? store.list(scope, permitted).length;
    }
    function policy() { return store.policy(scope,"on-request-v1"); }
    function status() {
      const p = policy();
      return { enabled: p.products.includes(product), revision: p.revision,...(p.onRequest?{onRequest:true as const}:{}) };
    }
    function control(kind: "grant" | "clear" | "revoke", expected?: number) {
      const p = change(scope, {kind, product,...(kind==="grant"?{}:{at:time(clock())})}, expected);
      return {enabled: p.products.includes(product), revision: p.revision,...(p.onRequest?{onRequest:true as const}:{})};
    }
    /** A preview cannot import, grant permission or change topic links. It contains no text. */
    function previewImport(input:unknown, options:ImportOptions={}):ImportReport {
      const p=policy();
      const {report,entries}=prepareHistory(input,options,owner,p,time(clock()),row=>
        !privateText(row.text)&&(!allow||(policy().revision===p.revision&&allow(row)===true)));
      if(policy().revision!==p.revision)
        return Object.freeze({...report,state:"stale",eligible:0,sessions:0,from:undefined,through:undefined});
      if(report.state==="ready")imports.set(report,entries);
      return report;
    }
    function inspectImport(report:ImportReport):readonly Readonly<AgentRecord>[] {
      const entries=imports.get(report);
      if(!entries||policy().revision!==report.revision)throw new Error("STALE_IMPORT");
      if(allow)for(const row of entries){
        if(policy().revision!==report.revision||allow(row)!==true)throw new Error("STALE_IMPORT");
      }
      if(policy().revision!==report.revision)throw new Error("STALE_IMPORT");
      return entries;
    }
    /** Submit the original preview after approval. Scope and source content cannot be supplied here. */
    function commitImport(report:ImportReport, selected?:readonly number[]):ImportResult {
      const entries=imports.get(report);
      if(!entries||policy().revision!==report.revision)return outcome("stale");
      if(!store.importBatch)return outcome("unsupported");
      if(selected!==undefined&&(!Array.isArray(selected)||new Set(selected).size!==selected.length))
        throw new TypeError("Choose distinct import indices");
      const rows=selected===undefined?entries:Array.from(selected,i=>{
        if(!Number.isSafeInteger(i)||i<0||i>=entries.length)throw new RangeError("Invalid import index");
        return entries[i];
      });
      imports.delete(report);
      const now=time(clock());
      for(const row of rows){
        if(row.at>now)return outcome("restricted");
        if(allow){
          if(policy().revision!==report.revision)return outcome("stale");
          if(allow(row)!==true)return outcome("restricted");
        }
      }
      return store.importBatch(scope,report.revision,product,rows,lexiconVersion);
    }
    function importPages(read:ReadPage,options:BackfillOptions){
      return backfill({status,previewImport,commitImport},read,options);
    }
    function remember(turn: AgentTurn, expected?: number): WriteResult | "disabled" | "skipped" {
      const p = policy();
      if (expected !== undefined && p.revision !== expected) return "stale";
      if (!p.products.includes(product)) return "disabled";
      if ((turn.role !== undefined && turn.role !== "user") ||
          (turn.private !== undefined && turn.private !== false) || privateText(turn.text)) return "skipped";
      const now = time(clock());
      const at = turn.at === undefined ? now : time(turn.at);
      // A job retry must not restore a dated source after deletion. Undated
      // inputs are live turns only and must use beginTurn() across async I/O.
      if (at > now || (turn.at !== undefined && p.erasedThrough !== undefined && at <= p.erasedThrough)) return "skipped";
      const row: AgentRecord = Object.freeze({
        product, sessionId: id(turn.sessionId), turnId: id(turn.turnId), at, text: turn.text,
        ...(turn.factKey === undefined ? {} : { factKey: id(turn.factKey) })
      });
      if (allow && allow(row) !== true) return "skipped";
      return store.apply(scope, p.revision, {kind:"append", record:row},lexiconVersion);
    }
    /**
     * One authorization and receipt path for ordinary recall, past sessions and change traces.
     * All projectors run after the host filter. A later mutation rejects the entire result.
     */
    function project<T extends Recall>(
      query:string, options:SearchOptions,
      empty:(base:Recall)=>T,
      collect:(rows:AgentRecord[], safe:SearchOptions, now:number, erasedThrough?:number, restricted?:boolean, corpus?:Corpus)=>
        {evidence:readonly AgentRecord[];omittedForBudget:number;expires?:number;details?:object},
      plan:{
        // Never copy this flag from model, query or recall options.
        ownerReview?:true;
        chooseTopics?:()=>readonly string[]|undefined;
        lexical?:"sessions"|"trajectory"|readonly string[];
        sharedMeter?:ReturnType<typeof meterFor>;
        endpoints?:OriginalPosition;
        literals?:ReturnType<typeof quoteFilter>;
        selected?:Readonly<{address:SourceAddress;active:()=>boolean}>;
      }={}
    ):T {
      const {chooseTopics,lexical,sharedMeter,endpoints,literals}=plan;
      const address=plan.selected?.address;
      const {revision,products,erasedThrough,onRequest}=policy();
      const meter=sharedMeter??meterFor(options.maxReads);
      const measured=()=>meter?{readCount:meter.readCount}:{};
      const invalid=(state:Recall["state"]):T=>empty(Object.freeze({
        state,revision,evidence:Object.freeze([]),scanned:0,omittedForBudget:0,...measured()
      }));
      if(!products.includes(product))return invalid("disabled");
      if((onRequest&&!plan.ownerReview)||privateQuery(query)||literals?.phrases.some(privateText))return invalid("private");
      const now=time(clock());
      const limit=positive(options.limit??6);
      const maxChars=positive(options.maxChars??2400);
      const asOf=Math.min(now,time(options.asOf??now));
      const since=time(options.since??0);
      if(options.products!==undefined&&!Array.isArray(options.products))throw new TypeError("Expected products array");
      const filter=options.products===undefined?undefined:new Set(options.products.map(id));
      const permitted=products.filter(name=>!filter||filter.has(name));
      const topics=chooseTopics?.();
      const terms=lexical&&store.listMatches&&!topics&&!allow&&!options.aliases&&!options.semanticScore&&
        since===0&&asOf===now ? (typeof lexical==="string"?indexQuery(query):lexical) : undefined;
      if(meter&&(!store.supportsReadBudget||!store.count))return invalid("refine");
      let raw:AgentRecord[],count:number,corpus:Corpus|undefined;
      try {
        if(address&&(!meter||!store.listSource))return invalid("refine");
        if(address&&!permitted.includes(address.product))return invalid("disabled");
        const exact=address&&store.listSource!(scope,revision,address,meter!.charge);
        if(address&&!exact)return invalid("stale");
        const matches=terms&&store.listMatches?.(scope,permitted,terms,lexiconVersion,now,lexical==="trajectory",tokenize,meter?.charge);
        // Host filters need to see every eligible original before we can
        // identify a boundary. Narrow only for an explicit source request.
        const edges=endpoints&&!allow&&since===0&&topics?.length===1&&meter
          ?store.listEndpoints?.(scope,permitted,topics[0],endpoints,asOf,lexiconVersion,meter.charge):undefined;
        const direct=literals?.terms.length?store.listContaining?.(scope,permitted,literals.terms,
          lexiconVersion,now,literalTokens,meter?.charge):undefined;
        const selected=exact??direct??edges??matches??(topics&&store.listTopics?.(scope,permitted,topics,meter?.charge));
        raw=selected?.records??store.list(scope,permitted,meter?.charge);
        count=selected?.count??raw.length;
        corpus=matches?.corpus;
      }catch(error){
        if(error===exhausted)return invalid(policy().revision===revision?"refine":"stale");
        throw error;
      }
      const wanted=topics?new Set(topics):undefined;
      const rows:AgentRecord[]=[];
      let restricted=false;
      for(const item of raw) {
        if(address&&(source(item)!==source(address)||item.at!==address.at))continue;
        if(wanted && (!item.factKey||!wanted.has(item.factKey)))continue;
        if(!permitted.includes(item.product)||item.at>asOf||item.at<since||privateText(item.text))continue;
        if(literals&&!literals.matches(item.text))continue;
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
      const output=collect(rows,safe,now,erasedThrough,restricted,corpus);
      if(stale||size(permitted)!==count||policy().revision!==revision)return invalid("stale");
      const evidence=Object.freeze(output.evidence.map(row=>Object.freeze({...row})));
      const receipt=Object.freeze({state:"ok",revision,evidence,scanned:rows.length,
        omittedForBudget:output.omittedForBudget,...measured(),...output.details}) as unknown as T;
      const included=new Set(evidence.map(source));
      const originals=rows.filter(row=>included.has(source(row)));
      const newInput=turnPriority(query)!=="search"||("reason" in receipt&&receipt.reason==="new-input")||
        ("threads" in receipt&&(receipt as unknown as Brief).threads.some(t=>t.reason==="new-input"));
      track(receipt,{question:query,permitted,count,expires:output.expires,originals,newInput,maxChars,since,asOf,
        selectionOnly:plan.selected?.active,literal:!!literals,trace:lexical==="trajectory"?receipt as unknown as Trace|Brief:undefined});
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
    function sessions(rows:readonly AgentRecord[],query:string,options:SessionOptions,corpus?:Corpus) {
      return sessionResults(rankSources(rows,query,options,corpus),options);
    }
    function validateDepth(options:SessionOptions) {
      const n=options.turnsPerSession;
      if(n!==undefined&&n!==1&&n!==2)throw new RangeError("Expected one or two turns per session");
    }
    function sessionResults(ranked:readonly {record:AgentRecord;score:number}[],options:SessionOptions){
      validateDepth(options);
      const first:typeof ranked[number][]=[],second:typeof ranked[number][]=[];
      const seen=new Map<string,number>();
      for(const hit of ranked){
        const {product,sessionId}=hit.record;
        const key=JSON.stringify([product,sessionId]);
        const count=seen.get(key)??0;
        if(!count)first.push(hit);
        else if(count===1&&options.turnsPerSession===2)second.push(hit);
        seen.set(key,count+1);
      }
      if(!second.length)return budget(first.map(h=>h.record),options);
      // Keep two different conversations at the front when available.
      // A second turn competes with the remaining sessions after a small
      // discount relative to this query's score range, including local reranks.
      const span=ranked[0].score-ranked[Math.min(16,ranked.length)-1].score;
      const preferred=first.slice(0,2);
      let i=preferred.length,j=0;
      while(i<first.length||j<second.length){
        if(i<first.length&&(j===second.length||first[i].score>=second[j].score-span/4))preferred.push(first[i++]);
        else preferred.push(second[j++]);
      }
      return budget(preferred.map(h=>h.record),options);
    }
    /** An explicit search for words the person remembers. Results are
     * historical leads only. Wording never establishes an outcome. */
    function findQuotes(query:string,options:QuoteSearchOptions):Recall {
      const {containing,order="latest",maxReads=64,limit,maxChars,products,since,asOf}=options;
      if(order!=="earliest"&&order!=="latest")throw new TypeError("Unknown observation order");
      const literals=quoteFilter(containing);
      const leads=project(query,{limit,maxChars,products,since,asOf,maxReads},x=>x,(rows,safe)=>{
        rows.sort(order==="latest"?latestFirst:(a,b)=>latestFirst(b,a));
        const evidence:AgentRecord[]=[];
        let used=0;
        for(const row of rows){
          if(evidence.length>=safe.limit!||used+row.text.length>safe.maxChars!)break;
          evidence.push(row);
          used+=row.text.length;
        }
        return {evidence,omittedForBudget:rows.length-evidence.length};
      },{literals});
      discoveries.add(leads);
      return leads;
    }
    /** Reopen an original the user chose in an authenticated message list.
     * No text search fallback, model prompt or adjacent lookup. Call isCurrent
     * again before displaying it. A source address alone never grants access. */
    function revisit(target:SourceAddress,options:Readonly<{signedIn:()=>boolean;maxChars?:number}>):Recall {
      const address=Object.freeze({product:id(target.product),sessionId:id(target.sessionId),
        turnId:id(target.turnId),at:time(target.at)});
      const maxChars=positive(options.maxChars??2400),active=loginGuard(options.signedIn);
      const stale=(readCount=0):Recall=>Object.freeze({state:"stale",revision:0,scanned:0,readCount,
        evidence:Object.freeze([]),omittedForBudget:0});
      if(!active())return stale();
      const found=project<Recall>("inspect original",{products:[address.product],maxReads:1,maxChars},x=>x,
        rows=>budget(rows,{limit:1,maxChars}),{selected:{address,active}});
      if(found.state==="ok"&&!isCurrent(found))return stale(found.readCount);
      if(!found.omittedForBudget)return found;
      return Object.freeze({...found,state:"refine" as const,evidence:Object.freeze([])});
    }
    /** Inspect the next user quote for a search hit. At most one additional
     * direct read, no broad fallback, no chain or model access. The source
     * application must attest the original order, not just the retained rows.
     * A neighbor may concern someone or something else. Never link on proximity. */
    function nextOriginal(leads:Recall,index:number,options:NextOriginalOptions):Recall{
      const {nextUserTurn,signedIn}=options;
      if(typeof nextUserTurn!=="function"||typeof signedIn!=="function")
        throw new TypeError("Provide a trusted sequence and login check");
      const gap=positive(options.maxGapMs??30*60*1000);
      const empty=(state:"refine"|"stale",readCount=0):Recall=>Object.freeze({
        state,revision:0,scanned:0,readCount,omittedForBudget:0,evidence:Object.freeze([])
      });
      const info=receipts.get(leads);
      if(!info||!discoveries.has(leads)||!isCurrent(leads))return empty("stale");
      if(info.newInput||!Number.isSafeInteger(index)||index<0||index>=leads.evidence.length)return empty("refine");
      const seed=leads.evidence[index];
      const room=info.maxChars-seed.text.length;
      if(room<=0)return empty("refine");
      const {product,sessionId,turnId,at}=seed;
      const from=Object.freeze({product,sessionId,turnId,at});
      const active=loginGuard(()=>{try{return signedIn();}catch{return false;}});
      const current=()=>active()&&isCurrent(leads);
      const asOf=info.asOf;
      function next(){
        try{
          const answer=nextUserTurn(from);
          if(answer instanceof Promise){void answer.catch(()=>{});return;}
          if(!answer||answer.product!==product||answer.sessionId!==sessionId)return;
          const n=time(answer.at),key=id(answer.turnId);
          if(key===turnId||n<=at||n-at>gap||n>asOf||n>time(clock()))return;
          return Object.freeze({product,sessionId,turnId:key,at:n});
        }catch{ return; }
      }
      if(!current())return empty("stale");
      const target=next();
      if(!current())return empty("stale");
      if(!target)return empty("refine");
      // Reuse the same owner-only route as an explicit selection. Bind the
      // result to its original search as well as to the live source position.
      const hit=revisit(target,{signedIn:current,maxChars:room});
      const reads=hit.readCount;
      if(hit.state==="stale"||!current())return empty("stale",reads);
      const row=hit.evidence[0];
      if(hit.state!=="ok"||hit.evidence.length!==1||reads!==1||
         (seed.factKey&&row.factKey&&seed.factKey!==row.factKey))return empty("refine",reads);
      const samePosition=loginGuard(()=>{
        if(!current())return false;
        const position=next();
        return position?.turnId===target.turnId&&position.at===target.at&&current();
      });
      const result:Recall=Object.freeze({...hit});
      track(result,{...info,originals:[row],selectionOnly:active,validPair:samePosition,
        validFinder:()=>isCurrent(leads)});
      return isCurrent(result)?result:empty("stale",reads);
    }
    /** Explore previous sessions. The default retains one lead per conversation. */
    function findSessions(query:string,options:SessionOptions={}):Recall {
      validateDepth(options);
      const leads=project(query,options,x=>x,(rows,safe,_now,_erased,_restricted,corpus)=>sessions(rows,query,safe,corpus),{lexical:"sessions"});
      discoveries.add(leads);
      return leads;
    }
    /**
     * Find the best literal clue, then look up distinctive phrases it shares
     * with other user turns. This suggests leads for review only. Never link
     * topics or send this material to a model just because words overlap.
     */
    function trail(query:string,options:TrailOptions={}):Trail {
      if(options.products!==undefined&&!Array.isArray(options.products))throw new TypeError("Expected products array");
      const scopeOptions:TrailOptions={
        products:options.products===undefined?undefined:[...options.products],
        since:options.since,asOf:options.asOf,limit:options.limit??3,maxChars:options.maxChars??1600
      };
      const links=Object.freeze([]);
      const empty=(base:Recall):Trail=>Object.freeze({...base,links,reason:"missing"});
      const meter=meterFor(options.maxReads);
      const lookup=trailQuery(query);
      const primary=project<Trail>(query,scopeOptions,empty,(rows,safe,_now,_erased,_restricted,corpus)=>{
        const picked=chooseSeed(query,rankSources(rows,lookup,safe,corpus),safe.maxChars!);
        return {evidence:picked.row?[picked.row]:[],omittedForBudget:picked.reason==="budget"?1:0,
          details:{links,reason:picked.reason}};
      },{lexical:indexQuery(lookup),sharedMeter:meter});
      if(!primary.evidence.length||scopeOptions.limit===1)return primary;
      const seed=primary.evidence[0];
      const keys=cues(seed);
      if(!keys.length)return primary;
      const stale=()=>empty(Object.freeze({state:"stale",scanned:0,revision:primary.revision,
        evidence:Object.freeze([]),omittedForBudget:0}));
      if(!isCurrent(primary))return stale();
      let present=false;
      const next=project<Trail>(query,scopeOptions,empty,(rows,safe)=>{
        present=rows.some(r=>source(r)===source(seed)&&r.text===seed.text&&r.at===seed.at&&r.factKey===seed.factKey);
        return related(seed,rows,keys,safe.limit!,safe.maxChars!);
      },{lexical:[...new Set(keys.map(k=>k.word))],sharedMeter:meter});
      if(next.state==="refine")return next;
      if(!present||!isCurrent(primary)||!isCurrent(next))return stale();
      const result=Object.freeze({...next,scanned:primary.scanned+next.scanned});
      track(result,receipts.get(next)!);
      return result;
    }
    /** Optional historical search in a process-local packed index. This
     * cannot support an arbitrary time-dependent per-record host filter. */
    function localFinder(options:LocalFinderOptions):LocalFinder {
      const {products}=options;
      if(!Array.isArray(products)||!products.length)throw new TypeError("Provide source products");
      const permitted=Array.from(products,id);
      if(new Set(permitted).size!==permitted.length)throw new TypeError("Duplicate source product");
      if(allow||!store.supportsReadBudget||!store.count||!store.localRows)
        throw new Error("LOCAL_INDEX_UNAVAILABLE");
      const {revision,enabled}=status();
      function granted(){
        const p=policy();
        return !p.onRequest&&p.revision===revision&&p.products.includes(product)&&permitted.every(name=>p.products.includes(name));
      }
      if(!enabled||!granted())throw new Error("LOCAL_INDEX_UNAVAILABLE");
      const stop=(target:string)=>{if(scope===target)finder.close();};
      const ref=new WeakRef(stop);
      const finder:LocalFinder=createLocalFinder({
        products:permitted,revision,permitted:granted,count:()=>size(permitted),
        read:(request,charge)=>store.localRows!(scope,revision,permitted,request,charge),
        snapshot:store.localSnapshot?request=>store.localSnapshot!(scope,revision,product,request):undefined,
        clock:()=>time(clock()),
        blocked:question=>{
          if(privateQuery(question))return "private";
          if(livePriority(question)!=="search"||/\d{4}[-/年]\d{1,2}[-/月]\d{1,2}/u.test(question))return "refine";
        },
        admit:row=>!privateText(row.text),
        // Retain the weak registry target for as long as the finder lives.
        unregister(){finders.delete(ref);return stop;},
        track(result,question,since,asOf,maxChars,count,validFinder){
          track(result,{question,since,asOf,maxChars,count,permitted,validFinder,
            originals:[...result.evidence],literal:true});
          discoveries.add(result);
        }
      },options);
      for(const item of finders)if(!item.deref())finders.delete(item);
      finders.add(ref);
      return finder;
    }
    /** Local async scoring, including per-batch revalidation and strict binding to the original rows. */
    async function findSessionsAsync(query:string,score:BatchScorer,options:AsyncSearchOptions={}):Promise<Recall> {
      validateDepth(options);
      let settings:SessionOptions={};
      const cap=options.rerankLimit===undefined?undefined:positive(options.rerankLimit);
      let hits:ReturnType<typeof shortlist>|undefined;
      const snapshot=project(query,{...options,semanticScore:undefined},x=>x,(rows,safe,_now,_erased,_restricted,corpus)=>{
        settings={...safe,aliases:safe.aliases?.map(a=>[...a]),weights:safe.weights?{...safe.weights}:undefined};
        if(cap!==undefined){
          hits=shortlist(rows,query,settings,cap,corpus);
          return {evidence:hits.map(h=>h.record),omittedForBudget:0,details:{scored:0}};
        }
        return {evidence:rows,omittedForBudget:0};
      },{lexical:cap===undefined?undefined:"sessions"});
      if(snapshot.state!=="ok"||!snapshot.evidence.length)return snapshot;
      const batchSize=positive(options.batchSize??32);
      const stale=():Recall=>Object.freeze({state:"stale",revision:snapshot.revision,evidence:Object.freeze([]),
        scanned:0,omittedForBudget:0});
      const values:number[]=[];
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
          values.push(value);
        }
      }
      if(!isCurrent(snapshot))return stale();
      let ranked:ReturnType<typeof sessions>;
      if(hits){
        ranked=sessionResults(rerank(hits,values,settings.weights),settings);
      }else{
        const semantic=new Map(all.map((row,i)=>[row,values[i]]));
        ranked=sessions(all,query,{...settings,semanticScore:row=>semantic.get(row)??0});
      }
      if(!isCurrent(snapshot))return stale();
      const receipt=Object.freeze({...snapshot,...ranked,...(hits?{scored:values.length}:{}),evidence:Object.freeze(ranked.evidence)});
      const state=receipts.get(snapshot)!;
      const included=new Set(receipt.evidence.map(source));
      track(receipt,{...state,originals:state.originals.filter(row=>included.has(source(row)))});
      discoveries.add(receipt);
      return receipt;
    }
    /**
     * Let a trusted reviewer read the next retained user turn with the lead,
     * even if it shares no words. Never equate adjacency with agreement.
     * Only an original search can initiate this separately metered operation.
     */
    async function reviewNext(leads:Recall,index:number,decide:EvidenceReviewer,
        options:FollowingOptions={}):Promise<Review> {
      // Never ignore a supplied source check, even from untyped JS callers.
      if(options&&"isAdjacent" in options)return reviewAdjacent(leads,index,decide,options as AdjacentOptions);
      return reviewFollowing(leads,index,decide,options);
    }
    /** Require source-order confirmation before revealing a pair to the
     * reviewer. The host must track edits, hidden turns and conversation cuts.
     * A true result proves adjacency, never the meaning of the second turn. */
    async function reviewAdjacent(leads:Recall,index:number,decide:EvidenceReviewer,
        options:AdjacentOptions):Promise<Review> {
      const check=options?.isAdjacent;
      if(typeof check!=="function")throw new TypeError("Provide a synchronous source-order check");
      return reviewFollowing(leads,index,decide,options,check);
    }
    async function reviewFollowing(leads:Recall,index:number,decide:EvidenceReviewer,
        options:FollowingOptions,check?:AdjacentOptions["isAdjacent"]):Promise<Review> {
      const info=receipts.get(leads);
      const meter=meterFor(positive(options.maxReads??64))!;
      const maxGap=positive(options.maxGapMs??30*60*1000);
      const empty=(reason:Review["reason"],refine=false):Review=>Object.freeze({
        state:refine?"refine":reason==="stale"?"stale":"ok",reason,revision:info?leads.revision:0,
        scanned:0,readCount:meter.readCount,omittedForBudget:0,evidence:Object.freeze([])
      });
      if(!info||!isCurrent(leads))return empty("stale");
      if(!discoveries.has(leads)||!Number.isSafeInteger(index)||index<0||index>=leads.evidence.length)
        return empty("invalid");
      if(info.newInput)return empty("insufficient");
      if(!store.supportsReadBudget||!store.count)return empty("unavailable",true);
      const seed=leads.evidence[index];
      let rows:AgentRecord[];
      try{
        rows=store.listFollowing?.(scope,seed,meter.charge)??store.list(scope,[seed.product],meter.charge);
      }catch(error){
        if(error===exhausted)return isCurrent(leads)?empty("unavailable",true):empty("stale");
        throw error;
      }
      if(!isCurrent(leads))return empty("stale");
      // Find the immediate successor before filtering it. Never jump over a
      // denied source, break a tie by row id, or widen the original time range.
      let present=false,ambiguous=false,next:AgentRecord|undefined;
      for(const row of rows){
        if(row.product!==seed.product||row.sessionId!==seed.sessionId)continue;
        if(row.turnId===seed.turnId){
          if(present||row.at!==seed.at||row.factKey!==seed.factKey||row.text!==seed.text)return empty("stale");
          present=true;
        }else if(row.at===seed.at)return empty("insufficient");
        else if(row.at>seed.at){
          if(!next||row.at<next.at){next=row;ambiguous=false;}
          else if(row.at===next.at)ambiguous=true;
        }
      }
      if(!present)return empty("stale");
      if(!next||ambiguous||next.at>info.asOf||next.at-seed.at>maxGap||privateText(next.text)||
        seed.text.length+next.text.length>info.maxChars||
        (seed.factKey&&next.factKey&&seed.factKey!==next.factKey))return empty("insufficient");
      const following=Object.freeze({...next});
      if(allow&&allow(following)!==true)return empty(isCurrent(leads)?"insufficient":"stale");
      if(!isCurrent(leads))return empty("stale");
      let validPair:(()=>boolean)|undefined;
      if(check){
        const ref=({turnId,at}:AgentRecord)=>Object.freeze({turnId,at});
        const turns=Object.freeze({product:seed.product,sessionId:seed.sessionId,
          before:ref(seed),after:ref(following)});
        // This receipt and everything derived from it share a one-way latch.
        // An unavailable source index must never make an old approval reusable.
        let valid=true;
        let unavailable=false;
        validPair=()=>{
          if(!valid)return false;
          valid=false;
          try{
            const answer:unknown=check(turns);
            if(answer instanceof Promise)void answer.catch(()=>{});
            if(answer!==true&&answer!==false)unavailable=true;
            valid=answer===true;
          }catch{unavailable=true;}
          return valid;
        };
        if(!validPair())return empty(!isCurrent(leads)?"stale":unavailable?"unavailable":"insufficient");
        if(!isCurrent(leads))return empty("stale");
      }
      const pair:Recall=Object.freeze({state:"ok",revision:leads.revision,scanned:rows.length,
        readCount:meter.readCount,omittedForBudget:0,evidence:Object.freeze([seed,following])});
      const originals=info.originals.filter(row=>source(row)!==source(following));
      track(pair,{...info,originals:[...originals,following],together:true,validPair});
      const result=await review(pair,decide);
      return isCurrent(pair)&&isCurrent(leads)?result:empty("stale");
    }
    function trace(query:string,options:TraceOptions={}):Trace {
      let topic:string|undefined;
      return project<Trace>(query,options,
        base=>Object.freeze({...base,evidence:Object.freeze([]),next:"abstain",reason:"missing"}),
        (rows,safe,now,erasedThrough,restricted,corpus)=>{
          const result=traceSources(rows,query,{...safe,topic,freshForMs:options.freshForMs,questionKind:options.questionKind},{now,erasedThrough,restricted,corpus});
          const {next,reason}=result;
          return {...result,details:{next,reason}};
        },{lexical:"trajectory",chooseTopics:()=>{
          topic=options.topic===undefined?undefined:id(options.topic);
          return topic===undefined?undefined:[topic];
        }});
    }
    /** Assemble independently dated histories relevant to one question. Never store a profile. */
    function brief(query:string,options:BriefOptions={}):Brief {
      let topics:string[]|undefined;
      return project<Brief>(query,options,
        base=>Object.freeze({...base,evidence:Object.freeze([]),threads:Object.freeze([])}),
        (rows,safe,now,erasedThrough,restricted,corpus)=>{
          const maxTopics=positive(options.maxTopics??3);
          return briefSources(rows,query,{...safe,topics,maxTopics,freshForMs:options.freshForMs,questionKind:options.questionKind},
            {now,erasedThrough,restricted,corpus});
        },{lexical:"trajectory",chooseTopics:()=>{
          if(options.topics!==undefined&&!Array.isArray(options.topics))throw new TypeError("Expected topics array");
          topics=options.topics?.map(id);
          return topics;
        }});
    }
    /** Recheck the verified login separately. A receipt only covers this handle and this read. */
    function isCurrent(receipt:Recall) { return currentReceipt(receipt); }
    function currentReceipt(receipt:Recall,afterReview?:()=>boolean) {
      const snapshot=receipts.get(receipt);
      if(!snapshot||receipt.state!=="ok"||(snapshot.selectionOnly&&!snapshot.selectionOnly())||
          policy().revision!==receipt.revision)return false;
      if(snapshot.expires!==undefined&&time(clock())>=snapshot.expires)return false;
      if(allow)for(const row of snapshot.originals) {
        if(policy().revision!==receipt.revision||allow(row)!==true)return false;
      }
      if(snapshot.selectionOnly&&!snapshot.selectionOnly())return false;
      if(snapshot.validPair&&!snapshot.validPair())return false;
      // A host filter can itself observe a logout or a replacement request.
      // Check the login after it, before the final count and grant checks.
      if(afterReview&&!afterReview())return false;
      if(snapshot.validFinder&&!snapshot.validFinder())return false;
      if(size(snapshot.permitted)!==snapshot.count)return false;
      const p=policy();
      return p.revision===receipt.revision&&p.products.includes(product);
    }
    function historyOnly(info:ReceiptInfo) {
      const trace=info.trace;
      return trace&&("threads" in trace?trace.threads.every(t=>t.next==="history-only"):trace.next==="history-only");
    }
    // The short trace may focus on one sentence. Never ask a reviewer to
    // judge an excerpt while the model receives a different, complete turn.
    function complete(receipt:Recall,info:ReceiptInfo){
      const bySource=new Map(info.originals.map(row=>[source(row),row]));
      const rows:AgentRecord[]=[];
      let space=info.maxChars;
      for(const selected of receipt.evidence){
        const row=bySource.get(source(selected));
        if(!row||row.text.length>space)return;
        rows.push(row);
        space-=row.text.length;
      }
      return Object.freeze(rows);
    }
    function permittedSelection(receipt:Recall,info:ReceiptInfo) {
      if(!receipt.evidence.length||info.selectionOnly||info.newInput||info.together&&receipt.evidence.length!==2)return false;
      if(info.checks?.some(check=>check(receipt).evidence.length!==receipt.evidence.length))return false;
      const trace=info.trace;
      const chosen=new Set(receipt.evidence.map(source));
      if(info.required&&(info.required.length!==chosen.size||info.required.some(key=>!chosen.has(key))))return false;
      if(trace)for(const t of "threads" in trace?trace.threads:[trace]){
        if(withhold(t)&&t.evidence.some(row=>chosen.has(source(row))))return false;
      }
      if(historyOnly(info))return true;
      // The caller chose a subset of a receipt. Within a linked topic never
      // substitute an older report for the newest observation on that receipt.
      const latest=new Map<string,number>();
      for(const row of receipt.evidence)if(row.factKey)
        latest.set(row.factKey,Math.max(latest.get(row.factKey)??0,row.at));
      for(const row of info.originals)if(row.factKey){
        const at=latest.get(row.factKey);
        if(at!==undefined&&(at<row.at||at===row.at&&!chosen.has(source(row))))return false;
      }
      return true;
    }
    /**
     * A second, optional pass for question answering. Indexes select full, unaltered source
     * records. No text emitted by a judge is accepted as user evidence.
     */
    async function review(receipt:Recall, decide:EvidenceReviewer):Promise<Review> {
      const state=receipts.get(receipt);
      const measured=state?.together?{readCount:receipt.readCount}:{};
      const empty=(reason:Review["reason"]):Review=>Object.freeze({...measured,
        state:reason==="stale"?"stale":"ok",revision:state?receipt.revision:0,scanned:state?receipt.scanned:0,
        evidence:Object.freeze([]),omittedForBudget:0,reason
      });
      if(!state||!isCurrent(receipt))return empty("stale");
      const withheld=()=>{
        const result=empty("insufficient");
        track(result,state);
        return result;
      };
      const rows=complete(receipt,state);
      if(!rows||!permittedSelection(receipt,state))return withheld();
      const candidates=Object.freeze(rows.map(({at,text},index)=>Object.freeze({index,at,text})));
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
        ...measured,state:"ok",revision:receipt.revision,scanned:receipt.scanned,reason:"selected",
        omittedForBudget:receipt.omittedForBudget,
        evidence:Object.freeze(rows.filter((_,index)=>indices.has(index)))
      });
      if(!permittedSelection(approved,state))return withheld();
      track(approved,state);
      return approved;
    }
    /** Withhold near matches missing a named detail. Passing the screen is not proof of an answer. */
    function screen(receipt:Recall,options:ScreenOptions={}):ScreenedSources{
      const state=receipts.get(receipt);
      const stale=():ScreenedSources=>Object.freeze({state:"stale",revision:0,action:"withhold",reason:"stale",
        requirements:0,missing:0,scanned:0,omittedForBudget:0,evidence:Object.freeze([])});
      if(!state||state.selectionOnly||!isCurrent(receipt))return stale();
      const check=detailCheck(state.question,options);
      const result=check(receipt);
      if(!isCurrent(receipt))return stale();
      track(result,result.requirements?{...state,checks:[...state.checks??[],check]}:state);
      return result;
    }
    /** Render a small model payload. Citation metadata stays on the server.
     * Recheck isCurrent(packet) before sending and again before delivering the answer. */
    function packet(receipt:Trace|Brief|Review,options:PacketOptions={}):ContextPacket {
      const state=receipts.get(receipt);
      if(!state||!isCurrent(receipt))return noPacket("stale");
      if(state.selectionOnly)return noPacket("insufficient",receipt);
      const settings=state.newInput?undefined:packetSettings(options);
      const result=!settings?noPacket("new-input",receipt):
        assemble(receipt,state.originals,settings,()=>isCurrent(receipt),state.literal||historyOnly(state),state.together);
      if(!isCurrent(receipt))return noPacket("stale");
      if(result.reason==="ready"&&!permittedSelection(result,state))return noPacket("insufficient",receipt);
      if(result.state==="ok")track(result,settings?.requireAll&&result.reason==="ready"?
        {...state,required:result.evidence.map(source)}:state);
      return result;
    }
    /** Resolve only local reference numbers on this exact packet. Display server
     * originals instead of asking a model to reproduce source text, dates or IDs. */
    function cite(packet:ContextPacket,refs:readonly number[]):CitationResult {
      const fail=(reason:"invalid"|"incomplete"|"stale"):CitationResult=>Object.freeze({
        state:reason==="stale"?"stale":"ok",reason,revision:0,evidence:Object.freeze([]),scanned:0,omittedForBudget:0
      });
      const info=receipts.get(packet);
      if(!info||!isCurrent(packet))return fail("stale");
      if(packet.reason!=="ready"||!Array.isArray(refs))return fail("invalid");
      const length=refs.length;
      if(!length||length>packet.evidence.length)return fail("invalid");
      const chosen=new Set<number>();
      const rows:Citation[]=[];
      for(let i=0;i<length;i++){
        const n=refs[i];
        if(!Number.isSafeInteger(n)||n<1||n>packet.evidence.length||chosen.has(n))return fail("invalid");
        chosen.add(n);
        rows.push(packet.evidence[n-1]);
      }
      if(!isCurrent(packet))return fail("stale");
      const result:CitationResult=Object.freeze({
        state:"ok",reason:"resolved",revision:packet.revision,evidence:Object.freeze(rows),scanned:packet.scanned,
        omittedForBudget:packet.omittedForBudget
      });
      if(!permittedSelection(result,info))return fail("incomplete");
      track(result,info);
      return result;
    }
    function context(result:Trace|Brief,language:"en"|"zh"="en") {
      const info=receipts.get(result);
      if(!info||!isCurrent(result)||info.newInput||info.trace!==result)return "";
      const rows=complete(result,info);
      if(!rows)return "";
      const full=new Map(rows.map(row=>[source(row),row]));
      return renderEvidence(result,language,row=>full.get(source(row))!);
    }
    /** One live conversation on one authenticated connection. Host calls receive
     * for every new turn, even if the user pauses memory or corrects the subject.
     * A no-write turn still cancels delivery of an older in-flight reply. */
    function conversation(signedIn:()=>boolean) {
      if(typeof signedIn!=="function")throw new TypeError("Provide a current-login check");
      let active:object|undefined;
      let closed=false;
      const unavailable:LiveTurn=Object.freeze({action:"unavailable",isCurrent:()=>false});
      function beginRequest(){
        const ticket=active={};
        return ()=>{
          if(closed||active!==ticket)return false;
          let verified=false;
          try{verified=signedIn()===true;}
          finally{
            // If verification throws, propagate it but retire the old login.
            if(!verified){closed=true;active=undefined;}
          }
          return !closed&&active===ticket;
        };
      }
      /** Bind topic on the server to one subject the account holder chose
       * to inspect. Explicit UI action only. Preserve original wording and
       * do not convert these endpoints into an assertion about the present. */
      function originals(topic:string,options:OriginalOptions={}):OriginalView{
        const stop=(action:OriginalView["action"],readCount=0):OriginalView=>
          Object.freeze({action,readCount,read:()=>null});
        if(closed)return stop("unavailable");
        const current=beginRequest();
        const ticket=active;
        if(!current())return stop("unavailable");
        const wanted=id(topic);
        const {which="both",maxReads=32,maxChars=2400,products}=options;
        if(which!=="both"&&which!=="first"&&which!=="latest"&&which!=="all")throw new TypeError("Invalid date selection");
        positive(maxReads);positive(maxChars);
        if(!current())return stop("unavailable");
        let tied=false;
        const receipt=project<Recall>("show original words",{products,maxReads,maxChars},e=>e,rows=>{
          if(!rows.length)return {evidence:[],omittedForBudget:0};
          const ordered=rows.sort((a,b)=>a.at-b.at);
          const last=ordered.length-1;
          const ambiguous=which==="all"?ordered.some((row,i)=>i>0&&ordered[i-1].at===row.at):
            last>0&&((which!=="latest"&&ordered[0].at===ordered[1].at)||
              (which!=="first"&&ordered[last].at===ordered[last-1].at));
          if(ambiguous){
            tied=true;
            return {evidence:[],omittedForBudget:0};
          }
          const evidence=which==="all"?ordered:which==="latest"?[ordered[last]]:
            which==="first"||last===0?[ordered[0]]:[ordered[0],ordered[last]];
          if(evidence.reduce((n,e)=>n+e.text.length,0)>maxChars)return {evidence:[],omittedForBudget:evidence.length};
          return {evidence,omittedForBudget:0};
        },{ownerReview:true,chooseTopics:()=>[wanted],endpoints:which==="all"?undefined:which});
        const readCount=receipt.readCount??0;
        if(!current())return stop("unavailable",readCount);
        if(receipt.state==="refine"||receipt.omittedForBudget)return stop("refine",readCount);
        if(!currentReceipt(receipt,current)||closed||active!==ticket)return stop("unavailable",readCount);
        if(tied)return stop("clarify",readCount);
        if(!receipt.evidence.length)return stop("empty",readCount);
        const quotes=Object.freeze(receipt.evidence.map(({product,at,text})=>Object.freeze({product,at,text})));
        let retired=false;
        return Object.freeze({action:"show",readCount,read(){
          if(retired)return null;
          // Also block re-entrant reads and permanently discard this view
          // if a policy, storage or host callback throws during delivery.
          retired=true;
          if(!current()||quotes.at(-1)!.at>time(clock())||
              !currentReceipt(receipt,current)||closed||active!==ticket)return null;
          retired=false;
          return quotes;
        }});
      }
      /** Resolve previously confirmed links in search order. Review only.
       * Reuse the exact reader, product set, time window and source budget.
       * A search lead is not proof that this pair answers the question. */
      function reconnect(leads:Recall,options:ReconnectOptions):ReconnectView{
        let prior=0;
        const stop=(action:ReconnectView["action"]):ReconnectView=>Object.freeze({
          action,readCount:prior,read:()=>null
        });
        if(closed)return stop("unavailable");
        const current=beginRequest(),ticket=active;
        const info=receipts.get(leads);
        if(!current()||!info||!discoveries.has(leads)||info.newInput||info.selectionOnly||
           !currentReceipt(leads,current)||active!==ticket)return stop("unavailable");
        const {maxReads,maxTopics=2,maxChars=info.maxChars}=options;
        const cap=positive(maxTopics);
        let remaining=Math.min(positive(maxChars),info.maxChars);
        const meter=meterFor(positive(maxReads))!;
        if(leads.readCount===undefined)return stop("refine");
        prior=leads.readCount;
        if(prior>maxReads)return stop("refine");
        meter.charge(prior);
        const keys=new Map<string,number>();
        for(const [i,row] of leads.evidence.entries()){
          if(!row.factKey||keys.has(row.factKey))continue;
          keys.set(row.factKey,i);
          if(keys.size>=cap)break;
        }
        const valid=()=>current()&&currentReceipt(leads,current)&&!closed&&active===ticket;
        const inputs:Recall[]=[],pairs:LinkedPair[]=[];
        for(const [topic,match] of keys){
          if(!valid()||time(clock())<info.asOf)return stop("unavailable");
          let tied=false,restricted=false;
          const hit=project<Recall>("inspect linked originals",{
            products:info.permitted,since:info.since,asOf:info.asOf,maxChars:info.maxChars
          },x=>x,(rows,_safe,_time,_deleted,hidden)=>{
            restricted=!!hidden;
            rows.sort(latestFirst);
            const end=rows.length-1;
            tied=end>0&&(rows[0].at===rows[1].at||rows[end].at===rows[end-1].at);
            return {evidence:end>0?[rows[end],rows[0]]:rows,omittedForBudget:0};
          },{chooseTopics:()=>[topic],endpoints:"both",sharedMeter:meter});
          prior=meter.readCount;
          if(hit.state==="refine")return stop("refine");
          if(restricted||!currentReceipt(hit,current)||!valid()||!hit.evidence.length)return stop("unavailable");
          if(tied)return stop("clarify");
          inputs.push(hit);
          if(hit.evidence.length===1)continue;
          const [first,latest]=hit.evidence;
          if(first.factKey!==topic||latest.factKey!==topic||first.at>=latest.at)return stop("unavailable");
          if((remaining-=first.text.length+latest.text.length)<0)return stop("refine");
          pairs.push(Object.freeze({match,first,latest}));
        }
        if(!valid())return stop("unavailable");
        if(!pairs.length)return stop("empty");
        Object.freeze(pairs);
        let retired=false;
        const read=()=>{
          if(retired)return null;
          retired=true;
          if(!valid()||time(clock())<info.asOf||!inputs.every(r=>currentReceipt(r,current))||!valid())return null;
          retired=false;
          return pairs;
        };
        if(!read())return stop("unavailable");
        return Object.freeze({action:"show",readCount:prior,read});
      }
      /** Compare the latest approved sources for a set of topics against
       * the sources an owner saw on a previous visit. A bookmark is a host
       * reference, not an authorization. Always resolve the originals again.
       * A dated change in ONE input can put an entire plan up for review. */
      function inspect(options:ComparisonOptions,check?:{age:number;since?:number;recheck?:true}):ComparisonView{
        let meter:ReturnType<typeof meterFor>;
        const stop=(action:ComparisonView["action"]):ComparisonView=>
          Object.freeze({action,readCount:meter?.readCount??0,read:()=>null});
        if(closed)return stop("unavailable");
        const current=beginRequest(),ticket=active;
        if(!current())return stop("unavailable");
        const {topics,from,maxReads=32,maxChars=2400}=options;
        let remaining=check?Infinity:positive(maxChars);
        meter=meterFor(maxReads);
        if(!Array.isArray(topics)||!topics.length)throw new TypeError("Provide the subjects to compare");
        if(topics.length>maxReads)return stop("refine");
        const keys=Array.from(topics,id);
        if(new Set(keys).size!==keys.length)throw new TypeError("Duplicate topic");
        let earlier:readonly (SourceAddress & {topic:string})[]|undefined;
        let checkedAt=0,revision:number|undefined;
        if(from!==undefined){
          if(!from||from.version!==1||from.scope!==scope||from.reader!==product)return stop("unavailable");
          const {sources}=from;
          checkedAt=time(from.checkedAt);
          revision=positive(from.revision);
          if(!Array.isArray(sources)||sources.length!==keys.length)return stop("unavailable");
          earlier=Array.from(sources,row=>Object.freeze({topic:id(row.topic),product:id(row.product),
            at:time(row.at),sessionId:id(row.sessionId),turnId:id(row.turnId)}));
          if(earlier.some((r,i)=>r.topic!==keys[i]||r.at>checkedAt))return stop("unavailable");
        }
        if(!current())return stop("unavailable");
        const now=time(clock()),initial=policy();
        if(now<checkedAt||!initial.products.includes(product)||check&&initial.onRequest||
           (revision!==undefined&&initial.revision!==revision))return stop("unavailable");
        if(check){
          if(!earlier)return stop("unavailable");
          if(now-checkedAt>=check.age){check.recheck=true;return stop("unavailable");}
          check.since=checkedAt;
        }
        if(!store.count||!store.supportsReadBudget)return stop("refine");
        const count=size(initial.products);
        const same=()=>!closed&&active===ticket&&time(clock())>=now&&
          policy().revision===initial.revision&&size(initial.products)===count&&
          !closed&&active===ticket;
        const inputs:Recall[]=[];
        const entries:Comparison["entries"][number][]=[];
        const latest:HistoryMark["sources"][number][]=[];
        for(const [i,topic] of keys.entries()){
          if(!current()||!same())return stop("unavailable");
          let ambiguous=false,restricted=false;
          const result=project<Recall>("show latest original",{maxChars},x=>x,(rows,_safe,_now,_erased,hidden)=>{
            restricted=!!hidden;
            const ordered=rows.sort(latestFirst);
            ambiguous=ordered.length>1&&ordered[0].at===ordered[1].at;
            return {evidence:ordered.slice(0,1),omittedForBudget:0};
          },{ownerReview:check?undefined:true,chooseTopics:()=>[topic],endpoints:"latest",sharedMeter:meter});
          if(result.state==="refine")return stop("refine");
          if(restricted||!currentReceipt(result,current)||!same())return stop("unavailable");
          if(ambiguous)return stop("clarify");
          const last=result.evidence[0],prior=earlier?.[i];
          if(!last)return stop(earlier?"unavailable":"empty");
          if(last.at>now||last.factKey!==topic)return stop("unavailable");
          if((remaining-=last.text.length)<0)return stop("refine");
          inputs.push(result);
          latest.push(Object.freeze({topic,product:last.product,at:last.at,sessionId:last.sessionId,turnId:last.turnId}));
          let previous:Readonly<AgentRecord>|undefined;
          if(prior){
            const equal=source(last)===source(prior);
            if(equal?last.at!==prior.at:last.at<=prior.at)return stop("unavailable");
            if(!equal){
              // A background check cannot disclose a superseded source or
              // replace approval. A changed input alone is enough to stop.
              if(check){check.recheck=true;return stop("unavailable");}
              if(!current()||!same())return stop("unavailable");
              const old=project<Recall>("show previously approved original",{products:[prior.product],maxChars},x=>x,
                rows=>({evidence:rows,omittedForBudget:0}),{ownerReview:true,selected:{address:prior,active:current},sharedMeter:meter});
              if(old.state==="refine")return stop("refine");
              if(!currentReceipt(old,current)||!same()||old.evidence.length!==1||
                old.evidence[0].factKey!==topic)return stop("unavailable");
              previous=old.evidence[0];
              if((remaining-=previous.text.length)<0)return stop("refine");
              inputs.push(old);
            }
          }
          entries.push(Object.freeze({topic,latest:last,...(previous?{previous}:{})}));
        }
        const mark:HistoryMark=Object.freeze({version:1,scope,reader:product,revision:initial.revision,
          checkedAt:now,sources:Object.freeze(latest)});
        const view:Comparison=Object.freeze({mark,changed:entries.some(v=>!!v.previous),entries:Object.freeze(entries)});
        let retired=false;
        const read=()=>{
          if(retired)return null;
          retired=true;
          if(!current()||!same()||!inputs.every(r=>currentReceipt(r,current))||!same())return null;
          retired=false;
          return view;
        };
        if(!read())return stop("unavailable");
        return Object.freeze({action:"show",readCount:meter!.readCount,read});
      }

      function compare(options:ComparisonOptions):ComparisonView{
        return inspect(options);
      }
      /** A previous user-approved observation is one prerequisite, not consent
       * to send a message. Keep ordinary authorization and delivery checks. */
      function guard(options:GuardOptions):GuardView{
        const check:{age:number;since?:number;recheck?:true}={age:positive(options.maxAgeMs)};
        const {topics,from,maxReads}=options;
        const view=inspect({topics,from:from??undefined,maxReads},check);
        const readCount=view.readCount;
        if(view.action!=="show"||check.since===undefined)return Object.freeze({
          action:check.recheck||view.action==="clarify"?"recheck":"unavailable",readCount,isCurrent:()=>false
        });
        const since=check.since;
        let retired=false;
        const isCurrent=()=>{
          if(retired)return false;
          retired=true;
          const state=view.read();
          if(!state||state.changed||time(clock())-since>=check.age)return false;
          retired=false;
          return true;
        };
        return Object.freeze({action:"unchanged",readCount,isCurrent});
      }
      function receive(text:string,options:LiveOptions={}):LiveTurn {
        if(closed)return unavailable;
        const current=beginRequest();
        const ticket=active;
        if(!current())return unavailable;
        function result(action:LiveTurn["action"],data?:ContextPacket):LiveTurn{
          let retired=false;
          const valid=()=>{
            if(retired)return false;
            retired=true;
            if(!current()||(data&&!currentReceipt(data,current))||closed||active!==ticket)return false;
            retired=false;
            return true;
          };
          return valid()?Object.freeze({action,...(data?{packet:data}:{}),isCurrent:valid}):unavailable;
        }
        // Don't read policy, call the host filter or look up any old records
        // just to respond to an explicit boundary or a present-tense correction.
        if((options.private!==undefined&&options.private!==false)||privateQuery(text))return result("pause");
        if(options.listenOnly!==undefined&&options.listenOnly!==false)return result("listen");
        const intent=livePriority(text);
        if(intent!=="search")return result(intent);
        const {trace:lookup,packet:format}=options;
        if(!current())return unavailable;
        const read=trace(text,lookup);
        if(!current())return unavailable;
        if(read.state==="private")return result("listen");
        if(read.state==="refine")return result("refine");
        if(read.state!=="ok")return unavailable;
        if(read.reason==="ambiguous")return result("clarify");
        const settings=format&&packetSettings(format);
        const data=packet(read,settings);
        if(data.reason==="stale")return unavailable;
        if(data.reason==="new-input")return result("listen");
        if(settings?.requireAll&&(read.reason==="budget"||data.reason==="budget"))return result("refine");
        if(data.reason!=="ready")return result("empty");
        return result("recall",data);
      }
      return Object.freeze({receive,originals,compare,guard,reconnect,close(){closed=true;active=undefined;}});
    }
    function beginTurn() {
      const {revision,enabled} = status();
      return Object.freeze({revision, enabled, commit: (turn: AgentTurn) =>
        enabled ? remember(turn,revision) : "disabled" as const});
    }
    return Object.freeze({
      status, indexHistory, dropIndex, conversation, beginTurn, remember, previewImport, inspectImport, commitImport, importPages, recall, revisit, nextOriginal, findQuotes, findSessions, findSessionsAsync, localFinder, reviewNext, reviewAdjacent, trail, trace, brief, context, packet, cite, screen, review, isCurrent,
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
    setRecallMode,
    confirmTopic,
    confirmConnection,
    forgetTopic: (owner:Omit<AgentIdentity,"product">,factKey:string,expected?:number) =>
      change(identity(owner), {kind:"forgetTopic",factKey:id(factKey),at:time(clock())},expected).revision,
    purge: (owner: Omit<AgentIdentity, "product">, expected?: number) =>
      change(identity(owner), {kind:"purge", at:time(clock())}, expected).revision,
  });
}
