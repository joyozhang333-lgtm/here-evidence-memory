import type {Recall} from "./agent.js";
import type {AgentRecord} from "./rank.js";
import {indexDocument, type SearchOptions} from "./retrieval.js";

/** An inspectable lead between two original turns, not a claim about the person. */
export type TrailLink = Readonly<{from:number;to:number;phrase:string}>;
export interface Trail extends Recall {
  /** Index zero is the starting turn. Other leads share a literal phrase with it. */
  readonly links:readonly TrailLink[];
  readonly reason:"missing"|"budget"|"ask-which"|"single"|"related";
}
export type TrailOptions = Pick<SearchOptions,"limit"|"maxChars"|"maxReads"|"asOf"|"since"|"products">;
type Lead=Readonly<AgentRecord>;
type Hit={record:Lead;score:number;confidence:number};

// Prefer a noun phrase repeated in both turns over a run of function words.
// Conservative by design. No person, mood or decision is inferred from a link.
const stop=/那个|这个|一次|一样|以后|因为|现在|今天|昨天|什么|觉得|希望|时候|想起|当时|只要|可能|可以|愿意|一直|自己|之前|虽然|这里|决定|没有|然后|其实|突然|原来|关于|还是|上次|之前|这些|[的我你他她它了才得地也都把和是给想说有只还着刚在很到从要再比让又而那这就过被但不为能并那与]/u;
const generic=/^(?:原来的|曾经的|第一次|每一天|有时候|几个月|上个月|下个月|怎么办|为什么|明天早上|星期[一二三四五六日天]|一[个起]人|好朋友|小朋友|全世界|朋友们|没关系|不知道|是一种|想起来|一段时间|这段时间|一个人)$/u;
const common=new Set(("about above actually after back again another before being change changed decided different during every family father feel feeling first friend friends from having home into know later life little made might month more mother never next other people really remember said should since some something sometimes still talk talked that their there these they think this those time today told want wanted went what when where which while will with without would year yesterday your").split(" "));
const han=/\p{Script=Han}/u;
const norm=(s:string)=>s.normalize("NFKC").toLowerCase();
function phrases(input:string,seed=false){
  const value=norm(input);
  const found=new Set<string>();
  for(const part of value.match(/[\p{Script=Han}]+/gu)??[]) {
    for(const run of part.split(stop)){
      const chars=Array.from(run);
      const min=seed?2:3;
      for(let width=Math.min(8,chars.length);width>=min;width--){
        for(let i=0;i+width<=chars.length;i++){
          const text=chars.slice(i,i+width).join("");
          if(!generic.test(text)&&!/(?:[零一二三四五六七八九十百]+[个天次岁年月日号]|[时分]钟前)/u.test(text))found.add(text);
          if(found.size>=48)return [...found];
        }
      }
    }
  }
  for(const match of value.matchAll(/[a-z]+(?: +[a-z]+)*/gu)){
    const words=match[0].split(/ +/u);
    for(let i=0;i<words.length;i++){
      const word=words[i];
      if(word.length<3||word.length>40||common.has(word))continue;
      const other=words[i+1];
      if(other&&other.length>=3&&other.length<=40&&!common.has(other)&&word.length+other.length>=8)
        found.add(word+" "+other);
      if(word.length>=(seed?3:9))found.add(word);
      if(found.size>=48)return [...found];
    }
  }
  return [...found];
}
/** Remove conversational scaffolding from the lookup, while preserving the
 * original question on the receipt and the original access checks. */
export function trailQuery(query:string){
  if(/\d{4}[-年/]/u.test(query))return query;
  const anchors=phrases(query,true);
  return anchors.length?anchors.join(" "):query;
}
function contains(s:string,phrase:string){
  if(han.test(phrase))return s.includes(phrase);
  // Only lower-case ASCII words separated by a space enter this branch.
  return new RegExp("(?<![a-z0-9])"+phrase+"(?![a-z0-9])","u").test(s);
}
const same=(a:Lead,b:Lead)=>a.product===b.product&&a.sessionId===b.sessionId&&a.turnId===b.turnId;
function literal(words:readonly string[],text:string){
  const value=norm(text);
  return words.some(w=>contains(value,w));
}
export function chooseSeed(query:string,hits:Hit[],space:number) {
  const words=phrases(query,true);
  const direct=hits.filter(hit=>literal(words,hit.record.text));
  const first=direct[0];
  if(!first)return {reason:"missing"} as const;
  if(first.record.text.length>space)return {reason:"budget"} as const;
  const fact=first.record.factKey;
  const seen=norm(first.record.text);
  const common=words.filter(w=>contains(seen,w));
  if(direct.slice(1).some(hit=>{
    if(fact&&hit.record.factKey===fact)return false;
    return hit.score>=first.score*0.86||common.every(w=>contains(norm(hit.record.text),w));
  }))return {reason:"ask-which"} as const;
  return {reason:"single",row:first.record} as const;
}

type Cue=Readonly<{phrase:string;word:string}>;
export function cues(seed:Lead):Cue[]{
  const list:Cue[]=[];
  for(const phrase of phrases(seed.text)){
    // One required indexed word narrows the second read. Always verify the
    // literal phrase again after decryption, including word boundaries.
    const word=indexDocument(phrase).words.slice().reverse().filter(w=>!w.startsWith("#")&&w.length>1&&
      (!han.test(w)||Array.from(w).length>=2)).sort((a,b)=>b.length-a.length)[0];
    if(word)list.push({phrase,word});
  }
  return list;
}

export function related(seed:Lead,rows:readonly Lead[],keys:readonly Cue[],limit:number,space:number){
  const found=new Map<Lead,string>();
  const leads=rows.filter(r=>!same(r,seed)&&(!seed.factKey||!r.factKey||seed.factKey===r.factKey))
    .map(row=>({row,normalized:norm(row.text)}));
  for(const {phrase} of keys) {
    const matches:Lead[]=[];
    for(const item of leads){
      if(contains(item.normalized,phrase))matches.push(item.row);
      if(matches.length>1)break;
    }
    // Common phrases with multiple possible destinations have no unique bridge.
    if(matches.length!==1)continue;
    const match=matches[0];
    if((found.get(match)?.length??0)<phrase.length)found.set(match,phrase);
  }
  const evidence=[seed],links:TrailLink[]=[];
  space-=seed.text.length;
  const ordered=[...found].sort(([a,p],[b,q])=>q.length-p.length||b.at-a.at||
    (a.product<b.product?-1:a.product>b.product?1:a.sessionId<b.sessionId?-1:a.sessionId>b.sessionId?1:
      a.turnId<b.turnId?-1:a.turnId>b.turnId?1:0));
  for(const [row,phrase] of ordered){
    if(evidence.length>=limit||row.text.length>space)continue;
    links.push(Object.freeze({from:0,to:evidence.length,phrase}));
    evidence.push(row);
    space-=row.text.length;
  }
  return {evidence,omittedForBudget:found.size-links.length,details:{
    reason:links.length?"related":"single",links:Object.freeze(links)
  }};
}
