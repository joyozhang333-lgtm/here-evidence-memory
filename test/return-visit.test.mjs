import test from "node:test";
import assert from "node:assert/strict";
import {createHash,randomBytes} from "node:crypto";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
import {isBuiltin} from "node:module";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";
import {modelId} from "../examples/my-story/personal.mjs";

const supported=isBuiltin("node:sqlite");
const {DatabaseSync}=supported?await import("node:sqlite"):{};
const {openShelf}=supported?await import("../examples/return-visit/shelf.mjs"):{};
const {openSQLiteStore}=supported?await import("here-evidence-memory/sqlite"):{};
const owner={tenantId:"lab",userId:"person/1",space:"personal"};
const products=["studio","calendar","notes"];
const [a,b,c]=products;
const story=[
  {product:a,sessionId:"private-session-a",turnId:"m",at:30,text:"我准备在他的生日寄一束白桔梗。"},
  {product:b,sessionId:"private-session-b",turnId:"m",at:42,text:"我把地址改成自己的办公室了。"},
  {product:c,sessionId:"private-session-c",turnId:"m",at:42,text:"纪念日还是把花寄给他了。"}
];
const pair=story.slice(0,2);
const words=view=>view.read()?.map(r=>r.text);
const no=view=>{assert.equal(view.read(),null);assert.equal(view.reads,0)};
const identity=(product,o=owner)=>({...o,product});
const clock=()=>100;
function load(memory,rows=story,who=owner){
  const apps=products.map(p=>memory.forProduct(identity(p,who)));
  apps.forEach(app=>app.grant());
  for(const {product,...row} of rows)
    assert.equal(apps[products.indexOf(product)].remember(row),"ok");
  return apps;
}
async function save(session,rows=pair,to=[a,c]){
  const view=session.inspect(rows);
  assert.deepEqual(words(view),rows.map(r=>r.text));
  const receipt=await session.keep(view,to,(shown,approved)=>{
    assert.deepEqual(shown.map(r=>r.text),rows.map(r=>r.text));
    assert(Object.isFrozen(shown)&&shown.every(Object.isFrozen));
    assert(shown.every(r=>!r.turnId&&!r.sessionId));
    assert(Object.isFrozen(approved));assert.deepEqual(approved,to);
    return true;
  });
  assert.equal(receipt.state,"saved");
  assert.equal(view.read(),null);
  return receipt.slot;
}
function scenario(name,fn){
  test(name,{skip:!supported},async t=>{
    const root=mkdtempSync(join(tmpdir(),"saved-pair-"));
    const filename=join(root,"settings.sqlite"),key=randomBytes(32);
    t.after(()=>{key.fill(0);rmSync(root,{recursive:true,force:true})});
    const memory=createAgentMemory({store:createMemoryStore(),clock});
    const apps=load(memory);
    const connect=(secret=key)=>{
      const shelf=openShelf({filename,key:secret});
      t.after(()=>shelf.close());
      return shelf;
    };
    const shelf=connect();
    const visit=(product=a,overrides={},s=shelf)=>s.forLogin({
      owner,product,products,memory,isActive:()=>true,...overrides
    });
    const db=new DatabaseSync(filename);
    t.after(()=>db.close());
    const count=()=>db.prepare("SELECT COUNT(*) AS n FROM saved_pair_v1").get().n;
    await fn({apps,visit,db,memory,connect,shelf,count,root,filename});
  });
}

scenario("declining, malformed consent, forged selections and reusing a handle cannot pin quotes",async({visit,count})=>{
  const one=visit(),two=visit();
  const view=one.inspect(pair);
  assert.equal(view.reads,2);assert.equal(count(),0);
  assert.equal((await two.keep(view,[a],()=>true)).state,"unavailable");
  assert.equal((await one.keep({...view},[a],()=>true)).state,"unavailable");
  assert.equal((await one.keep(view,[a],()=>false)).state,"not-saved");
  assert.equal((await one.keep(view,[a],()=>true)).state,"unavailable");
  for(const callback of [undefined,()=>1,()=>({}),async()=>{throw Error("cancelled")}]){
    const x=one.inspect(pair);
    assert.notEqual((await one.keep(x,[a],callback)).state,"saved");
  }
  for(const dest of [[],[a,a],["other"],[" "],[123]]){
    const x=one.inspect(pair);
    assert.equal((await one.keep(x,dest,()=>true)).state,"unavailable");
  }
  assert.throws(()=>one.inspect([pair[0],pair[0]]));
  assert.throws(()=>one.inspect([{...pair[0],at:-1},pair[1]]));
  assert.equal(one.inspect([{...pair[0],at:25},pair[1]]).read(),null);
  assert.equal(count(),0);
});

