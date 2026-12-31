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
