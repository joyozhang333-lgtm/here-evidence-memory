// This demo has its own trusted, complete application transcript. A chat
// export with missing turns cannot make the same assertion about adjacency.
import assert from "node:assert/strict";
import {createAgentMemory,createMemoryStore} from "here-evidence-memory/agent";

const owner={tenantId:"example",userId:"member",space:"personal"};
const source="studio",sourceApp={...owner,product:source};
const original=[
  ["oct","1",1,"我答应帮工作室主持今年的年会。"],
  ["dec","1",70,"工作室的年会昨天开完了。"],
  ["dec","2",70.001,"临时停电，我拿着手电在门口领人进场，整晚没上台。"],
  ["other","1",71,"小杜后来上台主持了工作室的年会。"]
].map(([sessionId,turnId,day,text])=>Object.freeze({
  sessionId,turnId,text,at:Date.UTC(2026,9,1)+Math.round(day*86400000)
}));
// With a topic index, reopening the three approved originals costs only three reads.
const memory=createAgentMemory({store:createMemoryStore({topicIndex:true}),clock:()=>Date.UTC(2027,0,1)});
const studio=memory.forProduct(sourceApp);
const assistant=memory.forProduct({...owner,product:"assistant"});
studio.grant();assistant.grant();
for(const row of original)assert.equal(studio.remember(row),"ok");

let open=true,uncut=true;
const signedIn=()=>open;
function nextUserTurn({product,sessionId,turnId,at}){
  // In production, bind this lookup to the same authenticated user, scope
  // and source revision. Say nothing if an intervening message is hidden,
  // edited, withdrawn, missing, or if the original order is not certain.
  if(!signedIn()||!uncut||product!==source)return null;
  const i=original.findIndex(r=>r.sessionId===sessionId&&r.turnId===turnId&&r.at===at);
  if(i<0||original[i+1]?.sessionId!==sessionId)return null;
  const r=original[i+1];
  return {product,sessionId,turnId:r.turnId,at:r.at};
}
const options={nextUserTurn,signedIn};
const leads=assistant.findQuotes("我上台了吗？",{products:[source],containing:["工作室","年会"],limit:4});
assert(assistant.isCurrent(leads));
const pick=id=>leads.evidence.findIndex(row=>row.sessionId===id);
assert.equal(leads.evidence.length,3);
assert.equal(assistant.nextOriginal(leads,pick("oct"),options).state,"refine");
uncut=false;
assert.equal(assistant.nextOriginal(leads,pick("dec"),options).readCount,0);
uncut=true;
const later=assistant.nextOriginal(leads,pick("dec"),options);
assert.equal(later.readCount,1);
assert(assistant.isCurrent(later));
assert.equal(later.evidence[0].text,original[2].text);
assert.equal(assistant.packet(later).reason,"insufficient");
assert.equal(assistant.nextOriginal(later,0,options).state,"stale");
// Owner checks the three originals on screen and explicitly asks to save
// them together. A search hit on the same word cannot authorize this.
const topic="studio-party";
const picks=[{receipt:leads,index:pick("oct")},{receipt:leads,index:pick("dec")},{receipt:later,index:0}];
memory.confirmConnection(owner,picks,{topic,signedIn});
const chat=assistant.conversation(signedIn);
try{
  const view=chat.originals(topic,{which:"all",maxReads:3});
  assert.deepEqual(view.read().map(r=>r.text),original.slice(0,3).map(r=>r.text));
  open=false;
  assert.equal(view.read(),null);
  console.log("Found the line with no search term in one extra read. A gap stopped the lookup. Only three approved quotes were linked.");
}finally{chat.close();}
