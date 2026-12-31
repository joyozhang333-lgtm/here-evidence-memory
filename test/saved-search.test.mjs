import test from "node:test";
import assert from "node:assert/strict";
import {createHash,randomBytes} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {isBuiltin} from "node:module";
import {fileURLToPath} from "node:url";
import {setTimeout as pause} from "node:timers/promises";
import {createAgentMemory} from "here-evidence-memory/agent";
import {savedSearch} from "../examples/saved-search/search.mjs";

const supported=isBuiltin("node:sqlite");
const {openShelf}=supported?await import("../examples/return-visit/shelf.mjs"):{};
const root=new URL("../examples/saved-search/",import.meta.url);
const read=name=>readFileSync(new URL(name,root));
const data=JSON.parse(read("neighbors.json"));
const [a,b,c]=["journal","coach","calendar"],products=[a,b,c];
const owner={userId:"u",tenantId:"desk",space:"self"};
const day=86400000;
const ready={maxReads:8,approve:()=>true};
function fake(overrides={}){
  const calls=[];
  let closed=0;
  return {
    encoderId:"bge-small-zh-v1.5/75c43b0/onnx_q8/trunc256/cls/plain/v1",
    encode({kind,texts}){
      calls.push(kind);
      const v=new Float32Array(512);
      v[texts[0].includes("领读")?1:0]=1;
      return [v];
    },
    close(){closed++},calls,get stopped(){return closed},
    ...overrides
  };
}

function scenario(name,fn){
  test(name,{skip:!supported},async t=>{
    const memory=createAgentMemory({clock:()=>day*100});
    const shelf=openShelf({filename:":memory:",key:randomBytes(32)});
    t.after(()=>shelf.close());
    const apps=products.map(product=>memory.forProduct({...owner,product}));
    apps.forEach(app=>app.grant());
    const session={memory,owner,products,product:b,isActive:()=>true};
    const author=shelf.forLogin({...session,product:a});
    t.after(()=>author.close());
    const slots=[];
    const add=async(n,when=n*3)=>{
      const pair=data[0][n%2].slice(0,2).map((text,i)=>({
        product:products[i],text,sessionId:"session-"+n,turnId:"line-"+i,at:day*(when+i)+n
      }));
      for(const [j,{product,...row}] of pair.entries())assert.equal(apps[j].remember(row),"ok");
      const saved=await author.keep(author.inspect(pair),[a,b],()=>true);
      assert.equal(saved.state,"saved");
      slots.push(saved.slot);
    };
    await add(0);
    await add(1);
    function open(overrides={},opts={}){
      const view=savedSearch({shelf,session:{...session,...overrides},...opts});
      t.after(()=>view.close());
      return view;
    }
    await fn({memory,shelf,apps,author,slots,add,open});
  });
}

scenario("a saved link does not approve local encoding or extra reads",async({open,slots})=>{
  for(const cfg of [{approve:()=>true,maxReads:3},{approve:()=>false,maxReads:4},
    {approve:()=>1,maxReads:4},{maxReads:4},{approve:()=>Promise.reject(Error("private")),maxReads:4}]){
    let created=0;
    const view=open({}, {createEncoder:()=>{created++;return fake()}});
    assert.equal((await view.prepare(slots,cfg)).state,"unavailable");
    assert.equal(created,0);
  }
  for(const list of [[],[...slots,...slots],Array(193).fill("x"),[null]]){
    let asks=0;
    assert.equal((await open().prepare(list,{maxReads:1000,approve:()=>{asks++;return true}})).state,"unavailable");
    assert.equal(asks,0);
  }
});

scenario("a saved search cannot cross an account, space, tenant, reader, product grant or expired login",async({open,slots})=>{
  for(const changed of [{owner:{...owner,tenantId:"other"}},{owner:{...owner,userId:"other"}},
    {owner:{...owner,space:"other"}},{products:[b,c]},{product:c},
    {isActive:()=>false},{isActive:()=>Promise.resolve(true)},{isActive:()=>{throw Error("expired")}}]){
    let created=false;
    const view=open(changed,{createEncoder:()=>{created=true}});
    assert.equal((await view.prepare(slots,ready)).state,"unavailable");
    assert(!created);
  }
});

