import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createAgentMemory} from "../dist/agent.js";
import {practice} from "../site/originals.js";

const study=JSON.parse(readFileSync(new URL("../site/benchmarks/originals.json",import.meta.url)));
assert.equal(study.modelCalls,0);
assert.equal(study.modelTokens,0);
assert.equal(study.runs.length,18);
for(const run of study.runs){
  assert.equal(run.scan.readCount,run.n);
  assert.equal(run.indexed.readCount,2);
  assert.equal(run.indexed.latestReads,1);
  assert.equal(run.scan.displayBytes,run.indexed.displayBytes);
  assert.equal(run.scan.bounded,"refine");assert.equal(run.indexed.bounded,"show");
}
function range(select,digits=2){
  const v=study.runs.filter(r=>r.n===100000&&r.products===3).map(select);
  assert.equal(v.length,3);
  return [...new Set([Math.min(...v),Math.max(...v)].map(x=>x.toFixed(digits)))].join("–");
}
const warm=range(r=>r.indexed.warm.p50Ms),cold=range(r=>r.indexed.firstMs);
const p95=range(r=>r.indexed.warm.p95Ms,3),scan=range(r=>r.scan.warm.p50Ms,0);
const cost=range(r=>r.plus.ms/1000);
const size=range(r=>(r.plus.fileBytes-r.base.fileBytes)/1024,0);
const esc=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");

export function originalsChapter({lang,t,section,github,link}){
  const session=practice(createAgentMemory,lang);
  const pair=session.select("both"),all=session.select("all");
  assert.deepEqual([pair.at(0),pair.at(-1)],[all[0],all[2]]);
  assert.equal(all.length,3);
  assert.deepEqual(session.select("off"),pair);
  session.close();
  const states=[
    ["both",t("只看首尾","First and last"),t("一月和十一月，她说了同一句话。单看这两句，能说她每周都练琴吗？","She said the same thing in January and November. Does that mean she practised every week?")],
    ["all",t("看看中间","In between"),t("五月，她说要停一阵。十一月又想留出周三。她后来练了几次，这里没有说。","In May she planned a pause. By November she wanted her Wednesdays back. The notes don’t say how often she played.")],
    ["off",t("撤回日记","Revoke journal"),t("日记已停止共享。旧的查看请求也已失效。现在只能引用两次安排，不能再拿日记里的原因回答。","The journal stopped sharing. The previous view expired. Only two scheduling requests remain available. The reason for the break is no longer in scope.")]
  ];
  const buttons=states.map(([key,title])=>`<label><input name="originals" type="radio" value="${key}">${esc(title)}</label>`).join("");
  const notes=states.map(([key,,copy])=>`data-${key}="${esc(copy)}"`).join(" ");
  const rendered=all.map(row=>`<li><small>${esc(session.mark(row))}</small><p>${esc(row.text)}</p></li>`).join("");
  return section("originals",t("本人查看　·　不调用模型","Source viewer · No model call"),
    t("改过两回主意，还能看到中间那次吗？","What happened between two Wednesdays?"),
    t("只读头尾，会以为她一直在练琴。点“看看中间”，就能回看目前仍获授权的原话、日期和出处。只给本人看，不用发给大模型。","You can read your own messages without calling a model. The viewer shows the original words, dates and sources. Open the intervening weeks to find what changed."),
    `<div class="gift original-sample">
      <h3>${t("她一直都在练琴吗？","Can the assistant still explain the break in violin practice after diary access is revoked?")}</h3>
      <fieldset class="choices" disabled hidden><legend class="sr">${t("选择可见的原话","Choose which sources are visible")}</legend>${buttons}</fieldset>
      <div aria-live="polite" aria-atomic="true">
        <ol data-original-list>${rendered}</ol>
        <p data-original-note ${notes}>${esc(states[1][2])}</p>
      </div>
      <button class="share" type="button" data-original-reset hidden>${t("重置这个例子","Reset example")}</button>
      <small>${t("虚构账号，在本页运行。日程助手、日记和陪伴助手最初均已获准共享。","This fictional account starts with three approved apps. Choose Revoke journal. The other two apps can still show the schedule, but the reason for the break is no longer available.")}</small>
    </div>
    <p>${link((lang==="zh"?"../../zh/":"../")+"tonight/",t("两句话完全没提到同一个词，也能连起来吗？亲自选一次 →","What if two messages have no words in common? Connect them yourself →"),"inline")}</p>
    <h3>${t("只看最早和最近两句，十万条要读几条？","After 100,000 messages, how do you find the earliest and latest?")}</h3>
    <p>${t("另做了一个测试。三款应用在同一主题下存了十万条练琴短句。建好索引，关掉数据库再打开，查首尾只读两条原文，查最近一句只读一条。直接把原话显示给本人，没有发送模型请求。","In a separate test, three apps saved 100,000 short practice notes on one known topic. With a date index, the first lookup after reopening the database read two originals for both ends and one for the latest. It displayed them directly, with no model request.")}</p>
    <dl class="original-stats">
      <div><dt>${t("重开后首次查询","First view after reopen")}</dt><dd>${cold} ms</dd></div>
      <div><dt>${t("后续查询中位数","Warm median")}</dt><dd>${warm} ms</dd></div>
      <div><dt>${t("后续查询第 95 百分位","Warm p95")}</dt><dd>${p95} ms</dd></div>
      <div><dt>${t("未建首尾索引的中位数","Median without date pointers")}</dt><dd>${scan} ms</dd></div>
    </dl>
    <p>${t("在 Apple M2 上用加密 SQLite，三次独立建库。完整索引构建花了 "+cost+" 秒，数据库比只有检索索引时多 "+size+" KiB。这里预先知道主题，用户也指明要看哪一端。自由提问、找原因、理解情绪都不能套用这组数字。","Three encrypted SQLite builds on an Apple M2. Building the full index took "+cost+" s. Database files grew by "+size+" KiB over a search-only index. The topic and requested dates were known. These timings don’t measure open-ended recall or interpretation.")}</p>
    <div class="sources">${link(github+"/blob/v0.6.3/docs/originals.md",t("接入与复测","Integration and protocol"))}${link((lang==="zh"?"../../":"../")+"benchmarks/originals.json",t("18 组原始数据","18 measurement runs"))}</div>`);
}
