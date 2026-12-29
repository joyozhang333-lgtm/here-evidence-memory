import test from "node:test";
import assert from "node:assert/strict";
import {isBuiltin} from "node:module";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {mkdtempSync,rmSync} from "node:fs";
import {randomBytes} from "node:crypto";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";

const host={tenantId:"test",userId:"viewer",space:"personal",product:"messages"};
const snap={encoderId:"fixture/dense-v1",maxBytes:1_000_000};
const ask="Where did the day go?";
const row=i=>({sessionId:"session"+i,turnId:"message",text:"line "+i,at:i+1});
function vector(n,d){
  let s=7919*(n+1)+202612;
  const rand=()=>((s=s*16807%2147483647)/2147483647)-.5;
  return Float32Array.from({length:d},(_,i)=>rand()+Math.sin(i*(n>200?.2:.01))*.62);
}
function fake(){
  // Host-emulated snapshot. Inspect the numeric state before sealing
  // solely for this test. Real stores must authenticate saved data.
  let bytes,enc;
  const store={...createMemoryStore(),localSnapshot(_scope,_revision,_product,{encoder,op,bytes:next}){
    if(op==="save"){bytes=next.slice();enc=encoder;return true;}
    if(op==="drop"){bytes=undefined;return true;}
    return enc===encoder&&bytes?bytes.slice():true;
  }};
  const client=createAgentMemory({store,clock:()=>1_000}).forProduct(host);
  client.grant();
  return {client,bytes:()=>bytes,set:v=>{bytes=v;}};
}
function settings(d,bits,extra={}){
  return {products:[host.product],isActive:()=>true,dimensions:d,bits,snapshot:snap,similarity:"streaming",
    encode:({kind,texts})=>texts.map(s=>vector(kind==="query"?735:Number(s.slice(5)),d)),...extra};
}
function dot(a,b){
  let sum=0;
  for(let i=0;i<a.length;i++)sum+=a[i]*b[i];
  return sum;
}
// Decode every vector into a dense, independently addressable row. This is
// deliberately much slower and larger than the scalar search in the library.
function full(bytes,bits,query){
  const payload=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const n=payload.getFloat64(24,true),penalty=payload.getFloat64(32,true),d=payload.getFloat64(40,true);
  const center=Float64Array.from({length:d},(_,j)=>payload.getFloat32(48+4*j,true));
  const qNorm=Math.sqrt(dot(query,query)),q=Float64Array.from(query,(x,i)=>x/qNorm-center[i]);
  let offset=48+4*d;
  const projected=new Float64Array(d);
  const rows=[];
  for(let i=0;i<n;i++){
    const scale=payload.getFloat32(offset+8,true);
    const multiplier=payload.getFloat32(offset+12,true);
    const r=Float64Array.from(projected,(m,j)=>{
      const raw=payload.getUint8(offset+16+Math.floor(bits*j/8));
      const digit=(raw>>(bits*j%8))&((1<<bits)-1);
      const delta=(bits===2?2*digit-3:digit-7)*scale;
      return (m+delta)*multiplier;
    });
    assert(Math.abs(dot(r,r)-1)<1e-5);
    for(let j=0;j<d;j++)projected[j]+=(r[j]-projected[j])/(i+1);
    const residual=r.map((x,j)=>x-center[j]);
    rows.push({i,score:dot(q,residual)-penalty*dot(residual,residual)/2});
    offset+=16+bits*d/8;
  }
  assert.equal(offset,bytes.length);
  assert(projected.every((x,i)=>Math.abs(center[i]-x)<.00001));
  return rows.sort((a,b)=>b.score-a.score);
}

