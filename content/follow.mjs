import * as api from "../dist/agent.js";
import {photos,photoReview} from "../site/linked-story.js";
import {readFileSync} from "node:fs";
const cases=JSON.parse(readFileSync("examples/continuity/stories.json","utf8"));
export const scale=JSON.parse(readFileSync("examples/continuity/scale.json","utf8"));

export function followStory({t,lang,link,prefix,e},measured){
  const p=photos[lang],story=photoReview(api,lang);
  if(!photos.zh.text.every((line,i)=>line===cases[19][i])||story.inspect().pair||!story.connect().pair||story.detach().pair)throw Error("Check sample relationship");
  const scores=measured.assisted.filter(r=>r.description==="additional"&&r.background==="mixed");
  const [clean,busy]=scores;
  if(!clean||clean.dense||!busy.dense||clean.readMax!==12||clean.seeds!==17||clean.any!==42||busy.any!==38)throw Error("Check confirmed link results");
  const proof=[
    [clean.seeds,t("仅看前五条","First five leads")],
    [clean.any,t("沿已确认的关联回查","Follow confirmed links")],
    [busy.any,t("再加大量其他关联","Add distractor groups")]
  ].map(([n,label],i)=>`<div><div>${label}<strong>${n} / 48</strong></div><meter min="0" max="48" value="${n}" aria-label="${label}">${n}</meter></div>`).join("");
  return `<section id="links" class="river year-check wrap" data-river>
    <div class="year-summary">
      <div class="turns-label">${t("个人助手 · 重新找到后半句","Personal agents · Finding the follow-up")}</div>
      <h2>${t("她退了课。<br>交朋友的事，后来呢？","She got a refund. <br>Did she meet anyone?")}</h2>
      <p>${t("“我付钱的摄影课后来还上了吗？”","“What happened with the photography class I paid for?”")}</p>
    </div>
    <div class="river-demo">
      <ol>${p.text.map((line,i)=>`<li><div>${t(["教练 · 3 月 2 日","日记 · 3 月 23 日","日记 · 4 月 6 日"],["Coach · Mar 2","Journal · Mar 23","Journal · Apr 6"])[i]}</div><blockquote>${e(line)}</blockquote></li>`).join("")}</ol>
      <div class="river-answer">
        <div class="turns-label">${t("本人核对","Owner review")}</div>
        <div aria-live="polite" aria-atomic="true">
          <p data-photo-state>${e(p.first)}</p>
          <blockquote data-photo-reply hidden></blockquote>
          <small data-photo-count></small>
        </div>
        <button type="button" disabled aria-pressed="false">${t("把前两句关联起来，再查一次","Link the first two quotes and search again")}</button>
      </div>
    </div>
    <small class="river-caption">${t("虚构示例。点击代表本人确认前两句属于同一件事。三条原话在浏览器中按「摄影课」字面查找，上述次数只计登录后这次查找和回读。","Fictional example. Click to confirm the first two quotes concern one event. The browser searches three entries for “photography class”. Read counts cover the new search and lookup after sign-in.")}</small>
    <div class="year-data river-score">
      <div><h3>${t("只确认一次，换个问法也能找回来吗？","What happens when the wording changes?")}</h3>
        <p>${t("另做一组 5,000 条输入的语义检索实验。24 个新故事各问两遍。模拟用户在存入时确认每一对关联，提问时只给自然语言，不提供主题编号。","In a separate semantic test, we ask twice about each of 24 new stories in 5,000 inputs. We simulate confirming each pair when saving it. At query time the agent gets only a question.")}</p>
        <p>${t("每次先读最多 8 条原文，选出 5 条线索。沿其中最多两个已确认主题回查，总共不超过 12 条。没有再问模型。","Inspect up to eight sources for five leads. Reopen up to two previously linked topics, staying within 12 total reads. Following links requires no extra model call.")}</p>
      </div>
      <figure><figcaption>${t("48 道题，找齐两句的次数","Questions with both quotes recovered")}</figcaption>${proof}
        <small>${t("混合背景。最后一组将其余记录也按每八条分组，增加干扰。","Mixed history. The stress control groups the other records into sections of eight to create competing links.")}</small></figure>
    </div>
    <details class="year-code"><summary>${t("怎样解读 42 / 48","Reading the 42 / 48 result")}</summary>
      <div><p>${t("42 次找到正确的一对，其中 41 次排第一。这个实验测量已知关联能帮助找回多少原话。建立正确关联的工作已经由模拟用户完成。","The correct pair appeared 42 times, 41 in the first position. This measures the benefit of links that a simulated account holder has already confirmed.")}</p>
      <p>${t("另一组 24 道问题在记录中没有答案，例如「河边的鸟是哪种候鸟」。其中 10 道仍找到了看似相关的原话。因此结果用于本人查阅。回答鸟的种类需要另外的证据。","Of 24 further questions with no answer in the stories, 10 still surfaced review candidates. The pair says nothing about which species the birdwatcher saw. A separate source would be needed.")}</p>
      ${link(prefix+"benchmarks/continuity.json",t("下载检索实验数据 ↓","Retrieval data ↓"),"turns-link")}</div>
    </details>
  </section>`;
}

