import {createAgentMemory,createMemoryStore} from "./agent.js";
import {runStory,story,memories,followToday} from "./workbench.js";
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
const full=runStory(createAgentMemory,lang);
let shown=full;
let worker;
function pick(list,selected){
  for(const button of list){
    button.disabled=false;
    button.setAttribute("aria-pressed",String(button===selected));
  }
}
function setReply(mode){
  pick(modes,modes.find(b=>b.dataset.memory===mode));
  el("key-reply").textContent=copy.reply[mode==="all"||mode==="first"&&shown.mode==="limited"?shown.mode:mode];
  el("reply-icon").hidden=mode!=="all";
  el("inspect-story").textContent=mode==="all"&&shown.mode==="all"
    ?t("查看 3 句原话 ↓","See the 3 sources ↓"):t("查看检索过程 ↓","See how it works ↓");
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
    modal.showModal();
  });
}
modal.addEventListener("click",event=>{
  if(event.target!==modal)return;
  const {top,left,right,bottom}=modal.getBoundingClientRect();
  if(event.clientY<top||event.clientY>bottom||event.clientX<left||event.clientX>right)clearModal();
});

function refresh(data,action){
  clearModal();
  shown=data;
  for(const [i,element] of notes.entries())element.hidden=!data.rows[i];
  store.classList.toggle("no-trail",data.mode==="clarify");
  const status=el("trail-result");
  const count=data.rows.filter(Boolean).length;
  const why={
    reset:initial,
    long:t(`5,000 条合成发言中，找回 ${count} 句。你的浏览器用时约 ${data.ms} 毫秒，含导入和检索。`,
      `${count} of the 3 lines found among 5,000 synthetic turns. About ${data.ms} ms to load and search in this browser.`),
    collision:t("又加了一句“"+copy.collision+"” 现在有两把钥匙，知今建议先问清楚。","We added “"+copy.collision+"” There’s more than one possibility. MeetAnew suggests asking first."),
    revoke:t("日记已退出。只剩陪伴助手里的一句话，不能据此断定工作台搬回家了。","Journal access revoked. The remaining line shows a plan. It doesn’t establish that the workbench came home.")
  };
  status.textContent=why[action];
  if(data.mode==="clarify")status.textContent+=" "+copy.reply.clarify;
  for(const b of controls){
    b.setAttribute("aria-pressed",String(action===b.dataset.run&&action!=="reset"));
    b.hidden=b.dataset.run==="reset"&&action==="reset";
  }
  setReply("all");
}
function stop(){
  worker?.terminate();
  worker=undefined;
  store.setAttribute("aria-busy","false");
}
function run(action){
  stop();
  if(action==="long"){
    el("trail-result").textContent=t("正在本机载入并检索 5,000 条虚构发言…","Loading and searching 5,000 fictional turns on this device…");
    store.setAttribute("aria-busy","true");
    const failed=()=>{
      stop();
      refresh(full,"reset");
      el("trail-result").textContent=t("本机未能运行长对话示例。可以查看下方的测试报告。","The browser could not run this example. See the benchmark below.");
    };
    try{
      const job=worker=new Worker(new URL("./story-worker.js",import.meta.url),{type:"module"});
      job.onmessage=event=>{if(worker===job){stop();refresh(event.data,"long");}};
      job.onerror=()=>{if(worker===job)failed();};
      job.postMessage(lang);
    }catch{failed();}
    return;
  }
  const result=action==="reset"?full:runStory(createAgentMemory,lang,{collision:action==="collision",shared:action!=="revoke"});
  refresh(result,action);
}
for(const button of controls)button.addEventListener("click",()=>run(button.dataset.run));
refresh(full,"reset");
document.querySelector(".bridge-controls").hidden=false;
window.addEventListener("pagehide",()=>{stop();clearModal();});
window.addEventListener("pageshow",e=>{if(e.persisted)refresh(full,"reset")});
