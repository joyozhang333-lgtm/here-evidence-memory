import {memories,story,runStory} from "../site/workbench.js";
import {createAgentMemory} from "../dist/agent.js";

export function workbench({lang,t,go,prefix,link,e}){
  const copy=story[lang];
  const found=runStory(createAgentMemory,lang);
  const {links}=found.match;
  if(found.mode!=="all"||links.length!==2||!copy.phrases.every(p=>links.some(l=>l.phrase===p))||
      runStory(createAgentMemory,lang,{shared:false}).mode!=="limited"||
      runStory(createAgentMemory,lang,{collision:true}).mode!=="clarify")throw Error("Review the untagged case: "+lang);
  const modes=[["none",t("没有记忆","No memory")],["first",t("只记得最初","First chat only")],["all",t("接入忆序","Timeply")]];
  const labels=[copy.phrases[0],t("钥匙","Keys"),t("闹钟","Clock")];
  const pins=memories.map((row,i)=>`<button class="pin" type="button" data-layer="${i}" aria-controls="peek" aria-pressed="${i===1}" disabled>
    <span><time datetime="${row.at}">${copy.dates[i]}</time><b>${e(labels[i])}</b></span><i aria-hidden="true"></i>
  </button>`).join("");
  const hero=`<section class="cover" data-journal>
    <div class="pitch wrap">
      <h1>${t("给 AI 助手<span>加上长期记忆。</span>","Give your agent <span>long-term memory.</span>")}</h1>
      <p>${t("从几千轮对话里找回原话和出处，<span>跟上用户后来的改变。</span>","Find what someone actually said, where they said it and what changed since.")}</p>
      <div class="actions">
        ${link(go("guide/"),t("接入忆序","Get started"),"button")}
        <button class="play" type="button" data-run="long" disabled><svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="9" stroke="currentColor" stroke-width="1.6"/><path d="M8 6.6q0-.6.6-.25l5 3.25q.6.4 0 .8l-5 3.25q-.6.35-.6-.25Z" fill="currentColor"/></svg>${t("试查 5,000 条消息","Try 5,000 messages")}</button>
      </div>
    </div>
    <div class="axis" id="demo">
      <div class="query"><svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="5.8"/><path d="m12.3 12.3 5.4 5.4"/></svg>
        <span>${t("用户说","Message")}</span><q>${e(copy.user)}</q>
      </div>
      <div class="strip" role="group" aria-label="${t("点开任意蓝色记录，查阅原话","Select a blue record to read the source")}">
        <img width="2560" height="757" alt="" src="${prefix}brand/axis.webp" fetchpriority="high">
        ${pins}
      </div>
      <div class="peek" id="peek" aria-live="polite" aria-atomic="true">
        <p id="peek-info">${copy.names[memories[1].product]}   /   ${copy.dates[1]}   /    ${t("第 4 轮","Turn 4")}</p>
        <blockquote id="peek-quote">“${e(found.rows[1].text)}”</blockquote>
        <p id="peek-why"></p>
        <a class="trace" href="#sources">${t("看助手怎样回答","See the agent’s reply")} <span aria-hidden="true">↓</span></a>
      </div>
    </div>
    <noscript><p class="wrap">${t("以下是静态示例。开启 JavaScript 可在本机重新运行检索。","Static example. Enable JavaScript to rerun the search locally.")}</p></noscript>
    <div class="offlink"><a href="${prefix}downloads/timeply-${lang}.html" download data-standalone>${t("下载离线演示 ↓","Download offline demo ↓")}</a></div>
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
  const bridge=`<section class="bridge" id="sources">
    <div class="wrap">
      <div class="story-head">
        <p class="caption">${t("今天，用户发来一句话","A message arrives today")}</p>
        <h2>“${e(copy.user)}”</h2>
      </div>
      <article class="bench" aria-label="${t("对比三种回复","Compare three replies")}">
        <div class="answer-modes" role="group" aria-label="${t("记忆范围","Available history")}">
          ${modes.map(([id,label])=>`<button type="button" data-memory="${id}" aria-pressed="${id==="all"}" disabled>${label}</button>`).join("")}
        </div>
        <div class="key-reply" aria-live="polite" aria-atomic="true">
          <img src="${prefix}brand/symbol.svg" width="24" height="24" alt="" id="reply-icon">
          <p id="key-reply">${e(found.reply)}</p>
        </div>
        <div class="bench-links">
          <a href="#path" id="inspect-story">${t("查看 3 句原话 ↓","See the 3 sources ↓")}</a>
          <small>${t("虚构故事 · 回复为示例","Fictional story · Sample replies")}</small>
        </div>
      </article>
      <div class="inspector" id="path">
        <div class="bridge-intro">
          <h2 id="trail-title">${t("只说了钥匙，<br>怎么想起了闹钟？","How did a key lead<br>to an alarm clock?")}</h2>
          <p id="trail-explain">${t("先找到六月提过「钥匙」的原话。同一句里还有「修表铺」和「工作台」。沿着这两个词，一头找到二月的旧店，一头找到十月修好的闹钟。","“Keys” finds the June message. Two phrases in that one line lead back to February’s repair shop and ahead to October’s workbench.")}</p>
          <div class="bridge-controls" role="group" aria-label="${t("改变检索条件","Try a different history")}" hidden>
            <button type="button" data-run="collision">${t("再加一把钥匙","Add another key")}</button>
            <button type="button" data-run="drop-key" hidden>${t("移除第二把钥匙","Remove second key")}</button>
            <button type="button" data-run="revoke">${t("关闭日记共享","Revoke journal access")}</button>
            <button type="button" data-run="reset" hidden>${t("还原示例","Reset")}</button>
          </div>
          <a class="inline" href="${go('how-it-works/#trail')}">${t("查看检索算法 →","Read the algorithm →")}</a>
        </div>
        <div class="evidence-stack">
          <div class="trail-status" aria-live="polite" aria-atomic="true"><p id="trail-result">${t("找回 3 句原话。点开核对出处，或撤回其中一句。","3 matches. Open a quote to check the source or remove it.")}</p></div>
          <ol class="evidence-notes" id="evidence-notes">${sourceList}</ol>
          <small>${t("浏览器运行开源 SDK。三句话没有预先标注话题。","Your browser runs the open-source SDK. No topic tags were added.")}</small>
        </div>
      </div>
    </div>
    <dialog id="source-detail" aria-labelledby="detail-heading">
      <div><h2 id="detail-heading">${t("那天说过的话","In their own words")}</h2>
        <form method="dialog"><button id="close-source" aria-label="${t("关闭","Close")}" autofocus>×</button></form></div>
      <p id="detail-from"></p><blockquote id="detail-quote"></blockquote><p id="detail-state"></p>
      <button type="button" id="forget-source">${t("撤回这句，重新查找","Remove this quote and search again")}</button>
    </dialog>
  </section>`;
  const today=`<section class="today wrap" id="today">
    <div>
      <h2>${t("记得那时候。<br>也听听今天。","Remember then.<br>Listen now.")}</h2>
      <p>${t("十个月前，你说店开着就像爸爸还在。今天交出钥匙，是难过，还是松了一口气？旧话能解释这家店为什么重要。今天的感受，要听你自己说。","In February, the shop kept your dad close. Today, handing back the keys might bring grief or relief. The history tells us why the shop mattered. Only you can say what it means now.")}</p>
      ${link(go('research/'),t("人会怎么变？看研究依据 →","Why leave room for change? →"),"inline")}
    </div>
    <div class="replies">
      <p>${t("试着换一句今天的回答","Choose what you’d say today")}</p>
      <div class="now-options" role="group" aria-label="${t("今天的回答","Your answer today")}">
        ${copy.follow.map(([line],i)=>`<button type="button" data-now="${i}" aria-pressed="${!i}" disabled>${line}</button>`).join("")}
      </div>
      <div class="key-reply" aria-live="polite"><img alt="" width="23" height="23" src="${prefix}brand/symbol.svg"><p id="today-reply">${copy.follow[0][1]}</p></div>
      <p id="today-effect" hidden aria-live="polite"></p>
      <small>${t("选择「今天不想聊爸爸」，这次回话就跳过记忆检索。查阅次数由本机实测，回复为示例。","Choose “I’d rather not talk about Dad today” to skip retrieval for this reply. Reads are measured locally. Replies are examples.")}</small>
    </div>
  </section>`;
  return {hero,bridge,today};
}
