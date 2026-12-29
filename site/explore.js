for(const costPanel of document.querySelectorAll("#token-comparison,#source-budget")){
  const field=costPanel.querySelector("fieldset");
  const update=()=>{
    const cap=field.querySelector("input:checked").value;
    for(const row of costPanel.querySelectorAll("[data-cap]"))row.hidden=row.dataset.cap!==cap;
  };
  field.addEventListener("change",update);
  field.disabled=false;
  field.hidden=false;
  update();
}

const zh=document.documentElement.lang==="zh-Hans";
const language=zh?"zh":"en";
const t=(z,en)=>zh?z:en;
const $=id=>document.getElementById(id);
for (const button of document.querySelectorAll("[data-copy],[data-share]")) {
  if (!navigator.clipboard?.writeText) break;
  button.hidden=false;
  const initial=button.textContent;
  let timer;
  button.addEventListener("click",async()=>{
    try {
      const text=button.hasAttribute("data-share")?document.querySelector('link[rel="canonical"]').href:$(button.dataset.copy).textContent;
      await navigator.clipboard.writeText(text);
      button.textContent=t("已复制","Copied");
    } catch {
      button.textContent=t("请手动复制","Copy manually");
    }
    clearTimeout(timer);
    timer=setTimeout(()=>{button.textContent=initial;},2000);
  });
}
const lab=document.querySelector("[data-example]");
if(lab) start(lab.dataset.example).catch(()=>{
  $("scenarios").hidden=true;
  $("demo-state").textContent=t("静态示例","Static example");
});
if($("paraphrase")) import("./paraphrase.js").then(mod=>mod.mountParaphrase()).catch(()=>{
  $("alias-try").hidden=true;
});
async function start(id) {
  const [{createAgentMemory},{scenarios}]=await Promise.all([import("./agent.js"),import("./scenarios.js")]);
  const entry=scenarios.find(s=>s.id===id)[language];
  function render(){
    const mode=document.querySelector("[name=scenario]:checked").value;
    const memory=createAgentMemory({clock:()=>3});
    const person={tenantId:"sample",userId:"u1",space:id};
    const writer=memory.forProduct({...person,product:"source"});
    const reader=memory.forProduct({...person,product:"reader",userId:mode==="other"?"u2":"u1"});
    writer.grant();reader.grant();
    const add=(text,at)=>{
      const state=writer.beginTurn().commit({text,at,sessionId:String(at),turnId:"1",factKey:entry.factKey});
      if(state!=="ok") throw Error("Demo write did not succeed");
    };
    add(entry.first,1);
    const previous=reader.recall(entry.query);
    if(mode==="update")add(entry.updated,2);
    if(mode==="revoke")writer.revoke();
    const receipt=reader.recall(entry.query);
    if(!reader.isCurrent(receipt)) throw Error("Invalid demo receipt");
    const [record]=receipt.evidence;
    const wasWithdrawn=mode==="revoke"&&previous.evidence.length>0&&!reader.isCurrent(previous);
    $("reader").textContent=mode==="other"?t("另一位用户","Different user"):t("另一次对话","Later session");
    $("statement").textContent=mode==="update"?entry.updated:entry.first;
    $("evidence-label").textContent=record?t("可引用的原话","Retrieved words"):t("没有可引用的记录","No matching evidence");
    $("evidence").textContent=record?.text??(wasWithdrawn?t("共享已撤销。发送前复核时，原来的检索结果已经失效。","Sharing was revoked. The earlier result failed its final check."):mode==="other"?t("账号不同，无法读取这条记录。","A different account cannot read this entry."):t("本次未找到匹配的原话。","No matching quote was found."));
    $("source").textContent=record?[entry.source,t("会话 ","session ")+record.sessionId,t("第 1 轮","turn 1")].join(" · "):
      t("当前可查记录 "+receipt.scanned+" 条",receipt.scanned+" records in scope");
    $("demo-state").textContent=t("本地运行","Runs locally");
  }
  render();
  $("scenarios").addEventListener("change",render);
  $("scenarios").disabled=false;
}

if($("confirm-thread"))import("./links.js").then(m=>m.mountLinks()).catch(()=>{
  $("confirm-thread").hidden=true;
});

