// Publish only synthetic rankings as digests and public aggregate counts.
// All paths below must point to fresh runs on the pinned inputs.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {history,prompts} from "./fixture.mjs";
import {positions} from "../which-story/fixture.mjs";

const [directory,destination]=process.argv.slice(2);
if(!destination)throw Error("Expected input directory and new aggregate file");
const json=name=>JSON.parse(readFileSync(join(directory,name+".json")));
const sha=v=>createHash("sha256").update(v).digest("hex");
const file=name=>sha(readFileSync(new URL(name,import.meta.url)));
const summarize=values=>[Math.min(...values),Math.max(...values)];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function growth(files){
  const values=files.map(json);
  const {encoderId,node,bits}=values[0];
  const index=bits===2?512:384;
  assert(values.every(v=>v.encoderId===encoderId&&v.bits===bits&&v.node===node&&
    v.code===file("growth.mjs")&&v.runs.length===6));
  const results=[];
  for(const similarity of ["adaptive","streaming"]){
    for(const n of [1000,5000]){
      const rows=[];
      for(const incremental of [true,false]){
        const samples=values.map(v=>v.runs.find(r=>r.similarity===similarity&&
          r.incremental===incremental&&r.limit===(incremental?5000:n)));
        const checks=samples.map(v=>v.checks.find(t=>t.n===n));
        const {answers,hash,any,both,change,familyFirst,unansweredWithLeads}=checks[0];
        assert(checks.every(r=>r.hash===hash&&same(r.answers,answers)&&sha(JSON.stringify(r.answers))===hash));
        assert.equal(answers.length,60);
        const label=[0,0,0,0,0];
        answers.forEach((a,i)=>{
          assert(a.length<=5&&new Set(a).size===a.length&&a.every(k=>Number.isInteger(k)&&k>=0&&k<n));
          if(i>=48){label[4]+=Number(a.length>0);return;}
          const [p,c,f]=positions(Math.floor(i/2)),old=a.includes(p),updated=a.includes(c);
          label[0]+=Number(old||updated);label[1]+=Number(old&&updated);
          label[2]+=Number(updated);label[3]+=Number(a[0]===f);
        });
        assert.deepEqual(label,[any,both,change,familyFirst,unansweredWithLeads]);
        const stage=samples.map(v=>{
          assert.equal(v.reads,v.limit);assert.equal(v.encoded,v.limit);
          assert.equal(v.saves.length,incremental?22:1);
          const s=v.saves.find(t=>t.n===n);
          assert.equal(s.checkpointBytes,48+4*index+n*(16+bits*index/8));
          return s;
        });
        const stats={
          incremental,hash,any,both,change,familyFirst,unansweredWithLeads,
          checkpointBytes:stage[0].checkpointBytes,arrayBytes:stage[0].arrayBytes,
          diskBytes:summarize(stage.map(s=>s.disk)),
          saveMs:summarize(stage.map(s=>s.writeMs)),restoreMs:summarize(stage.map(s=>s.restoreMs)),
          warmP50Ms:summarize(checks.map(v=>v.milliseconds[0])),
          warmP95Ms:summarize(checks.map(v=>v.milliseconds[1])),
          warmMaxMs:summarize(checks.map(v=>v.milliseconds[2]))
        };
        if(n===5000){
          stats.buildSeconds=summarize(samples.map(r=>r.buildSeconds));
          stats.writeSeconds=summarize(samples.map(r=>r.writeSeconds));
          if(incremental)stats.appendP50Ms=summarize(samples.map(r=>r.appendMs[0]));
        }
        rows.push({answers,stats});
      }
      const matching=rows[0].answers.filter((a,i)=>same(a,rows[1].answers[i])).length;
      if(similarity==="streaming")assert.equal(matching,60);
      results.push({n,similarity,matching,incremental:rows[0].stats,all:rows[1].stats});
    }
  }
  return {node,encoderId,bits,batchSize:1,repeats:values.length,results};
}

