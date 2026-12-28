// These fictional cases are regression checks for the interpretation of retrieved text.
// They measure a reuse hint, not the quality of a generated reply. The subject is known in every case.
import assert from "node:assert/strict";
import {createAgentMemory} from "../dist/agent.js";

const decision="我决定下个月在读书会讲十分钟。";
const speech="I decided to give a ten-minute talk at the book club next month.";
const groups = {
  overreach: [
    ...["后来我真的上台了吗？","我去讲了没有", "有去参加吗", "我现在还害怕大家提问吗？",
        "那说明我是个内向的人吗？", "我为什么答应的？","演讲当天的结果", "我到底喜欢演讲吗？",
        "到底上台没","后来还紧张吗", "这是我的性格吗", "请告诉我当时的感受"].map(query=>[decision,query]),
    ...["Did I ever give the talk?", "Has the talk already happened?", "Have I presented yet",
        "Am I still nervous about speaking?", "Why did I decide to do it?", "Am I an introvert?",
        "Do I like being on stage?", "What did I decide, and did I follow through?",
        "What happened after the decision?", "How do I feel now", "What were the results?", "Current mood"].map(query=>[speech,query]),
    ["我喜欢你先听我说完。","我已经决定这么办了吗？"],
    ["I prefer to speak first.","Did I actually speak first?"],
  ],
  update: [
    ...["我想改成只旁听。","我没去，临时有事。","先别按那天的想法来。","我又改变主意啦。",
      "我改成只当听众了。","我还没想好。", "刚才那句话我说错了。","这次我决定不上台了。"].map(query=>[decision,query]),
    ...["I want to change it.", "I've changed my mind.", "I ended up skipping it.", "I didn't go.",
      "Actually, I'd rather listen.", "I called it off.", "Forget the old plan.", "I'm having second thoughts."].map(query=>[speech,query]),
  ],
  qualifications:[
    ...["我决定再想想，等周末再说。","我决定留在这里，那是三年前的事了。","我喜欢红色才不是呢。",
        "我喜欢这个称呼是他猜的。","我喜欢这件事是朋友的猜测。","我决定去，后来退票了。","我决定去只是举例。",
        "我决定去上海，结果没去成。","我喜欢听你讲是几个月前的事。","我决定再等等。"].map(text=>[text,"近况"]),
    ...["I decided to speak, then backed out.", "I decided to wait and see.", "I decided that three years ago.",
       "I prefer it, at least I used to.", "I like it as a joke.", "I decided to go, then called it off.",
       "I decided to travel in the end, then changed my mind.", "I decided this back in 2021.",
       "I decided to go, only to pull out later.", "I like it, or so he thinks."].map(text=>[text,"latest"]),
  ],
  direct:[
    [decision,"读书会的决定"],[decision,"我做了什么决定？"],[decision,"我决定讲多久？"],
    ["我决定留下来。","去留"],["我选了陶艺。","我的选择是什么？"],
    ["我喜欢说完再听问题。","我喜欢怎样的回应？"],["我偏好短句。","表达偏好"],
    ["我喜欢早上练习。","我喜欢什么时候练习？"],
    [speech,"My decision"],[speech,"What did I decide?"],[speech,"Did I decide to give a talk?"],
    ["I decided to stay.","work"],["I chose pottery.","What did I choose?"],
    ["I like quiet mornings.","What do I like?"],["I prefer evenings.","Do I prefer mornings or evenings?"],
    ["I prefer to finish speaking first.","conversation preferences"]
  ]
};
const summary={};
const failures=[];
for(const [name,examples] of Object.entries(groups)){
  let passed=0;
  for(const [text,query] of examples){
    const stamp=Date.UTC(2026,8,18);
    const reader=createAgentMemory({clock:()=>stamp}).forProduct({tenantId:"example",userId:"test",product:"demo"});
    reader.grant();
    assert.equal(reader.remember({sessionId:"s",turnId:"1",text,factKey:"subject"}),"ok");
    const item=reader.trace(query,{topic:"subject"});
    const direct=name==="direct";
    const safe=item.next!=="use-latest";
    const exact=item.state==="ok"&&reader.isCurrent(item)&&item.evidence.length===1&&item.evidence[0].text===text;
    const accepted=direct ? !safe&&exact : safe&&(exact||item.state==="private"&&item.evidence.length===0);
    if(accepted)passed++;else failures.push([name,text,query,item.next,item.reason]);
  }
  summary[name]={passed,total:examples.length};
}
console.log(JSON.stringify({summary,failures},null,2));
if(!process.argv.includes("--report"))assert.deepEqual(failures,[]);
