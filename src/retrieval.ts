import {commonConcepts, dates, filler, latestFirst, splitHan, type AgentRecord} from "./rank.js";

/** Optional local scores. The host calibrates the similarity threshold for its own encoder. */
export type SearchOptions = {
  asOf?: number;
  since?: number;
  products?: readonly string[];
  limit?: number;
  maxChars?: number;
  /** Bound source records opened in a search. If exhausted, ask for a narrower query. */
  maxReads?: number;
  aliases?: readonly (readonly string[])[];
  semanticScore?: (record: Readonly<AgentRecord>, query: string) => number;
  semanticThreshold?: number;
  weights?: SearchWeights;
};

export type SearchWeights = Readonly<{
  passage: number;
  session: number;
  coverage: number;
  semantic: number;
}>;

export const defaultSearchWeights: SearchWeights = Object.freeze({
  passage: 0.44, session: 0.36, coverage: 0.2, semantic: 1.15
});
const features = ["passage","session","coverage","semantic"] as const;
function validateWeights(weights: SearchWeights) {
  if (!features.every(k=>Number.isFinite(weights[k]) && weights[k]>=0 && weights[k]<=100) ||
      !features.some(k=>weights[k]>0)) throw new RangeError("Invalid search weights");
}

const functional = new Set(("he she his her him them their herself myself yourself i'm ive dont much many often did doing does " +
  "both also yet most make made take took get got am has having had please ask like want need up down after into since " +
  "not time times would able really first last then only again else same right tell know suggest recommend help " +
  "good better previously said one two other more such such never some all best never based than long ago").split(" "));
const extras = [
  ["搬家","住在哪","住在","住处","搬到","定居","住哪","居住","move","moved","live","house","home"],
  ["叫我","称呼","名字","nickname","name"],
  ["改行","转行","换工作","跳槽","转岗","转职","换岗","调岗","career change","change jobs","new job"],
  ["担忧","担心","紧张","害怕","不安","担惊受怕","焦虑","worry","worried","anxious","nervous","afraid"],
  ["感受","心情","情绪","感觉","feel","felt","feeling","mood","emotion"],
  ["选择","决定","打算","考虑","主意","plan","decide","decision","considering","intention"],
  ["入睡","睡觉","睡眠","sleep","sleeping"],
  ["结婚","婚礼","marriage","wedding","married"],
  ["孩子","小孩","小朋友","kid","children","child"],
  ["运动","锻炼","健身","exercise","workout"],
  ["就职","入职","新工作","joined","hired"],
  ["喜欢","偏好","更想","偏爱","prefer","preference","preferred"],
  ["称呼","怎么叫","address me","call me"],
  ["聊天","谈话","交流","conversation","chat","talking"],
  ["报名","报了名","signed up","enrolled"],
];
const reduceHan = /我想知道|想问一下|一开始|我当初|最开始|最初|当初|到底|为什么|这段时间|第一次|现在|多久|多少|变化|改变|怎样|怎么|哪些|怎么样|哪个|哪次|还是|目前|一直|一下子|这个人|最后|已经|还在|还要|的是|说起|里面|时我|那份|这份|那时候|对于|有点|有没有|自己|可以|那时|有没有|好像|已经|就是|是否|什么样|哪一|一直|我想|一下|现在|以后|想要/gu;
const notAlone = /^[我你他她它您们在了有说过聊叫要是还又也和谁想请去来为问下时才几哪地儿里不把将给着个到与这那让会能从对后没很但再却就做真都呀得没更被过多该中比于而或各如至等]$/u;
const dateToken = /(?<!\d)\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?(?!\d)/gu;

