import {readFileSync} from "node:fs";
const run=JSON.parse(readFileSync(new URL("../examples/return-visit/story.json",import.meta.url)));

// A folded ribbon between the two selected originals. The centre recedes
// if the selected application cannot open the pair.
function bridge(){
  const cords=Array.from({length:40},(_,i)=>{
    const a=(i-19.5)/19.5;
    const rise=(96*Math.sin(a*1.55)).toFixed(2),turn=(71*Math.cos(a*1.55)).toFixed(2);
    return `<path d="M-132 0 C-97 ${-rise} -73 ${-turn} 0 ${-a*15} S97 ${rise} 132 0"/>`;
  }).join("");
  return `<svg class="visit-bridge" aria-hidden="true" viewBox="-156 -87 312 174" width="312" height="174" fill="none" stroke="currentColor">
    <path opacity=".33" stroke-dasharray="2 4" d="M-156 0H156M-132 -75V75M132 -75V75M0 -80V80"/>
    <path opacity=".62" d="M-138 -66h12m-6 -6v12M126 66h12m-6 -6v12"/>
    <g class="visit-strands" stroke-width=".69">${cords}</g>
    ${[-132,132].map(x=>`<g transform="translate(${x} 0)"><circle class="visit-halo" r="19" stroke-width=".85"/><circle r="10" fill="var(--paper)" stroke-width=".8"/><circle r="4.7" fill="currentColor"/></g>`).join("")}
  </svg>`;
}
export function returnVisit({t,e,github,trace,letter,a,b,text,origin}){
  const data=run.stories.find(r=>r.question===trace.question);
  if(run.messages!==5000||data.sources.join(",")!==[a,b].join(",")||data.choices.length!==3)
    throw Error("Run the cross-product return example first");
  const headline=letter?t("女儿把信还给了我。","She gave the letter back."):t("今年，她又想送花了。","Another birthday.");
  const today=letter?t("她把信放在我手上，没说话。我也没问她读了没有。","She put it in my hand without a word. I didn’t ask if she’d read it."):
    t("今年我想把花送给他。你会觉得我又退回去了吗？","This year I want to send him flowers. Do you think I’m going backwards?");
  const response=letter?t("你们当时约好，谁都不追问。她把信放在你手上时，你心里有什么话？","You’d agreed not to press each other. When she placed the letter in your hand, what did you most want to say?"):
    t("我不会凭花寄给谁来判断。上次你把地址改成自己的办公室时，最在意的是什么？今年呢？","I wouldn’t judge that by who gets the flowers. What mattered most when you changed the address to your office? What matters this time?");
  const current=letter?t("她把信放在你手上，那一刻你有什么感受？","What was it like when she placed the letter in your hand?"):
    t("光凭你想送花，我不会这么判断。你说的「退回去」，是回到怎样的日子？","Wanting to send flowers doesn’t tell me that. When you say “going backwards,” what time are you thinking of?");
  const pick=t(["只看这一次","只留给日记","日记和个人助手都可以"],["This time only","Journal only","Journal and assistant"]);
  const products=t(["日记","个人助手"],["Journal","Assistant"]);
  const sentence=letter?t("原本约好念给女儿听的信，后来进了她的抽屉。两个人约好，都不问什么时候拆。","The letter they planned to read went into her desk. They agreed not to ask when it would be opened."):
    t("她想给前夫订生日花，最后把花寄给了自己。","She meant to send her ex birthday flowers. In the end she sent them to herself.");
  return `<div class="proof-start visit-intro" id="${letter?"return-letter":"return-visit"}" data-visit-intro hidden>
    ${bridge()}
    <h2>${headline}</h2><p>“${today}”</p>
    <button type="button" data-visit-back>← ${letter?t("回看两封信","Back to the letters"):t("回看两束花","Back to the flowers")}</button>
  </div>
  <div class="proof-sheet visit-sheet" data-visit-sheet hidden>
    <div class="visit-permission" data-visit-options>
      <small>${t("先选回看范围 · 模拟操作","Choose where to keep the link")}</small>
      <h3 tabindex="-1">${t("下次，在哪里回看这两句？","Who can reopen the pair next time?")}</h3>
      <p>${sentence}</p>
      <div class="visit-buttons" role="group" aria-label="${t("模拟选择回看范围","Simulate a sharing choice")}">
      ${data.choices.map((choice,i)=>{
        const {notebook,planner,companion}=choice.reads;
        if(companion||!choice.originalsRetained||Object.values(choice.after).some(Boolean)||
          notebook!==(i?2:0)||planner!==(i===2?2:0))throw Error("Unexpected product read");
        return `<button type="button" data-visit-choice="${i}" data-journal="${notebook}" data-assistant="${planner}">${e(pick[i])}<span aria-hidden="true">↗</span></button>`;
      }).join("")}</div>
    </div>
    <div class="visit-login" data-visit-login hidden>
      <small data-visit-label></small>
      <div class="visit-products" role="group" aria-label="${t("模拟再次登录","Simulate signing in again")}">
        ${products.map((s,i)=>`<button type="button" data-visit-as="${i?"assistant":"journal"}" aria-pressed="false">${e(s)}</button>`).join("")}
      </div>
      <h3 tabindex="-1" data-visit-count></h3>
      <div data-visit-quotes hidden>
        <div class="proof-rail">${[a,b].map(id=>`<div class="proof-quote"><small>${origin(id)}</small><blockquote>“${text(id)}”</blockquote></div>`).join("")}</div>
        <small>${t("今天的回应示例","Example reply today")}</small><p>${response}</p>
      </div>
      <div data-visit-alone hidden>
        <p data-visit-reason></p>
        <small>${t("只听今天这句话 · 回应示例","Example using only today’s message")}</small><p>${current}</p>
      </div>
      <div class="visit-actions">
        <button type="button" data-visit-reset>${t("重新选择","Choose again")}</button>
        <button type="button" data-visit-remove>${t("从日记解除关联","Unlink in Journal")}</button>
      </div>
    </div>
    <div class="visit-foot">${t("虚构账号实测回放。日期为发言日，选择只在本页生效。","Replay with a fictional account. Dates mark messages. Choices stay on this page.")} <a href="${github}/tree/codex/initial-release/examples/return-visit">${t("查看代码","Code")} ↗</a></div>
  </div>`;
}
