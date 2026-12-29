import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createAgentMemory} from "../dist/agent.js";
import {candidateAtTime} from "../examples/citations/when.mjs";
import {scenes} from "../scripts/eval/decisions/scenes.mjs";

const study=JSON.parse(readFileSync(new URL("../site/benchmarks/decisions.json",import.meta.url)));
assert.equal(study.sdk,"0.6.2");
assert.equal(study.results.length,48);
assert.equal(study.diagnostic_replay.results.length,16);
function measurement(language,arm="routed",style="picks",replay=false) {
  const rows=(replay?study.diagnostic_replay:study).results.filter(s=>
    s.split==="test"&&s.style===style&&s.language===language&&s.arm===arm);
  assert.equal(rows.length,1);
  assert.equal(rows[0].n,40);
  return rows[0];
}
const zh=measurement("zh"),en=measurement("en");
for(const [lang,row,miss] of [["zh",zh,0],["en",en,5]]){
  assert.deepEqual([row.factual,row.evidence_present,row.supported,row.by_scenario.revoked.strict,row.by_scenario.revoked.delivered],[24,24-miss,16,8,0]);
  assert.equal(row.by_scenario.open.strict,lang==="zh"?7:8);
}
assert.deepEqual([zh.false_abstention,zh.bad_claim,zh.guessed,en.false_abstention,measurement("en","routed","picks",true).strict],[6,3,1,8,35]);

// Rebuild each of the four views from a fresh pair of fictional products.
// These are fixed source lookups. No model runs on the visitor's device.
async function proof(lang){
  const data=scenes.find(s=>s[0]==="address")[lang==="zh"?2:3];
  const views=[];
  for(const state of ["latest","first","pending","off"]){
    const m=createAgentMemory({clock:()=>Date.UTC(2026,10,19)});
    const app=product=>m.forProduct({tenantId:"example",userId:"demo",space:"proofs",product});
    const author=app("notes"),desk=app("mail");
    author.grant();desk.grant();
    const write=(a,i,month,day,text)=>assert.equal(a.remember({text,at:Date.UTC(2026,month,day),
      factKey:"copies",sessionId:"synthetic",turnId:String(i)}),"ok");
    write(author,1,1,1,data[0]);
    write(desk,2,10,18,data[state==="pending"?3:2]);
    const question=data[state==="first"?5:4];
    const trace=desk.trace(question,{topic:"copies",maxReads:8});
    const selected=await desk.review(trace,({candidates})=>candidateAtTime(question,trace,candidates));
    const packet=desk.packet(selected,{format:"history",language:lang,maxBytes:512});
    assert.equal(packet.evidence.length,1);
    if(state==="off")desk.revoke();
    const citation=desk.cite(packet,[1]);
    if(state==="off"){
      assert.equal(citation.reason,"stale");
      assert.equal(citation.evidence.length,0);
      views.push({state});
      continue;
    }
    assert.equal(citation.reason,"resolved");
    const [source]=citation.evidence;
    assert.equal(source.text,data[state==="first"?0:state==="pending"?3:2]);
    assert(desk.isCurrent(citation));
    views.push({state,question,date:new Date(source.at).toISOString().slice(0,10).replaceAll("-","."),text:source.text});
  }
  return views;
}
const examples={zh:await proof("zh"),en:await proof("en")};
const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");

