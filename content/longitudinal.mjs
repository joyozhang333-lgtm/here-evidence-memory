import * as api from "../dist/agent.js";
import {plot,walkYear,archiveDemo} from "../site/longitudinal.js";

function lines(){
  // The four waists of the ribbon align with the four dated sources below.
  const path=i=>`M0 ${40-i*.58} Q60 ${40+i*.4} 125 40 C220 ${40-i*1.35} 273 ${40-i*.38} 375 40 C458 ${40+i*1.2} 542 ${40-i*1.65} 625 40 C740 ${40+i*.5} 801 ${40+i*1.3} 875 40 Q943 ${40-i*.38} 1000 ${40+i*.68}`;
  return `<div class="turns-wave" aria-hidden="true"><svg viewBox="0 0 1000 80" preserveAspectRatio="none" fill="none" stroke="currentColor">
    ${Array.from({length:19},(_,i)=>`<path d="${path((i-9)*4)}" opacity="${i===9?.8:.17}"/>`).join("")}
    <path d="${path(-19)}" class="rider"/><path d="${path(16)}" class="rider slow"/></svg>
    ${[0,1,2,3].map(()=>"<i></i>").join("")}</div>`;
}

export function annual({lang,t,e,link,go,prefix},full=false){
  const c=plot[lang],demo=walkYear(api,lang);
  const dates=demo.rows.map((row,i)=>{
    const [a,b]=row.text.split(c.focus[i]);
    if(b===undefined)throw Error("Highlight must appear verbatim");
    return `<li><div class="turns-date"><time datetime="${new Date(row.at).toISOString().slice(0,10)}">${c.months[i]}</time>
    <span>${e(c.apps[row.product])} · ${t("第 "+row.turnId+" 轮","turn "+row.turnId)}</span></div>
    <blockquote>${e(a)}<mark>${e(c.focus[i])}</mark>${e(b)}</blockquote></li>`;
  }).join("");
  const h=full?"h1":"h2";
  const question=lang==="zh"?"我又答应了。<span>这一年白练了吗？</span>":"I said yes again. <span>Did I waste a year?</span>";
  const response=`<div class="turns-answer">
    <div class="turns-option">
      <div class="turns-label">${t("换一句今天的回答","Try a different reply today")}</div>
      <div role="group" aria-label="${t("选择今天的回答","Choose the next turn")}">
      ${c.options.map(([line],i)=>`<button data-today="${i}" type="button" disabled aria-pressed="false">${e(line)}<span aria-hidden="true">↗</span></button>`).join("")}</div>
      <button type="button" class="turns-reset" disabled data-year-reset>${t("重新开始","Start over")}</button>
    </div>
    <div class="turns-conversation" aria-live="polite" aria-atomic="true">
      <div class="turns-extra" hidden><span></span><blockquote></blockquote></div>
      <div class="turns-byline"><img alt="" src="${prefix}brand/symbol.svg" width="18" height="18"> ${t("AI 教练 · 回应示例","AI coach · Example reply")}</div>
      <p data-year-reply>${e(c.initial)}</p>
      <div class="turns-revise" hidden>
        <blockquote>${e(c.revision)}</blockquote>
        <button type="button" data-year-save>${t("确认这条新约定","Confirm this change")}</button>
      </div>
      <p class="turns-fact" data-year-outcome>${t("一月想练习说「不」。四月，目标变成给自己选择的时间。","In January the goal was to say no. In April it became making time to choose.")}</p>
    </div>
  </div>`;
  const note=t("虚构对话。两个主题由用户确认。复盘查了 4 句原话，旧约定另查 1 句。","Fictional conversation with two confirmed topics. The review reads four quotes. Checking the old goal takes one separate read.");
  const footer=full?link("#inspect",t("看原理和实测 ↓","See how it works ↓"),"turns-link"):`<div class="turns-more">
    ${link(go("continuity/")+"#inspect",t("复核旧提醒","Review a reminder"),"turns-link")}
    ${link(go("continuity/")+"#crosscheck",t("两束白桔梗","Two bouquets"),"turns-link")}
    ${link(go("continuity/")+"#school-door",t("门口的两次等待","Two visits to school"),"turns-link")}
    ${link(go("continuity/")+"#archive",t("父亲的留言","Dad’s last message"),"turns-link")}
    ${link(go("continuity/")+"#links",t("退掉的摄影课 →","The canceled class →"),"turns-link")}
  </div>`;
  if(demo.reads!==4||demo.checkReads!==1)throw Error("Review the annual story before publishing");
  demo.close();
  return `<section class="turns wrap" id="year" aria-labelledby="year-title" data-year>
    <div class="turns-intro">
      <p>${t("AI 教练 · 第 12 个月","AI coaching · Month twelve")}</p>
      <${h} id="year-title">“${question}”</${h}>
      <div>${t("先看她这一年说过的四句话。","Read four things she said this year.")}</div>
    </div>
    ${full?`<nav class="turns-jump" aria-label="${t("本页案例","Examples")}">
      ${link("#inspect",t("复核旧约定","Review a goal"))}
      ${link("#crosscheck",t("两束花与两封信","Flowers and letters"))}
      ${link("#school-door",t("门口的两次等待","Two visits to school"))}
      ${link("#archive",t("只在本人打开时查阅","Open on request"))}
      ${link("#links",t("找回后半句","Find an update"))}
      ${link("#results",t("查看实测","Results"))}
    </nav>`:""}
    <div class="turns-map">${lines()}<ol>${dates}</ol></div>
    ${response}
    <div class="turns-note"><small>${note}</small>${footer}</div>
    <noscript><p>${t("启用 JavaScript 可更换后续，在本机运行 5,000 条模拟发言。","Enable JavaScript to try other replies with 5,000 local sample entries.")}</p></noscript>
  </section>`;
}

