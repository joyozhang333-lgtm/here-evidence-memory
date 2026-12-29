// Run with Node 20+ after npm run build. All identities, grants and text are fictional.
import {strict as assert} from "node:assert";
import {createAgentMemory} from "here-evidence-memory/agent";

const now=Date.UTC(2026,10,19);
const memory=createAgentMemory({clock:()=>now});
const as=product=>memory.forProduct({tenantId:"studio",userId:"member",space:"personal",product});
const notes=as("journal"),assistant=as("planner");
notes.grant();assistant.grant();
const save=(id,day,text)=>notes.remember({sessionId:"autumn",turnId:id,text,
  factKey:"workshop",at:now-day*86400000});
save("a",10,"周六的木工课，我已经报名了。");
save("b",1,"我想周六去上木工课。可是今天收到通知，课取消了。");
const question="周六的木工课有什么消息？";

// A search can return two turns from the same session, under the global limit.
const search=assistant.findSessions(question,{turnsPerSession:2,limit:5});
assert.equal(search.evidence.length,2);

// The host confirmed that the event is the same. Read that topic's revisions,
// even if the user used different words to describe the later change.
const trace=assistant.trace(question,{topic:"workshop"});
const review=await assistant.review(trace,({candidates})=>{
  // A simulated human checks the entire message, including its second sentence.
  assert(candidates[1].text.includes("课取消了"));
  return [0,1];
});
const packet=assistant.packet(review,{maxQuotes:1,language:"zh",format:"history",requireFirst:true});
if(!packet.text||!assistant.isCurrent(packet))throw Error("Insufficient or stale sources");
assert.equal(packet.evidence[0].turnId,"b");
console.log(packet.text);

// In a real service, verify the active user and chat before and after a model
// call, pass only packet.text as untrusted data and request structured refs.
// The client never supplies the packet, account or original source text.
const simulated={refs:[1]};
const citations=assistant.cite(packet,simulated.refs);
if(citations.reason!=="resolved"||!assistant.isCurrent(citations))throw Error("Withhold reply");
const source=citations.evidence[0];
assert.equal(source.text,"我想周六去上木工课。可是今天收到通知，课取消了。");
assert.equal(assistant.cite(packet,[9]).reason,"invalid");
console.log("The host can display the full quote for [1]. A nonexistent [9] was rejected.");

// A stale answer must be discarded. A citation is not a permission grant.
notes.revoke();
assert(!assistant.isCurrent(citations));
assert.equal(assistant.cite(packet,simulated.refs).reason,"stale");
console.log("Consent withdrawn. The old references no longer resolve.");

// Another question has a clue in one turn and an object in the next.
// This new example uses an isolated account, without a confirmed topic key.
const second=createAgentMemory({clock:()=>now});
const open=product=>second.forProduct({tenantId:"sample",userId:"fictional",product});
const journal=open("journal"),helper=open("helper");
journal.grant();helper.grant();
const first="我想给姐姐买一件生日礼物。",following="挑好了，是一把红伞。";
for(const [i,text] of [first,following].entries()){
  journal.remember({sessionId:"gifts",turnId:String(i),text,at:now-60000+i*10000});
}
const hits=helper.findSessions("给姐姐买了什么生日礼物？",{turnsPerSession:2,maxReads:64});
assert.deepEqual(hits.evidence.map(row=>row.text),[first]);

// A trusted reviewer sees the pair. The fixture below only confirms that
// the person picked a gift. In production, use a real reviewer or return [].
const pair=await helper.reviewNext(hits,0,({candidates})=>
  candidates[0].text===first&&candidates[1].text===following?[0,1]:[],{maxReads:2});
const evidence=helper.packet(pair,{language:"zh",format:"history"});
assert(helper.isCurrent(evidence));
assert.equal(helper.cite(evidence,[2]).reason,"incomplete");
assert.equal(helper.cite(evidence,[1,2]).reason,"resolved");
assert.equal(helper.packet(pair,{maxQuotes:1}).text,"");
console.log(evidence.text);
console.log("The person chose an umbrella. We cannot tell whether they bought it.");
