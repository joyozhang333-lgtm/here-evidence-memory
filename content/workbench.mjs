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
        <p class="caption">${t("助手如何接上过去，又尊重今天？","What changes when the assistant remembers?")}</p>
        <h2>“${e(copy.user)}”</h2>
      </div>
      <div class="exchange">
        <article class="bench" aria-label="${t("对比三种回复","Compare three replies")}">
        <div class="answer-modes" role="group" aria-label="${t("记忆范围","Available history")}">
          ${modes.map(([id,label])=>`<button type="button" data-memory="${id}" aria-pressed="${id==="all"}" disabled>${label}</button>`).join("")}
        </div>
        <div class="key-reply" aria-live="polite" aria-atomic="true">
          <img src="${prefix}brand/symbol.svg" width="24" height="24" alt="" id="reply-icon">
          <p id="key-reply">${e(found.reply)}</p>
        </div>
        <small>${t("切换记忆范围，比较三种回复。虚构故事，回复为示例。","Change the available history to compare three sample replies to this fictional message.")}</small>
        </article>
    <div class="replies" id="today">
      <p>${t("今天的感受，让用户自己说。","Give the person the next word.")}</p>
      <div class="now-options" role="group" aria-label="${t("今天的回答","Your answer today")}">
        ${copy.follow.map(([line],i)=>`<button type="button" data-now="${i}" aria-pressed="${!i}" disabled>${line}</button>`).join("")}
      </div>
      <div class="key-reply" aria-live="polite"><img alt="" width="23" height="23" src="${prefix}brand/symbol.svg"><p id="today-reply">${copy.follow[0][1]}</p></div>
      <p id="today-effect" hidden aria-live="polite"></p>
      <small>${t("选择「今天不想聊爸爸」，助手会暂停记忆。","Choose “I’d rather not talk about Dad today” to pause memory.")}</small>
    </div>
      </div>
      <details class="behind">
        <summary><span id="inspect-story">${t("核对 3 句原话和出处","Check all three sources")}</span></summary>
      <div class="inspector" id="path">
        <div class="bridge-intro">
          <h2 id="trail-title">${t("只提到钥匙，<br>怎么想起了闹钟？","How did a key lead<br>to an alarm clock?")}</h2>
          <p id="trail-explain">${t("六月那句「钥匙」是线索。沿同一句里的「修表铺」找到二月的旧店，沿「工作台」找到十月修好的闹钟。","“Keys” finds the June message. Two phrases in that one line lead back to February’s repair shop and ahead to October’s workbench.")}</p>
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
      </details>
    </div>
    <dialog id="source-detail" aria-labelledby="detail-heading">
      <div><h2 id="detail-heading">${t("那天说过的话","In their own words")}</h2>
        <form method="dialog"><button id="close-source" aria-label="${t("关闭","Close")}" autofocus>×</button></form></div>
      <p id="detail-from"></p><blockquote id="detail-quote"></blockquote><p id="detail-state"></p>
      <button type="button" id="forget-source">${t("撤回这句，重新查找","Remove this quote and search again")}</button>
    </dialog>
  </section>`;
  return {hero,bridge};
}
