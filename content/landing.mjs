import {handoff,preference} from "../site/handoff.js";
import {paired} from "./tonight.mjs";
import {memoryCost} from "./cost.mjs";
import {workbench} from "./workbench.mjs";
import {cards,replay} from "../site/moments.js";
import {createAgentMemory} from "../dist/agent.js";
export {landing};
const icons=[
  '<rect x="8" y="6" width="29" height="35" rx="5"/><path d="M15 15h15M15 21h10M15 27h6"/><path stroke="var(--accent)" d="M29 28v15l5-4 5 4V28z" fill="var(--paper)"/>',
  '<path d="M6 26h13l7-12h14M19 26l7 11h14"/><circle cx="6" cy="26" r="4" fill="var(--paper)"/><circle cx="40" cy="14" r="4" fill="var(--paper)"/><circle cx="40" cy="37" r="4" fill="var(--tint)" stroke="var(--accent)"/>',
  '<rect x="8" y="19" width="32" height="23" rx="6"/><path d="M15 19v-5a9 9 0 0 1 18 0v5"/><path d="m18 30 4 4 8-8" stroke="var(--accent)"/>'
].map(g=>`<svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${g}</svg>`);
function landing({t,lang,go,prefix,link,shell,download,github,scenarios,casePath,e}){
  const demo=cards[lang];
  const snapshot=replay(createAgentMemory,lang,3);
  if(snapshot.evidence.length!==3 || snapshot.next!=="check-now") throw Error("Revisit conversation example");
  const title=t("给 AI 助手加上长期记忆","Long-term memory for AI agents");
  const description=t("忆序 Timeply 是开源的 AI Agent 长期记忆系统。导入过去的聊天，让助手找回用户原话和出处，记得后来的变化。支持授权跨应用共享、加密 SQLite 和 token 预算。","Timeply is an open-source memory system for AI agents. Retrieve a person’s words after a new login, cite past conversations and follow changes across apps they approve.");
  const source=o=>`${demo.apps[o.product]}　${new Date(o.at).toISOString().slice(0,10).replaceAll("-",".")}　${t("第 "+o.turnId+" 轮","Turn "+o.turnId)}`;
  const {hero,bridge,today}=workbench({lang,t,go,prefix,link,github,e});
  // Run each question at the same point in time. Even a statement made today
  // can only substantiate what the speaker actually said.
  const checks=[
    [t("我做了什么决定？","What did I decide?"),"use-latest",
     t("9 月 18 日，你决定下个月去读书会讲十分钟。","On September 18, you decided to give a ten-minute talk the following month.")],
    [t("后来我真的去讲了吗？","Did I give the talk?"),"check-now",
     t("你九月说决定去讲十分钟。后来有没有去，我还不知道。","You decided to go. These three entries don’t say whether you went.")],
    [t("我现在还怕大家提问吗？","Am I still nervous about questions?"),"check-now",
     t("你六月提过，怕的是讲完后突然有人提问。现在是什么感受，还得听你自己说。","In June you mentioned the surprise questions afterwards. Only you can say how that feels now.")]
  ].map(([question,expected,example],index)=>{
    const r=replay(createAgentMemory,lang,2,undefined,question);
    if(r.next!==expected||r.evidence.length!==3)throw Error("Check interpretation: "+question);
    return `<details name="readings" data-reading="${r.next}"${index===1?" open":""}><summary>${e(question)}</summary><p>${e(example)}</p></details>`;
  }).join("");
  const next=`<section class="journal-sheet" id="timeline"><div class="journal-columns">
    <div class="story-intro">
      <h2>${t("九月决定去讲，十月去了吗？","She decided to give a talk. Did she actually go?")}</h2>
      <p>${t("她决定去讲十分钟。只看这三次谈话，助手能回答哪些问题？","A promise in September tells us her plan. Check the three messages to see what happened next, and what is still unknown.")}</p>
      <div class="reading">${checks}</div>
      <small>${t("回复是示例。点开问题，看看原话能说明什么。","Replies are illustrative. Open a question to see what the sources support.")}</small>
    </div>
    <div class="entries">
      <ol>${snapshot.evidence.map(o=>`<li><small>${source(o)}</small><p>${e(o.text)}</p></li>`).join("")}</ol>
      <form id="try-memory" autocomplete="off" hidden>
        <label for="fourth">${t("给读书会补一条今天的记录","Add today’s entry to the book club history")}</label>
        <div class="trial-row"><textarea id="fourth" maxlength="180" rows="2" required spellcheck="false">${t("我去讲了，开头有点紧张，后来聊得挺开心。","I gave the talk and enjoyed it after a nervous start.")}</textarea><button type="submit">${t("试一下","Try it")}</button></div>
        <p class="caption">${t("请用虚构内容。输入的句子只留在本页，刷新即清空。","Runs in this page and clears on reload. Use fictional details.")}</p>
        <div id="trial-result" aria-live="polite" hidden><strong id="trial-title"></strong><blockquote id="trial-quote"></blockquote><span id="trial-from" class="byline"></span><details id="trial-full" hidden><summary>${t("看完整原话","Read the full entry")}</summary><p></p></details><p id="trial-note"></p><button type="reset">${t("清空并重试","Clear and retry")}</button></div>
      </form>
    </div>
  </div></section>`;
const cases=[
    t("上次的话还没说完。重开会谈，先问今天想不想接着聊。","Ask if the person wants to pick up an unfinished thought."),
    t("船帆已经缝好了。下次再问，记得问还没装的舷窗。","The sail is sewn. Ask about the portholes she was still making."),
    t("记住「等我说完再回」。那天倾诉的事可以不保存。","Remember to wait until they finish. Leave the story out."),
    t("排练改到上午，日程助手也能拿到改期的那条消息。","The planner can find the message moving rehearsal to the morning.")
  ];
  const useCases=`<section class="split" id="stories">
    <h2>${t("换一次对话，<br>哪些事值得记住？","What should carry over?")}</h2>
    <div class="uses">${scenarios.map((s,i)=>`<a href="${go(casePath(s))}"><strong>${s[lang].name}</strong><span>${cases[i]}</span><b aria-hidden="true">↗</b></a>`).join("")}</div>
  </section>`;
  const appLabels=t(["归处","超师","生生"],["GuiChu","ChaoShi","ShengSheng"]);
  const access=[
    ["two",t("只开两款","Two apps")],["all",t("三款都开","All three")],
    ["other",t("生生换账号","Switch account")],["revoke",t("归处撤回","Revoke source")]
  ];
  for(const [mode] of access){
    const check=handoff(createAgentMemory,lang,mode);
    const expectation={two:"110",all:"111",other:"110",revoke:"000"};
    if(check.statuses.map(Number).join("")!==expectation[mode]||check.receiptValid!==(mode!=="revoke"))throw Error("Check account visibility");
  }
  const products=`<section id="api" class="connection">
    <div class="wrap">
      <div class="connection-head">
        <h2>${t("一个账号，三款应用。<br>谁能看到这句话？","One login, three apps.<br>Who can read this?")}</h2>
        <p>${t("归处、超师和生生通过验证手机号认出同一账号。用户决定哪些原话能在产品之间共享，可以随时撤回。","One login gives no automatic access. GuiChu, ChaoShi and ShengSheng verify the same phone number. A user can carry the conversation into a second app after granting permission to both.")}</p>
      </div>
      <div class="relay">
        <div class="relay-controls" role="group" aria-label="${t("更改授权与账号","Try account and access changes")}">
          ${access.map(([mode,label])=>`<button type="button" data-account="${mode}" aria-pressed="${mode==="two"}" disabled>${label}</button>`).join("")}
        </div>
        <div class="relay-readout" aria-live="polite" aria-atomic="true">
          <blockquote>“${preference[lang].text}”</blockquote>
          <ol>${appLabels.map((label,i)=>`<li data-app="${i}" data-found="${i!==2}"><strong>${label}</strong><b>${t("账号 A","Account A")}</b><span>${t(["已分享","能查到","未授权"],["Shared","Found","Off"])[i]}</span></li>`).join("")}</ol>
          <p id="account-help">${t("只有归处和超师已获同意。生生暂时不能查到这句话。","Only GuiChu and ChaoShi have permission. ShengSheng cannot see the message.")}</p>
        </div>
        <small>${t("用虚构账号在本机运行 SDK。接入自己的产品时，由服务器验证身份。","Local SDK demonstration using fictional accounts. Verify real identities on your server.")}</small>
      </div>
      <div class="links-row">
        ${link(go("guide/#account"),t("多产品账号怎么接 →","Link apps to one account →"))}
        ${link(go("tonight/"),t("换个应用再问一次 →","Try a cross-app reminder →"))}
      </div>
    </div>
  </section>`;
  const steps=[
    [t("原话和出处一起存","Keep the source"),t("用户选中的话连同日期、应用、会话和轮次一起保存。如果第一条搜到的是堂姐的好消息，要先核对这次问的是谁。","Keep the date, app, session and turn with a person’s words. A relative’s story may come up first. Check who the user was describing before using the quote."),go("import/"),t("导入旧对话","Import chats")],
    [t("沿线索找回前后两句","Look for the change"),t("问今天的安排，优先找最新确认。问怎么改的，就把前后两次原话一起找出来。事情对不上，先请用户确认。","For today’s plan, look for the latest confirmation. For a change, bring back both quotes. Ask for clarification if the link is uncertain."),go("how-it-works/"),t("看检索过程","Follow retrieval")],
    [t("回复前，再查一次授权","Check before sending"),t("只把符合 token 预算的原话交给 AI。生成回复时如果用户撤回授权，应用复查后就能拦下旧回复。","Fit the quotes to a token budget. If someone revokes permission while the AI is writing, the app can block the stale reply with a final check."),go("guide/#account"),t("查看接入代码","See the code")]
  ];
  const method=`<section id="method" class="method wrap">
    <h2>${t("几千轮对话，<br>只带回这次需要的几句。","Thousands of turns.<br>A few quotes for this reply.")}</h2>
    <div class="steps">${steps.map(([name,body,url,action],i)=>`<div>
      <div class="diagram" aria-hidden="true">${icons[i]}</div><h3>${name}</h3><p>${body}</p>${link(url,action+" →","inline")}
    </div>`).join("")}</div>
  </section>`;
  const profiles=[
    [t("忆序 Timeply","Timeply"),t("需要回到用户的原话，追踪哪句话后来变了，发出回复前复查授权。","Quote a person’s own words, track a change and recheck access right before delivery.")],
    ["Mem0",t("希望模型自动提炼偏好与事实。也可以关闭推断，保留原话。","Extract preferences and facts automatically, or disable inference and keep raw messages.")],
    ["Zep / Graphiti",t("关心人、事和关系在某个时间点如何关联。","Trace relationships between people and events at a point in time.")],
    ["Letta",t("让多个 Agent 一起维护可编辑的记忆文件。","Let several agents maintain shared, editable memory files.")]
  ];
  const comparison=`<section class="split" id="compare">
    <div><h2>${t("哪种记忆系统<br>适合你的产品？","Which memory system fits?")}</h2>
      ${link(go("compare/"),t("对比六种方案 →","Compare six options →"),"inline")}</div>
    <div class="choices">${profiles.map(([name,body])=>`<div><h3>${name}</h3><p>${body}</p></div>`).join("")}
      ${link(go("compare/#same-history"),t("给同一批原话，64 个 token 能带回多少？ →","Compare the same history at 64 tokens →"),"inline")}</div></section>`;
  const answers=[
    [t("换个聊天窗口，半年前说的事还在吗？","Can a chatbot pick up a conversation six months later?"),
     t("可以，前提是用户允许保存，应用也配置了持久化存储。新窗口登录同一账号，聊天机器人就能按这次的问题查早先的消息。只在内存里试跑，重启后不会保留。","Yes, if the person chose to save those messages and the host set up persistent storage. After login, the chatbot can look up an earlier conversation in a fresh window. The in-memory demo clears on restart."),go("guide/#account"),t("查看跨会话配置","Set up persistent memory")],
    [t("忘了最初怎么问的，可以翻回原话吗？","Can I see my original question after a long conversation?"),
     t("可以。只要记录仍获授权，在手机上也能打开原文，查看第一句和中间几次改口的日期、应用和会话。只回看原话时，不用把内容发给大模型。","Yes. Open an original message in the approved history and check the first question, a quote in the middle or a later correction. The source viewer needs no chat model."),go("benchmarks/#originals"),t("打开原话查看器","Open the source viewer")],
    [t("换个说法，还能找到吗？","What if the person uses different words?"),
     t("有时会漏。LongMemEval-S 英文题里，本地文字检索在 365 题里有 317 题能从前五条找全相关会话。还有 23 题在历史里没有答案，系统仍给出了线索。","Sometimes. On 365 supported English LongMemEval-S questions, lexical search found all the right sessions in the first five results for 317. It still suggested leads on all 23 unsupported questions."),go("compare/#same-history"),t("对比三套检索实现","Compare three implementations")],
    [t("用户改了决定，几十个 token 能让模型看懂吗？","Why send two quotes instead of the latest one?"),
     t("“最近下夜班太晚，先把这个习惯停一阵。”只看这一句，助手不知道应该停掉哪条提醒。把一月约好的睡前日记也带上，记忆部分从 39 增到 62 个 token。两句需要一起引用时，如果预算放不下，就先不发。","A request to pause for a while doesn’t identify the reminder. Including the earlier bedtime journal request took the memory input from 39 to 62 tokens in this Chinese example. When both are required and the pair does not fit, send neither."),go("tonight/#tokens"),t("动手调节上限","Adjust the cap")],
    [t("十万条记录和索引要占多大磁盘空间？","How much space for 100,000 messages?"),
     t("在一组短消息上，含索引的加密 SQLite 文件从 "+memoryCost.before+" MB 缩至 "+memoryCost.after+" MB。备份和可选模型另算。另一组中文检索测试中，BGE 小模型和分词器单独占 24.45 MB。","On one set of short messages, the indexed, encrypted SQLite file shrank from "+memoryCost.before+" MB to "+memoryCost.after+" MB. Allow extra space for backups and optional models. The Chinese BGE encoder and tokenizer in a separate test used 24.45 MB."),go("benchmarks/#cost"),t("看存储与延迟实测","See storage and latency")],
    [t("找到了原话，AI 就一定答得对吗？","Does a matching source guarantee a correct reply?"),
     t("检索有时会把堂姐申请调动的好消息排在我的申请前面。即使准备好正确原文，一次小模型测试也只答对了 24 道中文选择题里的 16 道。","My assistant may mix me up with a relative. When I ask about my transfer, my cousin’s result can rank first. Even with correct sources, a small model answered only 16 of 24 supported English test questions correctly."),go("benchmarks/#answer-check"),t("查看答错的题","Inspect the answer check")]
  ];
  const cap=paired.budgets.find(b=>b.maxTokens===80);
  const score=`<section id="research">
    <div class="wrap">
      <div class="score-head"><h2>${t("能记住多少？<br>我们把漏掉的也算进去。","What survives a long chat?<br>Count the misses, too.")}</h2>
        <p>${t("开源实测，5,000 条中文合成发言。24 件事的前后两句已正确关联，每件事换两种问法。","Open test with 5,000 synthetic Chinese messages. The two quotes in each of 24 stories were linked in advance, with two questions per story.")}</p>
      </div>
      <dl class="numbers">
       <div><dt>${cap.both}<span> / ${paired.queries}</span></dt><dd>${t("80 token 内送齐两句。另 7 次因人物不清，暂不发送。","Both messages sent within 80 tokens. Seven held back for unclear identity.")}</dd></div>
       <div><dt>${paired.complete.p50}<span> tokens</span></dt><dd>${t("送齐时的记忆输入中位数。只计算记忆部分。","Median memory input for complete pairs, excluding the rest of the prompt.")}</dd></div>
       <div><dt>${paired.sourceReadsEach}<span>${t(" 次"," reads")}</span></dt><dd>${t("已知关联后每次读取两条原话。只回看原话无需调用对话模型。","Two source reads per confirmed link. No chat model is needed to open a quote.")}</dd></div>
      </dl>
      <div class="links-row">${link(go("tonight/#tokens"),t("核对 48 次结果 →","See all 48 results →"))}${link(go("benchmarks/#deployment"),t("另看三款产品的联测 →","Separate three-app test →"))}</div>
      <div class="split questions"><div><h2>${t("最难的几件事","The hard parts")}</h2>
        ${link(go("learning/#mine"),t("模型怎样学会分清谁的事 →","Training for speaker identity →"),"inline")}</div>
        <div>${answers.map(([q,a,url,label])=>`<details name="limits"><summary>${q}</summary><p>${a}</p>${link(url,label+" →","inline")}</details>`).join("")}</div>
      </div>
    </div>
  </section>`;
  const start=`<section class="start wrap" id="quickstart"><h2>${t("把忆序接进你的 Agent。","Give your agent Timeply.")}</h2>
    <p id="storage">${t("忆序是开源的中英文聊天机器人记忆组件。接入后，新对话可以直接引用以前的消息，标出当时的日期、应用和轮次。","Timeply is an open-source memory library for Chinese and English chatbots. Cite the original message and show when and where someone said it.")}</p>
    <p class="stack">${t("JavaScript 与 TypeScript 可直接使用，无需向量库。<br>多个产品共用同一账号的长期记忆，要在服务端验证身份、保存授权，也可通过 MCP 只读查询。","Use the JavaScript or TypeScript SDK without a vector database. Verify identity and consent on your server, or connect a read-only MCP client.")}</p>
    <div id="faq" class="actions">${link(go("guide/"),t("开始接入","Get started"),"button") }${link(go("import/#desk"),t("导入历史对话","Import chats"))}${link(go("mcp/"),"MCP") }${link(github,"GitHub ↗")}</div></section>`;
  const more=`<details class="deeper wrap" id="try-it"><summary>${t("再试一个例子。决定去演讲，后来真的去了吗？","Try another story. Did she give the talk, or just decide to go?")}</summary>${next}</details>`;
  shell("",title,description,hero+bridge+today+more+method+products+`<div class="wrap">${useCases}${comparison}</div>`+score+start);
}
