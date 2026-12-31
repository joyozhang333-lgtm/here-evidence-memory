// Recreate the two mixed public slices without copying a private cache,
// loading an unrelated benchmark or distributing any of the public text.
// Follow scripts/eval/finder/encode-zh.mjs: preserve the original batch
// neighbors, including rows outside both slices. Skip all unrelated batches.
import assert from "node:assert/strict";
import {mkdirSync,readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {join} from "node:path";
import {openEncoder} from "../compact-search/encoder.mjs";

const [directory,dev,holdout,dest]=process.argv.slice(2);
assert(dest,"Pass BGE, dev-zh, holdout-zh and a new private directory");
const digest=text=>createHash("sha256").update(text).digest("hex");
function texts(dir,hash){
  const data=readFileSync(join(dir,"input.jsonl"));
  assert.equal(digest(data),hash);
  const rows=new Map();
  for(const line of data.toString().trimEnd().split("\n"))
    for(const [,text] of JSON.parse(line).rows)rows.set(digest("passage: "+text),text);
  return rows;
}
const a=texts(dev,"3877dd4cee8c2c1f5ee11453a599bbc01a31b1aba9004789991a2c9f0c8e7371");
const b=texts(holdout,"e86325a33c6abc372fd033a4775d65090ac578e5a0835ab3df0f80547bd858bc");
assert.equal(b.size,70373);
const keys=[...b.keys()].sort();
const selected=new Set([31415,48000,60100].flatMap(n=>keys.slice(n,n+4928)));
mkdirSync(dest,{mode:0o700});
const db=new DatabaseSync(join(dest,"public-bge.sqlite"));
const worker=openEncoder({directory,python:process.env.PYTHON??"python3",model:"bge-zh"});
try{
  db.exec("CREATE TABLE v(key BLOB PRIMARY KEY,embedding BLOB NOT NULL) WITHOUT ROWID");
  const put=db.prepare("INSERT INTO v VALUES(?,?)");
  let batches=0;
  for(const group of [a,b]){
    const pending=[...group].filter(([key])=>group===a||!a.has(key))
      .map(([key,text])=>({key,text,n:[...text].length})).sort((l,r)=>l.n-r.n);
    db.exec("BEGIN");
    for(let i=0;i<pending.length;i+=24){
      const batch=pending.slice(i,i+24);
      if(!batch.some(r=>selected.has(r.key)))continue;
      const vectors=await worker.encode({kind:"passage",texts:batch.map(r=>r.text)});
      batches++;
      for(const [j,{key}] of batch.entries()){
        if(!selected.has(key))continue;
        const bytes=Buffer.alloc(2048);
        vectors[j].forEach((v,k)=>bytes.writeFloatLE(v,k*4));
        put.run(Buffer.from(key,"hex"),bytes);
      }
      if(batches%500===0)console.log("batches",batches);
    }
    db.exec("COMMIT");
  }
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM v").get().n,selected.size);
  const get=db.prepare("SELECT embedding FROM v WHERE key=?");
  for(const n of [31415,48000,60100]){
    const sha=createHash("sha256");
    for(const k of keys.slice(n,n+4928))sha.update(get.get(Buffer.from(k,"hex")).embedding);
    const result=sha.digest("hex");
    console.log(n,result);
    if(n===60100)assert.equal(result,"f73688656bcd4fbe1d721fa0a551afcf35295ae123d79ef9e073548b049ef2c6");
  }
}finally{worker.close();db.close()}
