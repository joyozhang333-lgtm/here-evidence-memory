import {letters} from "./letters.mjs";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {stories,rows,positions} from "../examples/which-story/fixture.mjs";

export const replayData=JSON.parse(readFileSync("examples/which-story/observed.json","utf8"));
const trial=replayData.trials.find(t=>t.n===5000);
const {cue,paraphrase,all}=trial.results;
assert.deepEqual([cue.anyInFive,paraphrase.anyInFive,all.relevantFirst,all.wrongFirst,all.noLeads,all.decoyFirst,
  all.laterInFive,all.bothInFive,all.bothAfterAutoFirst,all.bothAfterCorrectChoice,trial.unanswerableWithCandidates],
  [24,9,23,22,3,6,8,2,23,33,5]);

// These are translated displays of one Chinese experiment. Ranks come from
// the original Chinese questions, never from a search of the translations.
const english={
  19:["I was thinking about moving to the coast. I put in a transfer request.",
    "They sent the request back. I’m planning to stay at my old office.",
    "My cousin’s transfer came through. She’s already moved to the coast.",
    "Did I ever hear back about my transfer?",
    "I contacted them again yesterday. No word this time yet."],
  4:["I plan to visit Grandma at the care home every week.",
    "I only made it twice last month. She recognized me both times.",
    "My sister volunteers at the care home every week.",
    "Did I manage to visit Grandma every week?",
    "This week I’ve decided to call Grandma first."],
  8:["I signed up for the talk about whales.",
    "Afterwards I took my ticket stub over to the speaker and we talked for a bit.",
    "A friend signed up for the whale talk too. She had to work late and missed it.",
    "I signed up for the talk about whales. Did I go?",
    "I just got invited to the next one. Please don’t RSVP for me."],
  3:["My business partner and I were thinking about closing the flower shop.",
    "We renewed the lease for just three months. We’ll decide in spring.",
    "My friend’s flower shop closed. Her business partner moved away.",
    "What happened with my flower shop? Did we close it?",
    "The landlord sent a new lease today. I haven’t signed it yet."]
};
function details(t){
  return {
    19:[t("调动","Transfer"),
      t("两个人都递了申请。搬到海边的那个人，是我吗？","Two people applied for a transfer. Was I the one who moved?"),
      t("通过的是堂姐的申请。这句话没有说你的申请怎么样了。","Your cousin got the transfer. This says nothing about yours."),
      t("那次你打算留下，后来有没有搬，凭这两句话还不知道。","Your request came back. You planned to stay at the time. We still don’t know whether you moved."),
      t("第一次有了结果，第二次还在等。回答今天的问题，要把两次分开。","The first request came back. The second is still open. Keep the two attempts separate.")],
    4:[t("外婆","Grandma"),
      t("我说过要常去看外婆。每周都去的那个人，是我吗？","I meant to visit Grandma often. Who actually went every week?"),
      t("每周去做志愿者的是姐姐。还不知道你去过几次。","Your sister volunteered weekly. That cannot tell us how often you visited."),
      t("你说上个月去了两次。还有件你特意提到的事，她两次都认出了你。","You said you went twice last month. You also made a point of saying she recognized you both times."),
      t("这周你想先打电话。说到这里就够了，不用拿旧计划催你。","You want to call her first this week. There’s no need to press you about the old schedule.")],
    8:[t("讲座","Whales"),
      t("我们都领了票。有一个人临时加班，另一个人呢？","We both had tickets. One of us had to work late. What happened to the other?"),
      t("因加班没去的是朋友。她的缺席回答不了你的问题。","Your friend couldn’t go. Her absence tells us nothing about yours."),
      t("你还记得散场后和讲者聊过几句。这比一张报名表多说明了一件事。","You remember speaking with the presenter afterwards. That tells us more than a registration would."),
      t("上场去过，这一场还没答应。助手应当等你决定。","You attended last time. This invitation is still yours to decide.")],
    3:[t("花店","Flower shop"),
      t("我们都开过花店。那家关了门的店，究竟是谁的？","We both ran flower shops. Whose shop was it that closed?"),
      t("朋友的花店关门了。你的那家店另有下文。","It was your friend’s shop that closed. Yours has a separate history."),
      t("你们续了三个月的租约，把决定留到春天。那之后的事还需要听你说。","You extended the lease for three months and left the decision until spring. We still need to hear what happened next."),
      t("新合同已经收到，还没有签。不能把收到了合同说成又续了租。","The new lease arrived. You haven’t signed it. Receiving an offer and accepting it are different things.")]
  };
}

