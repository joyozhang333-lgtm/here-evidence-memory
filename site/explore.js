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