function clean(s:string) {
  return s.normalize("NFKC").toLowerCase().replace(/[’']/g,"'").replace(/'s\b/g,"");
}

// Deliberately light stemming. Keep proper names and short identifiers intact.
function stem(word: string) {
  if (!/^[a-z]{4,}$/.test(word)) return word;
  if (word.endsWith("ies") && word.length>4) return word.slice(0,-3)+"y";
  if (/(?:ss|sh|ch|x)es$/.test(word)) return word.slice(0,-2);
  if (word.endsWith("s") && !/(us|ss|is)$/.test(word)) return word.slice(0,-1);
  const base=word.replace(/(?<=.{3})(ing|ed)$/u,"");
  return base!==word ? base.replace(/([bdgmnprt])\1$/u,"$1") : word;
}
function parts(text:string, query:boolean) {
  const out:string[]=[];
  for (const m of text.matchAll(/[\p{Script=Han}]+|[a-z0-9]+|[\p{L}\p{M}]+/gu)) {
    const value=m[0];
    if (/^\p{Script=Han}/u.test(value)) {
      const segments=query ? value.replace(reduceHan," ").split(splitHan).flatMap(x=>x.split(" ")) : [value];
      for (const segment of segments) {
        const a=Array.from(segment);
        for(let i=0;i<a.length;i++){
          if (i) out.push(a[i-1]+a[i]);
          if ((!query||a.length===1) && !notAlone.test(a[i])) out.push(a[i]);
        }
      }
    } else if ((value.length>1 || /\d/.test(value)) && !filler.has(value) && !functional.has(value)) {
      out.push(stem(value));
    }
  }
  return out;
}
function aliasMatcher(alternatives: readonly string[]) {
  const tests=alternatives.map(s=>clean(s).trim()).filter(Boolean).map(s=>{
    if (/^[\p{Script=Han}]+$/u.test(s)) return (text:string)=>text.includes(s);
    const re=new RegExp("(?<![a-z0-9])"+s.replace(/[.*+?^\${}()|[\]\\]/g,"\\$&")+"(?![a-z0-9])","u");
    return (text:string)=>re.test(text);
  });
  return (text:string)=>tests.some(test=>test(text));
}
const standard=[...commonConcepts,...extras].map(aliasMatcher);
export type Corpus = { documents:number; lengths:Map<string,number>; total:number; sessionCount?:number };
export type Tokenized = { length:number; words:readonly string[]; literals?:true };
/** Bump on any normalization, vocabulary, admission or tokenization change. */
export const lexiconVersion=5;
export function indexDocument(text:string):Tokenized {
  const value=clean(text);
  const tokens=parts(value,false);
  const words=new Set(tokens);
  standard.forEach((test,i)=>{if(test(value))words.add("#"+i);});
  return {length:Math.max(1,tokens.length),words:[...words]};
}
export function indexQuery(query:string):readonly string[] | undefined {
  const value=clean(query);
  if(value.search(dateToken)!==-1)return;
  const terms=[...new Set(parts(value,true))];
  const wanted=new Set(terms.length>96?[...terms.slice(0,32),...terms.slice(-64)]:terms);
  standard.forEach((test,i)=>{if(test(value))wanted.add("#"+i);});
  return [...wanted];
}

type Counts=Map<string,number>;
type Bucket={freq: Counts; length:number};
type Hit={record: AgentRecord; confidence: number; features:SearchWeights; score:number};
const bucket=():Bucket=>({freq:new Map(),length:0});
const add=(into:Counts,word:string,n=1)=>into.set(word,(into.get(word)??0)+n);

function bm25(doc:Bucket,idf:Counts,mean:number) {
  let score=0, mass=0;
  for(const [term,n] of doc.freq) {
    const w=idf.get(term)??0;
    score+=w*n*2.2/(n+1.2*(0.33+0.67*doc.length/Math.max(1,mean)));
    mass+=w;
  }
  return {score,mass};
}
function inverse(docs:Bucket[],words:Set<string>,size=docs.length) {
  const freq:Counts=new Map();
  for(const doc of docs)for(const word of doc.freq.keys())add(freq,word);
  const idf:Counts=new Map();
  for(const word of words)idf.set(word, Math.log((size+1)/((freq.get(word)??0)+0.5)));
  return idf;
}

/** Session context helps only when a passage itself has a match. No neighboring text is returned. */
export function rankSources(rows:readonly AgentRecord[], query:string, opts:SearchOptions, corpus?:Corpus): Hit[] {
  const weights=opts.weights??defaultSearchWeights;
  validateWeights(weights);
  const threshold=opts.semanticThreshold??0.75;
  if (!Number.isFinite(threshold) || threshold<=0 || threshold>1) throw new RangeError("Invalid semantic threshold");
  const q=clean(query);
  const days=dates(q);
  if (!days.size && q.search(dateToken)!==-1) return [];
  const terms=[...new Set(parts(q.replace(dateToken," "),true))];
  const wanted=new Set(terms.length>96?[...terms.slice(0,32),...terms.slice(-64)]:terms);
  const aliases=[...standard,...(opts.aliases??[]).map(aliasMatcher)].filter(test=>test(q));
  aliases.forEach((_,i)=>wanted.add("#"+i));
  if (!wanted.size&&!days.size&&!opts.semanticScore) return [];
  const docs:Bucket[]=[];
  const groups=new Map<string,Bucket>();
  const candidates:{row:AgentRecord;doc:Bucket;group:Bucket;sim:number}[]=[];
  let length=0;
  for(const row of rows) {
    const text=clean(row.text);
    if(days.size && !days.has(new Date(row.at).toISOString().slice(0,10)) &&
       ![...dates(text)].some(d=>days.has(d)))continue;
    const tokens=parts(text,false);
    const doc=bucket();
    doc.length=Math.max(tokens.length,1);
    length+=doc.length;
    for(const token of tokens) if(wanted.has(token))add(doc.freq,token);
    aliases.forEach((matches,i)=>{if(matches(text))add(doc.freq,"#"+i);});
    const key=JSON.stringify([row.product,row.sessionId]);
    const group=groups.get(key)??bucket();
    if(!groups.has(key))groups.set(key,group);
    group.length+=doc.length;
    for(const [token,n] of doc.freq)add(group.freq,token,n);
    docs.push(doc);
    const similarity=opts.semanticScore?.(row,query);
    const sim=typeof similarity==="number" && Number.isFinite(similarity) ? Math.min(1,Math.max(0,similarity)) : 0;
    if(doc.freq.size || sim>=threshold || (days.size && !wanted.size))candidates.push({row,doc,group,sim});
  }
  if(!candidates.length)return [];
  // The encrypted directory omits non-matching records. They still count in IDF,
  // mean length and session length, exactly as in an unfiltered scan.
  const docCount=corpus?.documents??docs.length;
  const groupCount=corpus?.sessionCount??corpus?.lengths.size??groups.size;
  if(corpus) {
    length=corpus.total;
    for(const [id,group] of groups)group.length=corpus.lengths.get(id)??group.length;
  }
  const idf=inverse(docs,wanted,docCount);
  const mass=[...idf.values()].reduce((a,b)=>a+b,0);
  const sessionIdf=inverse([...groups.values()],wanted,groupCount);
  const hits:Hit[]=[];
  let maxPassage=0,maxGroup=0;
  for(const {row,doc,group,sim} of candidates) {
    const passage=bm25(doc,idf,length/docCount);
    const session=bm25(group,sessionIdf,length/groupCount).score;
    const coverage=mass ? passage.mass/mass : 0;
    if (docCount>=12 && coverage<0.04 && sim<threshold && !(days.size && !wanted.size)) continue;
    maxPassage=Math.max(maxPassage,passage.score);
    maxGroup=Math.max(maxGroup,session);
    hits.push({record:row,confidence:Math.max(coverage,sim>=threshold?sim:0),score:0,
      features:{passage:passage.score,session,coverage,semantic:sim}});
  }
  for(const hit of hits) {
    hit.features={...hit.features,
      passage:hit.features.passage/(maxPassage||1),
      session:hit.features.session/(maxGroup||1)};
    for(const k of features)hit.score+=hit.features[k]*weights[k];
  }
  hits.sort((a,b)=>b.score-a.score||latestFirst(a.record,b.record));
  return hits;
}

/** Limit local encoder work to likely passages, without letting a long
 * conversation consume the entire shortlist. Never use session IDs alone. */
export function shortlist(rows:readonly AgentRecord[],query:string,options:SearchOptions,limit:number,corpus?:Corpus){
  if(options.weights)validateWeights(options.weights);
  const ranked=rankSources(rows,query,{...options,weights:defaultSearchWeights,semanticScore:undefined},corpus);
  const seen=new Map<string,number>();
  const selected:Hit[]=[];
  for(const hit of ranked){
    const id=JSON.stringify([hit.record.product,hit.record.sessionId]);
    const count=seen.get(id)??0;
    if(count>=3)continue;
    seen.set(id,count+1);
    selected.push(hit);
    if(selected.length===limit)break;
  }
  return selected;
}

/** Preserve BM25 normalization and the full authorized corpus statistics
 * computed before scoring. Unscored documents have no semantic grade. */
export function rerank(hits:readonly Hit[],scores:readonly number[],weights=defaultSearchWeights){
  return hits.map((hit,i)=>{
    const measured={...hit.features,semantic:scores[i]};
    const score=features.reduce((sum,k)=>sum+weights[k]*measured[k],0);
    return {...hit,score};
  }).sort((a,b)=>b.score-a.score||latestFirst(a.record,b.record));
}

// Literal search is separate from ranking. Derive the same *necessary*
// posting keys at both ends. They may admit stem collisions. Only the
// complete normalized text can confirm the requested wording.
const literalText=(text:string)=>text.normalize("NFKC").toLowerCase().replace(/’/gu,"'");
function anchors(value:string) {
  const words=new Set<string>();
  for(const match of value.matchAll(/\p{Script=Han}+|[a-z0-9]+/gu)){
    const word=match[0];
    if(/^[a-z0-9]/u.test(word)){
      // A common word may be part of the exact wording the person
      // remembers even if the normal relevance ranker ignores it.
      if(word.length>=4||word.length>=2&&!filler.has(word)&&!functional.has(word))words.add(stem(word));
    }else{
      const points=Array.from(word);
      for(let i=1;i<points.length;i++)words.add(points[i-1]+points[i]);
    }
  }
  return words;
}
/** Extend the existing postings only where mixed scripts or apostrophes
 * would otherwise hide a literal. Preserve all lexical ranking statistics. */
export function indexWithLiterals(text:string):Tokenized {
  const doc=indexDocument(text);
  const words=new Set(doc.words);
  for(const word of anchors(literalText(text)))words.add(word);
  return {length:doc.length,words:[...words],literals:true};
}
const ascii=(value:string|undefined)=>!!value&&/[a-z0-9]/u.test(value);
function contains(value:string,phrase:string){
  const left=ascii(phrase[0]),right=ascii(phrase.at(-1));
  for(let i=value.indexOf(phrase);i!==-1;i=value.indexOf(phrase,i+1)){
    if(left&&ascii(value[i-1])||right&&ascii(value[i+phrase.length]))continue;
    return true;
  }
  return false;
}
export function quoteFilter(input:readonly string[]){
  if(!Array.isArray(input)||!input.length||input.length>8)throw new RangeError("Expected one to eight phrases");
  const phrases=Array.from(input,part=>{
    if(typeof part!=="string"||part.length>128)throw new TypeError("Expected a short phrase");
    const value=literalText(part).trim();
    if(!value||value.length>128)throw new RangeError("Expected a short nonempty phrase");
    return value;
  });
  // A subset of necessary keys remains safe. Bounding probes avoids
  // expensive index fan-out on long pasted messages or duplicate words.
  const all=[...new Set(phrases.flatMap(value=>[...anchors(value)]))];
  const terms=all.length<=16?all:[...all.slice(0,8),...all.slice(-8)];
  return {terms,phrases,matches(text:string){
    const value=literalText(text);
    return phrases.every(phrase=>contains(value,phrase));
  }};
}