scenario("fresh encrypted SQLite login reads exactly the two current originals in the selected products",async({visit,root,connect,shelf,filename})=>{
  const key=randomBytes(32);
  const open=()=>openSQLiteStore({filename:join(root,"sources.sqlite"),key,layout:"compact"});
  let store=open();
  try{
    let memory=createAgentMemory({store,clock});
    const apps=load(memory);
    const initial=apps[0].status();
    const one=visit(a,{memory}),slot=await save(one);
    assert.deepEqual(apps[0].status(),initial);
    one.close();shelf.close();store.close();store=open();
    memory=createAgentMemory({store,clock});
    const other=connect();
    const two=visit(c,{memory},other);
    const recalled=two.open(slot);
    assert.equal(recalled.reads,2);
    assert.deepEqual(words(recalled),pair.map(r=>r.text));
    no(visit(b,{memory},other).open(slot));
    no(visit(c,{memory,products:[a,c]},other).open(slot));
    no(visit(c,{memory},connect(randomBytes(32))).open(slot));
    assert.equal(memory.forProduct(identity(a)).remember({sessionId:"new",turnId:"m",at:70,text:"现在我更喜欢红色。"}),"ok");
    assert.equal(recalled.read(),null); // Reopen. Never reuse a stale render.
    assert.deepEqual(words(two.open(slot)),pair.map(r=>r.text));
    const raw=readFileSync(filename);
    for(const text of [owner.userId,owner.space,...pair.flatMap(r=>[r.sessionId,r.text])])
      assert(!raw.includes(Buffer.from(text)));
  }finally{store.close();key.fill(0)}
});

scenario("same slot in an unrelated user, tenant, space or product reveals nothing",async({memory,visit})=>{
  const one=visit(),slot=await save(one);
  for(const k of ["tenantId","userId","space"]){
    const other={...owner,[k]:"separate"};
    load(memory,story,other);
    const stranger=visit(a,{owner:other});
    no(stranger.open(slot));
    assert.equal(await stranger.remove(slot,()=>true),false);
  }
  no(visit(b).open(slot));
  for(const bad of [null,{},slot.toUpperCase(),"bad"])no(one.open(bad));
  assert.deepEqual(words(one.open(slot)),pair.map(r=>r.text));
});

scenario("exact evidence, visibility and budget are necessary even when timestamps or identifiers overlap",async({visit})=>{
  const slot=await save(visit());
  const m=createAgentMemory({store:createMemoryStore(),clock});
  load(m,[pair[0],{...pair[1],text:"这是另一段原文。"},story[2]]);
  const different=visit(a,{memory:m}).open(slot);
  assert.equal(different.read(),null);assert.equal(different.reads,2);
  let allowed=true;
  const n=createAgentMemory({store:createMemoryStore(),clock,allow:row=>allowed||row.product!==b});
  load(n);
  const gated=visit(a,{memory:n});
  const old=gated.open(slot);
  assert.deepEqual(words(old),pair.map(r=>r.text));
  allowed=false;assert.equal(old.read(),null);
  assert.equal(gated.open(slot).read(),null);
  const long=createAgentMemory({store:createMemoryStore(),clock});
  load(long,pair.map(r=>({...r,text:r.text+"花".repeat(1200)})));
  assert.equal(visit(a,{memory:long}).inspect(pair).read(),null);
  const tied=story.slice(1),again=visit();
  assert.deepEqual(words(again.open(await save(again,tied))),tied.map(r=>r.text));
});

