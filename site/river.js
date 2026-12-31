import {createMemoryStore,createAgentMemory} from "./agent.js";
import {photoReview,photos} from "./linked-story.js";
const lang=document.documentElement.lang==="zh-Hans"?"zh":"en";
const t=(zh,en)=>lang==="zh"?zh:en;
const panel=document.querySelector("[data-river]");
const story=photoReview({createMemoryStore,createAgentMemory},lang);
const local=q=>panel.querySelector(q);
const toggle=local("button"),copy=photos[lang];
const before=toggle.textContent;
function paint(data){
  const on=!!data.pair;
  toggle.setAttribute("aria-pressed",String(on));
  panel.classList.toggle("linked",on);
  toggle.textContent=on?t("解除关联，再查一次","Unlink and search again"):before;
  local("[data-photo-state]").textContent=on?copy.joined:copy.first;
  local("[data-photo-reply]").hidden=!on;
  local("[data-photo-reply]").textContent=on?copy.response:"";
  local("[data-photo-count]").textContent=t(
    "重新登录后，本次查询读取 "+data.reads+" 条原文。"+(on?" 已找回本人两句。":""),
    "After sign-in, this search used "+data.reads+" source reads."+(on?" Both original quotes found.":""));
}
paint(story.inspect());
toggle.disabled=false;
toggle.addEventListener("click",()=>paint(toggle.getAttribute("aria-pressed")==="true"?story.detach():story.connect()));

function setupReplay(root){
  const find=(el,sel)=>el.querySelector(sel);
  const many=(el,sel)=>Array.from(el.querySelectorAll(sel));
  const stories=many(root,"[data-replay-story]");
  const tabs=many(root,"[data-story-button]");
  const announce=s=>{find(root,".proof-sr").textContent=s};
  function responses(panel,decision){
    const ask=find(panel,"[data-replay-decision]");
    if(!ask)return;
    ask.hidden=!!decision;
    for(const box of many(panel,"[data-replay-answer]"))
      box.hidden=box.dataset.replayAnswer!==decision;
    find(panel,"[data-verdict=undo]").hidden=!decision;
  }
  function choose(story,n){
    const options=many(story,"[data-clue]");
    for(const btn of options)btn.setAttribute("aria-pressed",String(Number(btn.dataset.clue)===n));
    const views=many(story,"[data-replay-view]");
    for(const [i,view] of views.entries()){
      view.hidden=i!==n;
      find(view,"details").open=false;
      responses(view,"");
    }
    const focus=find(views[n],".proof-outcome h3,[data-replay-decision] p");
    announce(find(story,"h2").textContent+" "+focus.textContent);
    return views[n];
  }
  tabs.forEach((tab,i)=>{
    tab.addEventListener("click",()=>{
      tabs.forEach((btn,j)=>{
        btn.setAttribute("aria-pressed",String(i===j));
        stories[j].hidden=j!==i;
      });
      choose(stories[i],1);
    });
  });
  stories.forEach(story=>{
    for(const btn of many(story,"[data-clue]"))
      btn.addEventListener("click",()=>choose(story,Number(btn.dataset.clue)));
    for(const next of many(story,"[data-next-clue]")){
      next.addEventListener("click",()=>{
        const opened=choose(story,2);
        find(opened,"[data-verdict=confirmed]").focus({preventScroll:true});
      });
    }
    for(const btn of many(story,"[data-verdict]")){
      btn.addEventListener("click",()=>{
        const panel=btn.closest("[data-replay-view]");
        const decision=btn.dataset.verdict==="undo"?"":btn.dataset.verdict;
        responses(panel,decision);
        const reply=find(panel,decision?"[data-replay-answer]:not([hidden]) p":"[data-replay-decision] p");
        announce(reply.textContent);
        find(panel,decision?"[data-verdict=undo]":"[data-verdict=confirmed]").focus({preventScroll:true});
      });
    }
  });
}
document.querySelectorAll("[data-replay]").forEach(setupReplay);
