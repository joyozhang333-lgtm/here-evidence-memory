import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const data=JSON.parse(readFileSync(new URL("../site/benchmarks/budgets.json",import.meta.url)));
assert.equal(data.sdk,"0.6.1");
assert.equal(data.runs.length,16);
const follow=JSON.parse(readFileSync(new URL("../site/benchmarks/continuation.json",import.meta.url)));
assert.equal(follow.sdk,data.sdk);
assert.equal(follow.runs.length,18);
const full=follow.runs.filter(r=>r.total===100000);
assert.equal(full.length,6);
assert(full.every(r=>!r.refine&&r.additionalReads===2&&r.tokens.count===51&&r.throughPacket.samples===101));
const range=(f,digits=2)=>{
  const values=full.map(f);
  return [Math.min(...values),Math.max(...values)].map(n=>n.toFixed(digits)).join("–");
};
const warm=range(r=>r.throughPacket.p50);
const disk=range(r=>(r.indexed.file-r.lexical.file)/1024,0);
const build=range(r=>r.indexed.buildMs/1000);
const result=(language,turnsPerSession,method="lexical")=>{
  const r=data.runs.filter(v=>v.method===method&&v.split==="holdout"&&v.language===language&&v.turnsPerSession===turnsPerSession);
  assert.equal(r.length,1);
  return r[0];
};
const caps=[128,192,256,384,512];
export function budgetChapter({lang,t,section,link,github}){
  const en=result("en",2),zh=result("zh",2);
  assert.deepEqual([en.fullyLabeled,zh.fullyLabeled,en.sourceAllTurns,zh.sourceAllTurns],[295,277,204,177]);
  const rows=[
    ["zh",t("中文","Chinese")],
    ["en",t("英文","English")]
  ];
  const box=cap=>{
    const each=([language,name])=>{
      const r=result(language,2);
      const v=r.plans["historyKeep"+cap];
      const earlier=result(language,1).plans["historyKeep"+cap];
      assert.equal(v.skippedTop,0);
      assert(v.tokens.max<=cap);
      const bar=(n,title,description,style)=>`<div class="coverage ${style}"><span>${title}</span>
        <span class="mark" aria-hidden="true"><i style="width:${(100*n/r.fullyLabeled).toFixed(2)}%"></i></span>
        <strong>${n} / ${r.fullyLabeled}</strong></div><p class="tokens-mean">${description}</p>`;
      const cost=m=>t("平均用 "+m.tokens.mean.toFixed(1)+" 个 token","Mean "+m.tokens.mean.toFixed(1)+" tokens");
      return `<div class="sample-language"><h4>${name}</h4>
        ${bar(earlier.allTurns,t("每次会话取一条","One per chat"),cost(earlier),"one-source")}
        ${bar(v.allTurns,t("每次最多取两条","Up to two"),cost(v),"two-sources")}
      </div>`;
    };
    return `<div data-cap="${cap}"${cap===256?"":" hidden"}><span class="sr">${cap} tokens</span>${rows.map(each).join("")}</div>`;
  };
  const chooser=`<div class="budget-study" id="token-comparison">
    <p class="budget-label">${t("试着改变记忆的 token 上限","Change the token limit for memory")}</p>
    <fieldset disabled class="choices"><legend class="sr">${t("记忆的 token 上限","Memory token limit")}</legend>
    ${caps.map(n=>`<label><input type="radio" name="context-cap" value="${n}"${n===256?" checked":""}>${n}</label>`).join("")}
    </fieldset>
    <div aria-live="polite" aria-atomic="true" class="budget-figure">${caps.map(box).join("")}</div>
    <p class="caption">${t("横条表示多少道题拿全了标注原话。只算最终能送进模型的记忆文字。","Each bar counts questions with every required conversation represented by a labeled user turn in the final packet.")}</p>
  </div>`;
  const gift=`<div class="gift" id="gift">
    <h3>${t("选好了，就一定买了吗？","Picked out or purchased?")}</h3>
    <p>${t("给姐姐买了什么生日礼物？","What did I buy for my sister’s birthday?")}</p>
    <fieldset disabled class="choices" hidden><legend class="sr">${t("换一句原话","Try a different follow-up")}</legend>
      ${[["picked",t("选好了","Picked")],["bought",t("已下单","Bought")],["different",t("换话题","Off topic")],["off",t("撤回共享","Revoke")]].map(([id,label])=>
        `<label><input name="gift" type="radio" value="${id}"${id==="picked"?" checked":""}>${label}</label>`).join("")}
    </fieldset>
    <div id="gift-state" aria-live="polite" aria-atomic="true">
      <div class="gift-sources"><div><span>10:01</span><blockquote>${t("我想给姐姐买一件生日礼物。","I want to get my sister a birthday present.")}</blockquote></div>
      <div><span>10:04</span><blockquote>${t("挑好了，是一把红伞。","I picked one. A red umbrella.")}</blockquote></div></div>
      <p class="gift-reply">${t("你选了一把红伞。后来有没有买，我还不知道。","You picked a red umbrella. I don’t know if you bought it.")}</p>
      <small>${t("用“姐姐”和“生日”能找到第一句。再往下读，才知道选了什么。","The first line mentions a birthday. Only the next one names the gift.")}</small>
    </div>
    <p class="caption">${t("虚构对话。在本页运行检索和引用检查。复核选择与回复由我们预写，用来说明原话支持什么。","Fictional exchange. Retrieval and citation checks run in this page. Review decisions and replies are scripted to show what the words support.")}</p>
    <details><summary>${t("从十万条记录里找这两句要多久？","How long does this take with 100,000 entries?")}</summary>
      <p>${t("在一台 M2 电脑上，给加密 SQLite 建好索引后，从找第一句到打包两句原话，六次建库的热查询中位数为 "+warm+" 毫秒。第二步只加读 2 条。日期、编号、提示和这两句中文合计 51 个 token。","With a prepared encrypted SQLite directory on an M2, median warm times ranged from "+warm+" ms across six builds. That includes lookup through packing. Reviewing the pair added two source reads. The two Chinese messages with dates, numbers and instructions cost 51 tokens.")}</p>
      <p>${t("顺序写入的合成短句，额外索引让文件增加 "+disk+" KiB。完整索引构建耗时 "+build+" 秒。若只建文字索引，额外查找后一句会超出两条的读取预算。未计算网络、人工复核和模型作答。","Sequential synthetic messages. The extra lookup added "+disk+" KiB to the file. Building both indexes took "+build+" seconds. Without this option, the same follow-up exceeded a two-read limit. No network, human review time or answer generation was measured.")}</p>
      <div class="sources">${link(github+"/blob/v0.6.1/docs/sqlite.md#following-a-source",t("复现实验","Reproduce"))}${link((lang==="zh"?"../../":"../")+"benchmarks/continuation.json",t("18 次测试记录","All 18 runs"))}</div>
    </details>
  </div>`;
  const title=t("同一次对话，多看一句有用吗？","Does a second quote from the same chat help?");
  return section("quote-budget",t("原话与成本 · v0.6.1","Evidence and cost · v0.6.1"),title,
    t("记得在哪次对话里提过礼物，和找回最后选的那一件，还差了一步。","Finding the conversation about a birthday can still leave you one message short of the answer."),
    `<h3>${t("在有限的篇幅里，有多少题拿全了依据？","How many questions keep all the evidence?")}</h3>
    <p>${t("用同一批公开长对话，每道题最多取五条发言。第一种方法每次对话只留一条，第二种允许同一次对话再留一条。挑出的句子必须完整放得下。","Both searches can return up to five complete messages. One keeps a single lead from each chat. The other can use two slots on a single conversation.")}</p>
    ${chooser}
    <p>${t("查原话时多看一句很有用。想回顾几个月的变化，就要当心它占掉别的会话的位置。在打包前的五条候选中，英文找全相关会话的题从 317 道降到 309 道，中文从 295 道降到 287 道。","The second quote can displace another conversation. In the five leads before packing, complete session coverage dropped from 317 to 309 English questions and from 295 to 287 Chinese questions.")}</p>
    <details class="reading-notes"><summary>${t("怎样算找全？为什么不等于答对？","What counts as complete?")}</summary>
      <p>${t("采用 LongMemEval-S 的英文清理版和内容重叠的中文译本。仅统计每个必要会话都有用户发言标注的题目。每次必要会话都要带回至少一条标注过的本人原话，才算找全。取回前五条时，英文从 149/295 提高到 204/295，中文从 139/277 提高到 177/277。图里还要过一次篇幅限制。","We use LongMemEval-S cleaned and its overlapping Chinese translation. Each required session must have an annotated user turn. We count a success only when at least one such turn survives for every required session. Before packing, English coverage rose from 149/295 to 204/295 and Chinese from 139/277 to 177/277. The chart also applies the token limit.")}</p>
      <p>${t("纯本地文字检索。为单独看篇幅的影响，测试故意放行可复核的候选，并未判断它们是否足以回答。比如在 256 上限、每次最多取两条时，23 道缺依据的英文题仍全有候选。真实接入要检查原话，不够就留空。","Local text search only. This stress test lets all reviewable leads through to isolate the impact of space. At 256 tokens with two turns allowed, even the 23 unsupported English questions all received leads. A production reviewer still needs to refuse insufficient evidence.")}</p>
      <p>${t("按 o200k_base 计数，包含日期、编号和记忆提示。均值覆盖全部提问，含空包，不含用户问题和模型回复。开启历史格式，首条装不下就留空。数字来自已有公开测试集，不代表新客户的表现。","The mean covers all questions, including empty results. We count the history instruction, reference numbers, dates and quotes with o200k_base. User input and generated output are excluded. If the first quote does not fit, no substitute is sent. These are exploratory results on previously studied data.")}</p>
    </details>
    <div class="sources">${link(github+"/blob/v0.6.1/docs/longmemeval.md#whole-quote-budgets",t("如何复测","Reproduce"))}${link((lang==="zh"?"../../":"../")+"benchmarks/budgets.json",t("完整结果 JSON","All counts · JSON"))}</div>
    <p>${t("上图的两条都要能被搜索命中。下面试另一种查法。第二句完全没重复关键词，也能顺着第一句的出处读下去。","Both messages in the chart must match the search. The next example tries a different approach. Follow the first result to the next turn even when no words match.")}</p>
    ${gift}`,
    link("../guide/#packet",t("在自己的 Agent 里设上限 →","Set a limit in your agent →"),"inline"));
}
