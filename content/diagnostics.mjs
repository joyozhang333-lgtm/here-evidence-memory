import {verification} from "./verification.mjs";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";

const report=JSON.parse(readFileSync("site/benchmarks/evaluation.json","utf8"));
export {report,diagnostics};
function diagnostics({t,lang,section,github,link}) {
  const {english,translated,englishQuestions,chineseQuestions,life,storage}=report;
  const rows=[
    [t("英语提问，英文记录","English questions and sources"),english],
    [t("中文提问，中文译文","Chinese questions and sources¹"),translated],
    [t("英语提问，中文译文","English questions, Chinese sources¹"),englishQuestions],
    [t("中文提问，英文记录","Chinese questions, English sources¹"),chineseQuestions],
    [t("中文模拟生活对话","Chinese life histories²"),life]
  ];
  const columns=["previous","local","hybrid","fitted"];
  for(const [name,set] of rows) {
    const total=set.answerable??set.eligible;
    assert(total>0,name);
    for(const key of columns){
      const {top1,any5,all5}=set.systems[key];
      assert(Number.isInteger(top1)&&all5<=any5&&any5<=total&&top1<=any5,name+key);
    }
  }
  assert.deepEqual([english.questions,english.answerable,english.abstention],[388,365,23]);
  assert.deepEqual(columns.map(k=>english.systems[k].all5),[291,317,320,337]);
  assert.deepEqual(storage.indexed.results.map(x=>x.turns),[1000,5000,20000,100000]);
  assert.deepEqual([life.eligible,life.questions,life.systems.previous.top1,life.systems.local.top1],[67,3380,40,36]);
  assert.deepEqual([englishQuestions.systems.crossLanguage.all5,chineseQuestions.systems.crossLanguage.all5],[260,248]);
  const sources=link((lang==="zh"?"../../":"../")+"benchmarks/evaluation.json",t("下载汇总数据","Aggregate JSON"));
  const method=link(github+"/blob/v0.5.0/docs/longmemeval.md",t("版本、题目划分与复测命令","Protocol and commands"));
  const scorecard=section("public-sources",t("05　公开数据","05　Public data"),
    t("找全一次决定涉及的谈话，有多难？","Can an agent find every relevant conversation?"),
    t("有的问题得同时找到几次谈话。我们只查看前五条，每次谈话只能占一个位置。少找到任何一次，这道题都算漏掉。","Some questions depend on several visits. We count a hit only when the first five distinct sessions include every required visit."),
    `<p>${t("LongMemEval-S 英文保留集中，有 365 道题标了依据。原来的检索找全 291 道。把同一段对话里的上下文也用于排序后，找全 317 道。再加本地语义模型和用开发集学到的四个权重，找全 337 道。","Of 365 supported English questions in the LongMemEval-S holdout, earlier search found all sources for 291. Local session search found 317. Adding a local encoder and four weights fitted on the development split found 337.")}</p>
    <div class="table-wrap"><table>
    <caption>${t("前五条含全部依据的题数，按问题和记录的语言区分","All supporting sessions in the top five, by language")}</caption>
    <thead><tr>${[t("测试","Test"),t("题数","Total"),t("原检索","Prior"),t("本地","Local"),"+ E5",t("+ 训练排序","+ fitted")].map(x=>`<th scope="col">${x}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(([name,set])=>`<tr><th scope="row">${name}</th><td>${set.answerable??set.eligible}</td>${columns.map(k=>`<td>${set.systems[k].all5}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <p>${t("中译版与英文原题有重叠，互换提问语言的两行也使用相同的配对样本。各行不能相加。最后一行另取 LifeBench 模拟生活数据，3,380 题中仅 67 题的全部依据都指向人和助手的聊天。","¹ The translation and both language swaps overlap with the original questions. Do not sum rows. ² Of 3,380 LifeBench questions, only 67 depended exclusively on agent chats and qualified for this separate test.")}</p>
    <h3>${t("中英文换着问，会怎样？","What if the question and source use different languages?")}</h3>
    <p>${t("同语言排序在跨语言提问时漏掉了很多线索。用开发集单独调整跨语言查找后，英语问中文记录，找全的题数从 88 提高到 260。中文问英文记录，从 92 提高到 248。两组分母各为 342。","A separate search setting selected on development data increased complete hits from 88 to 260 for English questions over Chinese sources and from 92 to 248 in reverse. Each direction has 342 supported questions.")}</p>
    <p>${t("代价也很明确。原设置在两组各 22 道缺依据的题里分别有 13 道和 9 道不返回结果，调整后全部给了候选。示例要求先核实原话，再决定能否引用。","The trade-off is real. The original settings returned no leads for 13 and 9 of the 22 unsupported questions in each direction. The new search returned leads for every one. Our example requires an explicit check of the original words.")}</p>
    <h3>${t("找到会话，不一定找对那一句","A right session can contain the wrong quote")}</h3>
    <p>${t("英文题里有 321 题还标出了具体的用户发言。使用训练排序后，265 题在前五条中找到了至少一句标注原话。另看 LifeBench 的 67 题，只看第一条时，本地检索从 40 题降到了 36 题。","Of 321 English questions with a labeled user turn, fitted retrieval returned at least one such turn for 265. On LifeBench, first-result hits fell from 40 to 36 with the new local search.")}</p>
    <h3>${t("有些问题，记录里没有答案","What if there is no answer?")}</h3>
    <p>${t("另外 23 道缺少依据的英文题，检索仍然全都给了候选。试用 MiniLM 复核可以让其中 15 道返回空，但也把 150 道有依据的题清空了。这个复核器默认关闭。接入方仍需逐句核对，证据不够就说不知道。","Retrieval still returned leads for all 23 unsupported English questions. An optional MiniLM review rejected 15, but also returned nothing on 150 supported questions. It stays off by default. Agents need to check the words before answering.")}</p>
    ${verification({t,github,link})}
    <div class="sources">${method}${sources}${link("https://arxiv.org/abs/2410.10813","LongMemEval ↗")}${link("https://huggingface.co/datasets/justis-xu/memory-eval-zh",t("中译数据 ↗","Translations ↗"))}${link("https://huggingface.co/datasets/C1754955896/Lifebenchv2.0","LifeBench ↗")}</div>`);
  const latency=section("timeline",t("06　旧版记录 · v0.5.0","06　Archive · v0.5.0"),
    t("旧版为什么要读完整个库？","Why did v0.5.0 scan the whole database?"),
    t("三款模拟应用往同一个账号写入对话。每到一个检查点，关闭加密 SQLite 数据库再打开，核对第一轮原话、后来的决定和每次引用的位置。","Three fictional apps write to the same account. We close and reopen encrypted SQLite at each checkpoint and verify the first turn, subsequent choices and exact quote offsets."),
    `<div class="sources">${link("#cost",t("本版的检索数据 →","Current measurements →"))}</div><p>${t("四个检查点都找到了第一轮和最近的变化。已知五个话题编号时，第一次读取建立索引，随后七次取中位数。自由提问没有提供编号，需要搜索全部获准记录。","All four checkpoints recovered the first turn and recent changes. A first read of five known topics builds the index. Repeat times are medians of seven reads. A separate free-text query searches all eligible records.")}</p>
    <div class="table-wrap"><table><caption>${t("本机耗时，单位为毫秒","Local runtime in milliseconds")}</caption>
      <thead><tr>${[t("轮数","Turns"),t("首次读取","Cold"),t("重复读取","Warm"),t("关闭索引后重复读","Warm, no index"),t("自由提问","Free text")].map(x=>`<th scope="col">${x}</th>`).join("")}</tr></thead>
      <tbody>${storage.indexed.results.map((r,i)=>`<tr><th scope="row">${r.turns.toLocaleString("en-US")}</th>${[r.coldMs,r.medianMs,storage.scanned.results[i].medianMs,r.unkeyedQueryMs].map(v=>`<td>${v.toFixed(2)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="caution">${t("十万轮时，重开后第一次约 4.86 秒，自由提问约 5.40 秒。1.09 毫秒只适用于同一账号反复查询相同的五个话题。首次读取和自由提问各计时一次。机器还在运行其他任务。","At 100,000 turns, a first read took 4.86 seconds and free-text search 5.40 seconds. The 1.09 ms median applies only to repeated reads of the same five topics. Cold and free-text timings are single samples on a shared machine.")}</p>
      <div class="sources">${link(github+"/blob/v0.5.0/scripts/benchmark-timeline.mjs",t("测试脚本","Test source"))}${sources}</div>`);
  return scorecard+latency;
}