scenario("withdrawal and regrant, forgetting one source or changing recall mode never restore the old slot",async({visit,apps,memory})=>{
  const one=visit(),slot=await save(one);
  const view=one.open(slot);
  apps[2].revoke();
  assert.equal(view.read(),null);
  apps[2].grant();
  no(one.open(slot));
  const next=await save(one);
  memory.setRecallMode(owner,"on-request",apps[0].status().revision);
  no(one.open(next));no(one.inspect(pair));
  memory.setRecallMode(owner,"automatic",apps[0].status().revision);
  no(one.open(next));
  const last=await save(one);
  apps[1].forget(pair[1].sessionId,pair[1].turnId);
  no(one.open(last));
  assert.equal(one.inspect(pair).read(),null);
  assert(await one.remove(last,()=>true));
});

scenario("close, sign-out, another selection and policy changes during approval prevent writes",async({visit,apps,count})=>{
  for(const action of ["close","sign-out","navigate","revoke"]){
    let active=true;
    const one=visit(a,{isActive:()=>active});
    const pick=one.inspect(pair);
    const result=await one.keep(pick,[c],async()=>{
      await Promise.resolve();
      if(action==="close")one.close();
      if(action==="sign-out")active=false;
      if(action==="navigate")one.inspect(story.slice(1));
      if(action==="revoke")apps[2].revoke();
      return true;
    });
    assert.equal(result.state,"unavailable");
    assert.equal(pick.read(),null);assert.equal(count(),0);
  }
  no(visit(a,{isActive:async()=>true}).inspect(pair));
  no(visit(a,{isActive:()=>{throw Error("expired")}}).inspect(pair));
});

scenario("removal from another device invalidates the display, retains the sources and respects declined removal",async({visit,connect,count})=>{
  const first=visit(),slot=await save(first),open=first.open(slot);
  const peer=visit(c,{},connect());
  assert.equal(await peer.remove(slot,()=>false),false);
  assert.equal(await visit(b).remove(slot,()=>true),false);
  assert.equal(open.read().length,2);
  assert(await peer.remove(slot,()=>true));
  assert.equal(open.read(),null);
  no(first.open(slot));assert.equal(count(),0);
  assert.deepEqual(words(first.inspect(pair)),pair.map(r=>r.text));
});

scenario("reset while another device is approving cannot put the association back",async({visit,connect,count,memory})=>{
  const peer=connect();
  const kept=visit(),slot=await save(kept),old=kept.open(slot);
  const other={...owner,userId:"separate"};
  load(memory,story,other);
  const unrelated=visit(a,{owner:other});
  const safe=unrelated.open(await save(unrelated));
  const pending=visit();
  const result=await pending.keep(pending.inspect(pair),[a],async()=>{
    assert.equal(peer.purge(owner),1);
    return true;
  });
  assert.equal(result.state,"unavailable");
  assert.equal(count(),1);assert.equal(old.read(),null);
  assert.equal(safe.read().length,2);
  no(pending.inspect(pair));no(visit().open(slot));
  assert(await save(visit()));
  assert.equal(peer.purge(owner),1);
  assert.equal(count(),1);
});

scenario("substituting ciphertext between slots or altering a byte fails before any original read",async({db,visit})=>{
  const one=visit(),slot=await save(one),two=await save(one,story.slice(1));
  const get=k=>db.prepare("SELECT value FROM saved_pair_v1 WHERE slot=?").get(k).value;
  const set=(k,v)=>db.prepare("UPDATE saved_pair_v1 SET value=? WHERE slot=?").run(v,k);
  const before=one.open(slot);
  const bytes=get(slot);
  set(slot,get(two));
  assert.equal(before.read(),null);no(one.open(slot));
  bytes[31]^=1;set(slot,bytes);no(one.open(slot));
  set(slot,new Uint8Array(10));no(one.open(slot));
});