function compare(name){
  const {data,fixture,program,node,encoderId,batchSize,together,separate}=json(name);
  assert.equal(data,file("vignettes.json"));assert.equal(fixture,file("fixture.mjs"));assert.equal(program,file("comparison.mjs"));
  const messages=[];
  function trial(arm,connected){
    const {positions,x}=history(connected);
    messages.push(x.map(v=>v.product+"/"+v.text).sort());
    assert(arm.build.readCount===5000&&arm.build.indexed===5000);
    const report={};
    for(const [method,t] of Object.entries(arm.systems)){
      assert.equal(t.results.length,prompts.length);
      const verified={both:0,change:0,clueAndChange:0,other:0,otherFirst:0,unknownWithLeads:0,
        reads:0,extraReads:0,maximum:0,refined:[]};
      const orders=[];
      t.results.forEach(({hits,following,reads},i)=>{
        const ids=hits.concat(following);
        assert(ids.length<=parseInt(method.match(/\d+/)[0]));
        if(!method.startsWith("text"))assert(reads<=parseInt(method.match(/\d+/)[0]));
        assert(new Set(ids).size===ids.length&&ids.every(k=>Number.isInteger(k)&&k>=0&&k<x.length));
        for(const item of following){
          const a=x[item-1],b=x[item];
          assert(hits.includes(item-1)&&a.sessionId===b.sessionId&&a.product===b.product&&a.at<b.at);
        }
        orders.push([hits,following]);
        verified.reads+=reads;verified.extraReads+=following.length;
        verified.maximum=Math.max(verified.maximum,reads);
        if(!reads)verified.refined.push(i);
        if(i%3===2){verified.unknownWithLeads+=Number(ids.length>0);return;}
        const [p,h,c,o]=positions[Math.floor(i/3)];
        verified.both+=Number(ids.includes(p)&&ids.includes(c));verified.change+=Number(ids.includes(c));
        verified.clueAndChange+=Number(ids.includes(h)&&ids.includes(c));
        verified.other+=Number(ids.includes(o));verified.otherFirst+=Number(ids[0]===o);
      });
      const {results,...recorded}=t;
      assert.deepEqual(verified,recorded);
      report[method]={...verified,orderHash:sha(JSON.stringify(orders))};
    }
    return report;
  }
  const result={node,encoderId,batchSize,together:trial(together,true),separate:trial(separate,false)};
  assert.deepEqual(messages[0],messages[1]);
  return result;
}

function replay(){
  const result={};
  for(const name of ["zh-2","zh-4","zh-e5","en-e5","life-2","life-4","other"]){
    const card=json("fit1/"+name),systems={};
    const n=card.eligible??card.supported??16;
    for(const [method,res] of Object.entries(card.systems)){
      if(name==="other"){
        const {prior,changed,other,unknown}=res;
        systems[method]={prior,changed,other,unknown};
      }else{
        const {all5,any5,turn5,noLeadsWhenUnsupported}=res;
        assert(0<=all5&&all5<=any5&&any5<=n);
        systems[method]={all5,any5,turn5,noLeadsWhenUnsupported};
      }
    }
    assert("streaming" in systems);
    result[name]={eligible:n,unsupported:card.unsupported,turnLabels:card.turnLabels,systems};
  }
  return result;
}
const value={
  version:"0.7.0-rc.3",format:1,
  methods:"https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/codex/initial-release/docs/growth.md",
  inputs:Object.fromEntries(["vignettes.json","fixture.mjs","comparison.mjs","growth.mjs","../which-story/fixture.mjs","../which-story/cases.json"].map(k=>[k,file(k)])),
  scope:"Synthetic owner messages. Simulated login. Warm local search times on Apple M2. No response generation or phone testing. Public replays previously inspected.",
  growth:{questions:48,unknown:12,limit:5,reads:12,closes:22,bge:growth(["grow-b","grow-c","grow-d"]),e5:growth(["grow-e5"])},
  neighbor:{questions:48,unknown:24,history:5000,sessions:500,products:3,passageBatch1:compare("solo"),passageBatch32:compare("group")},
  inspected:replay()
};
writeFileSync(destination,JSON.stringify(value,null,2)+"\n",{flag:"wx"});