export function decisionChapter({lang,t,section,github,link}){
  const show=examples[lang].map(({state,question,date,text},i)=>{
    const title=question&&i<2?question:state==="pending"?t("如果新地址还没定呢？","What if there’s no new address yet?"):
      t("生成回复时，用户撤回了授权呢？","What if the person withdraws access mid-reply?");
    const why=[
      t("现在寄出，要按后来的更正。寄出前仍须确认。","The correction applies. Confirm before mailing."),
      t("可以说出二月的地址，但不能用它寄今天的样书。","It’s safe to describe the February request. Check again before using an address."),
      t("旧地址停用。等本人给出新的地址。","The old address is out. Wait for a replacement."),
      t("这一条引用失效。应用应丢弃尚未发出的回复。","The citation is stale. Discard the pending reply.")
    ][i];
    return `<details name="address-views" data-when="${state}"${i===0?" open":""}><summary>${escape(title)}</summary>
      ${text?`<blockquote><small>${date}</small>${escape(text)}</blockquote>`:""}
      <p>${why}</p></details>`;
  }).join("");
  const table=[["first",t("只看最早一条","Earliest")],["latest",t("只看最新一条","Latest")],["routed",t("按提问的时间选","By question time")]].map(([arm,name])=>{
    const local=measurement(lang,arm);
    return `<tr><th scope="row">${name}</th><td>${measurement("zh",arm).strict} / 40</td><td>${measurement("en",arm).strict} / 40</td><td>${local.memory_tokens_mean.toFixed(1)}</td></tr>`;
  }).join("");
  return section("answer-check",t("本地模型　·　5,000 条发言","Local model · 5,000 turns"),
    t("找到了原话，就能答对吗？","Do the right quotes lead to the right answers?"),
    t("二月说寄到北街，十一月改寄南巷。问“最初寄哪儿”和“现在寄哪儿”，都得记住同一件事，引用的却是不同的两句话。",
      "In February the writer asked for North Street. In November they switched to South Lane. The first address and the latest one answer different questions."),
    `<div class="reading proof-views">${show}</div>
    <p class="caption">${t("展开问题看原话。引用由 SDK 从两款虚构应用中取回，解释为示例。","Open each question to see a quote retrieved by the SDK from two fictional apps. Explanations are illustrative.")}</p>
    <h3>${t("给同一个模型看不同的原话","Changing which quote the model sees")}</h3>
    <p>${t("每种语言各 40 题。24 题有明确答案，必须答对并能核对出处。8 题还没结论，8 题已撤回授权，这 16 题都应回答“没有足够依据”。","Each language has 40 questions. For 24, we require the correct choice and exact source. For eight open questions and eight withdrawals, only “insufficient evidence” without a citation counts.")}</p>
    <div class="table-wrap"><table><caption>${t("首次测试通过题数与平均记忆用量","First run, strict passes and mean memory cost")}</caption>
    <thead><tr><th>${t("读哪一句","Quote")}</th><th>${t("中文","ZH")}</th><th>${t("英文","EN")}</th><th>${t("中文 token","EN tokens")}</th></tr></thead><tbody>${table}</tbody></table></div>
    <p>${t("中文 24 道有答案的题都找到了该引用的原话，模型只答对 16 题，选错 2 题，放弃 6 题。另有一道题，用户刚说撤回离职决定、去留待定，模型仍替她选了一个结果。",
    "In English the model got 16 of the 24 answerable cases right with the required source. It abstained on eight. In five of those, the right quote never reached the model. In Chinese it got 16 right, chose incorrectly twice and abstained six times despite having all the right quotes.")}</p>
    <p>${t("英文 24 道有答案的题也只答对 16 题。有 5 题在送给模型前就少了依据。比如问“我送儿子出门时是什么感受”，系统拿不准问的是谁。调整人物判断后重做这套题，英文总分从 32 到 35，中文仍是 31。这是旧题回测。",
    "One Chinese question still drew a guess after the person withdrew a resignation and left the decision open. We also confused a parent’s feelings with a question about their son. After a subject check change, a rerun on these same cases scored 35 in English and 31 in Chinese.")}</p>
    <details><summary>${t("为什么不用模型自己填引用编号？","Why let the app assign the citation?")}</summary>
    <p>${t("我们也让模型用 JSON 返回答案和出处。给一个具体的编号示例，中文只有 4 题通过。去掉示例，有 9 题通过。改成程序绑定唯一原话、模型只在三个选项中选一个，共 31 题通过。模型的任务和提示都变了，只能比较这三种完整做法。",
      "A JSON answer plus source number passed 3 English cases with a numbered example and 0 without. The one-step picker with an app-bound citation passed 32. Both the task and the prompt changed. This compares complete methods, including format failures.")}</p></details>
    <details><summary>${t("测试条件和局限","What the results cover")}</summary>
    <p>${t("0.6.2 开发期，8 组虚构情境各 5 种变化，中英文逐题对应。每题 3 款模拟应用，关闭再打开加密 SQLite，已知相同话题。首尾各一条相关发言，中间 4,998 条很容易排除。Qwen3-1.7B 4 位量化模型只做三选一。没有原话就不调用模型。真实对话还需要识别话题、判断语义并生成回复。",
    "During 0.6.2 development we tested eight fictional families with five variants each and paired translations. Three simulated apps reopened encrypted SQLite. The host knew the topic. The 4,998 intervening turns were easy distractors. A 4-bit Qwen3-1.7B made one choice from three. We skipped it on empty packets. Open-ended replies and topic discovery remain untested here.")}</p>
    <p>${t("按提问时间选取时，中文每题平均 30.38 个记忆 token。只算有原话的 32 题，平均 37.97，最多 45。按模型自带分词器计，包含日期和记忆提示，不含题目、选项和回答。","For question-time routing in English, the mean is 24.30 memory tokens per question or 38.88 across the 25 nonempty packets, with a maximum of 46. We use the model tokenizer and count only the dated memory payload, including its header.")}</p></details>
    <div class="sources">${link(github+"/blob/v0.6.2/docs/answer-checks.md",t("复测与错题","Protocol and misses"))}${link((lang==="zh"?"../../":"../")+"benchmarks/decisions.json",t("完整统计 JSON","Aggregate JSON"))}</div>`);
}
