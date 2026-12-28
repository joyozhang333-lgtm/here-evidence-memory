// Independent native Chinese diagnostic. No answer or evaluation labels enter the SDK.
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createAgentMemory} from "../../dist/agent.js";
const bytes=readFileSync(process.argv[2]);
assert.equal(createHash("sha256").update(bytes).digest("hex"),"67eb8678fe36953de18c0aa97908259599023827de543c17a4b20c42b08ca4ee");
const people=JSON.parse(bytes);
const scores=process.argv[3]?JSON.parse(readFileSync(process.argv[3])):undefined;
const weights=JSON.parse(readFileSync(new URL("../../examples/local-search/weights.json",import.meta.url)));
const results={people:people.length,questions:0,eligible:0,chatSources:0,userTurns:0,stored:0,
  unavailable:0,systems:{},pairedAll5:{gain:0,loss:0,bothHit:0,bothMiss:0}};
const io=createAgentMemory({clock:()=>Date.parse("2026-12-01")});
for(const [person,{conversation:c,qa}] of people.entries()){
  results.questions+=qa.length;
  const userId="person-"+person;
  const handle=product=>io.forProduct({tenantId:"public-benchmark",userId,product});
  const reader=handle("reader"),writer=handle("source");
  reader.grant();writer.grant();
  const ids=new Map(),stored=new Set();
  let index=0;
  for(const [key,session] of Object.entries(c)){
    if(!/^session_\d+$/.test(key))continue;
    for(const turn of session){
      const match=/^(\d{4}-\d{2}-\d{2})_(agent_chat\d+)$/.exec(turn.dia_id);
      if(!match||turn.speaker!==c.speaker_a)continue;
      const [_,day,name]=match;
      if(!ids.has(name))ids.set(name,{id:`visit-${ids.size}`,day});
      const ref=ids.get(name);
      assert.equal(ref.day,day);
      const row={sessionId:ref.id,turnId:String(index++),at:Date.parse(day),text:turn.text};
      results.userTurns++;
      if(writer.remember(row)==="ok"){
        results.stored++;
        stored.add(ref.id);
      }
    }
  }
  results.chatSources+=ids.size;
  for(const [i,q] of qa.entries()){
    if(!q.evidence?.length||!q.evidence.every(k=>/^agent_chat\d+$/.test(k)))continue;
    results.eligible++;
    const gold=new Set(q.evidence.map(k=>{
      const value=ids.get(k);
      assert(value&&value.day<q.ask_time);
      return value.id;
    }));
    if([...gold].some(id=>!stored.has(id)))results.unavailable++;
    const text=q.question.replace(/^（提问时间：\d{4}-\d{2}-\d{2}）\s*/u,"");
    const opts={asOf:Date.parse(q.ask_time)-1,limit:5,maxChars:1000000};
    const historic=reader.recall(text,{...opts,history:true,limit:index});
    const used=new Set();
    const earlier=historic.evidence.filter(r=>{
      if(used.has(r.sessionId))return false;
      used.add(r.sessionId);
      return true;
    }).slice(0,5);
    const current=reader.findSessions(text,opts).evidence;
    function test(name,rows){
      const metrics=results.systems[name]??={top1:0,any5:0,all5:0,noSource:0};
      assert(rows.every(r=>r.at<=opts.asOf));
      const seen=rows.map(r=>r.sessionId);
      if(!seen.length)metrics.noSource++;
      if(gold.has(seen[0]))metrics.top1++;
      if(seen.some(id=>gold.has(id)))metrics.any5++;
      const all=[...gold].every(id=>seen.includes(id));
      if(all)metrics.all5++;
      return all;
    }
    if(scores){
      const perQuery=scores[person+":"+i];
      assert.equal(perQuery.length,index);
      const semanticScore=row=>{
        const s=perQuery[row.turnId];
        assert(Number.isFinite(s));
        return s;
      };
      const hybrid={...opts,semanticThreshold:0.82,semanticScore};
      test("hybrid",reader.findSessions(text,hybrid).evidence);
      test("fitted",reader.findSessions(text,{...hybrid,weights}).evidence);
    }
    const old=test("previous",earlier);
    const now=test("local",current);
    results.pairedAll5[now?(old?"bothHit":"gain"):(old?"loss":"bothMiss")]++;
  }
}
assert.equal(results.people,10);
assert.equal(results.questions,3380);
assert.equal(results.eligible,67);
console.log(JSON.stringify(results,null,2));
