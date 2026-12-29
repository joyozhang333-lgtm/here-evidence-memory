// Synthetic longevity and lifecycle checks. No external model or network.
// Run after npm run build on Node 22.13+ with built-in SQLite.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { createAgentMemory } from "../dist/agent.js";
import { openSQLiteStore } from "../adapters/sqlite.mjs";

const dir=mkdtempSync(join(tmpdir(),"hem-history-"));
const opts={filename:join(dir,"continuity.db"),key:randomBytes(32),layout:process.argv.includes("--compact")?"compact":"classic",topicIndex:!process.argv.includes("--scan")};
const owner={tenantId:"studio",userId:"fiction",space:"personal"};
const products=["journal","listener","planner"];
const start=Date.UTC(2024,0,1);
const minute=60000;
const points=process.argv.includes("--extended")?[1000,5000,20000,100000]:[1000,5000];
const iterations=Number(process.env.REPEATS??5);
assert(Number.isSafeInteger(iterations)&&iterations>0);
const subjects=["写字","画画","设计","上课","比赛","做纸灯","开会","打球","远足","表演"];
const places=["旧书店","图书馆","社区","学校","小剧场","手工坊","公园","活动室","文化馆"];
const initial="我一想到芦苇剧社的提问环节就紧张。";
const samples=new Map([
  [1,["stage",initial]],
  [5,["identity","我觉得自己是个慢热的人。"]],
  [19,["stage","我发现我担心的是回答不上来。"]],
  [30,["listening","我希望你等我讲完再问。"]],
  [48,["decision","我在考虑辞掉设计组的工作。"]],
  [62,["decision","我决定留在原来的团队。"]],
  [70,["identity","我在熟悉的小组里很喜欢带着大家聊。"]],
]);
for(const [n,total] of points.entries()){
  samples.set(total-4,["listening",n%2?"我现在喜欢你先听着。":"我喜欢你偶尔问一句。"]);
  samples.set(total-3,["stage","我决定在周末上台讲第"+(n+1)+"次。"]);
  samples.set(total-2,["decision",n%2?"我决定留下来带新同事。":"我决定先调到新的项目。"]);
  samples.set(total-1,["mood","今天在台上我有一点开心。"]);
}
let store, memory, clients, now=start, last=0;
function login(){
  store?.close();
  store=openSQLiteStore(opts);
  memory=createAgentMemory({store,clock:()=>now});
  clients=products.map(product=>memory.forProduct({...owner,product}));
}
function turn(i){
  const [factKey,text]=samples.get(i)??["other-"+(i%400),"我在"+places[i%9]+subjects[i%10]+"，想到第"+i+"次活动之后的提问。"];
  return {factKey,text,at:start+i*minute,sessionId:"visit-"+Math.floor((i-1)/25),turnId:"line-"+i};
}
function measure(fn){
  const t=performance.now();
  const value=fn();
  return {value,ms:Math.round((performance.now()-t)*100)/100};
}
const results=[];
try{
  login();
  for(const c of clients)c.grant();
  const stranger=memory.forProduct({...owner,userId:"second",product:"journal"});
  stranger.grant();
  assert.equal(stranger.remember({sessionId:"visit-0",turnId:"line-1",text:"我决定离开芦苇剧社。",factKey:"stage"}),"ok");
  for(const total of points){
    const write=measure(()=>{
      for(let i=last+1;i<=total;i++){
        now=start+i*minute;
        assert.equal(clients[i%3].remember(turn(i)),"ok");
      }
    });
    last=total;
    login();
    const reader=clients[(total-3+1)%3];
    const request=()=>reader.brief("舞台和近况",{topics:["stage","decision","listening","mood","identity"],maxTopics:5,limit:12});
    const cold=measure(request);
    function valid(b){
      assert(reader.isCurrent(b));
      assert.equal(b.threads.length,5);
      assert.equal(b.threads[0].evidence[0].text,initial);
      assert.equal(b.threads[0].evidence[0].turnId,"line-1");
      assert.equal(b.threads[0].evidence.at(-1).turnId,"line-"+(total-3));
      assert.equal(b.threads[1].evidence.at(-1).turnId,"line-"+(total-2));
      assert.equal(b.threads[2].evidence.at(-1).turnId,"line-"+(total-4));
      assert.equal(b.threads[3].next,"check-now");
      assert(!reader.context(b).includes("离开芦苇剧社"));
      for(const entry of b.evidence){
        const id=Number(entry.turnId.slice(5));
        const original=turn(id);
        assert.equal(entry.sessionId,original.sessionId);
        assert.equal(entry.product,products[id%3]);
        assert.equal(entry.at,original.at);
        assert.equal(original.text.slice(entry.start,entry.end),entry.text);
      }
    }
    valid(cold.value);
    const warm=[];
    for(let i=0;i<iterations;i++){
      const r=measure(request);
      valid(r.value);
      warm.push(r.ms);
    }
    const discovered=measure(()=>reader.trace("芦苇剧社",{limit:4}));
    assert.equal(discovered.value.evidence[0].text,initial);
    assert.equal(discovered.value.evidence.at(-1).text,turn(total-3).text);
    const times=warm.slice().sort((a,b)=>a-b);
    const result={turns:total,sessions:Math.ceil(total/25),writeMs:write.ms,coldMs:cold.ms,warmMs:warm,
      medianMs:times[Math.floor(times.length/2)],unkeyedQueryMs:discovered.ms,returned:cold.value.evidence.length};
    results.push(result);
    console.error("verified "+total+" turns, median "+result.medianMs+" ms");
  }
  const current=clients[1].trace("芦苇剧社",{topic:"stage"});
  const pending=clients[1].beginTurn();
  memory.forgetTopic(owner,"stage",current.revision);
  assert(!clients[1].isCurrent(current));
  assert.equal(pending.commit(turn(1)),"stale");
  login();
  assert.equal(clients[1].trace("芦苇剧社",{topic:"stage"}).evidence.length,0);
  assert.equal(clients[2].trace("芦苇剧社").evidence.length,0);
  assert.equal(memory.forProduct({...owner,userId:"second",product:"journal"}).trace("芦苇剧社",{topic:"stage"}).evidence.length,1);
  console.log(JSON.stringify({topicIndex:opts.topicIndex,iterations,results,erasure:"ok",isolation:"ok"},null,2));
}finally{
  store?.close();
  rmSync(dir,{recursive:true,force:true});
}
