// Offline consumer check of an actual release, using no project source imports.
import assert from "node:assert/strict";
import {randomBytes,createHash} from "node:crypto";
import {readFileSync,writeFileSync,mkdtempSync,statSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {performance} from "node:perf_hooks";
import {EVIDENCE_MEMORY_VERSION as version} from "here-evidence-memory";
import {createAgentMemory} from "here-evidence-memory/agent";
import {openSQLiteStore} from "here-evidence-memory/sqlite";
import {stories,positions,names,ref,rows,numbers,person,clock,strata,unknown} from "./fixture.mjs";

assert.equal(version,"0.6.4");
const hash=path=>createHash("sha256").update(readFileSync(new URL(path,import.meta.url))).digest("hex");
for(const line of readFileSync(new URL("LOCK.sha256",import.meta.url),"utf8").trim().split(/\r?\n/)){
  const [digest,name]=line.split(/\s+/);
  assert.equal(hash(name),digest,"Fixture or package changed: "+name);
}
const src=e=>({product:e.product,at:e.at,text:e.text});
const expected=e=>{
  const i=numbers.get(ref(e));
  assert(Number.isInteger(i));
  for(const prop of ["product","sessionId","turnId","at","text","factKey"])
    assert.equal(e[prop],rows[i][prop],"Source mismatch: "+prop);
  return i;
};
const time=fn=>{
  const start=performance.now(),out=fn();
  return [out,Number((performance.now()-start).toFixed(3))];
};
const median=a=>{
  const b=a.slice().sort((x,y)=>x-y),i=b.length>>1;
  return b.length?Number(((b.length%2?b[i]:(b[i-1]+b[i])/2)).toFixed(3)):null;
};
const folder=mkdtempSync(join(tmpdir(),"meetanew-zh-check-"));
function run(n) {
  const filename=join(folder,"trial-"+n+".sqlite"),key=randomBytes(32);
  function open(){
    const store=openSQLiteStore({filename,key,layout:"compact"});
    const memory=createAgentMemory({store,clock});
    const handles=(identity=person)=>names.map(product=>memory.forProduct({...identity,product}));
    return {store,handles,apps:handles()};
  }
  const admission=open(),skipped=[];
  let indexed=0;
  try{
    for(const handle of admission.apps)handle.grant();
    for(const [i,{product,...turn}] of rows.slice(0,n).entries()){
      const writer=admission.apps[names.indexOf(product)];
      const result=writer.remember(turn);
      if(result==="skipped")skipped.push(i);
      else assert.equal(result,"ok");
    }
    for(const app of admission.apps) indexed+=app.indexHistory({endpoints:true});
    assert.equal(indexed,n-skipped.length);
  }finally{admission.store.close()}
  const databaseBytes=statSync(filename).size;
  const {store,apps,handles}=open();
  try{
    const lines=[],supplements=[],missing=[];
    for(const [i,item] of stories.entries()){
      const [early,later,other]=positions(i);
      const reader=apps[names.indexOf(rows[other].product)];
      const chat=reader.conversation(()=>true);
      // The search never receives an expected ID. The automatic counterfactual
      // always takes the first hit. The assisted arm simulates correct selection.
      const observe=(q,kind,search)=>{
        const [leads,elapsedMs]=time(search);
        const ok=leads.state==="ok"&&reader.isCurrent(leads);
        if(!ok)assert.equal(leads.evidence.length,0);
        const ids=leads.evidence.map(expected);
        const included=x=>x===early||x===later;
        const openSelected=(index)=>{
          if(index<0||!reader.isCurrent(leads))return {both:false,action:"absent"};
          const candidate=leads.evidence[index];
          if(!candidate?.factKey)return {both:false,action:"unlinked"};
          const [view,elapsed]=time(()=>chat.originals(candidate.factKey,{maxReads:8}));
          const evidence=view.read();
          const matches=!!evidence&&evidence.length===2&&
            evidence.every((v,j)=>["product","at","text"].every(k=>v[k]===rows[[early,later][j]][k]));
          return {both:matches,action:view.action,reads:view.readCount,openMs:elapsed};
        };
        const automatic=openSelected(0);
        const chosen=openSelected(ids.findIndex(included));
        const line={case:i+1,q,kind,state:leads.state,ids,elapsedMs,scanned:leads.scanned,reads:leads.readCount,
          relevantFirst:included(ids[0]),laterFirst:ids[0]===later,decoyFirst:ids[0]===other,
          earlyOnly:ids.includes(early)&&!ids.includes(later),
          laterIncluded:ids.includes(later),bothIncluded:ids.includes(early)&&ids.includes(later),
          anyIncluded:ids.some(included),automatic,chosen};
        lines.push(line);
      };
      for(const [j,q] of [item[3],item[5]].entries()){
        observe(q,strata[j],()=>reader.findSessions(q,{limit:5}));
      }
      observe(item[3],"literal",()=>reader.findQuotes(item[3],{containing:[item[4]],limit:5,maxReads:64}));
      const now=item[6];
      const automatic=chat.receive(now);
      const wasValid=automatic.isCurrent();
      const forced=chat.receive(now,{listenOnly:true});
      assert.equal(automatic.isCurrent(),false);
      assert.equal(forced.packet,undefined);
      assert(["listen","pause"].includes(forced.action));
      const local=chat.receive(now,{private:true});
      assert.equal(forced.isCurrent(),false);
      assert.equal(local.action,"pause");
      assert.equal(local.packet,undefined);
      supplements.push({case:i+1,now,action:automatic.action,withHistory:wasValid&&!!automatic.packet,
        explicit:forced.action,private:local.action,cancelled:!automatic.isCurrent()&&!forced.isCurrent()});
      chat.close();
      assert.equal(local.isCurrent(),false);
    }
    for(const [i,q] of unknown.entries()){
      const reader=apps[i%3];
      const receipt=reader.findSessions(q,{limit:5});
      assert(receipt.state!=="ok"||reader.isCurrent(receipt));
      missing.push({q,state:receipt.state,ids:receipt.evidence.map(expected)});
    }
    const boundaries=[];
    const [a,b,c]=positions(0).map(j=>names.indexOf(rows[j].product));
    const topic=rows[positions(0)[0]].factKey;
    // Never turn a failed control into a successful empty test.
    let loggedIn=true;
    const chat=apps[c].conversation(()=>loggedIn);
    const originals=()=>chat.originals(topic,{maxReads:8});
    const before=originals();
    assert.deepEqual(before.read(),positions(0).slice(0,2).map(k=>src(rows[k])));
    assert.equal(chat.receive("这次先听我说",{listenOnly:true}).packet,undefined);
    assert.equal(before.read(),null);
    boundaries.push("new-message");
    const interrupted=originals();
    assert.equal(interrupted.read()?.length,2);
    loggedIn=false;
    assert.equal(interrupted.read(),null);
    loggedIn=true;
    assert.equal(interrupted.read(),null);
    assert.equal(originals().read(),null);
    boundaries.push("logout");
    for(const [key,value] of [["userId","other"],["space","work"],["tenantId","other"]]){
      const otherApps=handles({...person,[key]:value});
      for(const app of otherApps)app.grant();
      assert.equal(otherApps[c].conversation(()=>true).originals(topic).read(),null);
      assert.equal(otherApps[c].findSessions(stories[0][3]).evidence.length,0);
      boundaries.push(key);
    }
    const reopen=apps[c].conversation(()=>true);
    const old=reopen.originals(topic,{maxReads:8});
    assert.equal(old.read()?.length,2);
    apps[b].revoke();
    assert.equal(old.read(),null);
    assert.deepEqual(reopen.originals(topic,{maxReads:8}).read(),[src(rows[positions(0)[0]])]);
    apps[b].grant();
    assert.equal(old.read(),null);
    apps[a].revoke();
    assert.equal(reopen.originals(topic,{maxReads:8}).read(),null);
    boundaries.push("revoke-and-regrant");
    reopen.close();
    const scores={};
    for(const kind of [...strata,"all","literal"]){
      const group=lines.filter(x=>kind==="all"?x.kind!=="literal":x.kind===kind);
      const count=accept=>group.filter(accept).length;
      const atFirst=group.filter(x=>x.chosen.both);
      scores[kind]={
        queries:group.length,relevantFirst:count(x=>x.relevantFirst),wrongFirst:count(x=>x.ids.length>0&&!x.relevantFirst),
        decoyFirst:count(x=>x.decoyFirst),laterFirst:count(x=>x.laterFirst),
        earlyOnly:count(x=>x.earlyOnly),laterInFive:count(x=>x.laterIncluded),
        bothInFive:count(x=>x.bothIncluded),anyInFive:count(x=>x.anyIncluded),
        bothAfterAutoFirst:count(x=>x.automatic.both),bothAfterCorrectChoice:count(x=>x.chosen.both),
        refine:count(x=>x.state==="refine"),noLeads:count(x=>!x.ids.length),
        medianMs:median(group.map(x=>x.elapsedMs)),medianScanned:median(group.map(x=>x.scanned)),
        medianSourceReads:median(group.map(x=>x.reads).filter(Number.isFinite)),
        medianOpenMsForHits:median(atFirst.map(x=>x.chosen.openMs)),maxExtraReadsForHits:atFirst.length?Math.max(...atFirst.map(x=>x.chosen.reads)):null
      };
    }
    return {n,indexed,skipped,databaseBytes,scores,unanswerableWithCandidates:missing.filter(x=>x.ids.length).length,
      supplementsWithHistory:supplements.filter(x=>x.withHistory).length,
      explicitListenOrPrivateWithHistory:0,cancelled:supplements.filter(x=>x.cancelled).length,
      boundaries,lines,supplements,missing};
  }finally{store.close()}
}
try{
  const trials=[];
  for(const n of [1000,5000]){
    console.log("Running",n);
    const result=run(n);
    trials.push(result);
    console.log(JSON.stringify({n,indexed:result.indexed,scores:result.scores,
      noAnswerWithLeads:result.unanswerableWithCandidates,updatesWithHistory:result.supplementsWithHistory}));
  }
  const report={version,node:process.version,platform:process.platform,architecture:process.arch,
    inputManifest:hash("LOCK.sha256"),runner:hash("run.mjs"),trials};
  if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,2)+"\n",{flag:"wx"});
}finally{rmSync(folder,{force:true,recursive:true})}
