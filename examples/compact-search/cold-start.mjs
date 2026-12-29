// Internal subprocess of benchmark.mjs, synthetic data only. The random test
// key arrives on stdin, never in a command line or in the measurement report.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createAgentMemory} from "../../dist/agent.js";
import {openSQLiteStore} from "../../adapters/sqlite.mjs";
import {openEncoder} from "./encoder.mjs";

const {filename,key,model,modelName,bits,dimensions,identity,products,encoderId,now,query,n}=JSON.parse(readFileSync(0,"utf8"));
const start=performance.now();
const store=openSQLiteStore({filename,key:Buffer.from(key,"hex"),layout:"compact"});
let encoder,finder;
try{
  const reader=createAgentMemory({store,clock:()=>now}).forProduct(identity);
  let queries=0;
  finder=reader.localFinder({products,dimensions,bits,isActive:()=>true,similarity:"adaptive",
    snapshot:{encoderId,maxBytes:2_000_000},
    encode:async batch=>{
      assert.equal(batch.kind,"query");
      queries++;
      return encoder.encode(batch);
    }
  });
  const build=await finder.prepare({maxReads:0});
  assert.equal(build.state,"ok");assert.equal(build.restored,n);
  assert.equal(build.readCount,0);assert.equal(queries,0);
  const before=performance.now();
  encoder=openEncoder({model:modelName,directory:model,python:process.env.PYTHON??"python3"});
  assert.equal(encoder.encoderId,encoderId);assert.equal(encoder.dimensions,dimensions);
  const result=await finder.find(query,{maxReads:12,limit:5});
  const end=performance.now();
  assert(reader.isCurrent(result));
  assert.equal(queries,1);assert.equal(result.readCount,12);assert.equal(result.scored,n);
  assert(result.evidence.length);
  console.log(JSON.stringify({restored:build.restored,reads:result.readCount,
    restoreMs:+(before-start).toFixed(3),coldQueryMs:+(end-before).toFixed(3),
    ids:result.evidence.map(r=>[r.product,r.sessionId,r.turnId].join("/"))}));
}finally{finder?.close();encoder?.close();store.close();}
