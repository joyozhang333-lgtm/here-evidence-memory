// The only inputs are the fictional messages on the Timeply home page.
// Run on Node.js 24. No remote calls, model, service credentials or npm install.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {mkdtempSync,rmSync,statSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createAgentMemory} from "../../dist/agent.js";
import {openSQLiteStore} from "../../adapters/sqlite.mjs";
import {day,memories,story,storyRows} from "../../site/workbench.js";

const lang=process.argv.includes("--en")?"en":"zh";
const t=(zh,en)=>lang==="zh"?zh:en;
const sample=story[lang];
// Only this bounded request supplies the display. The test-only checks
// below must never be used as a fallback for a real user's question.
const maxReads=process.argv.includes("--one-read")?1:128;
const compare=process.argv.includes("--compare-budgets");
const trials=process.argv.includes("--repeat-100")?100:1;
if(trials>1&&!compare)throw Error("Use --repeat-100 only with --compare-budgets");

// Fixed test identities simulate decisions made by the sign-in service.
// Never use a user ID, product, tenant or sharing grant supplied by a model.
const logins=new Map([
  ["j7",{product:"journal",userId:"person-1"}],
  ["c2",{product:"companion",userId:"person-1"}],
  ["l4",{product:"listener",userId:"person-1"}],
  ["l9",{product:"listener",userId:"person-2"}]
]);

function run(count){
  let now=day,store,memory;
  const key=randomBytes(32);
  const root=mkdtempSync(join(tmpdir(),"timeply-"));
  const filename=join(root,"demo.db");
  function open(){
    store=openSQLiteStore({filename,key,layout:"compact"});
    memory=createAgentMemory({store,clock:()=>now});
  }
  function login(id,space="personal"){
    const identity=logins.get(id);
    assert(identity,"No verified login");
    return memory.forProduct({tenantId:"example",...identity,space});
  }
  function optIn(app){
    // A separate explicit approval for each application, simulated here.
    const seen=app.status();
    assert(!seen.enabled);
    app.grant(seen.revision);
  }
  // Validate the known fixture separately, even when the timed request
  // refuses to return a lead. At most two passes plus the additional key.
  const fixtureLimit=2*(count+1);
  function check(reader,which,reason,receipt=reader.trail(sample.user,{maxReads:fixtureLimit})){
    assert.equal(receipt.state,"ok");
    assert(reader.isCurrent(receipt));
    assert.equal(receipt.reason,reason);
    assert(receipt.readCount<=fixtureLimit);
    const rows=receipt.evidence.slice().sort((a,b)=>a.at-b.at);
    assert.deepEqual(rows.map(r=>[r.product,r.sessionId,r.turnId,r.at,r.text]),which.map(i=>{
      const m=memories[i];
      return [m.product,m.sessionId,m.turnId,Date.parse(m.at),m[lang]];
    }));
    return receipt;
  }
  try {
    open();
    const rows=storyRows(lang,count);
    let imported=0;
    for(const [id,product] of [["j7","journal"],["c2","companion"]]){
      const app=login(id);
      optIn(app);
      const history=rows.filter(r=>r.product===product);
      // The fictional owner chose all the user messages in these two sources.
      const preview=app.previewImport(history);
      const result=app.commitImport(preview);
      assert.equal(result.state,"ok");
      assert.equal(result.inserted,history.length);
      imported+=result.inserted;
      const replay=app.commitImport(app.previewImport(history));
      assert.equal(replay.state,"ok");
      assert.equal(replay.inserted,0);
      assert.equal(app.indexHistory({maxBytes:2*1024*1024}),history.length);
    }
    assert.equal(imported,count);
    store.close();
    store=undefined;
    const bytes=statSync(filename).size;

    // Sign into the third app only after closing and reopening the store.
    open();
    const reader=login("l4");
    assert.equal(reader.trail(sample.user,{maxReads}).state,"disabled");
    optIn(reader);
    // Independent measurements, only on a fictional archive. This switch
    // exits before the timed path and never uses one result to retry another.
    if(compare){
      const budgets={};
      for(const limit of [4,8,16,32,64,128,256,512,1024,2*count]){
        const test=reader.trail(sample.user,{maxReads:limit});
        assert(test.readCount<=limit);
        if(test.state==="ok")check(reader,[0,1,2],"related",test);
        else {assert.equal(test.state,"refine");assert.equal(test.evidence.length,0);}
        budgets[limit]=[test.state==="ok",test.readCount];
      }
      return {count,out:budgets,bytes};
    }
    const start=performance.now();
    const receipt=reader.trail(sample.user,{maxReads});
    const lookupMs=Number((performance.now()-start).toFixed(2));
    assert(receipt.readCount<=maxReads);
    if(receipt.state==="refine"){
      assert.equal(receipt.evidence.length,0);
    }else{
      check(reader,[0,1,2],"related",receipt);
      assert(sample.phrases.every(p=>receipt.links.some(l=>l.phrase===p)));
    }
    if(maxReads===1)assert.equal(receipt.state,"refine");
    const evidence=receipt.evidence.slice().sort((a,b)=>a.at-b.at)
      .map(r=>({date:new Date(r.at).toISOString().slice(0,10),product:r.product,text:r.text}));

    // Separate regression assertions start here. Never display these results.
    const before=check(reader,[0,1,2],"related");
    for(const stranger of [login("l9"),login("l4","work")]){
      optIn(stranger);
      check(stranger,[],"missing");
    }

    // A second key makes the initial clue ambiguous. Invalidate the old result.
    const companion=login("c2");
    const extra={sessionId:"another",turnId:"one",at:++now,text:sample.collision};
    assert.equal(companion.remember(extra),"ok");
    assert(!reader.isCurrent(before));
    if(receipt.state==="ok")assert(!reader.isCurrent(receipt));
    const unclear=check(reader,[],"ask-which");
    companion.forget(extra.sessionId,extra.turnId);
    assert(!reader.isCurrent(unclear));
    assert(companion.indexHistory({maxBytes:2*1024*1024})>0);
    const restored=check(reader,[0,1,2],"related");

    // Retract the outcome. June still records a plan, never proof it happened.
    const journal=login("j7");
    journal.forget(memories[2].sessionId,memories[2].turnId);
    assert(!reader.isCurrent(restored));
    assert(journal.indexHistory({maxBytes:2*1024*1024})>0);
    const limited=check(reader,[0,1],"related");
    journal.revoke(journal.status().revision);
    assert(!reader.isCurrent(limited));
    check(reader,[1],"single");

    // Verify the revocation again in a newly opened database.
    store.close();
    store=undefined;
    open();
    assert.equal(login("j7").status().enabled,false);
    check(login("l4"),[1],"single");
    return {count,bytes,lookupMs,maxReads,reserved:receipt.readCount,state:receipt.state,evidence};
  } finally {
    try {store?.close()}
    finally {key.fill(0);rmSync(root,{recursive:true,force:true})}
  }
}

