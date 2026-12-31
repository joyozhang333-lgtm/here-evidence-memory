import {createSearchWorker} from "./create-worker.js";
import {handoff} from "./handoff.js";
import {createAgentMemory,createMemoryStore} from "./agent.js";
import {openStory,story,memories,followToday} from "./workbench.js";
const zh=document.documentElement.lang==="zh-Hans";
const lang=zh?"zh":"en", t=(cn,en)=>zh?cn:en;
const copy=story[lang];
const el=id=>document.getElementById(id);
const group=kind=>Array.from(document.querySelectorAll("[data-"+kind+"]"));
const modes=group("memory"),controls=group("run"),answers=group("now");
const notes=group("quote"),sources=group("source");
const modal=el("source-detail");
const store=el("evidence-notes").parentNode;
const initial=el("trail-result").textContent;
const detailPanel=document.querySelector(".behind");
function openTrail(focus){
  detailPanel.open=true;
  const path=el("path");
  if(focus){
    path.tabIndex=-1;
    path.focus({preventScroll:true});
  }
  path.scrollIntoView({block:"start"});
}
function reveal(){
  if(["#path","#trail-result","#trail-title","#evidence-notes"].includes(location.hash))openTrail(false);
}
window.addEventListener("hashchange",reveal);
for(const jump of document.querySelectorAll('a[href="#path"]'))jump.addEventListener("click",()=>openTrail(true));
let local=openStory(createAgentMemory,lang);
let shown=local.read();
let worker;
const pins=group("layer");
const strip=document.querySelector(".strip");
const originalExplanation=el("trail-explain").textContent;
function pinpoint(i){
  const row=shown.rows[i];
  if(!row)return;
  for(const pin of pins)pin.setAttribute("aria-pressed",String(pin===pins[i]));
  el("peek-info").textContent=[copy.names[row.product],copy.dates[i],t("第 "+row.turnId+" 轮","Turn "+row.turnId)].join("   /   ");
  el("peek-quote").textContent="“"+row.text+"”";
  el("peek-why").textContent=[
    t("「修表铺」也出现在六月的对话里。","“Repair shop” also appears in June."),
    t("今天提到的「钥匙」，六月也说过。","The keys come up in June and again today."),
    t("六月想搬走的「工作台」，十月确认搬回了家。","June’s plan to move the workbench is confirmed in October.")
  ][i];
  if(shown.mode==="limited"&&!shown.rows[0])el("peek-why").textContent=t("只剩这一句。计划后来有没有实现，还不知道。","One line remains. We cannot tell if the plan happened.");
  el("peek-quote").hidden=false;
  strip.dataset.focus=String(i);
}
function syncPins(){
  for(const [i,pin] of pins.entries()){
    pin.disabled=!shown.rows[i];
    pin.hidden=pin.disabled;
    pin.setAttribute("aria-pressed","false");
  }
  strip.dataset.mask=shown.rows.map(row=>row?"1":"0").join("");
  if(shown.rows[1])pinpoint(1);
  else{
    delete strip.dataset.focus;
    el("peek-quote").textContent="";
    el("peek-quote").hidden=true;
    el("peek-info").textContent=shown.mode==="clarify"?t("找到多种可能，等待确认","More than one possible match"):t("这次没有找到可以引用的原话","No matching source");
    el("peek-why").textContent=copy.reply[shown.mode];
  }
}
for(const [i,pin] of pins.entries()){
  pin.addEventListener("click",()=>{
    pinpoint(i);
    const peek=el("peek");
    if(peek.getBoundingClientRect().bottom>innerHeight)peek.scrollIntoView({block:"nearest"});
  });
  pin.addEventListener("keydown",event=>{
    if(!["ArrowLeft","ArrowRight"].includes(event.key)||pins.some(p=>p.disabled))return;
    event.preventDefault();
    const next=(i+(event.key==="ArrowRight"?1:2))%3;
    pins[next].focus();
    pinpoint(next);
  });
}
function pick(list,selected){
  for(const button of list){
    button.disabled=false;
    button.setAttribute("aria-pressed",String(button===selected));
  }
}
function setReply(mode){
  pick(modes,modes.find(b=>b.dataset.memory===mode));
  el("key-reply").textContent=copy.reply[mode==="all"?shown.mode:mode==="first"&&!shown.rows[0]?"none":mode];
  el("reply-icon").hidden=mode!=="all";
  modes.find(b=>b.dataset.memory==="first").disabled=!shown.rows[0];
  el("inspect-story").textContent=mode==="all"&&shown.mode==="all"
    ?t("核对 3 句原话和出处","Check all three sources"):t("查看检索过程","See how it works");
}
for(const item of modes)item.addEventListener("click",()=>setReply(item.dataset.memory));
function follow(answer){
  const i=Number(answer.dataset.now);
  const {action,reads}=followToday(createAgentMemory,createMemoryStore,lang,i);
  const effect={
    listen:t("你已经说了此刻的感受，先听这句话。","You’ve just said how you feel. Start there."),
    pause:t("这次不查也不记。以后想不想聊，由你决定。","No lookup or new memory on this turn. You decide when to return to it."),
    clarify:t("先把两家店分开。在你确认前，不再沿用刚才的关联。","Keep the shops separate until you confirm the connection.")
  };
  pick(answers,answer);
  el("today-reply").textContent=copy.follow[i][1];
  const state=el("today-effect");
  state.textContent=effect[action]+t(" 本轮查阅 "+reads+" 句旧话。"," Earlier quotes read this turn: "+reads+".");
  state.dataset.action=action;
  state.hidden=false;
}
for(const answer of answers)answer.addEventListener("click",()=>follow(answer));
follow(answers[0]);
function clearModal(){
  modal.close();
  delete modal.dataset.selected;
  for(const id of ["detail-quote","detail-from","detail-state"])el(id).textContent="";
}
for(const button of sources){
  button.disabled=false;
  button.addEventListener("click",()=>{
    const i=Number(button.dataset.source),row=shown.rows[i];
    if(!row)return;
    el("detail-quote").textContent=row.text;
    el("detail-from").textContent=copy.names[row.product]+"   /   "+memories[i].at.slice(0,10)+"   /   "+t("第 "+row.turnId+" 轮","Turn "+row.turnId);
    const clue=i===1?t("钥匙","keys"):copy.phrases[i===2?1:0];
    el("detail-state").textContent=i===1?t("你今天说的「钥匙」，六月也提过。","The word “keys” appears in this chat and in today’s message."):
      t("这句和六月的原话里，都有「"+clue+"」。","This message and the June chat both mention “"+clue+"”.");
    modal.dataset.selected=String(i);
    modal.showModal();
  });
}
modal.addEventListener("click",event=>{
  if(event.target!==modal)return;
  const {top,left,right,bottom}=modal.getBoundingClientRect();
  if(event.clientY<top||event.clientY>bottom||event.clientX<left||event.clientX>right)clearModal();
});

