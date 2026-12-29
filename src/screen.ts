import type {Recall} from "./agent.js";
import {commonConcepts} from "./rank.js";

export interface ScreenOptions {
  /** Each group needs at least one literal alternative in the retrieved sources. */
  required?:readonly (readonly string[])[];
  /** Opt in to heuristic names, family references and quoted titles. May reject valid sources. */
  inferDetails?:boolean;
  /** Keep only turns that contain every requirement. No implied link between different speakers or events. */
  sameTurn?:boolean;
}
export interface ScreenedSources extends Recall {
  /** "review" still requires verification. No state here claims the question is answered. */
  readonly action:"review"|"withhold";
  readonly reason:"needs-review"|"no-source"|"detail-missing"|"separate-turns"|"stale";
  readonly requirements:number;
  readonly missing:number;
}

const family=[
  ...commonConcepts.slice(0,3),
  ["姐妹","姐姐","妹妹","sister","sisters"],
  ["哥哥","弟弟","兄弟","brother","brothers"],
  ["女儿","闺女","daughter","daughters"],
  ["儿子","son","sons"],
  ["妻子","太太","老婆","wife"],["老公","丈夫","husband"],
  ["男朋友","男友","boyfriend"],["女朋友","女友","girlfriend"],
  ["外公","姥爷","maternal grandfather"],["爷爷","祖父","paternal grandfather"],
  ["奶奶","祖母","paternal grandmother"],
];
const ignore=new Set(("a an am as at be before buy by can change could did do does explain for from give had has have "+
  "he her here his how i im if in is it its just last let me mine my no of on or our please remind should so "+
  "tell that the their these they this to we were what when where which who whom whose why will with would you your "+
  "ai ok ps vs mr ms dr mrs mom mother dad father son daughter sister brother grandmother grandfather "+
  "jan january feb february mar march apr april may jun june jul july aug august sep september oct october "+
  "nov november dec december monday tuesday wednesday thursday friday saturday sunday").split(" "));

function normalized(value:string) {
  return value.normalize("NFKC").replace(/[’']/gu,"'").toLowerCase().replace(/\s+/gu," ").trim();
}
function matches(text:string,part:string){
  if(!/^[a-z0-9]/iu.test(part))return text.includes(part);
  let cursor=0;
  while(cursor<=text.length-part.length){
    const pos=text.indexOf(part,cursor);
    if(pos===-1)return false;
    if((pos===0||!/[a-z0-9]/iu.test(text[pos-1]))&&!/[a-z0-9]/iu.test(text[pos+part.length]??""))return true;
    cursor=pos+1;
  }
  return false;
}
function details(query:string){
  const original=query.normalize("NFKC");
  const lower=normalized(query);
  const rules:string[][]=[];
  for(const group of family)if(group.some(x=>matches(lower,x)))rules.push(group);
  for(const m of original.matchAll(/["“「『《]([^"”」』》\n]{2,80})["”」』》]/gu)){
    const phrase=normalized(m[1]);
    if(phrase)rules.push([phrase]);
  }
  // Require individually named people and places, including names embedded
  // in CJK text. Avoid inferring a name from the first capital of a sentence.
  for(const m of original.matchAll(/(?<![A-Za-z0-9])[A-Z][A-Za-z0-9-]{1,40}(?![A-Za-z0-9])/gu)){
    const term=m[0];
    if(ignore.has(term.toLowerCase()))continue;
    const left=original.slice(0,m.index).trim();
    if((!left||/[.!?。！？]$/u.test(left))&&/[a-z]/u.test(term))continue;
    rules.push([term.toLowerCase()]);
  }
  return rules;
}
// Compile once, then recheck exactly the same conditions after a reviewer
// or a token budget has narrowed the original list. Keep caller objects out.
export function detailCheck(query:string,options:ScreenOptions){
  const rules=options.inferDetails===true?details(query):[];
  if(options.required!==undefined){
    if(!Array.isArray(options.required))throw new TypeError("Expected a list of required alternatives");
    for(const group of options.required){
      if(!Array.isArray(group)||!group.length)throw new TypeError("Empty requirement");
      rules.push(Array.from(group,x=>{
        if(typeof x!=="string"||!normalized(x))throw new TypeError("Invalid required detail");
        return normalized(x);
      }));
    }
  }
  const unique=[...new Map(rules.map(g=>[JSON.stringify(g),g])).values()];
  const sameTurn=options.sameTurn??false;
  if(options.sameTurn!==undefined&&typeof options.sameTurn!=="boolean")throw new TypeError("Expected sameTurn to be boolean");
  return (receipt:Recall):ScreenedSources=>{
    const texts=receipt.evidence.map(r=>normalized(r.text));
    const missing=unique.filter(group=>!group.some(term=>texts.some(t=>matches(t,term)))).length;
    const evidence=missing?Object.freeze([]):sameTurn
      ?Object.freeze(receipt.evidence.filter((_,i)=>unique.every(group=>group.some(term=>matches(texts[i],term)))))
      :receipt.evidence;
    return Object.freeze({state:"ok",revision:receipt.revision,evidence,
      scanned:receipt.scanned,omittedForBudget:receipt.omittedForBudget,requirements:unique.length,missing,
      action:evidence.length?"review":"withhold",
      reason:evidence.length?"needs-review":!texts.length?"no-source":missing?"detail-missing":"separate-turns"});
  };
}
