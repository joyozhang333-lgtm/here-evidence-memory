import {memoryCost} from "./cost.mjs";
import {workbench} from "./workbench.mjs";
import {cards,replay} from "../site/moments.js";
import {createAgentMemory} from "../dist/agent.js";
export {landing};
function landing({t,lang,go,prefix,link,shell,download,github,scenarios,casePath,e}){
  const demo=cards[lang];
  const snapshot=replay(createAgentMemory,lang,3);
  if(snapshot.evidence.length!==3 || snapshot.next!=="check-now") throw Error("Revisit conversation example");
  const title=t("给 AI 助手加上长期记忆","Long-term memory for AI agents");
  const description=t("知今 MeetAnew 是开源的 AI Agent 长期记忆系统。导入过去的聊天，让助手找回用户原话和出处，记得后来的变化。支持授权跨应用共享、加密 SQLite 和 token 预算。","MeetAnew is an open-source memory system for AI agents. Retrieve a person’s words after a new login, cite past conversations and follow changes across apps they approve.");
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
  const next=`<section class="journal-sheet" id="timeline"><div class="wrap">
    <div class="story-intro">
      <h2>${t("九月决定去讲，十月去了吗？","In March, she wanted to skip the talk. What changed?")}</h2>
      <p>${t("她决定去讲十分钟。只看这三次谈话，助手能回答哪些问题？","By September she was ready to try. How much can an agent tell from three conversations?")}</p>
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
  const examples=[
    t("上次没谈完的那句话，下次还想聊吗？","Pick up a thought from a previous session."),
    t("小木船的帆缝好了，舷窗还在琢磨。","Remember the sail is finished and the windows are still a plan."),
    t("只记住“等我说完再回”，那天的心事不保存。","Keep a preference about listening without saving the story."),
    t("排练改到上午，日程助手能查到新的时间。","Find the new rehearsal time in another app.")
  ];
  const uses=`<section class="flat" id="stories"><h2>${t("哪些产品能用？","Where does this help?")}</h2><div>
    ${scenarios.map((s,i)=>`<a class="use-row" href="${go(casePath(s))}"><strong>${s[lang].name}</strong><span>${examples[i]}</span><b aria-hidden="true">↗</b></a>`).join("")}
  </div></section>`;
  const principles=`<section class="flat" id="api">
    <div><h2>${t("同一个人，换了应用呢？","What happens in a different app?")}</h2>
      ${link(go("guide/#account"),t("查看账号接入方式 →","See the account guide →"),"inline")}</div>
    <div class="argument">
      <h3>${t("只在一个产品点了允许，另一个能看到我的笔记吗？","Can a conversation continue in a second app with the same login?")}</h3>
      <p>${t("不能。归处、超师和生生用同一手机号验证账号。只有两边都同意共享，才能互相查阅选中的原话。只在归处和超师开启共享，生生就读不到。","Yes, when the same user opts in on both apps. GuiChu, ChaoShi and ShengSheng use a verified phone number to identify the account. If you opt in only on GuiChu and ChaoShi, ShengSheng gets no access.")}</p>
      ${link(go("tonight/"),t("试一试。换个应用，今晚还要提醒我吗？ →","Try it. Should the new app remind me tonight? →"),"inline")}
      <h3>${t("以前的对话，可以挑着带过来","Bring in the history you choose")}</h3>
      <p>${t("“我答应主持年会，后来上台了吗？”打开旧聊天，搜“年会”。真正的答案，藏在一句没提年会的话里。你可以挑出想带走的几句，也可以授权应用批量导入。","“I agreed to host the party. Did I go on stage?” Search the old chat for “party”. The answer is in a line that never mentions it. Choose what to bring along or approve a batch import.")}</p>
      <div class="archive-links">${link(go("import/"),t("打开年会故事 →","Try the party example →"),"inline")}
        ${link(go("import/#desk"),t("导入后，能找回哪句？","Find a message from years ago →"),"inline")}</div>
    </div></section>`;
  const comparison=`<section class="flat" id="compare">
    <div><h2>${t("和其他记忆系统有什么区别？","Which memory system fits?")}</h2>
    ${link(go("compare/")+"#same-history",t("128 个 token 能带回哪句话？看三种检索实测","Which quotes fit in 128 tokens? Compare three implementations"),"inline")}<br>
    ${link(go("compare/"),t("查看六种方案与资料来源","Explore six alternatives and sources"),"inline")}</div>
    <div class="shortlist">
      ${[
        [t("知今 MeetAnew","MeetAnew"),t("在自己的应用里保存用户原话，追踪变化，回复前再查一次授权。","Keep the person’s words in your app, trace changes and check permission before delivery.")],
        ["Mem0",t("从对话中自动提炼偏好和事实。也可关闭推断，保留原文。","Extract preferences and facts automatically, or disable inference and keep raw text.")],
        ["Zep / Graphiti",t("把人、事和关系放到时间线上，查询某段关系在什么时候成立。","Track how relationships between people and events change in a temporal graph.")],
        ["Letta",t("让多个 Agent 一起维护可编辑的记忆文件。","Give agents shared files they can maintain together.")]
      ].map(([name,body])=>`<div><h3>${name}</h3><p>${body}</p></div>`).join("")}
    </div></section>`;
  const evidence=`<section class="flat" id="research"><div><h2>${t("半年后换个聊天窗口，AI 还知道我说过什么吗？","Can an agent find the first turn after 5,000?")}</h2>
    ${link(go("benchmarks/#rounds"),t("看 5,000 轮对话怎么逐条核对","Check all 5,000 exchanges"),"inline")}</div>
    <div><p>${t("我们把修表铺的三句原话放进 5,000 条发言，关掉数据库再打开。只用「钥匙」这个线索，找到了第一轮的修表铺，也找到了后来修好的闹钟。","We put three messages among 5,000 turns and reopened the database. Starting with “keys,” we found the shop in the first turn and the clock in the last.")}</p>
    <p>${t("这个故事是虚构的。换成公开的 LongMemEval-S 英文题，本地检索在 365 题里有 317 题能从前五条找全相关会话。另有 23 题缺少依据，检索仍给出了线索。回答以前，得核对原话。","That story is fictional. On LongMemEval-S in English, local search found all supporting sessions in the top five for 317 of 365 questions. It also returned leads on 23 questions without an answer. Check the quotes before replying.")}</p>
    <p>${t("问“我那次调动申请有结果了吗？”排在第一的却是堂姐的好消息。","When we asked about a transfer request, the first result was about a cousin’s transfer.")} ${link(go("whose-story/"),t("看这次检索怎么认错了人 →","See whose story came first →"),"inline")}</p>
    <p>${link(go("whose-story/#letters"),t("给弟弟的信，弟弟给我的信。两封信，AI 分得清吗？ →","Two letters. I tore one up and received the other. Can an agent tell them apart? →"),"inline")}</p>
    <h3>${t("找到了正确原文，助手还会答错吗？","Can an AI give the wrong answer with the right source?")}</h3>
    <p>${t("会。24 道中文选择题，原话都找到了，小模型只答对 16 题。","Yes. In a separate test, a small model answered 16 of 24 supported English questions correctly with the right source.")} ${link(go("benchmarks/#answer-check"),t("看看错在哪儿","See what went wrong"),"inline")}</p>
    <p>${t("另一次十万条短句的测试中，含索引的加密数据库占 "+memoryCost.after+" MB。发给模型的三句中文原话、日期和提示合计 124 个 token。","In a separate test, the encrypted database and index used "+memoryCost.after+" MB for 100,000 short messages. Three English quotes with dates and instructions fit in 99 tokens.")}</p>
    <p>${link(go("learning/#mine"),t("把爸妈接来住一周，还是回家住了三天？看看助手漏了哪句话 →","A week at mine or three days at theirs? See what the search missed →"),"inline")}</p>
    <p>${link(go("benchmarks/#originals"),t("只想翻出当时的原话？试试不调用模型的查法 →","Just want the original words? Open the source viewer →"),"inline")}</p>
    ${link(go("benchmarks/#cost"),t("十万轮要查多久，怎样省 token？ →","How long does recall take? →"),"inline")}</div></section>`;
  const start=`<section class="flat" id="quickstart"><div><h2>${t("接入你的 Agent","Connect your agent")}</h2><p>MIT　·　TypeScript　·　MCP</p></div>
    <div><p id="storage">${t("知今是支持中英文的开源记忆组件。接进 TypeScript 项目，或通过 MCP 让聊天机器人在新对话里引用以前的消息。要想下次登录后还能接着聊，请在服务端配置持久化存储。","MeetAnew is an open-source memory library for chatbots and agents. It can show when a user said something and which app and conversation it came from. Add the TypeScript SDK or connect through read-only MCP. Use a persistent store across logins.")}</p>
    <div id="faq" class="actions">${link(go("guide/"),t("查看接入文档","Quickstart"),"button")}${link(go("mcp/"),t("试用 MCP","Try MCP"))}${link(github,"GitHub ↗")}</div></div></section>`;
  const more=`<details class="deeper" id="try-it"><summary class="wrap">${t("再试一个例子，AI 分得清「决定去」和「真的去了」吗？","Try another story. Did she give the talk, or just decide to go?")}</summary>${next}</details>`;
  shell("",title,description,hero+bridge+today+more+`<div class="wrap">${uses}${principles}${comparison}${evidence}${start}</div>`);
}
