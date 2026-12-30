import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const data=JSON.parse(readFileSync(new URL("../site/benchmarks/source-comparison.json",import.meta.url)));
assert.equal(data.study,"source-comparison-v1");
assert.deepEqual(data.limits,[64,128,256]);
const [en,zh]=data.results;
assert.deepEqual([en.systems.mem0.turn64,en.systems.fitted.turn64,en.systems.mem0.turn128,
  en.systems.fitted.turn128,zh.systems.local.turn128,zh.systems.fitted.turn128],[126,122,225,227,202,204]);
assert.deepEqual(en.paired["fitted-mem0-turn128"],{both:212,onlyFirst:15,onlySecond:13,neither:81});
assert.deepEqual(data.results.map(r=>[r.language,r.split,r.questions,r.supported,r.unsupported,r.labeledTurns]),
  [["en","holdout",388,365,23,321],["zh","holdout",364,342,22,301]]);
assert.deepEqual([en.systems.local.all5,en.systems.fitted.all5,zh.systems.local.all5,zh.systems.fitted.all5],[317,337,295,316]);
for(const r of data.results){
  assert.equal(r.admitted,r.mem0Candidates);
  for(const m of Object.values(r.systems)){
    assert.equal(m.noLeadUnsupported,r===zh&&m===zh.systems.local?1:0);
    assert(m.turn5<=r.labeledTurns&&m.all5<=r.supported);
    for(const n of data.limits)assert(m["turn"+n]<=m.turn5&&m["tokens"+n]<=n*r.questions);
  }
  for(const [pair,c] of Object.entries(r.paired)){
    const [one,two,k]=pair.split("-");
    assert.equal(c.both+c.onlyFirst,r.systems[one][k]);
    assert.equal(c.both+c.onlySecond,r.systems[two][k]);
    assert.equal(c.both+c.onlyFirst+c.onlySecond+c.neither,k==="all5"?r.supported:r.labeledTurns);
  }
}