// To time a single size with a fresh JS runtime, start another node process.
const sizes=process.argv.includes("--5000")?[5000]:process.argv.includes("--1000")?[1000]:[1000,5000];
if(compare){
  for(let i=0;i<trials;i++)for(const size of sizes)console.log(JSON.stringify(run(size)));
}else{
  report(sizes.map(run));
}

function report(results){
  if(process.argv.includes("--json")){
    console.log(JSON.stringify(results));
  }else{
    console.log(t("忆序 Timeply　·　修表铺的钥匙","Timeply  ·  The keys to the repair shop"));
    console.log(sample.user);
    for(const r of results){
      console.log("\n"+r.count.toLocaleString("en-US")+t(" 条模拟发言"," fictional messages"));
      console.log(r.state==="ok"?t("查到 3 句。","3 leads."):t("预算不足，未返回原话。需要更明确的线索。","Budget reached. No quotes returned. Ask for a more specific clue."));
      console.log(t("原文读取计数 ","Source reads ")+r.reserved+" / "+r.maxReads);
      console.log(t("本次查询 ","Lookup ")+r.lookupMs+" ms   ·   SQLite "+r.bytes.toLocaleString("en-US")+t(" 字节"," bytes"));
    }
    console.log("");
    for(const r of results.at(-1).evidence)console.log(r.date+"  "+sample.names[r.product]+"  "+r.text);
    console.log("\n"+t("另行验证 · 固定样本","Separate fixture checks"));
    console.log(t("✓ 再导入，重复新增 0 条。未授权、其他账号和工作空间读不到。","✓ No duplicates. No access before opt-in, from another account or from work."));
    console.log(t("✓ 两把钥匙，先问哪一把。撤回十月原话，只剩二月和六月。","✓ Two keys need clarification. Removing October leaves February and June."));
    console.log(t("✓ 日记退出共享，重新登录后只剩六月的打算。改动后的旧查询已失效。","✓ With the journal revoked, only the June plan survives reopening. Earlier receipts expire on changes."));
    console.log("\n"+t("合成数据，模拟登录。耗时只计数据库重开后的第一次查找，不含建索引。临时数据库已清理。","Fictional logins. Timings cover the first lookup after reopening an indexed store. Temporary files removed."));
  }
}
