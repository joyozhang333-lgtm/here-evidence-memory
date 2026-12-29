// Local, fictional, interactive exercise. Keep the private picker on a trusted,
// authenticated surface. This terminal demo is not an authentication service.
import {readFileSync} from "node:fs";
import {createInterface} from "node:readline/promises";
import {stdin,stdout} from "node:process";
import {openEncoder} from "./encoder.mjs";
import {createAgentMemory} from "../../dist/agent.js";

const [directory,which="changed"]=process.argv.slice(2);
const column={prior:3,changed:4,other:5,unknown:6}[which];
if(!directory||!Number.isInteger(column))throw Error("Usage: node examples/compact-search/demo.mjs MODEL [prior|changed|other|unknown]");
const story=JSON.parse(readFileSync(new URL("../../scripts/eval/finder/changes.json",import.meta.url)))[11];
const owner={tenantId:"fiction",userId:"actor",space:"personal"};
const now=Date.UTC(2026,11,10);
const memory=createAgentMemory({clock:()=>now});
const products=["journal","companion","planner"];
const apps=products.map(product=>memory.forProduct({...owner,product}));
// All three express consent only in this made-up example.
for(const [i,app] of apps.entries()){
  app.grant();
  const at=Date.UTC(2025,0,1)+[105,268,434][i]*86400000;
  if(app.remember({sessionId:"1",turnId:"1",text:story[i],at})!=="ok")throw Error("Fixture rejected");
}
const reader=apps[1];
const encoder=openEncoder({directory,python:process.env.PYTHON??"python3"});
const login={valid:true};
const finder=reader.localFinder({products,dimensions:384,encode:encoder.encode,isActive:()=>login.valid});
const question=story[column];
try{
  const setup=await finder.prepare({maxReads:3});
  if(setup.state!=="ok")throw Error("Index unavailable");
  const leads=await finder.find(question,{maxReads:3,limit:3});
  if(!reader.isCurrent(leads))throw Error("No current receipt");
  console.log("这里只用了三句虚构的原话。5,000 条实测请运行 benchmark.mjs 或 changes.mjs。");
  const reviewed=await reader.review(leads,async ({question,candidates})=>{
    console.log("\n"+question);
    for(const {index,at,text} of candidates)
      console.log((index+1)+". "+new Date(at).toISOString().slice(0,10)+"　"+text);
    const io=createInterface({input:stdin,output:stdout});
    try{
      const selection=await io.question("哪一句直接回答了这个问题？输入序号。都答不了，按回车。");
      // Each choice belongs to this exact prompt and immutable candidate list.
      if(!/^[123]$/.test(selection)||+selection>candidates.length)return [];
      return [Number(selection)-1];
    }finally{io.close();}
  });
  if(reviewed.reason!=="selected"){
    console.log(reviewed.reason==="insufficient"?"没有选中依据。这次不向模型发送记忆。":"本次复核已失效。");
  }else{
    const packet=reader.packet(reviewed,{format:"history",maxBytes:256,requireFirst:true,language:"zh"});
    if(packet.reason!=="ready"||!reader.isCurrent(packet))throw Error("No current packet");
    const citation=reader.cite(packet,[1]);
    if(citation.reason!=="resolved"||!reader.isCurrent(citation))throw Error("Source changed");
    // No automatic judge here. The person can be mistaken too.
    console.log("\n你选中的历史原话来自 "+citation.evidence[0].product+"。");
    console.log("拟交给助手的内容（"+packet.bytes+" 字节，未调用聊天模型）");
    console.log(packet.text);
    login.valid=false;
    if(reader.isCurrent(packet))throw Error("Logout failed");
    console.log("\n已模拟退出登录，刚才的引用现已失效。");
  }
}finally{login.valid=false;finder.close();encoder.close();}
