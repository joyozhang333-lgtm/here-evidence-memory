// Inspect at most five local leads. A pass is only an invitation to verify the quotes.
// No answer labels, identifiers, model output, wall clock or profile features are used.
const stop=new Set(("a about after again all am an and any are as at be been before both but by can could did do does "+
  "during for from get give had has have he her here him his how i if in into is it its last many me mine more my of "+
  "on or other our please remind said she so some than that the their them then there these they this time to us was "+
  "we were what when where which who why will with would you your").split(" "));
const conversational=/我想知道|想知道|提到过?|能不能|有没有|当时|当初|为什么|几次|曾经|什么|现在|那么|请问|哪些|哪种|哪个|怎么|如何|怎样|一次|一起|那天|多少|之前|以前|第一次|最近|上次|是我|[你我他她它有的了么是吗和在过呢啊]/gu;
const words=text=>{
  const out=[];
  for (const [raw] of text.normalize("NFKC").replace(conversational," ").matchAll(/[\p{Script=Han}]+|[\p{L}\p{M}0-9]+/gu)){
    if(/^\p{Script=Han}/u.test(raw)){
      const chars=Array.from(raw);
      for(let i=1;i<chars.length;i++) out.push(chars[i-1]+chars[i]);
      continue;
    }
    let word=raw.toLowerCase();
    if(stop.has(word)||word.length===1&&!/\d/u.test(word))continue;
    if(/^[a-z]{4,}$/u.test(word))word=word.replace(/(?<=[a-z]{3})(?:ing|ed|(?<!s)s)$/u,"");
    out.push(word);
  }
  return out;
};
const grams=(list,size)=>new Set(list.slice(size-1).map((_,i)=>list.slice(i,i+size).join(" ")));
const fraction=(set,other)=>{
  let shared=0;
  for(const x of set)if(other.has(x))shared++;
  return shared/Math.max(1,set.size);
};
export function measurements(question,passages){
  const q=words(question);
  const texts=passages.slice(0,5).map(words);
  const z=[];
  for(const n of [1,2]){
    const target=grams(q,n);
    const found=texts.map(t=>grams(t,n));
    const each=found.map(t=>fraction(target,t));
    const best=Math.max(0,...each);
    z.push(best,fraction(target,new Set(found.flatMap(t=>[...t]))),each.reduce((a,b)=>a+b,0)/5);
  }
  // Longest terms often carry the distinguishing detail. Also measure isolation
  // from competing leads. Very short or unsupported questions may remain ambiguous.
  const specific=[...new Set(q)].sort((a,b)=>b.length-a.length).slice(0,3);
  const overlaps=texts.map(t=>fraction(new Set(specific),new Set(t))).sort((a,b)=>b-a);
  const [best=0,next=0]=overlaps;
  z.push(best,best-next);
  return z;
}
export function linear(features,model){
  if(features.length!==model.weights.length||!Number.isFinite(model.bias)||
     !model.weights.every(Number.isFinite))throw Error("Invalid local support model");
  return features.reduce((v,x,i)=>v+x*model.weights[i],model.bias);
}
export function checkLeads(app,question,read,model,level="light"){
  if(!app.isCurrent(read))return "stale";
  if(!read.evidence.length)return "ask";
  if(!Number.isFinite(model.thresholds[level]))throw Error("Unknown operating point");
  const x=measurements(question,read.evidence.map(v=>v.text));
  const enough=linear(x,model)>=model.thresholds[level];
  return !app.isCurrent(read)?"stale":enough?"review":"ask";
}
