// Generate the public, synthetic cross-product replay with real SDK reads.
// No encoder or model. Start with a pair already selected by the person.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {mkdtempSync,rmSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createAgentMemory} from "../../dist/agent.js";
import {openSQLiteStore} from "../../adapters/sqlite.mjs";
import {clock,names,person} from "../which-story/fixture.mjs";
import {openShelf} from "./shelf.mjs";
import {examples,ingest} from "./history.mjs";

const {x,positions}=examples();
const recorded=JSON.parse(readFileSync(new URL("../personal-search/observed.json",import.meta.url)));
const highlights=recorded.results.find(r=>r.name==="similar"&&r.background==="repeated").illustrations;
const [journal,companion,assistant]=names;
const dir=mkdtempSync(join(tmpdir(),"timeply-story-"));
const key=randomBytes(32),settingsKey=randomBytes(32);
const filename=join(dir,"messages.sqlite"),settings=join(dir,"settings.sqlite");
const trace={messages:x.length,stories:[]};

function login(product,initial=false){
  const store=openSQLiteStore({filename,key,layout:"compact"});
  const memory=createAgentMemory({store,clock});
  const shelf=openShelf({filename:settings,key:settingsKey});
  const apps=names.map(p=>memory.forProduct({...person,product:p}));
  if(initial){
    apps.forEach(app=>app.grant());
    ingest(apps,x);
  }
  const visit=shelf.forLogin({memory,owner:person,product,products:names,isActive:()=>true});
  return {visit,close(){visit.close();shelf.close();store.close()}};
}
function verify(view,rows,ok){
  assert.equal(view.reads,ok?2:0);
  assert.deepEqual(view.read(),ok?rows.map(({product,at,text})=>({product,at,text})):null);
  return view.reads;
}
try{
  login(journal,true).close();
  for(const sample of highlights){
    const ids=positions[sample.question>>1].slice(0,2);
    assert(ids.every(n=>sample.detail.positions.includes(n)));
    const rows=ids.map(n=>x[n]);
    const entry={question:sample.question,sources:ids,choices:[]};
    for(const audience of [[],[journal],[journal,assistant]]){
      const first=login(companion);
      try{
        const chosen=first.visit.inspect(rows);
        verify(chosen,rows,true);
        if(audience.length){
          const saved=await first.visit.keep(chosen,audience,(shown,allowed)=>{
            assert.deepEqual(shown.map(r=>r.text),rows.map(r=>r.text));
            assert.deepEqual(allowed,audience);
            return true; // Fixed demonstration choice
          });
          assert.equal(saved.state,"saved");
        }
      }finally{first.close()}
      // The first session and BOTH SQLite handles have been closed.
      const reads={};
      for(const product of names){
        const later=login(product);
        try{
          const view=later.visit.fromSource(rows[0]);
          reads[product]=verify(view,rows,audience.includes(product));
        }finally{later.close()}
      }
      const pending=login(assistant),owner=login(journal);
      try{
        const display=pending.visit.fromSource(rows[0]);
        verify(display,rows,audience.includes(assistant));
        if(audience.length){
          const view=owner.visit.fromSource(rows[1]);
          verify(view,rows,true);
          assert(await owner.visit.remove(view,()=>true));
        }
        assert.equal(display.read(),null);
        verify(owner.visit.inspect(rows),rows,true);
      }finally{pending.close();owner.close()}
      const after={};
      for(const product of names){
        const last=login(product);
        try{after[product]=verify(last.visit.fromSource(rows[1]),rows,false)}
        finally{last.close()}
      }
      entry.choices.push({audience,reads,after,originalsRetained:true});
    }
    trace.stories.push(entry);
  }
  console.log(JSON.stringify(trace,null,2));
}finally{
  key.fill(0);settingsKey.fill(0);rmSync(dir,{recursive:true,force:true});
}
