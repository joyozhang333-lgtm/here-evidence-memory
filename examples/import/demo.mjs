// One runnable example with fictional, pre-approved data. No files or network.
import {createAgentMemory} from "here-evidence-memory/agent";
const memory=createAgentMemory({clock:()=>Date.UTC(2026,10,1)});
const owner={tenantId:"sample",userId:"fiction",space:"personal"};
const diary=memory.forProduct({...owner,product:"journal"});
const helper=memory.forProduct({...owner,product:"assistant"});
// Replace these two explicit choices with verified actions from the person.
diary.grant();helper.grant();
const source=[{sessionId:"feb",messages:[
  {id:"1",role:"user",text:"爸爸走了以后，我总觉得，只要这家修表铺还开着，他就还在。",at:"2026-02-17T02:00:00Z"},
  {id:"2",role:"assistant",text:"A model reply must never turn into a user fact.",at:"2026-02-17T02:00:01Z"}]},
  {sessionId:"jun",messages:[
    {id:"3",role:"user",text:"我决定不续租了，爸爸的工作台我想搬回家。",at:"2026-06-04T02:00:00Z"},
    {id:"4",role:"user",private:true,text:"这条只属于本次会话。",at:"2026-06-04T02:00:03Z"}]}];
const preview=diary.previewImport(source);
console.log(preview);
if(preview.state!=="ready")throw Error("Not ready");
// Hold this exact preview on the server. After the user selects the two eligible turns:
console.log(diary.commitImport(preview,[0,1]));
const report=helper.findSessions("修表铺 工作台");
// Only after the person confirms these refer to the same shop:
memory.confirmTopic(owner,report,[0,1],"watch-shop");
helper.remember({sessionId:"oct",turnId:"1",at:Date.UTC(2026,9,12),
  text:"工作台搬回家了，周六我和女儿一起修好了第一只闹钟。",factKey:"watch-shop"});
const view=helper.trace("修表铺");
const packet=helper.packet(view,{language:"zh",maxBytes:480});
if(helper.isCurrent(packet))console.log(packet.text);