const normalHead=el("trail-title").cloneNode(true);
const exampleHead=el("today");
let taskTimer;
function busy(value){
  store.setAttribute("aria-busy",String(value));
  for(const button of controls)button.disabled=value&&button.dataset.run!=="reset";
  for(const button of sources)button.disabled=value;
  if(value){
    document.querySelector('[data-run="reset"]').hidden=false;
    // Remove stale text before the worker replies, including while off-screen.
    for(const item of [...pins,...notes])item.hidden=true;
    strip.dataset.mask="000";
    el("peek-quote").textContent="";
    el("peek-why").textContent="";
    el("peek-info").textContent=t("正在检索…","Searching…");
    el("key-reply").textContent=t("等待本次检索。","Waiting for the current search.");
    for(const b of modes)b.disabled=true;
    exampleHead.hidden=true;
  }
}
function refresh(data,action){
  clearModal();
  busy(false);
  shown=data;
  const {mode,rows,state}=data;
  const count=rows.filter(Boolean).length;
  const keyMissing=state.removed.includes(1);
  syncPins();
  for(const [i,element] of notes.entries())element.hidden=!rows[i];
  store.classList.toggle("no-trail",!count);
  exampleHead.hidden=mode!=="all";
  document.querySelector(".bridge").dataset.mode=mode;
  const status=el("trail-result");
  const headline=el("trail-title");
  const explain=el("trail-explain");
  if(mode==="all"){
    headline.replaceChildren(...normalHead.cloneNode(true).childNodes);
    explain.textContent=originalExplanation;
  }else{
    const [heading,description]={
      recent:[t("搬回来了。那家店为什么重要？","The bench came home. Why did the shop matter?"),
        t("六月的计划和十月的结果还在。二月那句已撤回，助手不再引用它来解释你和修表铺的关系。","June’s plan and October’s outcome remain. The February quote is gone, so the agent can no longer cite it to explain your connection to the shop.")],
      limited:[t("想搬回家，后来搬了吗？","A plan to bring it home. Did it happen?"),
        t("六月只能证明当时的打算。缺了十月那句，助手就要先问后来怎么样了。","June’s message only supports an intention. Without October’s source, ask what happened next.")],
      none:[t("还找得到是哪家店吗？","Which store was it?"),
        t("撤回六月那句后，「钥匙」连不到这件事了。搜不到可以引用的依据，助手会先问是哪家店。","Without the June quote, the word “keys” no longer connects to this story. The agent should ask which shop you mean.")],
      clarify:[t("说的是哪把钥匙？","Which keys?"),
        t("两家店都提过钥匙。先请用户确认，再决定要沿着哪条线索找。","Two stores have keys. Ask which store before following either thread.")]
    }[mode];
    headline.textContent=heading;
    explain.textContent=description;
  }
  const why={
    reset:initial,
    long:t(`载入 5,000 条合成发言，找回 ${count} 句。你的浏览器用时约 ${data.ms} 毫秒，含导入和检索。`,
      `${count} of the 3 lines found among 5,000 synthetic messages. About ${data.ms} ms to load and search in this browser.`),
    collision:t("加入“"+copy.collision+"” 后有两个可能。","We added “"+copy.collision+"” Both shops could be a match."),
    "drop-key":t("第二把钥匙的记录已移除。现在能引用 "+count+" 句。","Second key removed. Remaining matches: "+count+"."),
    revoke:state.collision
      ?t("日记已退出。两把钥匙都是在陪伴助手里提过的，仍需确认。","Journal access revoked. Both keys are in the companion app. We still need to ask.")
      :t("日记已退出。现在能引用 "+count+" 句。","Journal access revoked. Remaining sources: "+count+".")
  };
  const forgotten=action.startsWith("forget-");
  status.textContent=forgotten
    ?t(copy.dates[action.at(-1)]+"的原话已撤回。现在找回 "+count+" 句。","Removed the "+copy.dates[action.at(-1)]+" quote. Remaining matches: "+count+".")
    :why[action];
  if(action==="long"&&state.collision)status.textContent+=t(" 另加一条分店钥匙的消息。"," Also included one extra message about the other store.");
  if(mode!=="all")status.textContent+=" "+t("回复示例 ","Example reply · ")+copy.reply[mode];
  for(const b of controls){
    const id=b.dataset.run;
    if(id==="reset")b.hidden=action==="reset";
    if(id==="long")b.setAttribute("aria-pressed",String(state.total===5000));
    if(id==="collision")b.hidden=state.collision||keyMissing;
    if(id==="drop-key")b.hidden=!state.collision;
    if(id==="revoke")b.hidden=!state.shared;
  }
  setReply("all");
  if(forgotten){
    status.tabIndex=-1;
    status.focus({preventScroll:true});
    status.scrollIntoView({block:"nearest"});
  }
}
function stop(){
  clearTimeout(taskTimer);
  worker?.terminate();
  worker=undefined;
}
function failure(){
  stop();
  // Do not restore a withdrawn quote when a worker fails. Only an explicit
  // reset can start a new copy of this synthetic story.
  busy(true);
  store.setAttribute("aria-busy","false");
  el("peek-info").textContent=t("未完成本机检索","Search unavailable");
  el("key-reply").textContent="";
  el("trail-title").textContent=t("这次检索没能完成","This search could not run");
  el("trail-explain").textContent="";
  el("trail-result").textContent=t("请还原示例后重试，或用离线工具运行。","Reset the example or run the offline lab.");
}
function run(action){
  clearModal();
  if(action==="reset"){
    stop();
    local=openStory(createAgentMemory,lang);
    refresh(local.read(),"reset");
    return;
  }
  const before=shown.state;
  try{
    if(action==="long"||worker){
      if(action==="long")stop();
      busy(true);
      el("trail-result").textContent=action==="long"?t("正在本机载入并检索 5,000 条虚构发言…","Loading and searching 5,000 fictional messages on this device…"):t("正在复查可用原话…","Rechecking available quotes…");
      const job=worker??=createSearchWorker();
      taskTimer=setTimeout(()=>{if(job===worker)failure();},30000);
      job.onmessage=event=>{
        if(worker!==job)return;
        clearTimeout(taskTimer);
        refresh(event.data,action);
      };
      job.onerror=job.onmessageerror=()=>{if(worker===job)failure();};
      job.postMessage({action,lang,shared:before.shared,collision:before.collision,removed:before.removed});
      return;
    }
    refresh(local.edit(action),action);
  }catch{failure()}
}
el("forget-source").addEventListener("click",()=>{
  if(modal.open)run("forget-"+modal.dataset.selected);
});
for(const button of controls){
  button.addEventListener("click",()=>{
    run(button.dataset.run);
    if(button.dataset.run==="long")openTrail(true);
    if(button.hidden)controls.find(b=>!b.hidden&&b.dataset.run!=="long")?.focus({preventScroll:true});
  });
}
refresh(shown,"reset");
document.querySelector(".bridge-controls").hidden=false;
reveal();
window.addEventListener("pagehide",()=>{stop();clearModal()});
window.addEventListener("pageshow",e=>{
  if(!e.persisted)return;
  // A back/forward cache restore may have lost the worker. Rebuild only
  // from the previous, already restricted fixture state.
  if(store.getAttribute("aria-busy")==="true"){failure();return}
  if(shown.state.total===5000)run("long");
});

