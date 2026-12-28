// Run from this repository after npm run build. The only input is a local model path.
import {createInterface} from "node:readline/promises";
import {createAgentMemory} from "here-evidence-memory/agent";
import {fitted,openLocalSearch,crossLanguageSearch} from "./index.mjs";

const search=openLocalSearch({directory:process.argv[2],python:process.env.LOCAL_PYTHON??"python3"});
const memory=createAgentMemory();
const owner={tenantId:"example",userId:"synthetic",space:"demo"};
const notes=memory.forProduct({...owner,product:"notes"});
const app=memory.forProduct({...owner,product:"assistant"});
notes.grant();app.grant();
for(const [i,text] of [
  "我最怕的是讲完以后台下突然有人举手，一下子不知道该怎么答。",
  "我在河边租了辆自行车，打算周末骑去公园。",
  "每周六我都和朋友练习拉大提琴。",
  "I had trouble sleeping because of the street noise."
].entries()){
  notes.remember({sessionId:"visit-"+i,turnId:"1",text});
}

// The synthetic demo prints possible sources for the account holder to inspect locally.
// It never sends a quote to a model or changes the record. No confirmation means no answer.
const prompt=process.argv.includes("--confirm")?createInterface({input:process.stdin,output:process.stdout}):null;
try{
  for(const [question,options] of [
    ["那场演讲我在担忧什么？",{semanticThreshold:0.82,weights:fitted}],
    ["What instrument do I practice on weekends?",crossLanguageSearch],
    ["What is the name of my music teacher?",crossLanguageSearch]
  ]){
    const result=await app.findSessionsAsync(question,search.score,
      {limit:1,batchSize:4,...options});
    if(!app.isCurrent(result))throw Error("Source changed");
    const row=result.evidence[0];
    const answer=await app.review(result,async ({candidates})=>{
      console.log({question,unconfirmedSource:row?.sessionId??null,candidate:candidates[0]?.text??null});
      if(!prompt)return [];
      return (await prompt.question("Does this quote answer the question? [y/N] ")).trim().toLowerCase()==="y"?[0]:[];
    });
    const verified=answer.reason==="selected"&&app.isCurrent(answer);
    console.log({confirmedSource:verified?answer.evidence[0].sessionId:null});
  }
}finally{prompt?.close();search.close();}
