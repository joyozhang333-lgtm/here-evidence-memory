import {practice,practiceCopy,openPractice} from "./practice.js";
import {createAgentMemory} from "./agent.js";
import {replay,cards} from "./moments.js";

const zh=document.documentElement.lang==="zh-Hans";
const t=(cn,en)=>zh?cn:en;
const lang=t("zh","en");
const sample=cards[lang];
const el=id=>document.getElementById(id);

const choices=[...document.querySelectorAll("[data-with]")];
const slips=[...document.querySelectorAll("[data-slip]")];
const details=el("source-detail");
const copy=practiceCopy[lang];
let view;
function setAccess(allowed){
  view=openPractice(createAgentMemory,lang,allowed);
  el("piano-reply").textContent=view.reply;
  el("source-count").textContent=view.sources.length===0?t("没有可用记录","No sources"):t(`找到 ${view.sources.length} 条原话`,`${view.sources.length} sources`);
  for(const button of choices){
    button.disabled=false;
    button.setAttribute("aria-pressed",String((button.dataset.with==="yes")===allowed));
  }
  document.querySelector(".file-box").classList.toggle("without",!allowed);
}
choices.forEach(button=>button.addEventListener("click",()=>setAccess(button.dataset.with==="yes")));
slips.forEach((button,i)=>{
  button.disabled=false;
  button.addEventListener("click",()=>{
    // The reader is the person looking back in the first app. The second app only sees granted sources.
    const source=practice[i];
    const shared=view.sources.find(r=>r.sessionId===source.sessionId&&r.turnId===source.turnId);
    el("detail-quote").textContent="“"+(shared?.text??source[lang])+"”";
    el("detail-from").textContent=copy.from+"　"+source.at+"　"+t("第 "+source.turnId+" 轮","Turn "+source.turnId);
    el("detail-state").textContent=!shared?t("你在钢琴教练里能看到这句话。此时日程助手还读不到它。","You can read this in the piano app. The calendar agent cannot access it."):
      i===0?t("这是三月的安排。日程助手也查到了九月那次调整。","This was the plan in March. The calendar agent also found the September change."):
            t("这是最近一次改时间的记录。要不要照这个时间安排明天，还得问你。","This is the latest change on record. Only you can confirm if it still works tomorrow.");
    details.showModal();
  });
});
details.addEventListener("click",event=>{
  if(event.target!==details)return;
  const {top,left,right,bottom}=details.getBoundingClientRect();
  if(event.clientY<top||event.clientY>bottom||event.clientX<left||event.clientX>right)details.close();
});
setAccess(true);

const form=el("try-memory");
const output=el("trial-result");
const input=el("fourth");
const full=el("trial-full");
form.hidden=false;
input.addEventListener("keydown",event=>{
  if(event.key==="Enter"&&!event.isComposing&&!event.shiftKey&&event.keyCode!==229){
    event.preventDefault();form.requestSubmit();
  }
});
form.addEventListener("submit",event=>{
  event.preventDefault();
  const trace=replay(createAgentMemory,lang,3,input.value);
  const match=trace.evidence?.find(x=>x.sessionId==="today");
  output.hidden=false;
  el("trial-title").textContent=trace.skipped?t("这句话没有写入","This entry was skipped"):
    match?t(`读书会话题下，查到 ${trace.evidence.length} 次谈话`,`Found ${trace.evidence.length} conversations under the book club topic`):
    t("这次没有找到新原话","No new quote found");
  el("trial-quote").textContent=match?"“"+match.text+"”":"";
  const partial=match&&input.value.trim()!==match.text;
  full.open=false;
  full.hidden=!partial;
  full.querySelector("p").textContent=partial?input.value:"";
  el("trial-from").textContent=match?sample.apps[match.product]+"　"+t("今天，第 1 轮","Today, turn 1")+
    (partial?t("　原话节选"," · Excerpt"):""):"";
  el("trial-note").textContent=trace.skipped?
    t("这一页会跳过空白、明确要求不记录的话和部分敏感字段。","The demo skips blank text, explicit refusals and some sensitive strings."):
    !match?t("这次查询没有找到可用的新原话。","There was no new source for this search."):
    partial?t("这里只摘出其中一句。还要读完整段话，才能知道你想表达什么。","This is one sentence from a longer message. Check the full turn before interpreting it."):
    match.stance==="uncertain"?t("单看这句话，还不能确定说的是谁、是不是现在的想法。","The quote alone may not tell us whose view this is, or whether it still holds."):
    match.kind==="feeling"?t("这句话里提到了感受。下次聊起上台，还要听听本人那时的感受。","There is a feeling in this entry. Leave room for it to change by the next visit."):
    match.kind==="self-description"?t("这次你这样形容自己。换个时间、换个场合，情况可能不同。","These are your words about yourself on one occasion. Other situations may be different."):
    match.kind==="reflection"?t("这是你今天对这件事的理解。下次回顾时，三月、六月和九月的原话也在。","This records today’s interpretation alongside what you said in March, June and September."):
    match.stance==="withdrawn"?t("这句话收回了先前的说法。接下来怎么打算，留给本人说。","An earlier statement may no longer apply. Let the person say what comes next."):
    match.stance==="tentative"?t("这句话里还有犹豫，助手不能说你已经做了决定。","This sounds tentative. An agent should leave the decision open."):
    trace.next==="use-latest"?t("这是最近一次明确的说法。三月的记录也留着，可以往回查。","This is the latest explicit statement. The March entry remains available."):
    t("原话可以回查。要了解你现在怎么想，助手还得听你今天怎么说。","The words are on record. Your agent should still leave room for a change.");
});
function clear(){
  output.hidden=true;
  full.open=false;
  full.hidden=true;
  full.querySelector("p").textContent="";
  for(const id of ["trial-quote","trial-title","trial-from","trial-note"])el(id).textContent="";
}
input.addEventListener("input",clear);
form.addEventListener("reset",event=>{
  event.preventDefault();clear();input.value="";input.focus();
});
window.addEventListener("pagehide",()=>{clear();input.value=input.defaultValue;});
