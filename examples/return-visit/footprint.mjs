// Measure the whole settings database, including its indexes and unused
// pages. Originals are held separately. Node 24, local synthetic data only.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {join} from "node:path";
import {mkdtempSync,rmSync,statSync} from "node:fs";
import {tmpdir} from "node:os";
import {createAgentMemory,createMemoryStore} from "../../dist/agent.js";
import {openShelf} from "./shelf.mjs";
import {names,person,clock} from "../which-story/fixture.mjs";

const dir=mkdtempSync(join(tmpdir(),"timeply-size-"));
const filename=join(dir,"links.sqlite"),key=randomBytes(32);
const memory=createAgentMemory({store:createMemoryStore(),clock});
const [a,b,c]=names;
const apps=names.map(product=>memory.forProduct({...person,product}));
for(const app of apps)app.grant();
const inputs=Array.from({length:5000},(_,n)=>[a,b].map((product,j)=>{
  const row={sessionId:"conversation-"+n,turnId:"message-"+j,at:Date.UTC(2025,1,1)+2*n+j,
    text:(j?"我在路上拍下了今天的第":"今天我打算去拍第")+(n+1)+"张照片。"};
  assert.equal(apps[j].remember(row),"ok");
  return {product,...row};
}));
const rows=[];
let shelf,visit,done=0,envelopes=0;
function open(){
  shelf=openShelf({filename,key});
  visit=shelf.forLogin({owner:person,product:c,products:names,memory,isActive:()=>true});
}
try{
  for(const n of [0,1,100,1000,5000]){
    open();
    for(;done<n;done++){
      const pick=visit.inspect(inputs[done]);
      const saved=await visit.keep(pick,[a,c],()=>true);
      assert.equal(saved.state,"saved");envelopes+=saved.recordBytes;
    }
    if(n)for(const i of [0,n>>1,n-1]){
      const view=visit.fromSource(inputs[i][1]);
      assert.deepEqual(view.read()?.map(r=>r.text),inputs[i].map(r=>r.text));
      assert.equal(view.reads,2);
    }
    visit.close();shelf.close();
    const fileBytes=statSync(filename).size;
    rows.push({pairs:n,envelopes,fileBytes,bytesPerPair:n?Number((fileBytes/n).toFixed(2)):null});
  }
  open();
  assert.equal(shelf.purge(person),5000);
  visit.close();shelf.close();
  open();
  assert.equal(visit.fromSource(inputs[0][0]).read(),null);
  visit.close();shelf.close();
  console.log(JSON.stringify({rows,fileBytesAfterPurge:statSync(filename).size},null,2));
}finally{
  visit?.close();shelf?.close();key.fill(0);rmSync(dir,{recursive:true,force:true});
}