scenario("the actual two-step owner flow can save only the chosen pair after separate consent",async({visit,apps,count})=>{
  for(let i=0;i<14;i++){
    const row={sessionId:"new-"+i,turnId:"t",at:i+1,text:"我画了一盆花，第"+i+"稿。"};
    assert.equal(apps[i%3].remember(row),"ok");
  }
  let calls=0;
  const encoder={encoderId:modelId,dimensions:512,encode:({texts,kind})=>texts.map(text=>{
    calls++;
    const v=new Float32Array(512);
    v[kind==="query"?(text.includes("办公室")?1:0):text===pair[0].text?0:text===pair[1].text?1:3]=1;
    return v;
  })};
  const one=visit(),search=one.startSearch(encoder);
  await search.prepare({maxReads:17});
  const first=await search.ask("生日那天送花了吗？");
  const comparison=await search.compare(first,"办公室");
  const chosen=await search.choose(comparison,rows=>pair.map(r=>rows.findIndex(row=>row.text===r.text)));
  assert.deepEqual(words(chosen),pair.map(r=>r.text));
  assert.equal(count(),0);
  const saved=await one.keep(chosen,[c],()=>true);
  assert.equal(saved.state,"saved");assert.equal(count(),1);
  assert.equal(chosen.read(),null);
  const previous=calls;
  const back=visit(c).open(saved.slot);
  assert.deepEqual(words(back),pair.map(r=>r.text));
  assert.equal(back.reads,2);assert.equal(calls,previous);
});

scenario("another login can start at either exact source without retaining a slot, and cannot widen the audience",async({visit,connect,count})=>{
  const one=visit();
  await save(one);
  const two=visit(c,{},connect());
  const early=two.fromSource(pair[0]);
  assert.equal(early.reads,2);
  assert.deepEqual(words(early),pair.map(r=>r.text));
  const late=two.fromSource({...pair[1],text:"Host-supplied text is ignored"});
  assert.equal(early.read(),null);
  assert.deepEqual(words(late),pair.map(r=>r.text));
  assert.equal(late.reads,2);
  assert.equal(await one.remove(late,()=>true),false);
  const reverse=one.inspect(pair.toReversed());
  assert.equal((await one.keep(reverse,products,()=>true)).state,"unavailable");
  assert.equal(count(),1);
  no(visit(b).fromSource(pair[0]));
  no(visit(c,{products:[a,c]}).fromSource(pair[0]));
  for(const target of [undefined,story[2],{...pair[0],at:31},{...pair[0],turnId:"unknown"}])
    no(visit().fromSource(target));
  assert(await two.remove(late,()=>true));
  no(one.fromSource(pair[0]));assert.equal(count(),0);
});

scenario("multiple authorized connections stop at ambiguity, while an unrelated audience sees only its own pair",async({visit})=>{
  const one=visit();
  const first=await save(one);
  await save(one,[story[0],story[2]],[a,b]);
  const conflict=one.fromSource(story[0]);
  no(conflict);assert.equal(conflict.state,"ambiguous");
  assert.deepEqual(words(one.open(first)),pair.map(r=>r.text));
  assert.deepEqual(words(visit(c).fromSource(story[0])),pair.map(r=>r.text));
  assert.deepEqual(words(visit(b).fromSource(story[0])),[story[0].text,story[2].text]);
  assert.deepEqual(words(one.fromSource(story[1])),pair.map(r=>r.text));
});

scenario("an address with more than eight links stays closed and does not choose by time",async({apps,visit})=>{
  const one=visit();
  for(let i=0;i<9;i++){
    const r={sessionId:"decision-"+i,at:60+i,turnId:"m",text:"这是第"+i+"次决定。"};
    assert.equal(apps[2].remember(r),"ok");
    await save(one,[pair[0],{...r,product:c}]);
  }
  const busy=one.fromSource(pair[0]);
  no(busy);assert.equal(busy.state,"unavailable");
});

scenario("replacing an indexed record cannot attach another quote to an authorized source",async({visit,db})=>{
  const one=visit();
  const slot=await save(one),other=await save(one,story.slice(1));
  const row=db.prepare("SELECT first,second FROM saved_pair_v1 WHERE slot=?").get(slot);
  db.prepare("DELETE FROM saved_pair_v1 WHERE slot=?").run(slot);
  db.prepare("UPDATE saved_pair_v1 SET first=?,second=? WHERE slot=?").run(row.first,row.second,other);
  no(one.fromSource(pair[0]));
});