// The SDK searches and checks references. The host's review decisions and
// replies for these four fictional variants are deliberately written by hand.
const gift=$("gift");
if(gift)mountGift().catch(()=>{gift.querySelector("fieldset").hidden=true;});
async function mountGift(){
  const {createAgentMemory}=await import("./agent.js");
  const field=gift.querySelector("fieldset");
  const panel=$("gift-state"),sources=panel.querySelector(".gift-sources");
  const [first,second]=sources.querySelectorAll("blockquote");
  const lead=first.textContent;
  const variants={
    picked:[second.textContent,panel.querySelector(".gift-reply").textContent,
      t("检索只找到第一句。顺着出处多读一句，复核后保留两条引用。","Search found the first line. Following the source added the second. Review kept both references.")],
    bought:[t("已经下单了，是一把红伞。","I bought a red umbrella."),
      t("你说已经给姐姐买了一把红伞。","You said you bought her a red umbrella."),
      t("这次有了下单的原话。有没有送到，还不清楚。","The purchase is now on record. We still don’t know whether she received it.")],
    different:[t("对了，我自己的雨伞昨天坏了。","By the way, my own umbrella broke yesterday."),
      t("你提过要给姐姐买礼物，后来选了什么呢？","You mentioned getting her a gift. What did you end up choosing?"),
      t("后一句说的是自己的伞。复核时放弃这组引用，助手只依据第一句追问。","The second line refers to your own umbrella. The pair was rejected. The question draws only on the first quote.")],
    off:[second.textContent,t("这次不引用日记里的内容。","No journal entries are used."),
      t("授权在回答发出前撤回，两条引用都已失效。","Sharing was turned off before delivery. Neither reference is valid now.")]
  };
  const question=gift.querySelector("p").textContent;
  let request=0;
  async function render(){
    const id=++request;
    const mode=field.querySelector("input:checked").value;
    const [text,reply,explanation]=variants[mode];
    const memory=createAgentMemory({clock:()=>Date.UTC(2026,10,20)});
    const app=product=>memory.forProduct({tenantId:"example",userId:"person",product});
    const notes=app("journal"),reader=app("assistant");
    notes.grant();reader.grant();
    for(const [i,line] of [lead,text].entries()){
      notes.remember({sessionId:"gifts",turnId:String(i),at:Date.UTC(2026,10,19,10,1+3*i),text:line});
    }
    const found=reader.findSessions(question,{turnsPerSession:2,maxReads:2});
    if(found.evidence.length!==1||found.evidence[0].text!==lead)throw Error("Unexpected fixture search");
    let viewed=[];
    const pair=await reader.reviewNext(found,0,({candidates})=>{
      viewed=candidates;
      return mode==="different"?[]:[0,1];
    },{maxReads:2});
    if(id!==request)return;
    if(viewed.length!==2||viewed[1].text!==text)throw Error("Missing follow-up");
    const different=mode==="different";
    if(different&&pair.evidence.length)throw Error("Unexpected link");
    const checked=different?await reader.review(found,()=>[0]):pair;
    if(id!==request)return;
    const packet=reader.packet(checked,{format:"history",language});
    if(packet.reason!=="ready")throw Error("Missing source");
    const off=mode==="off";
    if(off)notes.revoke();
    const refs=reader.cite(packet,different?[1]:[1,2]);
    if(off?refs.reason!=="stale":refs.reason!=="resolved"||!reader.isCurrent(refs))throw Error("Source check failed");
    sources.hidden=off;
    first.textContent=off?"":viewed[0].text;
    second.textContent=off?"":viewed[1].text;
    panel.querySelector(".gift-reply").textContent=reply;
    panel.querySelector("small").textContent=explanation;
    panel.dataset.variant=mode;
    panel.dataset.references=String(refs.evidence.length);
  }
  await render();
  field.addEventListener("change",()=>render().catch(()=>{field.hidden=true;panel.hidden=true;}));
  field.disabled=false;
  field.hidden=false;
}

if($("originals")){
  Promise.all([import("./agent.js"),import("./originals.js")])
    .then(([{createAgentMemory},{mountOriginals}])=>mountOriginals(createAgentMemory,language))
    .catch(()=>{ $("originals").querySelector("fieldset").hidden=true; });
}

if($("desk")){
  Promise.all([import("./agent.js"),import("./desk.js")])
    .then(([{createAgentMemory},{mountDesk}])=>mountDesk(createAgentMemory,language))
    .catch(()=>{$("desk").querySelector("fieldset").hidden=true;});
}

const which=document.querySelector("#which-input")?.closest("#choose");
if(which){
  Promise.all([import("./agent.js"),import("./which-story.js")])
    .then(([{createAgentMemory},{mountWhichStory}])=>mountWhichStory(createAgentMemory,which))
    .catch(()=>{
      which.querySelector("#which-instruction").textContent=document.documentElement.lang==="zh-Hans"
        ?"这次没能打开示例。可以在下方查看测试结果。"
        :"The example did not load. You can read the results below.";
    });
}

if($("tonight")){
  Promise.all([import("./agent.js"),import("./tonight.js")])
    .then(([{createAgentMemory,createMemoryStore},{mountTonight}])=>
      mountTonight(settings=>createAgentMemory({...settings,store:createMemoryStore({topicIndex:true})}),language))
    .catch(()=>{ $("tonight").querySelector("[data-evening-error]").hidden=false; });
}

if($("replies")){
  Promise.all([import("./agent.js"),import("./reply-reader.js"),import("./solo.js")])
    .then(([{createAgentMemory},{replyReader},{mountSolo}])=>
      mountSolo(createAgentMemory,replyReader,language,$("replies")))
    .catch(()=>{$("replies").querySelector("[data-solo-error]").hidden=false;});
}
