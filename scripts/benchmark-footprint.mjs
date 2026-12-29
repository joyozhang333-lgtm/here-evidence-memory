/** End-to-end local SQLite diagnostics. User records, no model/network. Node 22.13+.
 * --extended includes 20k and 100k turns; --tokens adds local tiktoken in Python. */
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir, arch, cpus } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { createAgentMemory } from "../dist/agent.js";
import { openSQLiteStore } from "../adapters/sqlite.mjs";

const extended=process.argv.includes("--extended");
const totals=extended?[1000,5000,20000,100000]:[1000,5000];
const root=mkdtempSync(join(tmpdir(),"hem-cost-"));
const now=Date.UTC(2026,10,1);
const special=[
  "爸爸走了以后，我总觉得，只要这家修表铺还开着，他就还在。",
  "我决定不续租了，爸爸的工作台我想搬回家。",
  "工作台搬回家了，周六我和女儿一起修好了第一只闹钟。"
];
const topics=["修表铺","潮汐图册","珐琅胸针","岩洞壁画","旧船票","月季种子","cedar","orchard","chessboard","seashell"];
const products=["journal","companion","planner"];
const places=["图书馆","操场","林荫路","咖啡馆","坡道","花店","阳台上","画室","公园","游泳馆","温室","菜场"];
const subjects=["灯笼","铅笔","果汁","线团","清单","课表","磁带","晚霞","诗集","鲜花","食谱","香料","运动鞋"];
const after=["明天早上再去一趟。","今天也算有点收获。","想想还是下周再说吧。","以后每个月再去一次。","和大家一起比一个人有意思。","我想把剩下的事放到周日。"];
const id=i=>"source-"+i;
function make(total){
  const rows=products.map(()=>[]);
  let bytes=0;
  const known=new Map([[0,0],[Math.trunc(total/2)+1,1],[total-1,2]]);
  const nextProduct=[0,1,2];
  for(let i=0;i<total;i++){
    const k=known.get(i);
    const n=i>0&&i<topics.length?i:0;
    const text=k!==undefined?special[k]:n?"我在集市上看到一个"+topics[n]+"。":
      "第"+(i+1)+"次到"+places[i%places.length]+"，这回谈起了"+subjects[i%subjects.length]+"。"+after[Math.floor(i/11)%after.length];
    bytes+=Buffer.byteLength(text);
    const app=k!==undefined?nextProduct[k]:Math.floor(i/25)%3;
    rows[app].push({role:"user",sessionId:"chat-"+Math.floor(i/25),turnId:id(i),at:now-(total-i)*180000,text});
  }
  return {rows,bytes,known};
}
const round=x=>+x.toFixed(3);
function timed(fn){const start=performance.now();const value=fn();return {value,ms:round(performance.now()-start)};}
function run(n,fn){
  const ms=Array.from({length:n},(_,i)=>timed(()=>fn(i)).ms);
  const sorted=ms.slice().sort((x,y)=>x-y);
  return {samples:n,p50:sorted[Math.ceil(n/2)-1],p95:sorted[Math.ceil(n*.95)-1],first:ms[0]};
}
const results=[];
const verify=r=>assert.deepEqual(r.evidence.map(e=>e.text),special);
function experiment(total,fixture,layout){
  const {rows,known}=fixture;
  const target=new Set([...known.keys()].map(id));
  const file=join(root,layout+"-"+total+".sqlite");
  const key=randomBytes(32);
  let store,apps,reader;
  const open=()=>{
    store=openSQLiteStore({filename:file,key,layout});
    const mem=createAgentMemory({store,clock:()=>now});
    apps=products.map(product=>mem.forProduct({tenantId:"sample",userId:"person",product}));
    reader=apps[1];
  };
  const close=()=>store.close();
  open();
  for(const a of apps)a.grant();
  const historyMs=timed(()=>{
    for(const [i,a] of apps.entries()){
      const p=a.previewImport(rows[i],{topicFor:r=>target.has(r.turnId)?"shop":undefined});
      const imported=a.commitImport(p);
      assert.equal(imported.inserted,rows[i].length);
    }
  }).ms;
  close();
  const bytes=statSync(file).size;
  const byTopic=()=>reader.trace("修表铺",{topic:"shop"});
  const cold=run(layout==="compact"?9:5,()=>{open();try{verify(byTopic());}finally{close();}});
  open();
  verify(byTopic());
  const warm=run(31,()=>verify(byTopic()));
  // The exact same unkeyed request as after indexing. Read all three dates
  // although only the very first source contains the query term.
  const free=()=>reader.trace("修表铺");
  const scan=timed(free);
  verify(scan.value);
  const report={layout,bytes,bytesPerTurn:round(bytes/total),historyMs,cold,warm,scanMs:scan.ms};
  if(layout==="compact"){
    const indexMs=timed(()=>assert.equal(apps.reduce((n,a)=>n+a.indexHistory(),0),total)).ms;
    close();
    const indexedBytes=statSync(file).size;
    open();
    const first=timed(free);
    verify(first.value);
    const freeRead=run(31,()=>verify(free()));
    const selective=run(40,i=>{
      const q=i%topics.length;
      const receipt=reader.findSessions(topics[q]);
      assert.equal(receipt.evidence[0]?.turnId,id(q));
      assert(reader.isCurrent(receipt));
    });
    const common=timed(()=>reader.findSessions("图书馆"));
    assert(common.value.evidence.length>0);
    const metered=reader.trace("修表铺",{maxReads:64});
    if(metered.state==="ok")verify(metered);
    else assert.equal(metered.state,"refine");
    const broadBudget=run(21,()=>{
      const limited=reader.findSessions("图书馆",{maxReads:64});
      assert.equal(limited.state,"refine");
      assert.equal(limited.evidence.length,0);
      assert(limited.readCount<=64);
    });
    Object.assign(report,{indexMs,indexedBytes,indexBytesPerTurn:round(indexedBytes/total),
      broadBudget,specificBudget:{state:metered.state,readCount:metered.readCount,matchCount:metered.evidence.length},
      indexedFirstMs:first.ms,freeRead,selective,commonMs:common.ms,rankedRows:first.value.scanned});
    // One new update with no matching words must supersede the indexed history.
    const live=free();
    assert.equal(reader.remember({sessionId:"today",turnId:"last",text:"我打算再考虑一下。",factKey:"shop"}),"ok");
    assert(!reader.isCurrent(live));
    assert.equal(free().evidence.at(-1).turnId,"last");
    apps[0].revoke();
    assert.equal(free().evidence.length,0);
  }
  close();
  return report;
}
function tokens(){
  const cases=[];
  const bilingual=[
    ["zh",special],
    ["en",["After my father died I kept the watch shop open to feel close to him.",
      "I decided to let the lease expire and take his workbench home.",
      "At home my daughter and I fixed our first alarm clock together."]]
  ];
  for(const [language,quotes] of bilingual){
    const mem=createAgentMemory({clock:()=>now});
    const apps=products.map(product=>mem.forProduct({tenantId:"sample",userId:"person",product}));
    apps.forEach(a=>a.grant());
    for(const [i,text] of quotes.entries())apps[i].remember({text,sessionId:"visit-"+i,turnId:id(i),
      at:Date.parse(["2026-02-17","2026-06-04","2026-10-12"][i]),factKey:"shop"});
    const reader=apps[1];
    const receipt=reader.trace(language==="zh"?"修表铺":"watch shop",{topic:"shop"});
    const previous=reader.context(receipt,language);
    const compact=reader.packet(receipt,{language});
    assert.equal(compact.evidence.length,quotes.length);
    for(const text of quotes)assert(compact.text.includes(text)&&previous.includes(text));
    const tight=reader.packet(receipt,{language,maxQuotes:1});
    const unknown=reader.packet(reader.trace("missing",{topic:"absent"}),{language});
    assert.equal(unknown.text,"");
    cases.push({language,previous,compact:compact.text,tight:tight.text,noSource:unknown.text});
  }
  const code=[
    "import tiktoken, json, sys",
    "enc=tiktoken.get_encoding('o200k_base')",
    "cases=json.load(sys.stdin)",
    "result={c.pop('language'):{k:len(enc.encode_ordinary(v)) for k,v in c.items()} for c in cases}",
    "print(json.dumps(dict(encoder=enc.name,version=tiktoken.__version__,cases=result)))"
  ].join("\n");
  const proc=spawnSync("python3",["-c",code],{input:JSON.stringify(cases),encoding:"utf8"});
  if(proc.status!==0)throw Error("Install tiktoken and cache o200k_base before running --tokens");
  return JSON.parse(proc.stdout);
}
try{
  for(const total of totals){
    const fixture=make(total);
    const classic=experiment(total,fixture,"classic");
    const compact=experiment(total,fixture,"compact");
    results.push({total,sourceBytes:fixture.bytes,classic,compact});
    console.error(JSON.stringify(results.at(-1)));
  }
  console.log(JSON.stringify({node:process.version,cpu:cpus()[0]?.model,arch:arch(),results,
    ...(process.argv.includes("--tokens")?{tokens:tokens()}:{})},null,2));
}finally{rmSync(root,{recursive:true,force:true});}
