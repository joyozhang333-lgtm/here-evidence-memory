import {school} from "./school.mjs";
import {crosscheck} from "./crosscheck.mjs";
import {followStory,scaleResult} from "./follow.mjs";
import {annual,privateStory} from "./longitudinal.mjs";
import {readFileSync} from "node:fs";
export const measured=JSON.parse(readFileSync("examples/continuity/observed.json","utf8"));

export function continuityPage(options){
  const {lang,shell,t,e,link,github,prefix,go}=options;
  const title=t("长期记忆实测，AI 怎么跟上用户的改变？","Agent memory that follows a change of mind");
  const description=t("用 5,000 条模拟发言回看一年的教练对话。核对后来更改的目标、分清两次相似的家校谈话，查看私人留言的授权范围。含可复现的 TypeScript 示例。","Explore a year of coaching with 5,000 fictional entries. Follow revised goals, distinguish two visits to school and try a private archive. Run the TypeScript SDK locally.");
  const phases=[
    [t("一月","January"),t("年初定下来的问题","The January check-in"),t("“这次，你说出那个「不」了吗？”","“Did you manage to say no this time?”"),t("用户和教练确认了要练习的目标。应用只保存这次约定所依据的原话编号、日期和来源。","The person and coach agreed on a goal. The app bookmarks the source of that agreement, including its date and original turn.")],
    [t("四月","April"),t("旧提醒停在发送之前","The old prompt stops here"),t("“先给自己十分钟，想想我愿不愿意。”","“I’ll take ten minutes and ask myself what I want.”"),t("应用复核时发现目标换了。读到一条新的原话就能拦下旧提醒，下一次复盘先请本人确认。","The app checks the source and finds a later entry. That first read is enough to stop the stale prompt and ask for a new agreement.")],
    [t("十月","October"),t("同一个「好」，不同的过程","Another yes, a different choice"),t("“十分钟后，我回了个「好」。”","“Ten minutes later, I said yes.”"),t("她有时间查课表，也有机会想一想。至于今天的决定是怎么做的，还得听她自己说。","She checked her calendar and had time to think. Only she can tell us what led to today’s decision.")]
  ];
  const keys=t(["成长日记","跨对话追问","前后隔开","新增故事","跨对话追问","新增故事"],["Growth","Follow-ups","Separated","New stories","Follow-ups","New stories"]);
  const scores=measured.results.map((r,i)=>{
    if(r.pairQuestions!==48||r.combined.maxReads>12||r.provided!==5000)throw Error("Review the paired retrieval table");
    const before=r.base,after=r.combined;
    return `<tr><th scope="row">${keys[i]}<small>${r.background==="mixed"?t("混合背景","Mixed"):t("重复背景","Repetitive")}</small></th><td>${before.complete}</td><td><strong>${after.complete}</strong></td><td>${before.otherFirst} → ${after.otherFirst}</td></tr>`;
  }).join("");
  const detail=`<section id="inspect" class="year-check wrap">
    <div class="year-summary">
      <div class="turns-label">${t("拆开这一次复盘","Inside the review")}</div>
      <h2>${t("当目标变了，<span>上一次的好问题也会过期。</span>","When the goal changes, <span>last month’s question can expire.</span>")}</h2>
      <p>${t("用户确认了两件事，想练习的目标、自己是怎样做决定的。日记和教练分别保留原话。年度回顾应用登录同一账号，获得授权后再来核对。","The person confirmed two subjects, the goal and how they made a choice. The journal and coach keep the sources. A review app can check both after sign-in and permission.")}</p>
    </div>
    <ol class="year-phases">${phases.map(([time,label,line,text])=>`<li><div>${time}</div><h3>${label}</h3><blockquote>${line}</blockquote><p>${text}</p></li>`).join("")}</ol>
    <div class="year-proof" id="outcome" data-check-step="0">
      <div><h3>${t("那天，她最后去接弟弟了吗？","Did she pick him up that day?")}</h3>
        <p>${t("十月，她在日记里写下「十分钟后，我回了个『好』」。十一月还有一句「姐姐说，她这周没去接弟弟」。","In October she wrote, “Ten minutes later, I said yes.” A November entry reads, “My sister said she didn’t pick him up this week.”")}</p>
        <div class="outcome-steps" aria-hidden="true"><i></i><i></i><i></i></div>
        <button data-outcome type="button" disabled>${t("核对十月那天","Check the October pickup")}</button></div>
      <div role="status" aria-live="polite" aria-atomic="true">
        <div data-statement class="turns-label">${t("从 5,000 条发言开始","Start with 5,000 records")}</div>
        <blockquote data-later hidden></blockquote>
        <p data-inspected hidden></p>
        <small data-check-info>${t("先查本人确认的结果记录。接下来，你可以看到她后来补充的话，以及一次影响整段回忆的更正。","Start with owner-confirmed records of the outcome. Then see what happens when she adds a detail and later corrects it.")}</small></div>
    </div>
    <details class="year-code"><summary>${t("怎么区分当时的打算和后来的结果？","How do you tell a plan from an outcome?")}</summary><div>
      <p>${t("如果旧话里只有一句「好」，助手就只能确认她答应了。要知道她后来真的去接了没有，得再找她讲结果的那句原话。忆序把她的打算、实际结果和姐姐的经历分开。她确认两次补充都指十月那天后，助手才按更正后的说法回答。旧话仍可核对。","Her “yes” tells us she agreed. To learn whether she went, look for what she said afterwards. The app tracks her plan, her account of what happened and her sister’s experience separately. The speaker confirms both updates concern October before the newer account can correct the earlier one.")}</p>
      <p>${t("这段演示在本机生成 5,000 条虚构发言。时间索引按应用、主题和发言时间定位最新原话。回顾时先查两个主题的近况，只有发生更新的主题才按原来的编号回读旧话。","The demo creates 5,000 synthetic entries locally. A date index locates the latest turn for each app and topic. The review checks both topics and reopens an earlier source by ID only when a source has changed.")}</p>
      <pre><code>${e(`const topics = ["goal", "choice"]
const review = chat.compare({
  topics, from: januaryMark, maxReads: 4
})
const history = review.read()
if (history?.changed) askOwnerToReview(history)`)}</code></pre>
      <p>${t("应用从后台取回本人确认过的 januaryMark，校验账号、授权版本、登录状态，再读取原话。history 为空时中止。复核只能发现来源变动，具体含义交给本人。","Load januaryMark from trusted server storage after owner approval. Recheck the account, permissions and session. Stop if history is null. A changed source signals a need to ask what changed.")}</p>
      <pre><code>${e(`const check = chat.guard({
  topics, from: januaryMark,
  maxAgeMs: 365 * 86_400_000, maxReads: 2
})
if (!check.isCurrent()) discardDraft()`)}</code></pre>
      <p>${t("应用自行设定复核期限。后台检查只返回状态与读取次数。发送前还要校验用户同意和消息权限。出现插话、改口、退出或撤权，旧结果作废。","Choose a review interval for your product. A background check returns status and a read count. Check permission to send separately. A new message, revision, logout or withdrawal can invalidate the result.")}</p>
    </div></details>
    ${scaleResult(options)}
  </section>`;
  const metrics=`<section id="results" class="year-check wrap">
    <div class="year-summary">
      <div class="turns-label">${t("工程实测 · 0.7.0-rc.4","Engineering results · 0.7.0-rc.4")}</div>
      <h2>${t("没有标记的旧聊天，<span>能找回前后两句吗？</span>","Can we find both quotes <span>without topic labels?</span>")}</h2>
      <p>${t("这里拿掉应用给的主题和回复关系，只留下聊天文字。每组输入 5,000 条，24 个故事各问两种说法。每次最多查 12 条原文，前五条里同时出现原话和后续才计一次。","We remove topic tags and reply links. Each set has 5,000 inputs, 24 stories and two wordings per story. A hit needs the original and the update in the first five results. Each query may open up to 12 sources.")}</p>
    </div>
    <div class="year-data">
      <div><h3>${t("给少见的那句话留个位置","Making room for a rare update")}</h3>
      <p>${t("日常记录很像时，前几条结果可能全是同一件琐事。忆序在压缩索引里先比较候选之间的相似度，适当降低密集重复内容的排序，再打开原文。","On repetitive days, a near-duplicate can fill every result. The optional search compares compact candidates and reduces the weight of dense clusters before it opens the originals.")}</p>
      <p>${t("问本人时，还可以把开头明显在说亲友的候选后移。混合背景的新增故事里，亲友排第一从 3 次降到 0 次，找齐两句仍是 17 次。结果用于核对线索。","For a question about oneself, a second option moves apparent third-person openings down the selected list. On new stories with mixed backgrounds, other-person leads fell from three to zero. Complete pairs stayed at 17.")}</p></div>
      <div><table>
        <caption>${t("每组 48 问 · 找齐两句的次数","Complete pairs out of 48 questions per set")}</caption>
        <thead><tr><th scope="col">${t("题组","Set")}</th><th scope="col">${t("默认","Base")}</th><th scope="col">${t("两项开启","Both on")}</th><th scope="col">${t("他人排第一","Other first")}</th></tr></thead>
        <tbody>${scores}</tbody>
      </table><small>${t("两项均为可选功能。相同故事可在两种背景中出现。内部合成挑战，计数只衡量检索。","Both options are opt-in. Some sets reuse stories with a different background. This internal challenge measures retrieval only.")}</small></div>
    </div>
    <div class="year-actions">
      ${link(prefix+"benchmarks/continuity.json",t("逐组计数与延迟","Counts and latency"),"turns-link")}
      ${link(github+"/tree/codex/initial-release/examples/continuity",t("复现实验 ↗","Reproduce ↗"),"turns-link")}
      ${link(go("research/")+"#continuity",t("设计依据","Design references"),"turns-link")}
    </div>
  </section>
  <section id="start" class="year-ready"><div class="wrap">
    <h2>${t("在你的电脑上复现一次。","Run the check locally.")}</h2>
    <p>${t("Node.js 24，预览版 SDK 和虚构数据。可以断网运行。","Node.js 24, a preview SDK and synthetic records. Runs offline.")}</p>
    <div class="actions">${link(prefix+"downloads/preview/0.7.0-rc.4/timeply-continuity.zip",t("下载示例 ↓","Download example ↓"),"button")}
    ${link(go("guide/"),t("接入指南 →","Quickstart →"),"turns-link")}</div>
  </div></section>`;
  shell("continuity/",title,description,annual(options,true)+detail+crosscheck(options)+school(options)+privateStory(options)+followStory(options,measured)+metrics);
}
