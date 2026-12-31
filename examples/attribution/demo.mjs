// Run on Node 24. The caller is the narrator, reviewing their own journal.
// Test inputs describe one alternate storyline. They are not real conversations.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";
import {checkStatement} from "./statement.mjs";

const [story]=JSON.parse(readFileSync(new URL("cases.json",import.meta.url),"utf8"));
const owner={tenantId:"lab",space:"family",userId:"parent"};
const store=createMemoryStore({topicIndex:true,endpointIndex:true});
const memory=createAgentMemory({store,clock:()=>Date.UTC(2025,9,1)});
const journal=memory.forProduct({...owner,product:"journal"});
const review=memory.forProduct({...owner,product:"review"});
journal.grant();review.grant();
const conversation=review.conversation(()=>true);
const topic="seating-arrangement";
const question=story[0];
const days=[];
let previous;
for(const [day,index,markedByOwner] of [[19,4,"guess"],[20,5,"other"],[26,2,"reported"]]){
  const at=Date.UTC(2025,8,day);
  const change=journal.remember({sessionId:"sept",turnId:"entry-"+day,at,
    factKey:topic,text:story[index]});
  assert.equal(change,"ok");
  if(previous)assert.equal(previous.read(),null);
  const view=checkStatement({conversation,topic,question});
  const original=view.inspect();
  assert.equal(original.source.text,story[index]);
  // In a product the account holder reads the source and chooses a role.
  // The labels here were supplied by the author. No automatic classifier.
  const checked=await view.classify(({choices})=>choices[markedByOwner]);
  const result=checked.read();
  assert.equal(result.basis,markedByOwner);
  assert.equal(!!result.report,day===26);
  days.push({day,ownerChoice:markedByOwner,completeReport:result.report?.text??null});
  previous=checked;
}

// Day four is current private input. It stops a pending reply even when
// the follow-up cannot be stored. Do not log or retry the private message.
const before=journal.status();
assert(previous.read()?.report);
const paused=conversation.receive(story[8],{private:true});
assert.equal(paused.action,"pause");
assert.equal(paused.packet,undefined);
assert.equal(previous.read(),null);
assert.deepEqual(journal.status(),before);
days.push({day:27,privateInput:true,previousViewUsable:false,storedFollowUp:false});
conversation.close();

// An earlier source still exists. A new private review needs a fresh choice.
// Stopping the draft did not erase a source or confer any new authorization.
const reopened=review.conversation(()=>true);
const fresh=checkStatement({conversation:reopened,topic,question});
assert.equal(fresh.inspect()?.source.text,story[2]);
const declined=await fresh.classify(()=>null);
assert.equal(declined.read(),null);
reopened.close();
console.log(JSON.stringify({days,originalRetained:true,approvalReused:false},null,2));