scenario("two dates first, then precisely the pair the owner picked",async({open,slots})=>{
  const view=open();
  const receipt=await view.prepare(slots,{maxReads:4,approve:info=>{
    assert.deepEqual(info,{product:b,pairs:2,localEncoding:false,ttlMs:300000});
    assert(Object.isFrozen(info));return true;
  }});
  assert.deepEqual(receipt,{state:"ready",pairs:2,originalReads:4,packedVectorBytes:0});
  const choices=await view.find({fragment:"班主任"});
  const options=choices.read();
  assert.equal(options.length,2);
  assert(Object.isFrozen(options)&&options.every(o=>Object.isFrozen(o)&&o.every(r=>Object.isFrozen(r))));
  assert(options.flat().every(row=>Object.keys(row).sort().join()==="at,product"));
  const pair=await view.choose(choices,current=>current[1]);
  assert.equal(choices.read(),null);
  assert.equal(JSON.stringify(pair),'{"state":"quotes"}');
  assert.deepEqual(pair.read().map(r=>r.text),data[0][1].slice(0,2));
  assert.equal((await view.find({fragment:"她已经原谅了"})).state,"none");
  assert.equal(pair.read(),null);
  assert.equal((await view.find({fragment:"调座位"})).read().length,1);
  view.close();
});

scenario("one result still requires today's selection, not a forged index or old dates",async({open,slots})=>{
  const view=open();
  await view.prepare(slots,ready);
  const find=()=>view.find({fragment:"调座位"});
  const old=await find();
  const dates=old.read();
  for(const pick of [()=>true,()=>null,()=>0,()=>dates[0],d=>[...d[0]]]){
    const choice=await find();
    assert.equal((await view.choose(choice,pick)).read(),null);
    assert.equal((await view.choose(choice,d=>d[0])).read(),null);
  }
  const last=await find();
  assert.equal((await view.choose(old,d=>d[0])).read(),null);
  assert.equal((await view.choose({...last},d=>d[0])).read(),null);
  const chosen=await view.choose(last,d=>d[0]);
  assert.match(chosen.read()[0].text,/座位/);
  view.close();
  assert.equal(chosen.read(),null);
});

scenario("a change in another saved pair retires a pending quote",async({open,slots,author})=>{
  const view=open();
  await view.prepare(slots,ready);
  const choices=await view.find({fragment:"领读"});
  const picked=await view.choose(choices,d=>d[0]);
  assert(picked.read());
  assert(await author.remove(slots[0],()=>true));
  assert.equal(picked.read(),null);
  assert.equal((await view.find({fragment:"领读"})).read(),null);
});

scenario("a purge or sign out during an asynchronous choice blocks display",async({open,slots,shelf})=>{
  for(const revoke of [false,true]){
    let live=true;
    const view=open({isActive:()=>live});
    await view.prepare(slots,ready);
    const choice=await view.find({fragment:"班主任"});
    const result=await view.choose(choice,async d=>{
      if(revoke)shelf.purge(owner);else live=false;
      return d[0];
    });
    assert.equal(result.read(),null);
  }
});

scenario("new writes retire old dates and on-request changes invalidate open quotes",async({memory,apps,open,slots})=>{
  const view=open();
  await view.prepare(slots,ready);
  const old=await view.find({fragment:"班主任"});
  assert.equal(apps[0].remember({sessionId:"extra",turnId:"new",at:day*20,text:"今天想先听听她怎么说。"}),"ok");
  assert.equal(old.read(),null);
  const fresh=open();
  await fresh.prepare(slots,ready);
  const next=await fresh.find({fragment:"班主任"});
  const chosen=await fresh.choose(next,dates=>dates[0]);
  assert(chosen.read());
  memory.setRecallMode(owner,"on-request",apps[0].status().revision);
  assert.equal(chosen.read(),null);
  assert.equal((await open().prepare(slots,ready)).state,"unavailable");
});

scenario("indistinguishable date cards require another clue",async({open,slots,add})=>{
  await add(2,0);
  const view=open();
  await view.prepare(slots,ready);
  assert.equal((await view.find({fragment:"班主任"})).state,"refine");
  assert.equal((await view.find({fragment:"调座位"})).state,"refine");
  assert.equal((await view.find({fragment:"领读"})).state,"options");
});

scenario("a broad phrase or tied fourth result cannot silently cut off an alternative",async({open,slots,add})=>{
  await add(2);await add(3);
  const view=open({},{createEncoder:()=>fake()});
  await view.prepare(slots,ready);
  assert.equal((await view.find({fragment:"班主任"})).state,"refine");
  assert.equal((await view.find({question:"办公室那次"})).state,"refine");
});

