// Run with Node 24. Only aggregate results for the invented 5,000 messages.
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,statSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {randomBytes} from "node:crypto";
import {createAgentMemory} from "here-evidence-memory/agent";
import {openSQLiteStore} from "here-evidence-memory/sqlite";
import {fixture,simulatedSource} from "./fixture.mjs";
import {names,person,clock} from "../which-story/fixture.mjs";
import {replyReader,address} from "./reader.mjs";

const out=process.argv[2];
if(!out)throw Error("Expected a NEW output file");
const tmp=mkdtempSync(join(tmpdir(),"meetanew-replies-")),filename=join(tmp,"fixture.db"),key=randomBytes(32);
const open=()=>openSQLiteStore({filename,key,layout:"compact"});
const host=store=>createAgentMemory({store,clock});
const history=fixture(),{x,positions}=history;
const admitted=new Set();
const selection=n=>({...person,...address(x[n])});
const times=[],cold=[],reps=12;
function profile(list){
  const sorted=list.slice().sort((a,b)=>a-b);
  const p=q=>Number(sorted[Math.ceil(list.length*q)-1].toFixed(4));
  return {median:p(.5),p95:p(.95),n:sorted.length};
}
let store,epoch=0;
try{
  store=open();
  const initial=host(store);
  const handles=names.map(product=>initial.forProduct({...person,product}));
  for(const h of handles)h.grant();
  for(const [i,{product,...turn}] of x.entries()){
    const status=handles[names.indexOf(product)].remember(turn);
    if(status==="ok")admitted.add(i);else assert.equal(status,"skipped");
  }
  store.close();store=null;
  const bytes=statSync(filename).size;
  const {resolve,pairs}=simulatedSource(history,admitted,"all");
  let trials=0,success=0,noReply=0,reads=0;
  function display(memory,j,timed){
    const [p,c]=positions[j],id=++epoch;
    const product=names.find(name=>name!==x[p].product&&name!==x[c].product);
    const browser=replyReader({memory,identity:{...person,product},products:names,clock,
      signedIn:()=>id===epoch,version:()=>1,resolve});
    try{
      const view=browser.inspect(selection(p));
      const ok=view.open(0);
      const [item]=view.read();
      assert.equal(item.original.text,x[p].text);
      assert.equal(ok,admitted.has(c));
      if(ok){
        assert.equal(item.relation,"response");
        assert.equal(item.other.text,x[c].text);
      }else assert.equal(item.other,undefined);
      assert.equal(view.reads(),ok?2:1);
      if(timed){
        trials++;reads+=view.reads();
        if(ok)success++;else noReply++;
      }
      epoch++;
      assert.equal(view.read(),null);
    }finally{browser.close();}
  }
  for(let round=0;round<reps;round++){
    const t=performance.now();
    store=open();
    const memory=host(store);
    display(memory,round,false);
    cold.push(performance.now()-t);
    for(let n=0;n<positions.length;n++){
      const start=performance.now();
      display(memory,(n+round*7)%positions.length,true);
      times.push(performance.now()-start);
    }
    store.close();store=null;
  }
  assert.equal(success,22*reps);assert.equal(noReply,2*reps);
  const result={runtime:process.version,fixture:x.length,admitted:admitted.size,bytes,
    externalInMemoryReplyPairs:pairs,reps,trials,success,noReply,reads,
    reopenFirstWithLoginCheckMs:profile(cold),warmWithLoginCheckMs:profile(times)};
  writeFileSync(out,JSON.stringify(result,null,2)+"\n",{flag:"wx"});
  console.log(JSON.stringify(result));
}finally{
  store?.close();key.fill(0);rmSync(tmp,{recursive:true,force:true});
}
