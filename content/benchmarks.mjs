import {cluesChapter} from "./clues.mjs";
import {originalsChapter} from "./originals.mjs";
import {decisionChapter} from "./decisions.mjs";
import {budgetChapter} from "./budgets.mjs";
import {costChapter} from "./cost.mjs";
import {diagnostics} from "./diagnostics.mjs";
export { renderBenchmarks };
function renderBenchmarks({results,lang,t,section,share,chart,shell,more,mast,go,github,link}){
  const title=t("AI 记忆评测，找回原话与撤销授权","Agent memory benchmarks for recall and revocation");
  const desc=t("在 365 道有标注依据的 LongMemEval-S 英文测试题里，忆序本地检索有 317 题在前五条找全了相关会话。可切换 token 预算查看关键原话命中数，也可以查看加密 SQLite 在十万轮下的检索耗时。","Timeply’s local search found all supporting sessions in the first five results for 317 of 365 supported English LongMemEval-S questions. Change the quote budget, compare retrieval methods or inspect SQLite latency up to 100,000 turns.");
  const {last20:a,full:b}=results;
  if([a.first,a.top3,b.first,b.top3,b.older,b.recent,b.forbiddenChecks,b.forbiddenFailures.length,b.corrected,b.isolated,b.blockedInFlight,b.priorVisibleWithoutKey].join()!=="12,12,23,24,12,12,56,0,8,8,8,8") throw Error("Review benchmark changes before updating public figures.");
  const docs=github+"/blob/codex/initial-release/";
  const header=mast(t("实测 · SDK v0.5.0 – v0.6.4","Lab notes · SDK v0.5.0 – v0.6.4"),t("几千轮之后，能找回多少原话？","How much can an agent find after thousands of turns?"),desc,
    `<div class="actions">${link("#quote-budget",t("试试 256 个 token","Try 256 tokens"),"button")}${link(go("whose-story/"),t("认错了谁？","Whose story?"))}${link("#originals",t("不花 token 看原话","View originals without a model"))}${link("#clues",t("记得几个词就够？","How many clues?"))}${link("#answer-check",t("答对了吗？","Did it answer correctly?"))}${link("#paraphrase",t("重放一次漏检","Replay a miss"))}${link("#public-sources","LongMemEval")}${link("#cost",t("十万条的时间、空间与 token","Cost at 100k turns"))}${share()}</div>`);
  const current=budgetChapter({lang,t,section,github,link})+cluesChapter({lang,t,go,section,link,github})+decisionChapter({lang,t,section,github,link})+originalsChapter({lang,t,section,github,link})+costChapter({lang,t,section,github,link});
  const test=section("test",t("01　对照实验","01　Controlled test"),t("我们改变了可查的记录范围","Only the search window changed"),
    t("同一款 SDK，两组都先按授权筛选，再使用同样的排序方法，最多返回 3 条。对照组只查最近 20 条。没有调用对话模型，也没有测试其他厂商。","Both runs use the same SDK, permissions, ranking and three-result limit. The control only sees the latest 20 authorized entries. We used no language model and tested no competing products."),
    chart()+`<p>${t("8 组合成对话覆盖心理咨询中的沟通偏好、陪伴、倾诉和个人 Agent，每个场景各有中英文一组。每组分 4 次会话写入 32 条，再问 4 个问题，按原始记录身份计分。","Eight synthetic histories cover counseling preferences, companionship, venting and personal agents in English and Chinese. Each has four sessions, 32 entries and four questions. Scoring checks the identity of the source turn.")}</p>
      <div class="table-wrap"><table><caption>${t("指定原话命中题数","Questions finding the target quote")}</caption><thead><tr><th>${t("判定","Measure")}</th><th>${t("最近 20 条","Last 20")}</th><th>${t("完整历史","Full")}</th></tr></thead><tbody>
      ${[[t("排在首位","Top 1"),"first",32],[t("前 3 条","Top 3"),"top3",32],[t("早期问题 · 前 3 条","Older · top 3"),"older",16],[t("近期问题 · 前 3 条","Recent · top 3"),"recent",16]].map(([name,k,n])=>`<tr><th scope="row">${name}</th><td>${a[k]} / ${n}</td><td>${b[k]} / ${n}</td></tr>`).join("")}
      </tbody></table></div><p>${t("多找回的 12 条都来自较早的记录。这组问题有一半特意询问早期内容。完整检索仍然漏了 4 个早期问题和 4 个近期问题。","All 12 additional hits came from older turns. The fixture deliberately asks about earlier material half the time. Full search still missed four older and four recent questions.")}</p>`);
  const demo=section("paraphrase",t("02　检索实验","02　A missed paraphrase"),t("换个说法，为什么就找不到了？","Why can a paraphrase miss?"),
    t("用户问的是“选话题”，当时说的是“决定谈话方向”。给这个例子补一组同义词，看看能不能找到。只重试这一题，原评测分数不变。","A different choice of words can make retrieval fail. Here the user asks about tea, but the message mentions a kettle. Add one alias and replay this question. The original test score stays unchanged."),
    `<div class="alias-box"><h3>${t("原话与提问","Quote and question")}</h3><blockquote>${t("“我更习惯自己决定谈话方向。”","“I hum a tune while the kettle boils.”")}</blockquote>
    <p>${t("由谁来选话题？","What is my tea ritual?")}</p>
    <p class="caption">${t("补入词组　选话题 ↔ 决定谈话方向","Alias pair　tea ritual ↔ kettle boils")}</p>
    <div id="alias-output" aria-live="polite">${t("未设置词表，未找到原话。","No aliases. No matching quote.")}</div>
    <button class="try" id="alias-try" disabled>${t("补上词表再试","Add an alias and retry")}</button></div>
    <details><summary>${t("查看漏掉的 8 个问题","See all eight missed questions")}</summary><ul>${b.misses.map(x=>`<li>${x.query}</li>`).join("")}</ul></details>`);
  const privacy=section("controls",t("03　授权与更新","03　Consent and updates"),t("什么时候不该给出答案？","When should the app withhold a reply?"),
    t("每种读取范围分别做了 56 项排除检查，均未发现应排除的记录被返回。两组共用写入端，不能把两列相加。","Each window passed 56 exclusion checks. The two arms share writes, so their counts overlap."),
    `<div class="lessons">
    <article><h3>${t("拒绝共享与删除","Opt-out and deletion")}</h3><p>${t("每个场景检查七件事，包括未开启读取、私密写入、口头拒绝、私密提问、排除某款产品、单条删除和撤回后重新开启。口头拒绝只验证了指定说法。","Each case checks a disabled reader, a private write, a spoken opt-out, a private query, an excluded product, a deleted turn and revoke-then-regrant. Natural language checks cover specific phrases only.")}</p></article>
    <article><h3>${t("生成中的回答","Replies in progress")}</h3><p>${t("8 组里，换号后都没有读到前一个人的版本。先取回原话，再撤销来源授权，8 次旧结果都无法通过发送前的复核。已发出去的内容不能收回。","All eight account switches kept each person’s version separate. All eight pending results failed the host’s final check after withdrawal. Already delivered content cannot be recalled.")}</p></article>
    <article><h3>${t("如果原话里没有答案，记忆系统还会搜出结果吗？","What if none of the messages answers the question?")}</h3>
      <p>${t("会。我们在 5,000 条中文合成发言里另问了 12 个没有答案的问题。每次都搜出了相似原话。比如用户聊过买票，没说花了多少积分，助手就不该猜一个数。","Yes. Search returned similar quotes on all 12 unsupported questions in a separate test of 5,000 synthetic Chinese messages. A conversation about tickets may never mention how many points they cost.")} ${link(go("tonight/#results"),t("查看这组检索记录 →","Inspect these results →"))}</p></article>
    <article><h3>${t("用户更正后，还会查到旧偏好吗？","Does search return outdated preferences after a user correction?")}</h3><p>${t("指定同一 <code>factKey</code> 后，8 组更正都排在首位，普通检索未返回旧版本。去掉键后，8 组都还能查到旧偏好。接入方必须明确哪些值彼此替代。","We measure stale results by checking whether an old preference appears after a user corrects it. With the same <code>factKey</code>, the update ranked first in all eight cases and the old value stayed out. Without a key, all eight older preferences remained retrievable. Answer quality needs a separate test.")}</p></article></div>`);
  const size=section("scale",t("04　长对话","04　Long histories"),t("两万轮对话的记忆评测能说明什么？","What did 20,000 turns test?"),
    t("另一个回归测试在数据库重开后，用另一款应用查找原始记录。题目带有明确线索，不能和上方的改述题混算。","A separate regression test reopens the store and queries from a different app. These questions contain explicit clues and use a different fixture from the paraphrase test."),
    `<p>${t("1,000 轮时 9 题首条命中。5,000 轮和 20,000 轮时都是 14 题首条命中。最后一组沿用前面的 14 个问题，增加 15,000 条干扰。","The expected turn ranked first for 9 of 9 questions at 1,000 turns and 14 of 14 at both 5,000 and 20,000 turns. The final run kept the same 14 probes and added 15,000 distractors.")}</p>
    <h3>${t("五千轮对话之后，怎么判断找回了最早的原话？","How can I reproduce an early-message recall test after 5,000 turns?")}</h3>
    <p>${t("这组数据为每一轮分配了唯一编号。测试前先标出目标轮次，问早期问题时，核对第一条结果的编号。找到内容相似但出处不同的句子，首条命中就记为失败。","For a reproducible test, mark a message early in the history, add thousands of later turns and reopen the store. This fixture gives each turn a unique ID. Mark the target in advance and compare the first result to that ID. A similar sentence from a different source fails the top-one check.")}</p>
    <p class="outcome">${t("另一次测试用 10 座城市和 10 种课程组合出 100 个主题，每个主题更正一次，问三种问法。300 次首条都命中更新后的出处。题目给出了城市和课程名，宿主提供了事实键。","Another test combines ten cities and ten classes. Each pair is corrected once and queried three ways. All 300 first results matched the updated source. Questions included both city and class, and the host supplied fact keys.")}</p>
    <p class="caution">${t("以上结果衡量合成数据上的原话检索，不代表真实用户的回答准确率或心理咨询效果。","These synthetic tests measure source retrieval. They establish neither model answer accuracy nor counseling outcomes.")}</p>` + link(docs+"docs/benchmark.md",t("查看长对话脚本与结果 →","Long-history methods →"),"inline"));
  const findings=diagnostics({t,lang,section,github,link});
  const interpretation=section("interpretation",t("07　怎样理解原话","07　Reading a statement"),t("决定去讲，能说明已经上台吗？","Is a decision evidence of an outcome?"),
    t("v0.5.0 有时会建议用最近那次决定来回答另一个问题。v0.6.0 把同一件事和同一种依据分开检查。","In v0.5.0 a recent decision could be marked for reuse on a different question. Version 0.6.0 checks what kind of support a question needs as well as the topic."),
    `<div class="argument"><p>${t("同一个已关联的话题，分别追问那天的决定、后来的结果和今天的感受。只知道当时的决定，就只能把它当作当时的决定来引用。","We asked about the decision, the outcome and the person’s feelings on the same confirmed subject. A decision can only support a statement about the decision.")}</p>
    <p>${t("78 个中英文开发用例中，26 个追问结果等其他信息，16 个当场改口，20 个含有犹豫、转述或过去的说法。另有 16 个明确的偏好或决定，检查是否仍能引用。按相同标准，旧版通过 25 个，修正后通过 78 个。","Our 78 bilingual checks include 26 questions asking for different evidence, 16 updates, 20 qualified statements and 16 positive controls for direct reports. With the same checks, the old version passed 25 and the updated version passed 78.")}</p>
    <p>${t("这些例子用来发现问题和修改规则，只检查系统会不会建议沿用一句话。它们不能代表真实对话的正确率。多模型对比与旧版耗时保留了 v0.5.0 的测量结果。","We used these cases to develop the rules. They test a reuse hint, not accuracy on unseen conversations or generated replies. The model comparison and archived timing table are from v0.5.0.")}</p>
    <div class="sources">${link(go("#timeline"),t("试问三个问题","Try three questions"))}${link(github+"/blob/v0.6.0/scripts/benchmark-interpretation.mjs",t("查看所有用例","See all cases"))}</div></div>`);
  const reproduce=section("reproduce",t("08　复现","08　Reproduce"),t("自己跑一遍","Run it yourself"),
    t("用包含新评测的仓库默认分支，Node.js 22.13 及以上版本，启用内置 SQLite。两种存储都用同一组问题。","Use the default branch containing this benchmark with Node.js 22.13+ and built-in SQLite enabled. Both stores get the same questions."),
    `<div class="terminal sample"><div class="block-title">Shell<button type="button" hidden class="copy" data-copy="replay">${t("复制命令","Copy commands")}</button></div><pre><code id="replay">git clone ${github}.git
cd here-evidence-memory
npm ci --ignore-scripts
npm run build
node scripts/benchmark-boundaries.mjs
node scripts/benchmark-boundaries.mjs --sqlite
node scripts/benchmark-corrections.mjs
node scripts/benchmark-interpretation.mjs
node scripts/benchmark-footprint.mjs --extended
REPEATS=7 node scripts/benchmark-timeline.mjs --extended</code></pre></div>
    <div class="sources">${link(docs+"docs/longmemeval.md",t("公开数据复测说明","Public data protocol"))}${link((lang==="zh"?"../../":"../")+"benchmarks/results.json",t("逐题结果 JSON","Results JSON"))}${link(docs+"scripts/benchmark-boundaries.mjs",t("全部题目与实现","Fixture and code"))}${link(docs+"docs/boundaries.md",t("方法说明","Method") )}</div>`);
  const field=section("deployment",t("独立联测 · 应用服务","Separate app-service test"),
    t("找齐了，也可能多带了一句。","Complete can still mean noisy."),
    t("另一套跨应用服务使用独立的检索实现。以下为开发样例，结果与开源 SDK 分开统计。","A separate three-app service uses an independent retrieval implementation. These development cases describe that service only. They do not measure the open SDK or live user outcomes."),
    `<h3>${t("5,000 条记录里的 24 个故事","24 stories in 5,000 messages")}</h3>
      <p>${t("把指定原话放在前 1,000 条，继续写到 5,000 条再问。上版有 18 题找齐指定句子，这版有 24 题。只有 15 题恰好只带回指定原话，另外 9 题也带回了其他内容。","We planted the requested quotes in the first 1,000 messages and asked after 5,000. The previous service found all the required quotes on 18 questions. The new one found all 24 sets, with exactly the desired quotes on 15 and extra material on 9.")}</p>
      <h3>${t("换个说法再问","How a change in wording affects recall")}</h3>
      <p>${t("另一组共 168 题。至少找回一句，从 35 题增到 80 题。把当初的选择和后来的改口一起找回，只从 6 题增到 25 题。部分场景在不同背景下重复使用，题目参与过调试。","On a separate set of 168 paraphrases, at least one target quote was found on 80 questions, up from 35. Only 25, up from 6, included both the original choice and the later change. The fixtures were used for tuning, and some stories appear in multiple contexts.")}</p>
      <p>${t("这 168 题用的记忆输入由 17,368 增到 18,472 token。算上沿用原词、明确问亲友和缺少答案等问题，588 次查询合计从 67,032 降到 55,979 token。平均读取正文从 35.1 份降到 18.5 份。","Memory input for these 168 questions rose from 17,368 to 18,472 tokens. Across 588 queries including literal wording, questions about relatives and unsupported questions, it fell from 67,032 to 55,979 tokens. Mean full-text reads fell from 35.1 to 18.5.")}</p>
      <p class="caption">${t("2026 年 12 月 30 日，两个版本各用六组 5,000 条合成发言，在独立 PostgreSQL 上重连后对照。计数采用 o200k_base。联测代码未公开。","30 December 2026. Two builds, six sets of 5,000 synthetic messages each. We reconnected to an isolated PostgreSQL database and counted memory input using o200k_base. This integration harness is private.")}</p>`);
  shell("benchmarks/",title,desc,header+`<div class="wrap">${current}${test}${demo}${privacy}${size}${findings}${interpretation}${reproduce}${field}${more(go)}</div>`);
}