scenario("local encoder runs once per selected quote, a missing fragment never falls back",async({open,slots})=>{
  const worker=fake();
  const view=open({},{createEncoder:()=>worker});
  const built=await view.prepare(slots,ready);
  assert.equal(built.packedVectorBytes,1024);
  assert.deepEqual(worker.calls,Array(4).fill("passage"));
  for(const question of ["先别提了","今天不要翻以前的记录","别查我的聊天","我的密码是","do not look back","","a".repeat(513)])
    assert.equal((await view.find({question})).read(),null);
  assert.equal((await view.find({fragment:"我"})).read(),null);
  assert.equal((await view.find({question:"女儿",fragment:"完全没有的原话"})).state,"none");
  assert.equal(worker.calls.length,4);
  const choices=await view.find({question:"领读还要继续吗？"});
  assert.equal(choices.read()[0][0].at,day*3+1);
  assert.equal(worker.calls.at(-1),"query");
  const filtered=await view.find({question:"领读还要继续吗？",fragment:"调座位"});
  const picked=await view.choose(filtered,dates=>dates[0]);
  assert.deepEqual(picked.read().map(r=>r.text),data[0][0].slice(0,2));
  view.close();
  assert.equal(worker.stopped,1);
});

scenario("an expired viewer refuses further display and releases its worker",async({open,slots})=>{
  const worker=fake();
  const view=open({},{ttlMs:80,createEncoder:()=>worker});
  await view.prepare(slots,ready);
  const prior=await view.find({fragment:"班主任"});
  await pause(120);
  assert.equal(prior.read(),null);
  assert.equal(worker.stopped,1);
});

scenario("malformed vectors and failed local workers cannot generate a suggestion",async({open,slots})=>{
  for(const bad of [new Float32Array(512),Float32Array.of(NaN),new Array(512).fill(.1),
    new Float32Array(512).fill(Infinity),new Float32Array(512).fill(1)]){
    const worker=fake({encode:()=>[bad]});
    assert.equal((await open({},{createEncoder:()=>worker}).prepare(slots,ready)).state,"unavailable");
    assert.equal(worker.stopped,1);
  }
  const wrong=fake({encoderId:"other-encoder"});
  assert.equal((await open({},{createEncoder:()=>wrong}).prepare(slots,ready)).state,"unavailable");
  assert.equal(wrong.stopped,1);
});

scenario("revoke while encoding, preparing, or confirming a local search",async({open,slots})=>{
  for(const phase of ["passage","query","approve"]){
    let active=true;
    const worker=fake(),encode=worker.encode;
    worker.encode=async request=>{
      const v=encode(request);
      if(request.kind===phase)active=false;
      return v;
    };
    const view=open({isActive:()=>active},{createEncoder:()=>worker});
    const result=await view.prepare(slots,{maxReads:4,approve:()=>{if(phase==="approve")active=false;return true}});
    const end=phase==="query"?await view.find({question:"领读"}):result;
    assert.equal(end.state,"unavailable");
    assert.equal(worker.stopped,phase==="approve"?0:1);
  }
});

test("local study keeps ranking, ambiguous, absent and missing source controls distinct",()=>{
  const report=JSON.parse(read("observed.json"));
  for(const [name,digest] of Object.entries(report.files))
    assert.equal(createHash("sha256").update(read(name)).digest("hex"),digest,name);
  assert.equal(report.trials.length,204);
  assert.equal(report.cost.packedBytes,144*128);
  assert.equal(report.pairs,144);
  for(const row of report.trials){
    assert.equal(row.sign.length,3);
    assert.deepEqual(row.all.slice().sort(),row.sign.slice().sort());
    assert(row.strict.every(n=>row.positive.includes(n)));
    assert(row.positive.every(n=>row.all.includes(n)));
    if(row.kind==="missing")assert(row.sign.every(n=>n!==row.id&&n!==(row.id^1)));
  }
  const group=(k,f)=>report.trials.filter(r=>r.group==="neighbors"&&r.kind===k&&f(r)).length;
  assert.equal(group("ambiguous",r=>r.bge.includes(r.id)&&r.bge.includes(r.id+1)),12);
  assert.equal(group("absent",r=>r.strict.length>0),7);
  assert.equal(group("missing",r=>r.strict.length>0),0);
  assert.equal(group("indirect",r=>r.strict.includes(r.id)),12);
});

test("replay the 142 admitted pairs and unlink on a second connection",{skip:!supported},()=>{
  const saved=JSON.parse(read("session.json"));
  const {trials,cost,...actual}=saved;
  actual.build.packedVectorBytes=0;
  const rerun=JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL("demo.mjs",root))],{encoding:"utf8"}));
  assert.deepEqual(actual,rerun);
  assert.equal(trials.length,84);
  assert.equal(trials.filter(t=>t.kind==="ambiguous"&&t.ids.slice(0,2).every(n=>[t.id,t.id+1].includes(n))&&new Set(t.ids.slice(0,2)).size===2).length,12);
  assert.equal(trials.filter(t=>t.kind==="indirect"&&t.ids.includes(t.id)).length,19);
  assert.equal(trials.filter(t=>t.kind==="absent"&&t.ids.length>0).length,24);
  assert.equal(cost.passages,284);
});
