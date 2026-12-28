import {createAgentMemory} from "./agent.js";

export function mountLinks(){
  const zh=document.documentElement.lang==="zh-Hans";
  const t=(cn,en)=>zh?cn:en;
  const find=id=>document.getElementById(id);
  const trigger=find("confirm-thread");
  const source=[find("first-visit"),find("next-visit")];
  const memory=createAgentMemory({clock:()=>Date.parse("2026-07-20")});
  const owner={tenantId:"example",userId:"book-artist"};
  const handles=["journal","companion"].map(product=>memory.forProduct({...owner,product}));
  for(const [i,handle] of handles.entries()){
    handle.grant();
    const status=handle.remember({text:source[i].textContent,sessionId:"visit-"+i,turnId:"1",
      at:Date.parse(i?"2026-07-16":"2026-04-02")});
    if(status!=="ok")throw Error("Missing example source");
  }
  const reader=handles[1];
  const query=t("制图室","drafting studio");
  const terms=t("制图室 留下来","drafting studio stay");
  let linked=false;
  function render(){
    const trace=reader.trace(query);
    if(!reader.isCurrent(trace))throw Error("Changed example");
    const list=find("link-results");
    list.replaceChildren();
    for(const row of trace.evidence){
      const item=document.createElement("li");
      const date=document.createElement("small");
      date.textContent=new Date(row.at).toISOString().slice(0,10)+"　"+(row.product==="journal"?t("日记","Journal"):t("陪伴对话","Companion"));
      const quote=document.createElement("p");
      quote.textContent=row.text;
      item.append(date,quote);
      list.append(item);
    }
    const both=trace.evidence.length===2;
    if(both!==linked)throw Error("Unexpected link state");
    trigger.textContent=linked?t("解除关联","Undo link"):t("把这两次谈话关联起来","Link these two visits");
    find("link-count").textContent=both?t("找到两次谈话。七月的决定也在这里。","Two visits, including the decision in July."):
      t("只找到四月的原话。还不知道她后来怎么选。","Only April matches. The later decision is missing.");
  }
  trigger.addEventListener("click",()=>{
    const read=reader.findSessions(terms);
    if(!reader.isCurrent(read)||read.evidence.length!==2)return;
    memory.confirmTopic(owner,read,[0,1],linked?null:"studio");
    linked=!linked;
    render();
  });
  render();
  trigger.hidden=false;
}
