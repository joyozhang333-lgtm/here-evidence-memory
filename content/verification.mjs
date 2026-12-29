import {readFileSync} from "node:fs";
import assert from "node:assert/strict";

const report=JSON.parse(readFileSync("site/benchmarks/verification.json","utf8"));
export function verification({t,github,link}) {
  const en=report.en.holdout,zh=report.zh.holdout;
  const cases=[[t("英文","English"),en],[t("中文译本","Chinese translation"),zh]];
  for(const [,r] of cases){
    assert.equal(r.bound,16);
    assert.equal(r.cpu.grouped.runtimeMs.n,r.supported+r.unsupported);
    assert(r.sourcesScored/r.passages<.06);
    assert(r.cpu.grouped.all5>r.retrieval.local.all5&&r.cpu.grouped.all5<r.retrieval.full.all5);
  }
  const fromSource=path=>github+"/blob/v0.6.0/"+path;
  const th=names=>names.map(title=>`<th scope="col">${title}</th>`).join("");
  const number=n=>n.toLocaleString("en-US");
  const ms=n=>Math.round(n)+" ms";
  const measures=rows=>rows.map(([name,get])=>`<tr><th scope="row">${name}</th>${cases.map(([,r])=>`<td>${get(r)}</td>`).join("")}</tr>`).join("");
  const timing=measures([
    [t("只按字词查找","Lexical only"),r=>r.retrieval.local.all5+" / "+r.supported],
    [t("精排最多 16 段","Up to 16"),r=>r.cpu.grouped.all5+" / "+r.supported],
    [t("全部精排","Full E5"),r=>r.retrieval.full.all5+" / "+r.supported],
  ]);
  const screening=measures([
    [t("无依据时返回空","Empty if unsupported"),r=>r.screening.cautious.noLead+" / "+r.unsupported],
    [t("有依据却返回空","Empty despite support"),r=>r.screening.cautious.supportedEmpty+" / "+r.supported],
    [t("仍能找全","All still found"),r=>r.screening.cautious.all5+" / "+r.supported],
  ]);
  return `<h3 id="rerank">${t("少读九成多的段落，会漏掉多少？","If the encoder skips 94% of passages, what does it miss?")}</h3>
    <p>${t("先按字词找出最多 16 段话，同一次谈话最多占 3 段，再用本机的 E5 语义模型排序。和让模型读完所有段落比，英文少找全 "+(en.retrieval.full.all5-en.cpu.grouped.all5)+" 题，中文译本少找全 "+(zh.retrieval.full.all5-zh.cpu.grouped.all5)+" 题。完全换个说法时，第一步就可能漏掉原文。",
      "Shortlist up to 16 passages, at most three per session. Then run E5 locally. This missed "+(en.retrieval.full.all5-en.cpu.grouped.all5)+" more complete sets in English and "+(zh.retrieval.full.all5-zh.cpu.grouped.all5)+" more in translation than scoring every passage. A paraphrase can be lost before scoring.")}</p>
    <div class="table-wrap"><table class="measurements">
      <caption>${t("前五条找到全部依据的题数 / 有依据的题数","All supporting sessions in the first five / supported questions")}</caption>
      <thead><tr>${th([t("查找方式","Method"),...cases.map(([name])=>name)])}</tr></thead>
      <tbody>${timing}</tbody></table></div>
    <p>${t("测试时，语义模型读到的英文段落从 "+number(en.passages)+" 段减少到 "+number(en.sourcesScored)+" 段，中文段落从 "+number(zh.passages)+" 段减少到 "+number(zh.sourcesScored)+" 段。","The encoder saw "+number(en.sourcesScored)+" of "+number(en.passages)+" English passages and "+number(zh.sourcesScored)+" of "+number(zh.passages)+" translated passages.")}</p>
    <p>${t("短句放进同一批计算，可以少做很多补齐工作。相同问题分两次跑，英文的检索和排序中位耗时从 "+ms(en.cpu.single.runtimeMs.p50)+" 变为 "+ms(en.cpu.grouped.runtimeMs.p50)+"，中文从 "+ms(zh.cpu.single.runtimeMs.p50)+" 变为 "+ms(zh.cpu.grouped.runtimeMs.p50)+"。",
      "Grouping similar lengths cuts padding. In separate runs, median search and scoring time changed from "+ms(en.cpu.single.runtimeMs.p50)+" to "+ms(en.cpu.grouped.runtimeMs.p50)+" in English and from "+ms(zh.cpu.single.runtimeMs.p50)+" to "+ms(zh.cpu.grouped.runtimeMs.p50)+" in Chinese.")}</p>
    <p class="caption">${t("知今 0.6.0，本地 Apple M2，含无依据问题，不含回复生成。全量一列复用离线计算的分数。机器负载和量化模型的分批方式都会影响结果。段落减少比例无法换算成聊天模型的费用。精排默认关闭。","MeetAnew 0.6.0 on Apple M2. Includes unsupported questions. Excludes generation. The exhaustive control reuses offline scores. Load and quantized batching affect results. Passage counts cannot predict chat-token costs. Reranking is opt-in.")}</p>
    <h3 id="withhold">${t("能听出「我没说过」吗？","Can the retriever return misleading results when an answer is missing?")}</h3>
    <p>${t("「爸爸修过表」不能回答「谁教爸爸修表」。我们试着用词语重合度多筛一次。在 23 道缺少依据的英文题里，这道筛选只挡住了 8 道，却让 78 道有依据的问题也没了候选。因此没有默认启用它。",
      "Yes. “Dad fixed watches” is a relevant search result even if nobody said who taught him. An experimental word-overlap filter withheld candidates for only 8 of 23 unsupported English questions. It also lost every lead for 78 supported questions. We left it off.")}</p>
    <div class="table-wrap"><table class="measurements">
      <caption>${t("单独测试谨慎筛选，输入为字词检索的前五条","Separate cautious-filter experiment on five lexical leads")}</caption>
      <thead><tr>${th([t("结果","Result"),...cases.map(([name])=>name)])}</tr></thead>
      <tbody>${screening}</tbody></table></div>
    <p>${t("在产品里，先核对问题里的人和事，再看原话能不能支持答案。缺少老师的名字，可以直接说「我记得你说过爸爸修表。谁教他的，我没找到记录。」","Check the person, event and original quote. If the teacher’s name is missing, the assistant can say “I found the story about your dad fixing watches. I couldn’t find who taught him.”")}</p>
    <div class="sources">${link("https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/verification.json",t("分组结果 JSON","Aggregate JSON"))}
      ${link(fromSource("docs/longmemeval.md"),t("复测步骤","Reproduction steps"))}
      ${link(fromSource("examples/support/README.md"),t("筛选实验","Screening experiment"))}</div>`;
}