const tests=group("account");
const apps=group("app");
function simulate(button){
  const mode=button.dataset.account;
  const {statuses,receiptValid}=handoff(createAgentMemory,lang,mode);
  pick(tests,button);
  for(const [i,slot] of apps.entries()){
    slot.dataset.found=String(statuses[i]);
    slot.querySelector("b").textContent=t("账号 ","Account ")+(i===2&&mode==="other"?"B":"A");
    slot.querySelector("span").textContent=statuses[i]?(i===0?t("已分享","Shared"):t("能查到","Found")):
      i===2&&mode==="two"?t("未授权","Off"):i===0?t("已撤回","Revoked"):t("查不到","No match");
  }
  document.querySelector(".switchboard").dataset.channel=mode;
  group("wire").forEach((wire,i)=>{wire.dataset.lit=String(statuses[i])});
  const help={
    two:t("同一账号登录，只有教练获得了日记的共享权限。","Only the coach has access to what the journal shared."),
    all:t("用户也授权了陪伴助手。现在两个助手都能查到这句话。","The user enabled the companion too. Both assistants can now find this quote."),
    other:t("陪伴助手换到了账号 B，读不到账号 A 的记录。","The companion switched to account B. It cannot read account A’s quote."),
    revoke:t("日记撤回共享，两个助手都查不到这句话了。","The journal withdrew access. Neither assistant can find the quote.")+
      (!receiptValid?t("教练先前的结果也未通过发送前复核。"," The coach’s earlier result also fails the final check."):"")
  };
  el("account-help").textContent=help[mode];
}
for(const b of tests)b.addEventListener("click",()=>simulate(b));
simulate(tests[0]);
