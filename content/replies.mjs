import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {createAgentMemory} from "../dist/agent.js";
import {replyReader} from "../examples/replies/reader.mjs";
import {solo} from "../site/solo.js";

export const results=JSON.parse(readFileSync("examples/replies/observed.json","utf8"));
for(const [name,hash] of Object.entries(results.sha256)){
  assert(/^[a-zA-Z]+\.(json|md|mjs)$/.test(name));
  assert.equal(createHash("sha256").update(readFileSync("examples/replies/"+name)).digest("hex"),hash);
}
const {fictional,mixed,reopen}=results;
for(const data of [fictional,mixed]){
  const {direct,extra,none,half,all,different}=data.systems;
  assert.equal(data.admitted,4998);
  assert.deepEqual(data.unavailableStories,[17,19]);
  assert.deepEqual([direct,extra,none,half,all,different].map(r=>r.both),
    data===fictional?[19,23,11,24,40,13]:[23,22,16,27,39,17]);
  assert.equal(different.otherAdded,data===fictional?6:9);
  for(const system of Object.values(data.systems)){
    assert(system.readMax<=8&&system.unknownWithLeads===24&&system.otherFirst===8);
  }
}
assert(reopen.length===3&&reopen.every(r=>r.trials===288&&r.success===264&&r.reads===552&&
  r.warmWithLoginCheckMs.median.toFixed(2)==="0.39"));

export function replies({lang,t,prefix,link,github,e}){
  const sample=solo(createAgentMemory,replyReader,lang);
  const start=sample.read();
  const change=sample.action("expand");
  assert.equal(change.relation,"response");
  assert.equal(sample.action("withdraw").other,undefined);
  assert.equal(sample.action("once").original.product,"assistant");
  sample.close();
  const source=github+"/tree/codex/initial-release/examples/replies";
  const rows=[
    ["direct",t("直接搜八句","Eight search hits")],
    ["extra",t("保留前两句，换一部分候选","Diversify after the first two")],
    ["none",t("只搜四句，故事里没人点过回复","Four hits, no story replies")],
    ["half",t("四句，一半故事点过回复","Four hits, half have replies")],
    ["all",t("四句，每个故事都点过回复","Four hits, all have replies")],
    ["different",t("四句，回复说的是另一个人","Four hits, replies about others")]
  ].map(([key,label])=>`<tr><th scope="row">${label}</th><td>${fictional.systems[key].both}</td><td>${mixed.systems[key].both}</td></tr>`).join("");
  return `<section id="replies" class="wrap night-section recital">
    <div>
      <h2>${t("收到独唱邀请，<br>要替我回绝吗？","A solo this Sunday.<br>Would you say no for me?")}</h2>
      <p class="recital-intro">${t("三月，你写了一篇日记。十月，换了一个应用，你点开那篇日记，回了一句话。","In March you wrote in your journal. In October you replied to that entry in another app. Now there’s a new invitation.")}</p>
      <p class="night-side">${t("让助手看看十月那句，再听听它怎么问。","Open your October reply. See what the assistant asks.")}</p>
    </div>
    <div>
      <div data-recital aria-live="polite" aria-atomic="true">
        <h3>${t("“指挥问我，周日愿不愿意独唱第一句。”","“The conductor asked me to sing the first line solo on Sunday.”")}</h3>
        <div class="recital-source"><small>${t("3 月 12 日 · 日记","Mar 12 · Journal")}</small><p>${e(start.original.text)}</p></div>
        <noscript><div class="recital-source reply"><small>${t("10 月 17 日 · 陪伴应用","Oct 17 · Companion")}</small>
          <p>${e(change.other.text)}</p></div><p>${t("你当时说独唱就算了。这一次，自己想试试吗？","You passed on a solo then. Do you want to try it this time?")}</p></noscript>
      </div>
      <p class="night-side" data-solo-error hidden>${t("暂时没能打开这段对话。下方可以看检索实验。","This example could not load. The results are still available below.")}</p>
      <p class="night-side">${t("虚构故事。原话由浏览器里的知今读取，账号与回复关系是模拟的。助手的话是示例。","A fictional conversation. MeetAnew reads the messages in this browser. Sign-ins and reply links are simulated. Assistant lines are illustrative.")}</p>
      <details class="reply-method" id="reply-study">
        <summary>${t("换个聊天窗口，AI 还能找到后来的回复吗？","What helps an agent find a follow-up in a different chat?")}</summary>
        <p>${t("如果当时点过“回复”，原应用可以保留两条消息的编号。用同一账号、双方都授权，就能从那篇日记打开十月的原话。没有可靠的编号，只能搜线索，再请本人核实。","When someone taps Reply, the original app can keep both message IDs. With one verified account and permission in both apps, you can open the October reply from the March entry. Without that link, search gives you leads to check.")}</p>
        <p>${t("我们写了 24 个新故事。三款模拟应用，5,000 条中文发言，前后两句在不同产品。每件事问两遍，最多看八句。下表只数前后两句都找到的次数。","We wrote 24 new stories across three simulated apps. Each change spans two apps. We asked two questions per story and allowed up to eight original reads among 5,000 Chinese messages. We counted a hit only when both originals were visible.")}</p>
        <table>
          <caption>${t("48 问中，找齐原话和后续的次数","Both sides of a change, out of 48")}</caption>
          <thead><tr><th scope="col">${t("可以查什么","Available evidence")}</th><th scope="col">${t("虚构","Fiction")}</th><th scope="col">${t("混合","Mixed")}</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <p>${t("虚构背景里重复的日常很多。混合背景换用公开对话译文。四句搜索每句最多多读一条直接回复。每个故事都点过回复时有 40 次和 39 次找齐，靠的是写入时多留了一条线索。两句因隐私措辞未存，仍计作没找到。","The fictional background repeats everyday phrases. The mixed one uses translated public conversations. Each of four hits can open one linked message. Recovering 40 and 39 pairs depends on additional reply metadata. Two replies were withheld by a privacy filter. We still counted their questions.")}</p>
        <p>${t("回复里完全可能在讲室友。换成这种回复，混合背景中有 9 问多带出了另一个人的经历。另有 24 问没有指定答案，24 问都搜出了线索。知今只把原话展开给本人看，不替人认定谁改变了。","A reply can be about a roommate. In the mixed background that switch brought someone else’s story into view on nine additional questions. All 24 questions without a specified answer also returned leads. Only the account holder sees the originals. A reply link cannot establish who changed.")}</p>
        <p>${t("本人已经选中原话时，打开一对只读两句，不给聊天模型发消息。Apple M2 本地加密库三轮复测，中位约 0.39 毫秒。回复编号在内存里，模拟核验登录，未计网络和生成时间。","When you select an original, opening its reply takes two message reads with no text sent to a chat model. Three local runs with encrypted SQLite on an Apple M2 took about 0.39 ms at the median. Reply IDs were in memory and login checks simulated. Network and generation time are excluded.")}</p>
        <div class="night-links">
          ${link(source,t("接入与复测代码","Integration and replay"),"inline")}
          ${link(prefix+"benchmarks/replies.json",t("查看逐项数字","Inspect the counts"),"inline")}
        </div>
      </details>
    </div>
  </section>`;
}