for(const d of [384,512])for(const bits of [2,4]){
  test("streaming "+d+" / "+bits+" one-shot, uneven chunks and restored appends are identical",async()=>{
    const {client,bytes}=fake();
    const n=535,config=settings(d,bits);
    let calls=0;
    const options={...config,encode(batch){
      assert.equal(batch.texts.length,1);
      if(batch.kind==="passage")calls++;
      return config.encode(batch);
    }};
    const steps=[1,2,19,63,64,65,97,126,128,129,255,256,257,501,512,n];
    const search=f=>f.find(ask,{maxReads:16,limit:16});
    let from=0,expected;
    for(const through of steps){
      for(let i=from;i<through;i++)assert.equal(client.remember(row(i)),"ok");
      const f=client.localFinder(options);
      const state=await f.prepare({maxReads:through-from});
      assert.equal(state.state,"ok");assert.equal(state.restored,from);
      assert.equal(state.added,through-from);assert.equal(state.readCount,through-from);
      assert.equal(calls,through);
      expected=(await search(f)).evidence;
      const result=f.save();
      assert.equal(result.state,"ok");
      assert.equal(result.bytes,48+4*d+through*(16+bits*d/8));
      assert.equal(bytes().length,result.bytes);
      f.close();from=through;
    }
    const saved=bytes();
    const ordered=full(saved,bits,vector(735,d));
    assert.deepEqual(expected.map(r=>r.text),ordered.slice(0,16).map(r=>"line "+r.i));
    const f=client.localFinder({...config,batchSize:16});
    // Do not reuse a checkpoint with a different encoding batch contract.
    assert.equal((await f.prepare({maxReads:0})).state,"refine");
    assert.equal((await f.prepare({maxReads:n})).restored,0);
    assert.deepEqual((await search(f)).evidence,expected);
    assert.equal(f.save().state,"ok");
    assert.deepEqual(bytes(),saved);
    f.close();
    const g=client.localFinder({...config,batchSize:16});
    assert.equal((await g.prepare({maxReads:0})).restored,n);
    const open=await search(g);
    assert.deepEqual(open.evidence,expected);
    client.revoke();
    assert(!client.isCurrent(open));
    assert.equal((await search(g)).state,"stale");
    assert.equal(g.save().state,"stale");
    g.close();
  });
}
test("numeric readouts fail closed when truncated or impossible",async()=>{
  const {client,bytes,set}=fake();
  client.remember(row(0));client.remember(row(1));
  const opt=settings(384,2),f=client.localFinder(opt);
  await f.prepare({maxReads:2});f.save();f.close();
  const good=bytes();
  for(const v of [0,-1,257,NaN]){
    const bad=good.slice();
    new DataView(bad.buffer).setFloat32(48+384*4+12,v,true);
    set(bad);
    const g=client.localFinder(opt);
    await assert.rejects(g.prepare({maxReads:0}),/INVALID_LOCAL_INDEX/);
    assert.equal((await g.find(ask,{maxReads:1})).state,"stale");
  }
  set(good.slice(0,-1));
  await assert.rejects(client.localFinder(opt).prepare({maxReads:0}),/INVALID_LOCAL_INDEX/);
});
test("repeated identical vectors remain bounded and exact ties are stable after restore",async()=>{
  const {client,bytes}=fake();
  for(let i=0;i<271;i++)client.remember(row(i));
  for(const bits of [2,4]){
    const opt=settings(512,bits,{encode:({texts})=>texts.map(()=>new Float32Array(512).fill(1))});
    const f=client.localFinder(opt);await f.prepare({maxReads:271});
    const query=g=>g.find(ask,{limit:8,maxReads:8});
    const found=await query(f);
    assert.equal(found.evidence.length,8);assert.equal(f.save().state,"ok");
    assert(bytes().length>0);f.close();
    const g=client.localFinder(opt);
    assert.equal((await g.prepare({maxReads:0})).restored,271);
    assert.deepEqual((await query(g)).evidence,found.evidence);g.close();
  }
});
test("no false restoration on unsupported dimensions, inactive session or changed scope",async()=>{
  const {client}=fake();
  assert.throws(()=>client.localFinder(settings(256,4)),/settings/);
  const f=client.localFinder(settings(384,2));
  client.remember(row(0));
  await f.prepare({maxReads:1});f.save();f.close();
  for(const altered of [{similarity:"cosine"},{similarity:"adaptive"},{bits:4},{dimensions:512},{batchSize:32},{asOf:40}]){
    const g=client.localFinder(settings(384,2,altered));
    assert.equal((await g.prepare({maxReads:0})).state,"refine");g.close();
  }
  const loggedOut=client.localFinder(settings(384,2,{isActive:()=>false}));
  assert.equal((await loggedOut.prepare({maxReads:0})).state,"stale");
});
if(isBuiltin("node:sqlite"))test("failed SQLite replacement preserves the previous snapshot and another reader",async t=>{
  const {DatabaseSync}=await import("node:sqlite");
  const {openSQLiteStore}=await import("here-evidence-memory/sqlite");
  const dir=mkdtempSync(join(tmpdir(),"growth-rollback-")),filename=join(dir,"memory.sqlite");
  const options={key:randomBytes(32),layout:"compact",filename};
  let store=openSQLiteStore(options),sql=new DatabaseSync(filename);
  t.after(()=>{sql.close();store.close();rmSync(dir,{recursive:true,force:true});});
  const m=createAgentMemory({store,clock:()=>1000});
  const client=m.forProduct(host),other=m.forProduct({...host,product:"other"});
  client.grant();other.grant();
  for(let i=0;i<68;i++)client.remember(row(i));
  const opt=settings(512,2);
  for(const reader of [client,other]){
    const f=reader.localFinder(opt);await f.prepare({maxReads:68});
    assert.equal(f.save().state,"ok");f.close();
  }
  const check=()=>sql.prepare("SELECT hex(reader) AS reader,hex(sealed) AS original FROM hem_finder_snapshots ORDER BY reader").all();
  const before=check();assert.equal(before.length,2);
  client.remember(row(68));
  const g=client.localFinder(opt);
  assert.equal((await g.prepare({maxReads:1})).restored,68);
  sql.exec("CREATE TRIGGER test_refuse BEFORE INSERT ON hem_finder_snapshots BEGIN SELECT RAISE(ABORT, 'save interrupted'); END;");
  assert.throws(()=>g.save(),/save interrupted/);
  assert.deepEqual(check(),before);g.close();
  sql.exec("DROP TRIGGER test_refuse");
  sql.close();store.close();
  store=openSQLiteStore(options);sql=new DatabaseSync(filename);
  assert.deepEqual(check(),before);
  const again=createAgentMemory({store,clock:()=>1000});
  const h=again.forProduct(host).localFinder(opt);
  const restored=await h.prepare({maxReads:1});
  assert.equal(restored.restored,68);assert.equal(restored.added,1);
  assert.equal(h.save().state,"ok");h.close();
  const after=check();
  assert.equal(after.length,2);
  assert.equal(after.filter((r,i)=>r.original===before[i].original).length,1);
  again.forProduct({...host,product:"other"}).revoke();
  assert.equal(check().length,0);
});

