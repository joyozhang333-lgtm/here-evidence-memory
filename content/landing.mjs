import {practice,practiceCopy,openPractice} from "../site/practice.js";
import {cards,replay} from "../site/moments.js";
import {createAgentMemory} from "../dist/agent.js";
export {landing};
function landing({t,lang,go,prefix,link,shell,download,github,scenarios,casePath,e}){
  const demo=cards[lang];
  const snapshot=replay(createAgentMemory,lang,3);
  if(snapshot.evidence.length!==3 || snapshot.next!=="check-now") throw Error("Revisit conversation example");
  const title=t("给 AI 助手加上长期记忆","Long-term memory for AI agents");
  const description=t("续页 Xuye 是开源的 AI Agent 长期记忆系统。换个对话或再次登录，助手能找回用户原话，引用出处，跟上后来改变的决定。同一账号下，经用户授权的应用可以互通。","Xuye is an open-source memory system for AI agents. Retrieve a person’s words after a new login, cite past conversations and follow changes across apps they approve.");
  const source=o=>`${demo.apps[o.product]}　${new Date(o.at).toISOString().slice(0,10).replaceAll("-",".")}　${t("第 "+o.turnId+" 轮","Turn "+o.turnId)}`;
  const sample=practiceCopy[lang];
  const played=openPractice(createAgentMemory,lang,true);
  if(!played.updated||openPractice(createAgentMemory,lang,false).sources.length!==0)throw Error("Practice sources drifted");
  const first=`<section class="cover wrap" data-journal>
    <div class="cover-story">
      <h1>${t("给 AI 助手<br>加上长期记忆。","Long-term memory<br> for AI agents.")}</h1>
      <p class="subtitle">${t("用户不用每次都从头讲起。换个对话，续页也能找回上次的原话和后来改过的决定。","Xuye lets your agent find what someone said in an earlier chat and see what changed since.")}</p>
      <p class="subtitle">${t("经本人同意，同一账号下的应用可以共享记忆。","With permission, other apps on the same account can pick up where they left off.")}</p>
      <div class="actions">${link(go("guide/"),t("接入你的 Agent","Get started"),"button")}${link(go("how-it-works/"),t("了解原理 →","How it works →"))}</div>
      <p class="license">${link(github,t("MIT 开源","Open source · MIT"))}<i></i>TypeScript<i></i>MCP</p>
    </div>
    <div class="folio" id="demo">
      <div class="file-box">
        <div class="cover-back" aria-hidden="true"></div>
        ${practice.map((quote,i)=>`<button class="slip sheet${i}" data-slip="${i}" type="button" disabled aria-haspopup="dialog">
          <span class="slip-meta"><span>${sample.stamps[i]}</span><span>${sample.from}</span><span class="slip-arrow" aria-hidden="true">↗</span></span>
          <span class="slip-quote">${e(quote[lang])}</span>
          <span class="sr">${sample.source}</span>
        </button>`).join("")}
        <section class="now-sheet" aria-label="${t("同一账号在另一款应用的新对话","A new chat in a second app on the same account")}">
          <div class="slip-meta"><span>${sample.today}</span><span>${sample.to}</span><img width="22" height="22" src="${prefix}brand/symbol.svg" alt=""></div>
          <p class="piano-q">${sample.question}</p>
          <div class="piano-a" aria-live="polite" aria-atomic="true">
            <span>${t("助手","Agent")}</span><p id="piano-reply">${e(played.reply)}</p>
          </div>
          <div class="folio-controls">
            <div class="switch" role="group" aria-label="${t("对比两种回答","Compare two replies")}">
              <button type="button" data-with="no" aria-pressed="false" disabled>${t("接入前","Without")}</button>
              <button type="button" data-with="yes" aria-pressed="true" disabled>${t("接入续页","With Xuye")}</button>
            </div>
            <span id="source-count">${t("找到 2 条原话","2 sources")}</span>
          </div>
        </section>
      </div>
      <div class="folio-note">${t("点开纸页可查出处。原话由续页检索，回复为示例。","Open a page to see the source. Live retrieval, sample replies.")}</div>
      <dialog id="source-detail" aria-labelledby="detail-heading">
        <div><h2 id="detail-heading">${t("那天的原话","The original words")}</h2><form method="dialog"><button aria-label="${t("关闭","Close")}" autofocus>×</button></form></div>
        <blockquote id="detail-quote"></blockquote>
        <p id="detail-from"></p><p id="detail-state"></p>
      </dialog>
    </div>
  </section>`;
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
      <h2>${t("三月说不敢上台，九月呢？","In March, she wanted to skip the talk. What changed?")}</h2>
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
    <div><h2>${t("换了应用，记忆还在吗？","How does memory follow a person?")}</h2>
      ${link(go("how-it-works/"),t("看技术原理","See the architecture"),"inline")}</div>
    <div class="argument">
      <h3>${t("在新对话里引用以前的消息","Go back to the source")}</h3>
      <p>${t("聊天机器人说「你提过这件事」，你可以点开看是哪天、在哪个应用里说的。续页的中英文检索代码都已开源。","Each quote has a time, app, session and turn. When an assistant says “you mentioned this,” the person can check where.")}</p>
      <h3>${t("同一件事，能看到前后变化","Follow changes over time")}</h3>
      <p>${t("两次谈话说的是同一件事，用户可以把它们关联起来。搜到以前的打算，也能查到后来的决定。","A person can link two conversations about the same decision. Searching for the original plan can then bring up the later choice.")}</p>
      ${link(go("how-it-works/#links"),t("试试关联两次谈话 →","Try linking two visits →"),"inline")}
      <h3>${t("不同应用，由本人决定是否互通","One login, a second app, the same conversation")}</h3>
      <p>${t("用户在两款应用分别开启共享，就能在同一账号下接着聊。关闭其中一款，会删除它向共享空间提供的记录。","A user can continue a conversation on the same account after opting in to both apps. Revoking one app removes the entries it contributed to that space.")}</p>
      ${link(go("learning/"),t("记住一个人，需要重新训练模型吗？ →","Does an agent need retraining to remember someone? →"),"inline")}
    </div></section>`;
  const comparison=`<section class="flat" id="compare">
    <div><h2>${t("和其他记忆系统有什么区别？","Which memory system fits?")}</h2>
    ${link(go("compare/"),t("查看六种方案与资料来源","Explore six alternatives and sources"),"inline")}</div>
    <div class="shortlist">
      ${[
        [t("续页 Xuye","Xuye"),t("在自己的应用里保存用户原话，追踪变化，回复前再查一次授权。","Keep the person’s words in your app, trace changes and check permission before delivery.")],
        ["Mem0",t("从对话中自动提炼偏好和事实。也可关闭推断，保留原文。","Extract preferences and facts automatically, or disable inference and keep raw text.")],
        ["Zep / Graphiti",t("把人、事和关系放到时间线上，查询某段关系在什么时候成立。","Track how relationships between people and events change in a temporal graph.")],
        ["Letta",t("让多个 Agent 一起维护可编辑的记忆文件。","Give agents shared files they can maintain together.")]
      ].map(([name,body])=>`<div><h3>${name}</h3><p>${body}</p></div>`).join("")}
    </div></section>`;
  const evidence=`<section class="flat" id="research"><div><h2>${t("聊了五千轮，还能找到第一轮吗？","Can an agent find the first turn after 5,000?")}</h2>
    ${link(go("benchmarks/"),t("看评测和没找到的问题","See the tests and misses"),"inline")}</div>
    <div><p>${t("在一次跨应用测试里，写入 5,000 轮，再重开数据库。包含第一轮在内的 14 个指定问题，首条结果都找到了对应原话。","We wrote 5,000 turns, reopened the database and queried from another app. The right source came first for all 14 questions, including one about the first turn.")}</p>
    <p>${t("这组对话是模拟的。换到公开的 LongMemEval-S 英文数据，本地检索在 365 题中有 317 题找全了相关会话。找到谈话后，助手还得核对那句话能不能回答问题。","That test used synthetic conversations. On 365 supported English LongMemEval-S questions, local search found every required session for 317 in five results. An agent still needs to check what the person actually said.")}</p>
    ${link(go("benchmarks/#timeline"),t("十万轮之后，查一次要多久？ →","How long does a read take after 100,000 turns? →"),"inline")}</div></section>`;
  const start=`<section class="flat" id="quickstart"><div><h2>${t("接入你的 Agent","Connect your agent")}</h2><p>MIT　·　TypeScript　·　MCP</p></div>
    <div><p id="storage">${t("把续页接进 TypeScript 项目，或通过 MCP 让其他 Agent 只读查询。默认只存在内存里。要让用户下次登录后还能接着聊，可以在服务端用加密 SQLite 保存。","Embed the library in TypeScript or connect an MCP agent with read-only access. Use a persistent store on the server to keep memory across logins.")}</p>
    <div id="faq" class="actions">${link(go("guide/"),t("查看接入文档","Quickstart"),"button")}${link(go("mcp/"),t("试用 MCP","Try MCP"))}${link(github,"GitHub ↗")}</div></div></section>`;
  shell("",title,description,first+next+`<div class="wrap">${principles}${uses}${comparison}${evidence}${start}</div>`);
}
