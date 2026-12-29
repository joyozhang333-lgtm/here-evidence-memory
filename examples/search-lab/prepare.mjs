// Generate the synthetic fixture once, entirely offline. No custom inputs.
// Never reuse this public demo's unencrypted checkpoint for real histories.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {gzipSync} from "node:zlib";
import {createAgentMemory,createMemoryStore} from "../../dist/agent.js";
import {openEncoder} from "../compact-search/encoder.mjs";
import {clock,names,person,rows,stories,unknown,positions,ref,numbers} from "../which-story/fixture.mjs";
import {labShape,packetFor} from "./shared.mjs";

const [directory,output]=process.argv.slice(2);
if(!directory||!output)throw Error("Usage: node examples/search-lab/prepare.mjs PINNED_E5_DIR NEW_FIXTURE");
const python=process.env.PYTHON??"python3";
const raw=rows.map(({text})=>text);
const questions=stories.flatMap(s=>[s[3],s[5]]).concat(unknown);
assert.equal(new Set(questions).size,60);
const costs=JSON.parse(execFileSync(python,[fileURLToPath(new URL("./count.py",import.meta.url))],{
  input:JSON.stringify(rows.map(packetFor)),encoding:"utf8",maxBuffer:2**22
}));
assert.equal(costs.length,5000);
const setup=labShape(raw);
assert.deepEqual(setup,rows.map(({factKey,...r})=>r));
const store=createMemoryStore();
let snapshot,configuration;
store.localSnapshot=(scope,revision,reader,{encoder,op,bytes,products})=>{
  assert.equal(op==="load"||op==="save",true);
  if(op==="save"){
    configuration={scope,revision,reader,encoder,products};
    snapshot=Buffer.from(bytes);
  }
  return true;
};
const sdk=createAgentMemory({store,clock});
const apps=names.map(product=>sdk.forProduct({...person,product}));
for(const app of apps)app.grant();
for(const {product,...message} of setup){
  assert.equal(apps[names.indexOf(product)].remember(message),"ok");
}
const open=openEncoder({directory,python});
const q=[];
async function encode(batch){
  const result=await open.encode(batch);
  if(batch.kind==="query"){
    assert.equal(batch.texts[0],questions[q.length]);
    const bytes=Buffer.alloc(384*4);
    for(const [i,x] of result[0].entries())bytes.writeFloatLE(x,4*i);
    q.push(bytes.toString("base64"));
  }
  return result;
}
const reader=apps[1];
const local=reader.localFinder({products:names,dimensions:384,encode,isActive:()=>true,
  batchSize:32,similarity:"adaptive",
  snapshot:{encoderId:"meetanew-fiction/e5-small-761b726/trunc256/mean/q8/v1",maxBytes:2_000_000}});
try{
  assert.equal((await local.prepare({maxReads:5000})).indexed,5000);
  assert.equal(local.save().bytes,1_041_584);
  const scores=[];
  for(const question of questions){
    const hit=await local.find(question,{limit:5,maxReads:12});
    assert(reader.isCurrent(hit));
    assert.equal(hit.readCount,12);
    assert.equal(hit.scored,5000);
    scores.push(hit.evidence.map(r=>numbers.get(ref(r))));
  }
  const observed=JSON.parse(readFileSync(new URL("../compact-search/observed.json",import.meta.url))).checkpoints[1];
  const {rephrased,all}=observed.systems.compact.summary;
  const tally=(f,set=scores.slice(0,48))=>set.filter((ids,i)=>f(ids,...positions(Math.floor(i/2)),i)).length;
  const counts=[tally((ids,a,b,c,i)=>i%2&&(ids.includes(a)||ids.includes(b))),
    tally((ids,a,b)=>ids.includes(a)&&ids.includes(b)),
    tally((ids,a,b)=>ids.includes(b)),tally((ids,a,b,c)=>ids[0]===c)];
  assert.deepEqual(counts,[rephrased.any,all.both,all.later,all.relativeFirst]);
  const digest=s=>createHash("sha256").update(s).digest("hex");
  const dataset={format:1,configuration,raw,questions,queries:q,checkpoint:snapshot.toString("base64"),
    costs,today:stories.map(x=>x[6]),topics:stories.map(x=>x[4]),ranksHash:digest(JSON.stringify(scores))};
  const compressed=gzipSync(Buffer.from(JSON.stringify(dataset)),{level:9});
  writeFileSync(output,compressed,{flag:"wx",mode:0o600});
  console.log({counts,orderedHits:dataset.ranksHash,size:compressed.length,hash:digest(compressed)});
}finally{open.close();local.close();}
