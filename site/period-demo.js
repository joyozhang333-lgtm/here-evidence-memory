import {createAgentMemory} from "./agent.js";
import {encounters} from "./encounters.js";
import {readMoment} from "./periods.js";
const root=document.querySelector("[data-period]");
const lang=document.documentElement.lang==="zh-Hans"?"zh":"en";
const item=encounters.find(i=>i.id===root.dataset.period);
const actions=[...root.querySelectorAll("[data-moment]")];
const rows=[...root.querySelectorAll(".period-lines>div")];
function change(selected){
  const result=readMoment(createAgentMemory,item,lang,selected.dataset.moment);
  for(const el of actions)el.setAttribute("aria-pressed",String(el===selected));
  for(const [i,row] of rows.entries()){
    const entry=result.rows[i];
    row.hidden=!entry;
    row.querySelector("blockquote").textContent=entry?.text??"";
  }
  root.querySelector(".period-lines span").hidden=result.rows.length!==0;
  root.querySelector("[data-response]").textContent=result.response;
}
for(const action of actions)action.addEventListener("click",()=>change(action));
change(actions[1]);
root.querySelector('[role="group"]').hidden=false;
