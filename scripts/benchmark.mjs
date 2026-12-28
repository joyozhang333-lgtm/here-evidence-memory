// Synthetic regression suite. Counts retrieval of the correct source in the first three results.
// No model, network, production data or prebuilt index. Both stores use the same questions.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { performance } from "node:perf_hooks";
import { createAgentMemory, createMemoryStore } from "../dist/agent.js";

const durable = process.argv.includes("--sqlite");
const extended = process.argv.includes("--extended");
const root = mkdtempSync(join(tmpdir(), "hem-benchmark-"));
const key = randomBytes(32);
const mem = createMemoryStore();
const open = durable ? (await import("../adapters/sqlite.mjs")).openSQLiteStore : () => mem;
const owner = {tenantId:"tenant",userId:"person",space:"personal"};
const products = ["planner","tutor","journal"];
const start = Date.UTC(2024,0,1);
const markers = new Map([
  [1, ["我的水彩本落在长堤画室的窗台。"]],
  [16, ["I live in Bergen.", "home"]],
  [29, ["妈妈把手摇风琴放在阁楼。"]],
  [148, ["The blue telescope belongs to Kiran."]],
  [339, ["我最喜欢的茶是凤凰单丛。"]],
  [627, ["I moved to Lisbon.", "home"]],
  [749, ["姑姑的修车铺约好周三去取车。"]],
  [998, ["Remember that my ceramics class starts in April."]],
  [1069, ["春分前要把枇杷苗交给舅舅。"]],
  [2012, ["I left the brass compass beside the kayak."]],
  [2809, ["外婆的旧相册包着一块靛蓝色的布。"]],
  [3911, ["I'd like to practice calligraphy every Tuesday."]],
  [4999, ["我选的木刻版画题目是海上日出。"]],
]);
const probes = [
  ["水彩本在哪儿？",1], ["Where do I live now?",627], ["母亲的手摇风琴",29],
  ["Whose telescope was it?",148], ["我最爱的茶",339], ["修车铺哪天取车？",749],
  ["When does pottery start?",998,{aliases:[["pottery","ceramics"]]}],
  ["Bergen",16,{history:true}], ["Where did I live?",16,{asOf:start+300*60000}],
  ["枇杷苗给谁",1069], ["What did I leave beside the kayak?",2012],
  ["姥姥的相册",2809], ["calligraphy",3911], ["木刻版画题目",4999],
];
const topics = ["公园","地铁","阳台","书架","巴士站","咖啡馆","菜市场","球场","图书馆","教室","食堂"];
const details = ["翻书","等人","喝水","收拾东西","读小说","整理背包","找朋友","做笔记","看地图","发呆","看报纸","商量方案","练习画线"];
const filler = i => i % 3 === 1 ? 'I walked by the park on route '+i+' and checked the time.' :
  '第'+i+'次在'+topics[i%topics.length]+details[(i*7)%details.length]+'，想起今天的工作。';
let store;
function login() {
  store?.close?.();
  store = open({filename:join(root,"history.db"),key});
  const memory = createAgentMemory({store,clock:()=>start+100000*60000});
  return products.map(product=>memory.forProduct({...owner,product}));
}
try {
  let clients = login();
  for (const a of clients) a.grant();
  const observer = createAgentMemory({store}).forProduct({...owner,userId:"other",product:products[0]});
  observer.grant();
  observer.remember({sessionId:"same",turnId:"same",text:"水彩本在南极。"});
  const checkpoints = extended ? [1000,5000,20000] : [1000,5000];
  const reports=[];
  for (let i=1;i<=checkpoints.at(-1);i++) {
    const [text,factKey]=markers.get(i) ?? [filler(i)];
    const outcome = clients[i%3].remember({sessionId:"s"+Math.ceil(i/20),turnId:"m"+i,at:start+i*60000,text,factKey});
    assert.equal(outcome,"ok","write "+i);
    if (!checkpoints.includes(i)) continue;
    clients = login();
    let top1=0,top3=0;
    const misses=[],latencies=[];
    for (const [q,t,opts] of probes.filter(([,turn])=>turn<=i)) {
      const then=performance.now();
      const result=clients[(t+1)%3].recall(q,{...opts,limit:3});
      latencies.push(performance.now()-then);
      const ids=result.evidence.map(x=>x.turnId);
      assert(!ids.includes("same"));
      if(ids[0]==="m"+t)top1++;
      if(ids.includes("m"+t))top3++;
      else misses.push([q,ids]);
    }
    for(const negative of ["Bergen","引力波探测器","spectroheliograph"]) {
      assert.deepEqual(clients[0].recall(negative).evidence,[],negative);
    }
    latencies.sort((a,b)=>a-b);
    const report={store:durable?"sqlite":"memory",turns:i,sessions:i/20,questions:latencies.length,top1,top3,negatives:3,
      medianMs:+latencies[Math.floor(latencies.length/2)].toFixed(2),maxMs:+latencies.at(-1).toFixed(2),misses};
    reports.push(report);console.log(JSON.stringify(report));
  }
  const receipt=clients[0].recall("水彩本");
  assert.equal(receipt.evidence[0]?.turnId,"m1");
  clients[1].revoke();
  assert(!clients[0].isCurrent(receipt));
  clients=login();
  assert.deepEqual(clients[0].recall("水彩本").evidence,[]);
  assert(reports.every(r=>r.top3===r.questions),"Source missing from top 3");
} finally {
  store?.close?.(); rmSync(root,{recursive:true,force:true});
}
