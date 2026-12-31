import {createMemoryStore,createAgentMemory} from "./agent.js";
import {plot,walkYear,archiveDemo} from "./longitudinal.js";
const api={createMemoryStore,createAgentMemory};
const lang=document.documentElement.lang==="zh-Hans"?"zh":"en";
const brief=(zh,en)=>lang==="zh"?zh:en;
const c=plot[lang];

function conversations(box){
  const find=q=>box.querySelector(q);
  const options=[...box.querySelectorAll("[data-today]")];
  const reset=find("[data-year-reset]"),current=find(".turns-extra"),reply=find("[data-year-reply]");
  const fact=find("[data-year-outcome]"),initial=fact.textContent;
  const revise=find(".turns-revise"),save=find("[data-year-save]");
  const panel=find(".turns-conversation");
  const inspect=document.querySelector("[data-outcome]");
  const status=document.querySelector("[data-inspected]");
  let demo,edited=false;
  function load(){return demo??=walkYear(api,lang)}
  function update(btn){
    for(const b of options)b.setAttribute("aria-pressed",String(b===btn));
    reset.disabled=!btn;
    if(!matchMedia("(prefers-reduced-motion: reduce)").matches&&panel.animate){
      panel.animate([{opacity:.7,transform:"translateY(4px)"},{opacity:1,transform:"none"}],{duration:225,easing:"ease-out"});
    }
  }
  function clear(){
    demo?.close();
    edited=false;
    demo=undefined;
    current.hidden=true;
    current.querySelector("span").textContent="";
    current.querySelector("blockquote").textContent="";
    revise.hidden=true;
    reply.textContent=c.initial;
    fact.textContent=initial;
    update(null);
  }
  for(const [i,b] of options.entries()){
    b.disabled=false;
    b.addEventListener("click",()=>{
      if(edited)clear();
      const turn=load().present(i);
      current.hidden=false;
      current.querySelector("span").textContent=turn.line;
      current.querySelector("blockquote").textContent=turn.detail;
      reply.textContent=turn.response;
      revise.hidden=i!==2;
      fact.textContent=i===2?brief("她可以重写下一次复盘的约定。","She can choose a new starting point for next time."):
        brief("这一轮只听她刚刚补充的话。","This reply uses only what she just added.");
      update(b);
    });
  }
  save.addEventListener("click",()=>{
    const state=load().revise();
    edited=true;
    current.querySelector("span").textContent=brief("已确认新约定","New agreement confirmed");
    current.querySelector("blockquote").textContent=state.latest.text;
    revise.hidden=true;
    reply.textContent=c.next;
    fact.textContent=brief("旧提醒已拦下。复核读取 "+state.checkReads+" 句，查看新旧约定与上一次选择共 "+state.reads+" 句。",
      "The old reminder was stopped after "+state.checkReads+" read. Comparing the agreements and the last decision took "+state.reads+" reads.");
    update(options[2]);
    reset.focus({preventScroll:true});
  });
  reset.addEventListener("click",()=>{clear();options[0].focus({preventScroll:true})});
  if(inspect){
    const proof=inspect.closest(".year-proof");
    const step=proof.querySelector("[data-statement]");
    const quote=proof.querySelector("[data-later]");
    const info=proof.querySelector("[data-check-info]");
    const first=[inspect.textContent,step.textContent,info.textContent];
    let run,branch;
    inspect.disabled=false;
    inspect.addEventListener("click",()=>{
      const n=Number(proof.dataset.checkStep);
      if(n===0){
        run=walkYear(api,lang);
        const result=run.proof();
        branch=run.outcome();
        step.textContent=brief("第一次核对 · 结果未知","First check · Outcome unknown");
        status.textContent=brief("本人确认的结果有 "+result.found+" 条。她答应了。后来有没有去，还得问她。",
          result.found+" confirmed outcomes. She said yes. Ask her what happened next.");
        status.hidden=false;
        info.textContent=brief("姐姐在说自己的事，不能替她回答。","Her sister’s experience can’t answer this question.");
        inspect.textContent=brief("读她 12 月 8 日的补充","Read her December 8 update");
      }else if(n===1){
        const result=branch.report();
        step.textContent=brief("12 月 8 日 · 日记","Dec 8 · Journal");
        quote.textContent=result.text;
        quote.hidden=false;
        status.textContent=brief("待发的提问「说起十月，你先想起了那颗糖。当时心里是什么滋味？」","A draft asks, “When you think of October, you remember that sweet. How did it feel to get it?”");
        info.textContent=brief("这条草稿依赖她对十月那天的回忆。还没有发送。","The unsent question relies on her account of October.");
        inspect.textContent=brief("再读两天后的更正","See her correction two days later");
      }else if(n===2){
        const result=branch.correct();
        step.textContent=brief("12 月 10 日 · 教练对话","Dec 10 · Coaching");
        quote.textContent=result.text;
        status.textContent=brief("旧草稿已拦下。可以接着问「后来没去成，会影响你怎么看当时那个『好』吗？」",
          "Old draft stopped. A new question might be, “Does missing the pickup change how you feel about saying yes?”");
        info.textContent=brief("发送前复核 "+result.guardReads+" 句。本人对照更正前后，共查 "+result.reads+" 句。",
          "The pre-send check read "+result.guardReads+" quote. Comparing both accounts took "+result.reads+" reads.");
        inspect.textContent=brief("从头再看","Start again");
        run.close();
        run=branch=undefined;
      }else{
        quote.hidden=status.hidden=true;
        quote.textContent=status.textContent="";
        [inspect.textContent,step.textContent,info.textContent]=first;
      }
      proof.dataset.checkStep=String((n+1)%4);
    });
  }
}

