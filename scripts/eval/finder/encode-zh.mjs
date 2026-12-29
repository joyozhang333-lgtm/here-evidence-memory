// Build offline vectors for the pinned, public Chinese diagnostics only.
// No downloads. Do not distribute the generated files or use a customer cache.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {openEncoder} from "../../../examples/compact-search/encoder.mjs";

const [directory,dev,holdout,life,dest]=process.argv.slice(2);
if(!dest)throw Error("Expected MODEL DEV_ZH HOLDOUT_ZH LIFE NEW_SCRATCH");
const digest=data=>createHash("sha256").update(data).digest();
function pinned(file,expected){
  const data=readFileSync(file);
  assert.equal(digest(data).toString("hex"),expected,"Unrecognized public file");
  return data.toString("utf8");
}
const split=(dir,hash)=>pinned(join(dir,"input.jsonl"),hash).trimEnd().split("\n").map(s=>JSON.parse(s));
const inputs=[
  split(dev,"3877dd4cee8c2c1f5ee11453a599bbc01a31b1aba9004789991a2c9f0c8e7371"),
  split(holdout,"e86325a33c6abc372fd033a4775d65090ac578e5a0835ab3df0f80547bd858bc")
];
const people=JSON.parse(pinned(life,"67eb8678fe36953de18c0aa97908259599023827de543c17a4b20c42b08ca4ee"));
const variants=[["official","为这个句子生成表示以用于检索相关文章："],["plain",""]];
mkdirSync(dest,{mode:0o700});
for(const [name] of variants)mkdirSync(join(dest,name),{mode:0o700});
const model=openEncoder({directory,python:process.env.PYTHON??"python3",model:"bge-zh"});
async function vectors(texts,kind){
  // Int8 activations can depend on the other rows of the batch. Keep the
  // batch layout reproducible and distinct from the online timing loop.
  const order=texts.map((s,i)=>({i,n:[...s].length}));
  if(kind==="passage")order.sort((a,b)=>a.n-b.n);
  const step=kind==="passage"?24:1,output=Array(texts.length);
  for(let from=0;from<order.length;from+=step){
    const group=order.slice(from,from+step);
    const block=await model.encode({kind,texts:group.map(o=>texts[o.i])});
    assert.equal(block.length,group.length);
    block.forEach((v,r)=>{
      assert(v.length===512&&v.every(Number.isFinite));
      const bytes=Buffer.alloc(2048);
      v.forEach((x,i)=>bytes.writeFloatLE(x,i*4));
      output[group[r].i]=bytes;
    });
    if(from&&from%6000===0)console.log("encoded",from,"/",order.length);
  }
  return output;
}
try{
  for(const [i,{conversation:c,qa}] of people.entries()){
    const rows=Object.entries(c).filter(([k])=>/^session_\d+$/u.test(k))
      .flatMap(([,session])=>session.filter(t=>t.speaker===c.speaker_a&&/^\d{4}-\d\d-\d\d_agent_chat\d+$/u.test(t.dia_id)).map(t=>t.text));
    const asks=qa.filter(q=>q.evidence?.length&&q.evidence.every(e=>/^agent_chat\d+$/u.test(e)))
      .map(q=>q.question.replace(/^（提问时间：\d{4}-\d{2}-\d{2}）\s*/u,""));
    const docs=await vectors(rows,"passage");
    for(const [name,prefix] of variants){
      const q=await vectors(asks.map(s=>prefix+s),"query");
      writeFileSync(join(dest,name,i+".bin"),Buffer.concat([...q,...docs]),{mode:0o600,flag:"wx"});
    }
    console.log("speaker",i,"turns",docs.length,"questions",asks.length);
  }
  const db=new DatabaseSync(join(dest,"public-bge.sqlite"));
  try{
    db.exec("CREATE TABLE v(key BLOB PRIMARY KEY,embedding BLOB NOT NULL) WITHOUT ROWID");
    const insert=db.prepare("INSERT INTO v VALUES(?,?)"),seen=new Set();
    for(const cases of inputs){
      const rows=new Map(),queries=new Map();
      for(const {rows:turns,question} of cases){
        for(const [,s] of turns)rows.set("passage: "+s,s);
        for(const [name,prefix] of variants)queries.set(name+": "+question,prefix+question);
      }
      for(const [kind,table] of [["passage",rows],["query",queries]]){
        const waiting=[...table].filter(([k])=>!seen.has(k));
        const output=await vectors(waiting.map(([,s])=>s),kind);
        db.exec("BEGIN");
        for(const [i,[key]] of waiting.entries()){
          insert.run(digest(key),output[i]);
          seen.add(key);
        }
        db.exec("COMMIT");
        console.log(kind,waiting.length);
      }
    }
  }finally{db.close();}
}finally{model.close();}
