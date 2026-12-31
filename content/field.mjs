import {readFileSync} from "node:fs";
import {createAgentMemory} from "../dist/agent.js";
import {encounters,replayEncounter} from "../site/encounters.js";
import {paired} from "./tonight.mjs";
import {memoryCost} from "./cost.mjs";
import {handoff,preference} from "../site/handoff.js";


// Keep the numbers in the walkthrough verifiable from the public measurements.
// The repeat sample and the cold-start sample have different denominators.
const sample=JSON.parse(readFileSync("examples/quickstart/results.json","utf8"));
const counts=Object.values(sample.budgets).map(item=>item["5000"]);
const limit=128;
const values=counts.flatMap(item=>Object.entries(item.successfulReadCountAt256)
  .flatMap(([n,times])=>Number(n)<=limit?Array(times).fill(Number(n)):[]));
const cold=sample.cold.zh["5000"];
function median(values){
  const sorted=[...values].sort((a,b)=>a-b);
  if(sorted.length===0||!sorted.every(Number.isFinite))throw Error("Check sample");
  return (sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2;
}
if(counts.length!==2||counts.some(s=>s.tested!==100||s.allThree[String(limit)]!==s.tested)
  ||values.length!==200||cold.lookupMs.length!==20||cold.bytes.length!==20)throw Error("Review the benchmark copy");

export function highlights({t,prefix,link}){
  const features=[
    ["source","#path",t("每句引用都有出处","Open the original"),
      t("点开引用，回到用户说过的那句话。日期、应用、对话轮次都在。","Open a quote to see the date, the app and the exact turn in the conversation."),t("核对出处","Check a source")],
    ["change","#year",t("跟上同一个人的变化","Follow a change"),
      t("两次约定放在一起。目标改了，教练下次问的问题也跟着变。","Put two agreements side by side. A new goal can change the next question your agent asks."),t("看她一年的变化","Follow her year")],
    ["consent","#api",t("由用户决定记什么","Respect a change of mind"),
      t("用户可以只分享一句。撤回之后，应用能拦下还没发出的回复。","Share a single line or withdraw it. Even a draft in progress can be stopped before it goes out."),t("试着撤回","Try revoking access")]
  ];
  return `<section id="why" class="benefits" aria-labelledby="why-title"><div class="wrap">
    <div class="lead"><p class="flag">${t("什么时候选忆序","When to choose Timeply")}</p>
      <h2 id="why-title">${t("当你的 AI 需要<span>长期了解一个人。</span>","When your agent needs to know a person over time.")}</h2>
      <p>${t("心理咨询、倾诉陪伴、AI 教练和成长日记。<span>用户会回来，也会改变。</span>","In counseling, companionship, coaching and journaling, people come back. And people change.")}</p>
    </div>
    <div class="principles">${features.map(([icon,target,name,body,action])=>`<a href="${target}">
      <div class="object"><img src="${prefix}brand/${icon}.webp" alt="" width="608" height="380" decoding="async"></div>
      <div><h3>${name}</h3><p>${body}</p><span>${action} <i aria-hidden="true">↓</i></span></div>
    </a>`).join("")}</div>
    <div class="jump-compare">${link("#compare",t("和 Mem0、Zep、Letta 有什么不同？","How does it compare with Mem0, Zep and Letta?"),"inline")}</div>
  </div></section>`;
}

export function encountersPanel({t,lang,e,link,go,prefix}){
  const examples=encounters.map((item,i)=>{
    const c=item[lang];
    const {rows}=replayEncounter(createAgentMemory,item,lang);
    const after=replayEncounter(createAgentMemory,item,lang,true);
    if(after.current||after.rows.length!==1||after.rows[0].text!==c.lines[0]||
       rows.some((r,n)=>r.text!==c.lines[n]))throw Error("Check example before publishing");
    return `<article class="scene-pane" id="case-${item.id}" data-pane="${item.id}" aria-labelledby="title-${item.id}">
      <div class="scene-past"><h3 id="title-${item.id}">${e(c.headline)}</h3>
        <ol>${rows.map((r,n)=>{
          const date=new Date(r.at);
          const display=date.toLocaleDateString(lang==="zh"?"zh-CN":"en-US",{month:"short",day:"numeric",timeZone:"UTC"});
          return `<li><small><time datetime="${date.toISOString().slice(0,10)}">${display}</time><span>${c.source} / ${t("第 "+r.turnId+" 轮","Turn "+r.turnId)}</span></small><blockquote>${e(r.text)}</blockquote></li>`;
        }).join("")}</ol>
        <button type="button" data-withdraw="${item.id}" aria-pressed="false" hidden>${t("撤回第二句","Remove second quote")}</button>
      </div>
      <div class="scene-now">
        <small>${t("今天，用户说","Today’s message")}</small><blockquote>“${e(c.today)}”</blockquote>
        <div class="reply-line"><img width="20" height="20" src="${prefix}brand/symbol.svg" alt="">${t("助手可以这样回应","An example reply")}</div>
        <div aria-live="polite" aria-atomic="true"><p class="sample-reply">${e(c.reply)}</p>
          <p class="reason">${e(c.detail)}</p></div>
        ${link(go("use-cases/"+item.id+"/"),t("查看"+c.label+"接入思路 →","Explore this use case →"),"inline")}
      </div>
    </article>`;
  }).join("");
  return `<section id="stories" class="applications wrap" aria-labelledby="who-title">
    <div class="lead"><p class="flag">${t("应用场景","Use cases")}</p>
      <h2 id="who-title">${t("过去说过的话，怎样帮到今天？","How can an earlier conversation help today?")}</h2>
    </div>
    <div class="scene-toggle" role="group" aria-label="${t("选择产品场景","Choose an application")}" hidden>
      ${encounters.map((item,i)=>`<button type="button" data-scene="${item.id}" aria-pressed="${i===0}" aria-controls="case-${item.id}">${e(item[lang].label)}</button>`).join("")}
    </div>
    <div class="scene-deck">${examples}</div>
    <div class="scene-note"><small>${t("虚构案例。应用已关联同一主题的两句原话，浏览器实际执行查询与撤回。回复为示例。","Fictional cases with two quotes linked by the app. Retrieval and removal run locally. Replies are illustrative.")}</small>
      ${link(go("research/#practice"),t("看看设计依据 ↗","Research behind the design ↗"),"inline")}</div>
  </section>`;
}

export function instrument({t,link,go,e}){
  const steps=[
    [t("建立索引","Index"),t("保留原文，按需读取。","Keep the words, fetch on demand."),
      t("用户授权后，把原话、时间和出处写入同一账号的记忆空间。加密 SQLite 可以在本地按索引查找，原始对话留在你的系统里。","Store the words, date and source in a consented account space. An indexed, encrypted SQLite store runs on your own infrastructure."),
      "01",t("5,000 条消息","5,000 messages"),t("每个点代表一条模拟发言，按最初授权演示。","One dot per fictional message, starting with full consent.")],
    [t("寻找关联","Connect"),t("从「钥匙」找到「闹钟」。","From the keys to the clock."),
      t("先用「钥匙」找到六月的原话。再顺着同一句里的「修表铺」和「工作台」，找回二月的回忆与十月的结果。两把钥匙都匹配时，先问是哪一把。","“Keys” leads to June. “Repair shop” and “workbench” in that message lead back to February and forward to October. If two sets of keys fit, ask which one."),
      "02",t("2 条关联","2 links"),t("这里用原话里的词，不需要预设话题。","Here, shared phrases connect the messages without topic tags.")],
    [t("选取原话","Select"),t("只发送用得上的原话。","Keep the prompt small."),
      t("把找到的三句原话连同出处交给助手。应用可以限制读取次数和记忆占用的 token，直接查看出处时无需调用大模型。","Pass the three matching quotes and their sources to the agent. Limit source reads and memory tokens separately. Opening an original calls no language model."),
      "03",t("3 句原话","3 quotes"),t("二月的修表铺，六月的决定，十月的闹钟。","The shop in February, the June decision and the clock in October.")],
    [t("发送复核","Recheck"),t("授权一变，重新核对。","Stop a draft when access changes."),
      t("如果用户撤回日记授权，二月和十月的原话随之失效。应用在发送前调用 isCurrent()，丢弃旧草稿，再用六月的原话提问。","If the owner withdraws journal access, February and October drop out. Before sending, the app calls isCurrent(), drops the old draft and asks about June’s plan."),
      "04",t("1 句仍可用","1 quote left"),t("只能确认「想搬回家」，现在还要问「后来搬了吗？」","June shows an intention. The agent still needs to ask if the workbench moved.")]
  ];
  const stats=[
    [median(values),t(" 次"," reads"),t("找齐三句的原文读取次数","Source reads to retrieve all three quotes")],
    [median(cold.lookupMs).toFixed(1)," ms",t("重新打开数据库后的首次检索","First search after reopening the database")],
    [(median(cold.bytes)/1e6).toFixed(2)," MB",t("5,000 条短消息的 SQLite 主文件","SQLite file with 5,000 short messages")]
  ];
  return `<section id="method" class="engine" aria-labelledby="engine-title">
    <div class="wrap">
      <div class="lead"><p class="flag">${t("工作原理","Under the hood")}</p>
      <h2 id="engine-title">${t("5,000 条消息，只带回 3 句。","5,000 messages in. Three quotes back.")}</h2>
      <p>${t("以修表铺为例，看一次检索如何找到三句原话。","Follow one lookup through the repair shop story.")}</p></div>
      <div class="engine-grid">
        <div class="scope" aria-hidden="true">
          <canvas width="1080" height="800"></canvas>
          <svg viewBox="0 0 540 400" class="scope-fallback" fill="none">${Array.from({length:46},(_,i)=>`<path d="M58 ${202+i*2} C185 ${24+i*4} 307 ${355-i*3} 492 ${96+i*2}" stroke="${[8,22,38].includes(i)?"#72a7ff":"#536180"}" stroke-width="${i===22?3:1}"/>`).join("")}</svg>
          <div class="scope-key"><span data-field-count>${steps[0][4]}</span><span data-field-note>${steps[0][5]}</span></div>
        </div>
        <div class="stages">
          <div class="stage-tabs" role="group" aria-label="${t("检索步骤","Retrieval stage")}" hidden>${steps.map(([s,,,n],i)=>`<button type="button" data-stage="${i}" aria-controls="step-${i}" aria-pressed="${!i}"><span>${n}</span>${s}</button>`).join("")}</div>
          <div class="stage-text" aria-live="polite" aria-atomic="true">${steps.map(([short,h,b,n,value,note],i)=>`<div id="step-${i}" data-count="${e(value)}" data-note="${e(note)}"><h3>${h}</h3><p>${b}</p></div>`).join("")}</div>
          <div class="advance"><button type="button" data-next-stage hidden>${t("下一步","Next")} <span aria-hidden="true">→</span></button>
            ${link(go("how-it-works/#architecture"),t("查看技术原理 ↗","Read the architecture ↗"),"inline")}</div>
        </div>
      </div>
      <div id="research" class="measures">
        <dl>${stats.map(([n,unit,label])=>`<div><dt>${n}<span>${unit}</span></dt><dd>${label}</dd></div>`).join("")}</dl>
        <div><p>${t("修表铺单题实测中位数 · 5,000 条中文合成消息 · 200 次独立建库，读取上限 128 次。耗时与空间另测 20 次。Apple M2，SDK 0.6.4，不含建索引与模型生成。","Medians for this one Chinese query over 5,000 synthetic messages. 200 databases with a 128-read cap. Time and file size measured in 20 separate runs. Apple M2, SDK 0.6.4. Excludes indexing and generation.")}</p>
        ${link(go("guide/#local"),t("下载示例复测 ↓","Reproduce the test ↓"),"inline")}</div>
      </div>
    </div>
  </section>`;
}

export function permissions({t,lang,go,link,prefix}){
  const apps=t(["日记","AI 教练","陪伴助手"],["Journal","Coach","Companion"]);
  const access=[
    ["two",t("只开两款","Two apps")],["all",t("全部授权","Allow all")],
    ["other",t("切换账号","Switch account")],["revoke",t("撤回共享","Revoke")]
  ];
  for(const [mode] of access){
    const check=handoff(createAgentMemory,lang,mode);
    const expectation={two:"110",all:"111",other:"110",revoke:"000"};
    if(check.statuses.map(Number).join("")!==expectation[mode]||check.receiptValid!==(mode!=="revoke"))throw Error("Check account visibility");
  }
  const icons=[
    '<path d="M10 7h27v31H14a4 4 0 0 0-4 4zM10 42a4 4 0 0 1 4-4h23v4H14M17 7v30M23 17h8"/>',
    '<circle cx="23" cy="25" r="16"/><circle cx="23" cy="25" r="9"/><path d="M23 25 37 11l6-1-1-5-5-1-1 6"/>',
    '<path d="M6 22a18 16 0 1 1 13 15L9 41l2-8a15 15 0 0 1-5-11zM16 23h.5M24 23h.5M32 23h.5"/>'
  ];
  return `<section id="api" class="access wrap" aria-labelledby="access-title">
    <div><p class="flag">${t("跨应用记忆","Across apps")}</p>
      <h2 id="access-title">${t("同一个账号，<br>谁能读到这句话？","One account.<br>Who can read this?")}</h2>
      <p>${t("用户在日记里选中一句话，允许教练读取。换到陪伴助手，要经本人同意，才能在同一空间继续使用。","A person shares one line from their journal with a coach. A companion app needs its own permission to read that shared space.")}</p>
      <div class="access-controls" role="group" aria-label="${t("试着改变权限","Try changing the permissions")}">
        ${access.map(([id,name])=>`<button type="button" data-account="${id}" disabled aria-pressed="${id==="two"}">${name}</button>`).join("")}
      </div>
      ${link(go("guide/#account"),t("如何关联多个产品的账号 →","Link accounts across products →"),"inline")}
    </div>
    <div class="switchboard" data-channel="two">
      <blockquote>“${preference[lang].text}”</blockquote>
      <div class="wires" aria-hidden="true">
        <svg viewBox="0 0 600 120" preserveAspectRatio="none" fill="none" stroke-linecap="round">
        ${["M300 12 V26 C300 84 100 20 100 113","M300 12 L300 113","M300 12 V26 C300 84 500 20 500 113"].map((d,i)=>`<g data-wire="${i}" data-lit="${i<2}"><path d="${d}"/><path d="${d}" pathLength="100"/></g>`).join("")}</svg>
        <div><img width="28" height="28" src="${prefix}brand/symbol.svg" alt=""></div>
      </div>
      <ol>${apps.map((app,i)=>`<li data-app="${i}" data-found="${i<2}"><svg aria-hidden="true" viewBox="0 0 48 48" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.3" width="35" height="35">${icons[i]}</svg>
        <strong>${app}</strong><b>${t("账号 A","Account A")}</b><span>${t(["已分享","能查到","未授权"],["Shared","Found","Off"])[i]}</span></li>`).join("")}</ol>
      <p id="account-help" aria-live="polite" aria-atomic="true">${t("同一账号登录，只有教练获得了日记的共享权限。","Only the coach has access to what the journal shared.")}</p>
      <small>${t("本地 SDK 演示 · 模拟登录和授权","Local SDK demo · Simulated logins and grants")}</small>
    </div>
  </section>`;
}

export function selection({t,go,link}){
  const alternatives=[
    ["Mem0",t("自动提取偏好和事实","Extract preferences and facts"),t("把长对话整理成可更新的记忆，也可以直接保留原文。","Turn conversations into updatable facts or retain raw messages.")],
    ["Zep",t("按时间查询关系","Query relationships over time"),t("用时序知识图谱追踪人、事和关系在特定时间的状态。","Use a temporal graph to examine relationships at a point in time.")],
    ["Letta",t("多个 Agent 共同维护资料","Edit context across agents"),t("多个 Agent 可以在共享的 Git 仓库里共同维护计划与资料。","Give agents a shared Git repository for work plans and project files.")]
  ];
  return `<section id="compare" class="choose"><div class="wrap">
    <div class="lead"><p class="flag">${t("选型对比","Choosing a memory system")}</p>
      <h2>${t("你的产品，<span>最需要记住什么？</span>","What does your product need to remember?")}</h2></div>
    <div class="choose-grid">
      <div class="choose-us">
        <h3>${t("用户亲口说过的话，<span>和后来的改变。</span>","The person’s words and what changed.")}</h3>
        <p>${t("当用户会问「我什么时候说过？」或「我后来改主意了，为什么还在提醒我？」，优先考虑忆序。","Choose Timeply when someone might ask “When did I say that?” or “Why are you still reminding me after I changed my mind?”")}</p>
        <div class="choice-brand"><strong>${t("忆序 Timeply","Timeply")}</strong><span>${t("原话 · 变化 · 授权","Quotes · Updates · Consent")}</span></div>
        <p>${t("每次引用都有出处。应用能同时取回最初的约定和后来的更新，发出前再确认这几句还能不能用。","Cite the exact turn. Retrieve the original agreement alongside its revision. Check that both can still be used before sending.")}</p>
      </div>
      <div class="other-choices">${alternatives.map(([name,goal,how])=>`<div><h3>${goal}</h3><p><strong>${name}</strong>　${how}</p></div>`).join("")}</div>
    </div>
    <div class="choose-links"><small>${t("按各家文档归纳典型用法，能力可以重叠。","Typical uses drawn from the product docs. Capabilities overlap.")}</small>
      <div>${link(go("compare/"),t("对比六种方案 →","Compare six options →"),"inline")}
      ${link(go("compare/#same-history"),t("同一批数据实测 →","Same-data tests →"),"inline")}</div>
    </div>
  </div></section>`;
}

export function start({t,go,link,github}){
  const questions=[
    [t("换了聊天窗口，还能查到半年前的原话吗？","Can a chatbot find something I said six months ago?"),
     t("支持。接入持久化存储后，聊天机器人在新对话里也能引用获准保留的中英文消息。点开引用能看到日期、应用、会话和轮次。","Yes. With persistent storage, a new conversation can cite an earlier message the user agreed to save. Open a quote to see when and where the user said it, down to the product, session and turn."),
     "benchmarks/#originals",t("查看原话和出处","Open the source viewer")],
    [t("同一账号，换个产品能接着聊吗？","Can I continue a conversation in a second app?"),
     t("同一账号可以跨产品共享长期记忆。服务端先核验登录，再由用户选中允许共享的原话。日记和教练加入同一个空间，就能接着聊。工作助手可以单独留在另一个空间。","Yes, with consent. Verify the same user at login in each app. Share only selected messages in a space approved for both products. A journal can share with a coach while a work assistant uses a different space."),
     "guide/#account",t("配置账号与授权","Set up cross-app memory")],
    [t("接入前聊过的记录，能自动导入吗？","Can I import existing conversations automatically?"),
     t("可以把导出的聊天接到批处理脚本。先核对账号、说话人和授权，再按原来的消息编号分批导入。用相同编号重跑可以检查重复项。","Connect an export to a batch script. Verify the account, speakers and consent first. Keep original message IDs so a second import can detect duplicates."),
     "import/",t("试导入一份样例","Try a sample import")],
    [t("几十个 token，怎么说清一次改口？","Can a few dozen tokens capture a change?"),
     t("用户先说「我想让你每天睡前提醒我写三件好事。」后来改口「最近下夜班太晚，先把这个习惯停一阵。」两句和出处共 "+paired.nightShift.both+" 个 token。两句缺一不可时，预算放不下就一起省略。","“Remind me every night to write down three good things.” Later, “I get home so late after my shift. Let’s put this habit on hold for a while.” Both quotes and their references in the Chinese example take "+paired.nightShift.both+" tokens. When both are essential, leave out the whole pair if it exceeds the budget."),
     "tonight/#tokens",t("动手调节 token 上限","Adjust the token budget")],
    [t("十万条消息，存下来有多大？","How much disk space for 100,000 messages?"),
     t("在一组短消息实测里，含索引的加密 SQLite 文件从 "+memoryCost.before+" MB 缩至 "+memoryCost.after+" MB。服务重新启动后仍可以利用索引，按需读取原文。实际大小会随消息长度变化，备份与可选模型另算。","On one set of short messages, the indexed, encrypted SQLite file went from "+memoryCost.before+" MB to "+memoryCost.after+" MB. After restart, indexed queries still read sources on demand. Size varies with message length. Allow separately for backups and optional models."),
     "benchmarks/#cost",t("查看存储与延迟实测","Inspect latency and storage")]
  ];
  return `<section class="start wrap" id="quickstart"><div class="install">
    <p class="flag">${t("开源 · MIT 许可","Open source · MIT license")}</p>
    <h2>${t("给你的 Agent 接上忆序。","Add Timeply to your agent.")}</h2>
    <p id="storage">${t("忆序是开源的 AI 长期记忆组件。支持 JavaScript 和 TypeScript，无需向量库。也能通过 MCP 提供只读查询。","Timeply is an open-source chatbot memory library for JavaScript and TypeScript. Search locally without a vector database or expose read-only lookups via MCP.")}</p>
    <div class="actions">${link(go("guide/#local"),t("开始接入","Get started"),"button") }${link(go("import/"),t("导入旧对话","Import chats"))}${link(go("mcp/"),"MCP") }${link(github,"GitHub ↗")}</div>
    </div>
    <div id="faq" aria-label="${t("接入常见问题","Integration questions")}" role="group">
     ${questions.map(([title,answer,href,action])=>`<details name="setup"><summary>${title}</summary><p>${answer}</p>${link(go(href),action+" →","inline")}</details>`).join("")}
    </div></section>`;
}