export function sourceComparison({lang,t,go,link,github}){
  const methods=[
    ["langgraph","LangGraph",t("向量检索","Cosine")],
    ["mem0","Mem0",t("保留原话","Raw messages")],
    ["local",t("忆序","Timeply"),t("只查词句","Lexical")],
    ["hybrid",t("忆序","Timeply"),t("词句与向量","Hybrid")],
    ["fitted",t("忆序","Timeply"),t("混合检索，调过权重","Hybrid, fitted")]
  ];
  const langs=lang==="zh"?[zh,en]:[en,zh];
  const label=r=>r===zh?t("中文译题","Translated"):t("英文原题","English");
  const table=(cap)=>{
    const session=cap==="sessions";
    const key=session?"all5":cap==="full"?"turn5":"turn"+cap;
    const tokenKey=cap==="full"?"tokens":"tokens"+cap;
    const cell=(r,method)=>{
      const scores=r.systems[method];
      const denominator=session?r.supported:r.labeledTurns;
      return `<td><strong>${scores[key]} / ${denominator}</strong>${session?"":`<small>${t("平均 ","Mean ")}${(scores[tokenKey]/r.questions).toFixed(1)}</small>`}</td>`;
    };
    return `<table class="source-score">
      <caption class="sr">${session?t("五段中找齐了相关对话的题数","All required chats in five leads"):t("带回至少一句标注原话的题数与平均 token 数","At least one labeled quote and mean tokens")} ${session?"":cap==="full"?t("不限长度","uncapped"):cap+" tokens"}</caption>
      <thead><tr><th scope="col">${t("检索方式","Retrieval")}</th>${langs.map(r=>`<th scope="col">${label(r)}</th>`).join("")}</tr></thead>
      <tbody>${methods.map(([method,name,mode])=>`<tr data-method="${method}"><th scope="row">${name}<small>${mode}</small></th>${langs.map(r=>cell(r,method)).join("")}</tr>`).join("")}</tbody></table>`;
  };
  const caps=[...data.limits,"full"];
  const figure=`<div class="budget-study" id="source-budget">
    <p class="budget-label">${t("给原话留多少个 token？","How many tokens for quotes?")}</p>
    <fieldset hidden class="choices"><legend class="sr">${t("每题最多使用的 token","Token limit per question")}</legend>
      ${caps.map(n=>`<label><input type="radio" name="source-budget" value="${n}"${n===128?" checked":""}>${n==="full"?t("不限","All"):n}</label>`).join("")}
    </fieldset>
    <div aria-live="polite" aria-atomic="true">${caps.map(n=>`<div data-cap="${n}"${n===128?"":" hidden"}>${table(n)}</div>`).join("")}</div>
    <p class="caption">${t("分数表示带回了至少一句关键原话的题数。下方小字是每道题平均使用的 token，只算原话、出处编号和分隔符。","Counts show questions with at least one labeled user quote. The smaller numbers are mean tokens across all questions, counting only text, source IDs and delimiters.")}</p>
  </div>`;
  return `<section class="flat" id="same-history" aria-labelledby="source-title">
    <div class="source-intro"><p class="meta">${t("开源实现实测 · LongMemEval-S","Open implementations · LongMemEval-S")}</p>
    <h2 id="source-title">${t("找到了那次聊天，带回来的是哪句话？","Right conversation. Which sentence?")}</h2>
    <p>${t("“我打算六月搬家。”几分钟后，他又说，“刚和房东谈好了，续租一年。”如果助手只看到第一句，它可能又来帮忙找搬家公司。","“I plan to move in June.” Minutes later, “I just renewed my lease for a year.” An agent that sees only the first line might start looking for movers.")}</p>
    <p>${t("我们让三套开源实现查同一批用户原话。每题最多看五段对话，每段只取一句。先看能否找到相关对话，再看给助手的原话里有没有答案的依据。","Three open implementations searched the same user messages. Each could suggest five chats with one quote each. We checked the chats first, then which quotes fit.")}</p>
    <div class="sources">${link(github+"/blob/v0.6.3/docs/source-comparison.md",t("复现实验 ↗","Reproduce ↗"))}${link((lang==="zh"?"../../":"../")+"benchmarks/source-comparison.json",t("查看汇总数据","Aggregate data"))}</div></div>
    <div class="argument"><h3>${t("能找齐相关的聊天吗？","Did it find all the right chats?")}</h3>
      ${table("sessions")}
      <p>${t("英文 365 道有依据的问题里，忆序调过权重的版本找齐了 337 道，仍漏掉 28 道。中文译题与英文原题重叠，两组分开看。","The fitted Timeply option found every required chat on 337 of 365 supported English questions. It missed at least one on 28. The Chinese set overlaps with the English and is reported separately.")}</p>
      <h3>${t("长度有限，还能拿到原话吗？","What fits when space is tight?")}</h3>
      <p>${t("这里只看标出了用户原话的题。按顺序放入整句，放不下的跳过。生产环境还要检查日期、授权和后来的更正。","Only questions with labeled user turns qualify. We keep whole messages that fit in rank order. A real app must also check dates, access and later corrections.")}</p>
      ${figure}
      <h3>${t("上下文预算只剩 64 个 token，哪种记忆库能带回更多有用的原话？","Who kept more quotes at 64 tokens?")}</h3>
      <p>${t("让两套系统从同一批聊天里给机器人挑原话。英文题限制到 64 个 token 时，Mem0 带回了 126 题的关键原话，忆序调过权重的版本带回了 122 题。放宽到 128 个 token，忆序找到 227 题，Mem0 找到 225 题。在这两个版本之间，只有忆序找到的有 15 题，只有 Mem0 找到的有 13 题。","With 64 tokens on the English questions, Mem0 kept a labeled quote on 126 questions and fitted Timeply on 122. At 128 tokens the latter led by just two. Each found quotes that the other missed.")}</p>
      <h3>${t("查中文聊天记录，需要向量库吗？","Does Chinese chat history need vectors?")}</h3>
      <p>${t("可以先不用。只查词句，忆序在 128 个 token 内带回了 301 道中文译题中 202 道的关键原话。加向量、调权重后是 204 道。对话里常用不同的说法谈同一件事时，再用自己的数据试试混合检索。","Try lexical search first. With 128 tokens, it kept a labeled quote for 202 of 301 translated questions. Adding vectors and fitting the weights raised that to 204. Test the hybrid approach on your own messages if people often rephrase the same idea.")}</p>
      <h3>${t("以前没说过的事，为什么也会搜出来？","Why do results appear with no supporting evidence?")}</h3>
      <p>${t("记忆系统能搜出相关话题，里面却未必有答案。比如只说过修表，没说过跟谁学的。测试中有 23 道英文题和 22 道中文译题没有答案依据。五种配置在英文题里每次都给了候选，中文也只有忆序的纯词句检索留空了 1 次。找到相似的原话后，助手仍要核对能不能据此回答。","Someone might mention repairing a watch without saying who taught them. All five memory searches returned leads on every one of 23 unsupported English questions. Across 22 unsupported translated questions, only lexical Timeply returned an empty list, once. An agent has to check whether they actually support an answer.")}</p>
      <h3>${t("三套开源实现是怎么测的？","Did all three searches use the same data?")}</h3>
      <p class="source-limit">${t("本项目自测。三者使用同一批经忆序筛选的用户发言。LangGraph 用 InMemoryStore，Mem0 用本地 Qdrant，关闭自动提炼，关键词组件默认按英文处理。带向量的版本共用 E5。忆序有一组权重在英文开发题上调整过。这里只测找出处，托管服务和最终回答另需验证。","Measured by this project on user messages admitted by the SDK. LangGraph used InMemoryStore. Mem0 used local Qdrant, raw writes and default English keyword processing. All vector options used the same E5 embeddings. One Timeply configuration was fitted on English development data. Hosted products and answer generation fall outside this test.")}</p>
      ${link(go("benchmarks/")+"#answer-check",t("模型看了原话，答对了多少？ →","How often did the model answer correctly? →"),"inline")}
    </div></section>`;
}