export function whichStory({t,lang,shell,go,link,section,more,e,github,prefix}){
  const copy=details(t);
  const labels={planner:t("日程助手","Planner"),companion:t("陪伴","Companion"),notebook:t("日记","Journal")};
  const samples=trial.samples.map(sample=>{
    const [a,b,c]=positions(sample.case-1);
    assert.deepEqual(sample.ranks.slice(0,2),[c,a]);
    assert.deepEqual(sample.afterSelection,[a,b]);
    const s=stories[sample.case-1];
    const translated=lang==="zh"?[s[0],s[1],s[2],s[3],s[6]]:english[sample.case];
    const [label,intro,wrong,right,today]=copy[sample.case];
    const rank=sample.ranks.indexOf(b)+1;
    const question=translated[3];
    const splitAfter=lang==="zh"?(sample.case===19?question.indexOf("申请")+2:question.indexOf("，")+1):0;
    return {label,intro,wrong,right,today,question,splitAfter,now:translated[4],
      rankNote:rank?t("这句原话原先排在第 "+rank+" 条。","Your update ranked fourth."):t("这句原话原先没有进入前五条。","Your update was outside the first five."),
      // The replay only needs three authorized original messages.
      rows:[a,b,c].map((n,i)=>({...rows[n],text:translated[i]}))};
  });
  const lead=samples[0];
  const fallback=({product,at,text},j)=>`<button type="button" class="which-source" data-which="${j}" aria-pressed="false" disabled>
    <span>0${j+1}</span><span><small>${new Date(at).toISOString().slice(0,10)} · ${e(labels[product])}</small><strong>${e(text)}</strong></span><span aria-hidden="true">↗</span></button>`;
  const title=t("AI 记得原话，能分清说的是谁吗？","Whose story did the assistant remember?");
  const desc=t("问自己的调动结果，第一条却找到了堂姐。重放忆序在 5,000 条中文消息中的真实检索顺序，看看如何核对当事人、后续和今天的变化。","Ask about your transfer and the first result is about your cousin. Replay a search across 5,000 fictional Chinese messages. Check the person, what happened next and what has changed today.");
  const panel=`<section class="which-demo" id="choose" aria-labelledby="which-question">
    <div class="which-copy">
      <p class="kicker">${t("记忆实测　·　说的是谁","Memory test · Whose story?")}</p>
      <div class="which-tabs" role="group" aria-label="${t("选择故事","Choose a story")}">${samples.map((s,i)=>`<button data-case="${i}" type="button" aria-pressed="${i===0}" disabled>${e(s.label)}</button>`).join("")}</div>
      <h1 id="which-question">${lead.splitAfter?e(lead.question.slice(0,lead.splitAfter))+"<br>"+e(lead.question.slice(lead.splitAfter)):e(lead.question)}</h1>
      <p id="which-lead">${e(lead.intro)}</p>
      <a class="inline" href="#test-method">${t("看 48 个问题的实测结果 ↓","Read the 48-question test ↓")}</a>
    </div>
    <div class="which-paper">
      <div class="which-heading"><span>${t("5,000 条发言中排在最前的两句","Top two matches in 5,000 messages")}</span><button type="button" id="which-reset" hidden>${t("重来","Reset")}</button></div>
      <div id="which-origins">${[lead.rows[2],lead.rows[0]].map(fallback).join("")}</div>
      <div class="which-response" aria-live="polite" aria-atomic="true">
        <p id="which-instruction">${t("点一句原话，看它能回答什么。","Choose a quote to see what it can tell you.")}</p>
        <div id="which-note" hidden><p class="which-meta"></p><blockquote></blockquote><p class="which-context"></p></div>
      </div>
      <div class="which-actions">
        <button id="which-now" type="button" hidden>${t("听听今天的新情况 →","Hear today’s update →")}</button>
        <button id="which-revoke" type="button" hidden>${t("撤回后续的共享","Withdraw the follow-up")}</button>
      </div>
      <noscript><p>${e(lead.right)}</p></noscript>
    </div>
    <p class="caption">${t("故事虚构，排序来自中文实测。查阅和撤回在本机运行，解读为预写示例。","Fictional stories translated from the Chinese retrieval test. Your browser uses the SDK to open a linked source or revoke access. Interpretations are written examples.")}</p>
    <script id="which-input" type="application/json">${JSON.stringify({samples,labels,lang}).replaceAll("<","\\u003c")}</script>
  </section>`;
  const data=section("test-method",t("实测　/　01","Findings　/　01"),
    t("明明问自己的事，怎么找到了堂姐？","Can a search mistake a family member’s story for mine?"),
    t("用 24 件事测试，每件各放两句自己的话，再放一句别人遇到的相似经历。比如我和堂姐都申请调动。查我自己的申请时，堂姐收到的好消息不能算我的结果。每件事沿用原词问一次，再换个说法问一次。","My cousin and I both applied for a transfer. Her good news cannot answer a question about mine. The test covered 24 cases. Each paired two personal messages with a similar one about another person. We asked twice, once with a familiar clue and once in different words."),
    `<p>${t("第一条找对事的有 23 问，找错了 22 问，还有 3 问没有结果。找错的里面，6 问正好拿到了别人的经历。","Of 48 searches, 23 led with the right event, 22 with an unrelated one and 3 returned nothing. In 6 of the wrong matches, the lead was another person’s experience.")}</p>
    <div class="table-wrap"><table><caption>${t("在前五条中能找到什么？","What did the first five results contain?")}</caption>
      <thead><tr><th>${t("问法","Question")}</th><th>${t("至少一句","Either quote")}</th><th>${t("含后续","Update")}</th><th>${t("前后都有","Both")}</th></tr></thead>
      <tbody>${[[t("记得几个原词","Familiar clue"),cue],[t("换了说法","Rephrased"),paraphrase]].map(([label,s])=>`<tr><th>${label}</th><td>${s.anyInFive} / 24</td><td>${s.laterInFive} / 24</td><td>${s.bothInFive} / 24</td></tr>`).join("")}</tbody></table></div>
    <p>${t("还有 12 个问题没有充分依据，仍有 5 个给出了候选。仅凭检索排位，助手不能断定一件事发生过。","Another 12 questions lacked sufficient evidence. Five still returned leads. Ranking alone cannot establish what happened.")}</p>`);
  const method=section("how-to-check",t("接入　/　02","Integration　/　02"),
    t("先让人认出是哪件事","Let the person recognize the right event"),
    t("有人说过“我想搬走”。另一段话只有“申请退回来了”。这两句是否相关，得有原应用的可靠记录或本人确认。","“I might move” and “They sent it back” may be about the same decision. Only link them with reliable source records or the person’s confirmation."),
    `<p>${t("直接看前五条，只有 2 问同时找到前后两句。如果先前的关联都正确，而且人能从前五条中认出相关的一句，再查这件事的首尾，最多有 33 问能找齐。其余 15 问连一个合适的入口都没有。","Only 2 searches included both quotes directly. With the relationships supplied in advance, a person who always recognized the right lead could open both quotes in 33 cases. In 15 cases there was no right lead to choose.")}</p>
    <p class="caution">${t("33 是模拟正确选择的上限。真实使用时，人可能选错，历史也可能漏记。首尾两句还会遗漏中间的变化。","33 is an upper bound under simulated correct selection. People can choose the wrong result, histories may be incomplete and two endpoints can miss changes in between.")}</p>
    <p>${t("把三个产品的记录分开授权。有人撤回来源，或者刚刚补充了一句话，旧回复都要在发出前重新核对。","Get consent in each product. If a source is revoked or a new message arrives, recheck any pending reply before sending it.")}</p>
    <div class="sources">${link(go("benchmarks/#originals"),t("两次相同的话，中间漏了什么？","What happened between two identical quotes?"))}${link(go("guide/"),t("查看接入方法","Integration guide"))}</div>`);
  const lab=section("try-5000",t("本机实验","Local experiment"),t("夜班结束了，还要提醒我吗？","Should the bedtime reminder still go off?"),
    t("有一次，我请助手提醒我，睡前写三件好事。几个月后，我说“最近下夜班太晚，先把这个习惯停一阵”。","I asked for a reminder to write down three good things before bed. Months later, after starting night shifts, I put the habit on hold."),
    `<p>${t("试着问“夜里那个记录快乐的小仪式，我还想继续吗？”换一个找法，看看第 537 条原话还在不在。把记忆预算改成 32 个 token，再试 48 个。","Ask about a little nighttime ritual. Compare the two search methods to see if message 537 surfaces. Then try a budget of 32 tokens and one of 48.")}</p>
    <p>${t("不用登录。一个文件里放了 5,000 条虚构发言。60 个问题预先算过向量，排序和引用在浏览器里现场运行。自己输入的问题按文字找。","The single file contains 5,000 fictional Chinese messages and vectors for 60 fixed questions. Ranking and citation run in your browser. You can type a question for text search. No sign-in.")}</p>
    <div class="sources">
      ${link(prefix+"downloads/meetanew-5000.html",t("打开实验 →","Open the lab in Chinese →"))}
      <a class="inline" download="meetanew-5000.html" href="${prefix}downloads/meetanew-5000.html">${t("保存到本机（HTML，约 1.6 MB）","Save offline (HTML, about 1.6 MB)")}</a>
      ${link(github+"/tree/codex/initial-release/examples/search-lab",t("复现步骤 ↗","How to reproduce ↗"))}
    </div>`);
  const foot=section("reproduce",t("复现　/　03","Reproduce　/　03"),t("自己跑一遍","Try it offline"),
    t("自编中文案例，组合生成的日常短句作为背景。另一次实验会把问题换成两个唯一编号，测的是存取完整性。","The questions and everyday background sentences are fictional. A separate storage check uses unique pairs of identifiers."),
    `<p>${t("用 v0.6.4 导入三个模拟产品的记录，在 1,000 条和 5,000 条时分别重开数据库。两个检查点重复问同一组问题。这里展示 5,000 条的结果。英文页是翻译。","We used v0.6.4 with three simulated products. We reopened SQLite at 1,000 and 5,000 messages and repeated the same questions. The results shown here are from the second checkpoint. The English page is a translation.")}</p>
    <p>${t("另一个实验试着降低常见背景对语义检索的影响，改写题一度从 7 问提高到 23 问。换三批更杂的背景后，分别找回 16、18、18 问。公开英文问题也有退步，默认检索保持原样。","An exploratory adjustment to semantic search raised rephrased matches from 7 to 23 here. With three different backgrounds it found 16, 18 and 18. Coverage fell on a separate English test. Default search is unchanged.")}</p>
    <div class="sources">
      ${link("https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/v0.6.4/meetanew-check-zh.zip",t("下载离线自检包（ZIP）","Offline check kit (ZIP)"))}
      ${link(prefix+"downloads/v0.6.4/meetanew-check-zh.zip.sha256",t("ZIP 校验值","ZIP checksum"))}
      ${link(prefix+"benchmarks/whose.json",t("中文测试数据","Results (JSON)"))}
      ${link(github+"/tree/codex/initial-release/examples/which-story",t("实验方法及限制 ↗","Methods and limits ↗"))}
      ${link(go("benchmarks/#rounds"),t("5,000 轮存取核对","Storage check"))}
    </div>`);
  shell("whose-story/",title,desc,`<div class="wrap">${panel}${data}${letters({lang,t,e,link,github,prefix})}${method}${lab}${foot}${more(go)}</div>`);
}