scenario("a later connection in another login cancels an about-to-render unique result",async({visit,connect})=>{
  const one=visit();
  const slot=await save(one);
  const view=one.fromSource(pair[0]);
  assert.equal(view.state,"show");
  await save(visit(c,{},connect()),[pair[0],story[2]]);
  assert.equal(view.read(),null);
  assert.equal(one.fromSource(pair[0]).state,"ambiguous");
  assert.deepEqual(words(one.open(slot)),pair.map(r=>r.text));
});

scenario("restoring a row from before a settings reset never re-enables it under that old slot",async({db,visit,shelf})=>{
  const slot=await save(visit());
  const row=db.prepare("SELECT account,value,first,second FROM saved_pair_v1 WHERE slot=?").get(slot);
  assert.equal(shelf.purge(owner),1);
  db.prepare("INSERT INTO saved_pair_v1(account,slot,value,first,second) VALUES(?,?,?,?,?)")
    .run(row.account,slot,row.value,row.first,row.second);
  no(visit().open(slot));
  no(visit().fromSource(pair[0]));
});

const example=name=>new URL("../examples/return-visit/"+name,import.meta.url);
const report=name=>JSON.parse(readFileSync(example(name)));
test("the bilingual replay matches the actual three-product encrypted-store run",{skip:!supported},()=>{
  const run=execFileSync(process.execPath,[fileURLToPath(example("story.mjs"))]);
  assert.deepEqual(JSON.parse(run),report("story.json"));
});
test("return visit controls keep all directions, rebuilds, misses and false leads",()=>{
  const original=report("published-cache.json"),fresh=report("rebuilt.json");
  const costs=report("measurements.json");
  for(const data of [original,fresh,costs]){
    assert.equal(data.sdk,"0.7.0-rc.4");
    for(const [name,hash] of Object.entries(data.files))
      assert.equal(createHash("sha256").update(readFileSync(example(name))).digest("hex"),hash,name);
  }
  assert.deepEqual(original.results[0],fresh.results[0]);
  assert.notEqual(original.results[1].vectorDigest,fresh.results[1].vectorDigest);
  for(const sample of [original,fresh]){
    assert.deepEqual(sample.results.map(s=>s.background),["repeated","mixed"]);
    for(const group of sample.results){
      assert.deepEqual(group.results.map(r=>r.order),["cue-first","paraphrase-first"]);
      for(const r of group.results){
        assert(r.saved>0&&r.saved<24);
        for(const k of ["five","seven","confirmed","mistake","topConfirmed","topMistake"]){
          const v=r[k];
          assert.equal(v.asked,24);
          assert.equal(v.unsupported.asked,24);
          assert(v.maxOriginalReads<=7&&v.totalReads<=168);
          assert(v.clean<=v.complete&&v.fromDifferentStory<=v.opened);
          assert(v.gained<=v.complete&&v.additionalCompetitor<=v.competing);
          assert.match(v.digest,/^[a-f0-9]{64}$/);
          if(k!=="seven")assert.equal(v.complete,r.five.complete+v.gained);
        }
      }
    }
    const cue=sample.results[1].results[0];
    assert.equal(cue.seven.complete,9);assert.equal(cue.confirmed.complete,16);
    assert.equal(cue.confirmed.clean,9);
    assert.equal(cue.confirmed.fromDifferentStory,8);
    assert.equal(cue.mistake.additionalCompetitor,9);
  }
  assert.deepEqual(costs.timings.map(r=>r.messages),[5000,100000]);
  for(const result of costs.timings){
    assert(result.removedAcrossProducts&&result.originalsRetained);
    assert.equal(result.firstArchive,5000);
    assert.equal(result.returnOriginalReads,2);
    assert.equal(result.reopenBothAndDisplay.n,21);
    assert.equal(result.repeatDisplay.n,630);
  }
  assert.equal(costs.settings.length,5);
  for(const run of costs.settings){
    assert.deepEqual(run.rows.map(v=>v.pairs),[0,1,100,1000,5000]);
    assert(run.rows.at(-1).fileBytes>run.rows.at(-1).envelopes);
    assert.equal(run.fileBytesAfterPurge,run.rows[0].fileBytes);
  }
});