function archive(box){
  const find=q=>box.querySelector(q);
  const show=find("[data-archive-show]"),remove=find("[data-archive-remove]"),reset=find("[data-archive-reset]");
  const text=find("[data-archive-text]"),help=find("[data-archive-note]"),counter=find("[data-archive-count]");
  const intro=help.textContent;
  let demo;
  function start(){
    demo?.close();
    demo=archiveDemo(api,lang);
    const count=demo.listen();
    text.hidden=reset.hidden=true;
    text.textContent="";
    show.hidden=remove.hidden=show.disabled=remove.disabled=false;
    help.textContent=intro;
    counter.textContent=brief("自动检索读取了 "+count+" 句旧话","Automatic lookup read "+count+" past quotes");
  }
  show.addEventListener("click",()=>{
    const {text:quote,reads}=demo.show();
    text.textContent=quote;
    text.hidden=false;
    show.hidden=true;
    counter.textContent=brief("本人打开 · 日记 · 3 月 11 日 · "+reads+" 句","Opened by you · Journal · Mar 11 · "+reads+" quote");
    help.textContent=brief("你可以在这里读。它仍然不会自动进入下一次对话。","This note stays out of the next automatic reply.");
    remove.focus({preventScroll:true});
  });
  remove.addEventListener("click",()=>{
    const count=demo.revoke();
    text.hidden=show.hidden=remove.hidden=true;
    text.textContent="";
    counter.textContent=brief("已撤回 · 再次查阅读到 "+count+" 句","Access withdrawn · "+count+" quotes on a new lookup");
    help.textContent=brief("这条留言已从共享空间删除。再次授权也不会自动恢复。","The note was deleted from the shared space. Granting access again won’t restore it.");
    reset.hidden=false;
    reset.focus({preventScroll:true});
  });
  reset.addEventListener("click",()=>{start();show.focus({preventScroll:true})});
  start();
}

const box=document.querySelector("[data-year]");
if(box)conversations(box);
const notes=document.querySelector("[data-archive]");
if(notes)archive(notes);
