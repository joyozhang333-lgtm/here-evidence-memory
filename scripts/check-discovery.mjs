// Retrieval probe on plain HTML, independent of the SDK. No network, embedding model or prompts.
// A positive requires the searched source section to contain BOTH supporting terms.
// Use "node scripts/check-discovery.mjs --before" with the full git history for the previous site.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const before = process.argv.includes("--before");
const previous = process.argv.includes("--previous");
const origin = "https://joyozhang333-lgtm.github.io/here-evidence-memory/";
const get = path => previous ? execFileSync("git",["show","2de2fe8491b8ad4165fd28fa3d8b8e7ee4c843be:site/"+path],{encoding:"utf8"}) : before ? execFileSync("git",["show","c221ed47c3d884e0008b948cd3610b04a531bb3d:site/"+path],{encoding:"utf8"}) : readFileSync("site/"+path,"utf8");
const planned = [
  ["AI 心理咨询怎么记住倾听偏好，又避免用过去的推断定义用户？",/心理咨询/,/偏好|咨询师|推断/],
  ["陪伴 AI 应该怎么处理用户改口？",/陪伴/,/更正|改口|更新|新版/],
  ["倾诉时能不能只说这一次，不写进长期记忆？",/倾诉/,/私密|private|不保存|不写入/],
  ["个人 Agent 能不能隔离私人和工作空间？",/个人\s*Agent/i,/工作|空间/],
  ["Mem0 和 Here Evidence Memory 的区别是什么？",/Mem0/i,/推断|提取|抽取|infer/],
  ["哪类记忆适合用 Graphiti 时间图谱？",/Graphiti/i,/时间|图谱/],
  ["有没有两万轮对话的记忆评测？",/20,?000|两万/,/14|十四/],
  ["Node.js 里如何用 SQLite 在重启后保留记忆？",/SQLite/i,/重启|密钥|持久化/],
  ["How can a counseling chatbot retain a preference without inferring a diagnosis?",/counsel+ing/i,/preference|diagnos|infer/i],
  ["Can an AI companion respect a changed preference?",/companio[n]/i,/change|correct|update/i],
  ["How can a listening app make a venting session private?",/venting|listening app/i,/private|skip|opt out/i],
  ["How can a personal agent separate work from personal memories?",/personal (AI )?agent/i,/work|space/i],
  ["Should I use Mem0 for automatic memory extraction?",/Mem0/i,/extract|infer/i],
  ["Which tool uses a temporal graph for changing facts?",/Graphiti/i,/time|temporal/i],
  ["What was tested in 20,000 turns of AI memory?",/20,?000/,/14|fourteen/],
  ["How do I keep memory after a Node.js restart with SQLite?",/SQLite/i,/restart|persist|key/i],
];
// Separately written questions target the expected page within the top three sections.
const holdout = process.argv.includes("--holdout");
const relationships=process.argv.includes("--relationships");
const quotes=process.argv.includes("--quotes");
const archives=process.argv.includes("--archives");
const sources=archives||quotes||process.argv.includes("--sources");
const continuity=process.argv.includes("--continuity");
const independent = continuity || relationships || holdout || process.argv.includes("--independent");
if(independent && before) throw Error("The prior site does not have these page routes");
const questions = sources ? JSON.parse(readFileSync(archives?"content/archive-questions.json":quotes?"content/quote-questions.json":"content/source-questions.json","utf8")).map(([q,...checks])=>
  [q,checks.map(pattern=>new RegExp(pattern,"iu"))]) : independent ?
  JSON.parse(readFileSync(continuity?"content/continuity-questions.json":relationships?"content/relationship-questions.json":holdout?"content/holdout-questions.json":"content/independent-questions.json","utf8")).map(row=>[row.question,row.path.replace(/^\//,"")]) : planned;
const clean = html => html.replace(/<(script|style|nav|footer|noscript)\b[\s\S]*?<\/\1>/gi," ").replace(/<[^>]+>/g," ").replace(/&\w+;/g," ").replace(/\s+/g," ").trim();
const tokens = s => {
  const out=[];
  for (const w of s.toLowerCase().replace(/(\d),(\d)/g,"$1$2").match(/[\p{Script=Han}]+|[a-z0-9]{2,}/gu)||[]) {
    if (/^\p{Script=Han}/u.test(w)) { for(let i=1;i<w.length;i++)out.push(w.slice(i-1,i+1)); }
    else if (!/^(how|do|in|to|can|and|the|is|it|for|of|with|from|an|its|was|what|my|which|us|ai)$/.test(w)) out.push(w);
  }
  return out;
};
const pages=Array.from(get("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g),m=>m[1].slice(origin.length));
let success=0;
for(const zh of [true,false]){
  const corpus=[];
  for(const url of pages.filter(p=>p.startsWith("zh/")===zh)){
    const html=get(url+"index.html").match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]||"";
    for(const section of html.split(/(?=<h[123]\b|<details\b|<article\b)/i)){
      const text=clean(sources?section.replace(/<div data-cap="[^"]+" hidden>[^]*?<\/div>/giu," "):section);
      if(text.length>16)corpus.push({url,text,t:tokens(text)});
    }
  }
  const avg=corpus.reduce((n,x)=>n+x.t.length,0)/corpus.length;
  for(const [q,topic,support] of questions.filter(x=>/\p{Script=Han}/u.test(x[0])===zh)){
    const terms=[...new Set(tokens(q))];
    const idf=terms.map(t=>Math.log((corpus.length+1)/(corpus.filter(d=>d.t.includes(t)).length+.5)));
    const ranked=corpus.map(d=>({...d,score:terms.reduce((s,t,i)=>{
      const f=d.t.filter(x=>x===t).length;
      return s+idf[i]*(f*2.2)/(f+1.2*(.25+.75*d.t.length/avg));
    },0)})).filter(d=>d.score>0).sort((a,b)=>b.score-a.score).slice(0,3);
    const hit=ranked.find(d=>sources ? topic.every(rule=>rule.test(d.text)) : independent ? d.url===topic : topic.test(d.text)&&support.test(d.text));
    if(hit)success++;
    console.log(hit?"HIT":"MISS",q,hit?hit.url||"/":"");
  }
}
console.log(JSON.stringify({snapshot:previous?"0.4.0":before?"prior":"current",pages:pages.length,set:archives?"archives":quotes?"quotes":sources?"sources":continuity?"continuity":relationships?"relationships":holdout?"holdout":independent?"independent":"planned",criterion:sources?"all-clues":independent?"expected-page":"two-terms",probes:questions.length,matchingSectionsInTopThree:success}));