export function privateStory({lang,t,e}){
  const c=plot[lang],demo=archiveDemo(api,lang);
  if(demo.listen()!==0||demo.show().reads!==1||demo.revoke()!==0)throw Error("Review archive demo");
  demo.close();
  return `<section class="evening" id="archive" data-archive aria-labelledby="archive-title">
    <div class="wrap">
      <div class="evening-head"><div class="turns-label">${t("倾诉陪伴 · 一条语音的文字记录","Companionship · A saved voice note")}</div>
      <h2 id="archive-title">${t("“替我记着。<br>等我想听了，<br>我自己来找。”","“Keep it for me.<br>I’ll ask for it<br>when I’m ready.”")}</h2>
      <p>${t("她把爸爸最后一条语音的文字留在日记里，设置为「由我打开」。几个月后，她登录同一账号下的陪伴应用。","She saved a transcript of her father’s last voice note in her journal and chose to open it herself. Months later, she signs in to a companion app on the same account.")}</p>
      </div>
      <div class="evening-box">
        <div class="evening-today">${t("今天 · 陪伴应用","Today · Companion app")}</div>
        <blockquote>${e(c.trigger)}</blockquote>
        <div class="evening-answer"><small>${t("回应示例","One possible reply")}</small><p>${e(c.now)}</p></div>
        <div class="evening-log" aria-live="polite" aria-atomic="true">
          <small data-archive-count>${t("自动检索读取了 0 句旧话","Automatic lookup read 0 past quotes")}</small>
          <blockquote data-archive-text hidden></blockquote>
          <p data-archive-note>${t("同样提到过桥和路滑，这次对话仍然只用眼前这句话。","Even a direct match on “bridge” and “slippery” leaves the archive closed.")}</p>
        </div>
        <div class="evening-actions">
          <button type="button" disabled data-archive-show>${t("我想读那条留言","Read the note")}</button>
          <button type="button" disabled data-archive-remove>${t("撤回日记授权","Revoke journal access")}</button>
          <button type="button" hidden data-archive-reset>${t("重新体验","Start over")}</button>
        </div>
      </div>
    </div>
    <div class="wrap evening-about">${t("合成示例。开关作用于整个记忆空间，应用将这条留言单独保存。本人查阅的内容只在页面显示。","Synthetic example. The setting covers a whole space. This app gives the note a space of its own. A private view is shown only on screen.")}</div>
  </section>`;
}
