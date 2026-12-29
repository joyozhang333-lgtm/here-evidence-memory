// Stress only. A constructed mix of unrelated benchmark turns is never a portrait
// of one real person. Do not report this as a LongMemEval QA score.
import {createAgentMemory} from "../../dist/agent.js";
import {openSQLiteStore} from "../../adapters/sqlite.mjs";
import {memories,story,storyRows,day} from "../../site/workbench.js";
import {identify,dev,questions} from "./corpus.mjs";
import {randomBytes} from "node:crypto";
import {mkdtempSync,statSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import assert from "node:assert/strict";

const file=process.argv[2];
const lang=file?await identify(file):"zh";
const total=5000;
const slots=storyRows(lang,total);
const root=mkdtempSync(join(tmpdir(),"mixed-"));
const authorize=(store)=>{
  const memory=createAgentMemory({store,clock:()=>day});
  const app=product=>memory.forProduct({tenantId:"benchmark",userId:"constructed",product});
  return {journal:app("journal"),companion:app("companion"),reader:app("listener")};
};
async function diversify(){
  const sample=authorize().journal;
  sample.grant();
  const seen=new Set();
  let i=0;
  for await(const entry of questions(file,lang)){
    if(!dev(entry.question_id))continue;
    for(const segment of entry.haystack_sessions)for(const t of segment) {
      if(t.role!=="user"||typeof t.content!=="string"||seen.has(t.content))continue;
      seen.add(t.content);
      while(!slots[i]?.sessionId.startsWith("session-")){
        if(i>=total)return;
        i++;
      }
      const test=sample.previewImport([{...slots[i],product:"journal",text:t.content}]);
      if(test.eligible===1)slots[i++].text=t.content;
    }
  }
  if(i<total-1)throw Error("Too few admissible, distinct benchmark turns: "+i);
}
const key=randomBytes(32);
const login=layout=>{
  const filename=join(root,layout+".sqlite");
  const store=openSQLiteStore({filename,key,layout});
  return {...authorize(store),store,filename};
};
const timed=(fn)=>{const start=performance.now();const result=fn();return [result,+(performance.now()-start).toFixed(3)]};
const copy=story[lang];
const query=copy.user;
const source=v=>memories.some(m=>v.turnId===m.turnId&&v.sessionId===m.sessionId&&v.text===m[lang]);
const out={language:lang,kind:file?"mixed-dev":"synthetic",total,layout:{}};
try {
  if(file)await diversify();
  out.sourceBytes=slots.reduce((n,v)=>n+Buffer.byteLength(v.text),0);
  const signature=x=>[x.reason,x.evidence.map(v=>[v.product,v.sessionId,v.turnId]),x.links.map(v=>[v.from,v.to,v.phrase])];
  let expected;
  for(const layout of ["classic","compact"]){
    const db=login(layout);
    db.reader.grant();
    const [,importMs]=timed(()=>{
      for(const product of ["journal","companion"]){
        const app=db[product];
        app.grant();
        const filter=slots.filter(r=>r.product===product);
        const preview=app.previewImport(filter);
        assert.equal(preview.eligible,filter.length);
        assert.equal(app.commitImport(preview).inserted,filter.length);
      }
    });
    db.store.close();
    const clean=login(layout);
    const [scan,ms]=timed(()=>clean.reader.trail(query));
    const got=signature(scan);
    if(expected)assert.deepEqual(got,expected);
    expected=got;
    clean.store.close();
    out.layout[layout]={bytes:statSync(db.filename).size,importMs,scanMs:ms};
    if(layout==="compact"){
      const {reason,evidence,links}=scan;
      out.first={reason,matched:evidence.filter(source).length,extra:evidence.filter(v=>!source(v)).length,links:links.length};
      if(!file)assert.equal(out.first.matched,3);
    }
  }
  for(const [mode,options] of [["auto",{}],["roomy",{maxBytes:total*480}]]){
    const state=login("compact");
    const [indexedRows,buildMs]=timed(()=>state.journal.indexHistory(options)+state.companion.indexHistory(options));
    state.store.close();
    const db=login("compact");
    const [r,firstMs]=timed(()=>db.reader.trail(query));
    assert.deepEqual(signature(r),expected);
    const reads=Array.from({length:21},()=>timed(()=>db.reader.trail(query))[1]).sort((a,b)=>a-b);
    if(mode==="auto"){
      const clarified=db.reader.trail(lang==="zh"?"我交了修表铺的钥匙。":"I handed back the keys to the repair shop.");
      out.seedOccurrences=slots.filter(row=>lang==="zh"?row.text.includes("钥匙"):/\bkeys\b/iu.test(row.text)).length;
      out.clarified={reason:clarified.reason,matched:clarified.evidence.filter(source).length,
        extra:clarified.evidence.filter(v=>!source(v)).length,links:clarified.links.length};
    }
    const results=[];
    for(const q of lang==="zh"?["钥匙","工作台","修表铺","周六","项目","我的计划","上次的活动","我准备做什么","新朋友","我想了解今天的天气"]:
      ["keys","workbench","repair shop","Saturday","project","my plans","our last activity","What am I preparing for?","new friends","Tell me about the weather"]){
      const [r,ms]=timed(()=>db.reader.findSessions(q));
      results.push({ms,scanned:r.scanned});
    }
    out.layout[mode]={bytes:statSync(db.filename).size,indexedRows,buildMs,firstMs,
      p50:reads[10],p95:reads[19],visits:r.scanned,queries:results};
    if(mode==="roomy"){
      // Withdraw the original diary. No result may retain its former sources.
      db.journal.revoke();
      assert(!db.reader.isCurrent(r));
      const after=db.reader.trail(query);
      assert(!after.evidence.some(v=>v.product==="journal"));
      out.revokedSources=after.evidence.filter(v=>v.product==="journal").length;
      if(!file){
        // The second set of keys is mentioned *after* the grant change.
        assert.equal(db.companion.beginTurn().commit({text:copy.collision,sessionId:"second",turnId:"more"}),"ok");
        out.ambiguous=db.reader.trail(query).reason;
        assert.equal(out.ambiguous,"ask-which");
      }
    }
    db.store.close();
  }
  console.log(JSON.stringify(out,null,2));
}finally{rmSync(root,{recursive:true,force:true});}
