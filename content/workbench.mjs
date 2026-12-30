import {memories,story,runStory} from "../site/workbench.js";
import {createAgentMemory} from "../dist/agent.js";

export function workbench({lang,t,go,prefix,link,github,e}){
  const copy=story[lang];
  const found=runStory(createAgentMemory,lang);
  const {links}=found.match;
  if(found.mode!=="all"||links.length!==2||!copy.phrases.every(p=>links.some(l=>l.phrase===p))||
      runStory(createAgentMemory,lang,{shared:false}).mode!=="limited"||
      runStory(createAgentMemory,lang,{collision:true}).mode!=="clarify")throw Error("Review the untagged case: "+lang);
  const primary=t("接入你的 Agent","Get started");
  const action=`<div class="actions">${link(go("guide/"),primary,"button")}${link(prefix+"downloads/meetanew-5000.html",t("试查 5,000 条消息 →","5k chat lab (中文) →"))}</div>`;
  const modes=[["none",t("没有记忆","No memory")],["first",t("只记得最初","First chat only")],["all",t("接入知今","MeetAnew")]];
  const hero=`<section class="cover wrap" data-journal>
    <div class="cover-story">
      <h1>${t("给 AI 助手<br>加上长期记忆。","Give your agent<br>long-term memory.")}</h1>
      <p class="subtitle">${t("隔了几个月，知今也能帮助手找回你说过的话，看见你后来的变化。今天怎么想，还得听你说。","MeetAnew helps your agent find what you said months ago and what changed since. How you feel today is yours to say.")}</p>
      <p class="subtitle">${t("经你同意，换个应用登录同一账号，也能接着聊。","With permission, the conversation can continue across apps on the same account.")}</p>
      ${action}
      <p class="license">${link(github,t("MIT 开源","Open source · MIT"))}<i></i>TypeScript<i></i>MCP</p>
    </div>
    <article class="bench" id="demo" aria-label="${t("修表铺的故事","The repair shop")}">
      <img class="bench-still" src="${prefix}workbench.svg" width="480" height="232" alt="${t("修好的双铃闹钟，旁边是店里的铜钥匙","A repaired alarm clock and an old brass key")}" fetchpriority="high">
      <blockquote class="key-quote">${t("“","“")}${e(copy.user)}”</blockquote>
      <div class="answer-modes" role="group" aria-label="${t("对比三种回复","Compare three replies")}">
        ${modes.map(([id,label])=>`<button type="button" data-memory="${id}" aria-pressed="${id==="all"}" disabled>${label}</button>`).join("")}
      </div>
      <div class="key-reply" aria-live="polite" aria-atomic="true">
        <img src="${prefix}brand/symbol.svg" width="23" height="23" alt="" id="reply-icon">
        <p id="key-reply">${e(found.reply)}</p>
      </div>
      <div class="bench-links">
        <a href="#sources" id="inspect-story">${t("查看 3 句原话 ↓","See the 3 sources ↓")}</a>
        <span>${t("虚构案例，回复为示例","Fictional story · Sample replies")}</span>
      </div>
    </article>
  </section>`;
  function quote(m){
    let s=e(m[lang]);
    for(const word of [...copy.phrases,t("钥匙","keys")]){
      s=s.replace(new RegExp(word,"i"),w=>"<mark>"+w+"</mark>");
    }
    return s;
  }
  const sourceList=memories.map((m,i)=>`<li data-quote="${i}">
      <button type="button" data-source="${i}" disabled aria-haspopup="dialog">
        <small><time datetime="${m.at}">${copy.dates[i]}</time><span>${copy.names[m.product]}</span><span class="source-arrow" aria-hidden="true">↗</span></small>
        <span class="original-words">${quote(m)}</span>
        <span class="sr">${t("查看出处","Source details")}</span>
      </button>
    </li>`).join("");
  const bridge=`<section class="bridge" id="sources"><div class="wrap">
    <div class="bridge-intro">
      <h2>${t("只说了钥匙，<br>怎么想起了闹钟？","How did a key lead<br>to an alarm clock?")}</h2>
      <p>${t("知今先找到六月那句带「钥匙」的话，再沿着「修表铺」和「工作台」，找回二月和十月的两段对话。","The keys appear in June’s chat. Two phrases in that same message lead to February’s repair shop and October’s workbench.")}</p>
      <p>${t("这三句话没有预先打标签。你可以在这里用开源代码重跑一次。","No topic tags were added. Try the open-source search here in your browser.")}</p>
      <div class="bridge-controls" role="group" aria-label="${t("更改查找条件","Try a different history")}" hidden>
        <button type="button" data-run="long">${t("放进 5,000 轮里再找","Try 5,000 turns")}</button>
        <button type="button" data-run="collision">${t("再加一把钥匙","Add a second key")}</button>
        <button type="button" data-run="revoke">${t("关闭日记共享","Revoke journal access")}</button>
        <button type="button" data-run="reset" hidden>${t("还原示例","Reset")}</button>
      </div>
    </div>
    <div class="evidence-stack">
      <ol class="evidence-notes" id="evidence-notes">${sourceList}</ol>
      <div class="trail-status" aria-live="polite" aria-atomic="true">
        <p id="trail-result">${t("找回 3 句原话。点开可以查看时间和来源。","3 sources found. Open a quote to see when and where it was written.")}</p>
        <a class="inline" href="${go('how-it-works/#trail')}">${t("查看检索原理 →","See the retrieval method →")}</a>
      </div>
    </div></div>
    <dialog id="source-detail" aria-labelledby="detail-heading">
      <div><h2 id="detail-heading">${t("那天说过的话","In their own words")}</h2>
        <form method="dialog"><button aria-label="${t("关闭","Close")}" autofocus>×</button></form></div>
      <p id="detail-from"></p><blockquote id="detail-quote"></blockquote><p id="detail-state"></p>
    </dialog>
  </section>`;
  const today=`<section class="today wrap" id="today">
    <div>
      <h2>${t("交了钥匙，一定很难过吗？","Does handing back the keys have to hurt?")}</h2>
      <p>${t("二月，你说店开着，就觉得爸爸还在。十个月过去了，今天交出钥匙的感受，只有你自己知道。","In February, you said that keeping the shop open made it feel like Dad was still there. Ten months later, only you can say what it means to give back the keys.")}</p>
      ${link(go('research/'),t("为什么要给今天留余地 →","Read the research →"),"inline")}
    </div>
    <div class="replies">
      <p>${t("换一句今天的回答，看看助手怎么接。","Choose what you’d say today.")}</p>
      <div role="group" aria-label="${t("今天的回答","Your answer today")}">
        ${copy.follow.map(([line],i)=>`<button type="button" data-now="${i}" aria-pressed="${!i}" disabled>${line}</button>`).join("")}
      </div>
      <div class="key-reply" aria-live="polite"><img alt="" width="23" height="23" src="${prefix}brand/symbol.svg"><p id="today-reply">${copy.follow[0][1]}</p></div>
      <p id="today-effect" hidden aria-live="polite"></p>
      <p class="paused-example">${t("选“今天不想聊爸爸”，助手就暂停查阅。这一轮不把旧话发给模型。下次你自己问起时，仍能查看获准的原话。","Choose “I’d rather not talk about Dad today” and the assistant skips history this turn. If you ask later, it can still look up the messages you chose to share.")}</p>
      <small>${t("查阅次数来自本机运行。回复为示例，实际由接入的 AI 生成。","Your browser checks the lookup count. Replies are illustrative. Your agent writes the answer.")}</small>
      <div class="archive-links">${link(go("tonight/#replies"),t("再试一段。收到独唱邀请，助手该替我回绝吗？ →","Another story. Should my assistant turn down a solo for me? →"),"inline")}</div>
    </div>
  </section>`;
  return {hero,bridge,today};
}