export function scaleResult({lang,t,link,prefix}){
  const zh=scale.rows.filter(r=>r.lang==="zh");
  if(zh.length!==4||scale.trials!==11||zh.some(r=>r.contract.compareReads!==4||r.contract.guardReads!==1||r.observations.length!==scale.trials))throw Error("Verify database runs");
  const tks=scale.tokens.counts[lang];
  const rows=zh.map(({records,medians:m})=>`<tr><th scope="row">${records.toLocaleString("en-US")}</th><td>${(m.sqliteBytes/1e6).toFixed(2)} MB</td><td>${m.reopenAndCompareMs.toFixed(3)} ms</td><td>${m.warmMedianMs.toFixed(3)} ms</td></tr>`).join("");
  return `<details class="year-code year-scale" id="scale">
    <summary>${t("把同一次复盘放进 10 万条发言","Run the review against 100,000 entries")}</summary>
    <div><p>${t("两个主题，各有一条当初和一条最近的记录。中间继续写入同一批主题。模拟三款应用登录，在本机关闭再重开加密 SQLite。每个规模独立跑了 11 次，每次复盘仍只读 4 句。","Two topics, each with a prior and a latest entry. More check-ins go into those same topics. Three simulated apps reopen an encrypted SQLite store. The comparison reads four sources in every run. Each size has 11 independent runs.")}</p>
      <table><caption>${t("中文短发言 · 每档取中位数","Short Chinese entries · Medians per size")}</caption>
      <thead><tr><th scope="col">${t("条数","Entries")}</th><th scope="col">${t("含索引","Disk¹")}</th><th scope="col">${t("重开并查阅","Reopen + read")}</th><th scope="col">${t("再次查阅","Warm")}</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <p>${t("Apple M2，Node.js 24。存储含索引。再次查阅取每次重开后 30 次查询的中位数，再在 11 轮间取中位数。未计算联网、生成回答和建索引的时间。","Apple M2, Node.js 24. ¹ Disk includes the index. Warm times are the median of 11 medians of 30 queries. No network, generation or index construction is included in the lookup.")}</p>
      <p>${t("每天都在写新记录怎么办？给常用主题开启 <code>liveTopics</code>，新原话和它的时间索引一起保存。两个连接轮流导入 5,000 条记录的模拟中，重登后只读两条就能查到首尾。若某个旧版本漏记了索引，先补查缺口，预算不足就暂停。","For daily updates, <code>liveTopics</code> commits date pointers alongside each new record. Two simulated clients alternated imports of 5,000 entries. A new connection read two quotes to verify the first and last. If an older client leaves a gap, the reader inspects it or stops at the budget.")}</p>
      <p>${t("复核和本人浏览都不调用语言模型。若把示例中的原话、日期和本地编号整理成 JSON，新旧目标两句共 "+tks.goalPair+" 个 token，全部四句共 "+tks.allFour+" 个。按 o200k_base 计算，只计记忆部分。","Checking and viewing require no language model. Packaging the English goal pair with dates and local reference numbers in JSON would take "+tks.goalPair+" tokens, or "+tks.allFour+" for all four quotes. Counts cover only that payload, using o200k_base.")}</p>
      ${link(prefix+"benchmarks/continuity-scale.json",t("查看 55 次独立运行的记录 ↓","All 55 runs ↓"),"turns-link")}</div>
  </details>`;
}