// Fail across 64-row blocks and penalty transitions. Retrying must be
// byte-identical to the original one-shot build, even after a restore.
for(const bits of [2,4])for(const n of [0,60,64,91,255]){
  test("rolling back partial batches at "+n+" / "+bits,async()=>{
    const {client,bytes,set}=fake();
    const total=368,opt=settings(512,bits,{batchSize:7});
    const add=(a,b)=>{for(let i=a;i<b;i++)assert.equal(client.remember(row(i)),"ok");};
    add(0,n);
    if(n){
      const start=client.localFinder(opt);
      await start.prepare({maxReads:n});
      assert.equal(start.save().state,"ok");start.close();
    }
    const original=bytes();
    add(n,total);
    let calls=0,fail=true;
    const running=client.localFinder({...opt,encode(batch){
      if(batch.kind==="passage"&&fail&&++calls===14)throw Error("partial sensitive batch");
      return opt.encode(batch);
    }});
    await assert.rejects(running.prepare({maxReads:total-n}),/^Error: LOCAL_ENCODING_FAILED$/);
    assert.notEqual(running.save().state,"ok");
    assert.deepEqual(bytes(),original);
    fail=false;
    assert.equal((await running.prepare({maxReads:total-n-1})).state,"refine");
    const state=await running.prepare({maxReads:total-n});
    assert.equal(state.state,"ok");assert.equal(state.indexed,total);
    assert.equal(state.restored,n);assert.equal(state.readCount,total-n);
    assert.equal(running.save().state,"ok");
    running.close();
    const after=bytes();
    set(undefined);
    const reference=client.localFinder(opt);
    assert.equal((await reference.prepare({maxReads:total})).added,total);
    assert.equal(reference.save().state,"ok");
    assert.deepEqual(bytes(),after);
    reference.close();
  });
}

test("a partial import cannot be searched, saved or revived after logout",async()=>{
  for(const mode of ["close","revoke","append"]){
    const {client,bytes}=fake();
    for(let i=0;i<95;i++)assert.equal(client.remember(row(i)),"ok");
    let reached,resume;
    const atPause=new Promise(r=>{reached=r;});
    const pause=new Promise(r=>{resume=r;});
    const base=settings(384,2);
    let calls=0;
    const f=client.localFinder({...base,async encode(batch){
      if(++calls===67){reached();await pause;}
      return base.encode(batch);
    }});
    const pending=f.prepare({maxReads:95});
    await atPause;
    assert.equal((await f.find(ask,{maxReads:2})).state,"refine");
    assert.equal(f.save().state,"refine");assert.equal(bytes(),undefined);
    if(mode==="close")f.close();
    if(mode==="revoke")client.revoke();
    if(mode==="append")assert.equal(client.remember(row(95)),"ok");
    resume();
    assert.equal((await pending).state,"stale");
    assert.equal(bytes(),undefined);
    if(mode==="append"){
      const next=await f.prepare({maxReads:96});
      assert.equal(next.indexed,96);
      assert.equal(f.save().state,"ok");f.close();
      const again=client.localFinder(base);
      assert.equal((await again.prepare({maxReads:0})).restored,96);
      again.close();
    }else{
      assert.equal((await f.prepare({maxReads:96})).state,"stale");
      assert.equal(f.save().state,"stale");
    }
  }
});
