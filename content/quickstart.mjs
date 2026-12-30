import { readFileSync } from "node:fs";
import { memories, story } from "../site/workbench.js";

const home="https://joyozhang333-lgtm.github.io/here-evidence-memory/";
const github="https://github.com/joyozhang333-lgtm/here-evidence-memory";
const src=github+"/tree/codex/initial-release/examples/quickstart";
const read=file=>readFileSync(new URL(file,import.meta.url));
const asset=name=>"data:image/"+(name.endsWith(".webp")?"webp":"svg+xml")+";base64,"+read("../site/brand/"+name).toString("base64");
const amount=n=>n.toLocaleString("en-US");
const link=(url,text)=>`<a href="${url}">${text} ↗</a>`;
const links=(...items)=>`<div class="linkrow">${items.map(i=>link(...i)).join("")}</div>`;
const list=items=>`<div class="list">${items.map(([term,desc])=>`<div class="item"><strong>${term}</strong><p>${desc}</p></div>`).join("")}</div>`;
const note=(title,text)=>`<div class="callout"><h3>${title}</h3><p>${text}</p></div>`;
const topic=(title,subtitle)=>`<h2>${title}</h2><p class="lead">${subtitle}</p>`;

export function documentFor(lang){
  const t=(zh,en)=>lang==="zh"?zh:en;
  const base=home+t("zh/","");
  const kit=home+"downloads/timeply-start.zip";
  const manual=t("忆序 Timeply · 接入手册","Timeply · Integration guide");
  const sample=story[lang],logo=asset(t("timeply.svg","en.svg"));
  const pages=[];
  const chapter=(section,title,href,body,cls="")=>{
    const i=String(pages.length+1).padStart(2,"0");
    pages.push(`<section id="p${i}" class="${cls}">
    <header><a href="${base}"><img src="${logo}" alt="${t("忆序 Timeply","Timeply")}"></a><span>${section}</span></header>
    <main>${body}</main>
    <footer>${link(href,title)}<strong>${i}　/　08</strong></footer></section>`)
  };
  const mark=(n,title)=>`<a href="#p0${n}"><b>0${n}</b>${title}</a>`;
  chapter(t("开发者手册","Integration guide")+"　/　0.6.4",t("打开在线演示","Try the live demo"),base+"#path",`
    <div class="eyebrow">${t("开源 TypeScript SDK","Open source TypeScript SDK")}</div>
    <h1>${t("给 AI 助手<br>加上长期记忆。","Give your agent<br>long-term memory.")}</h1>
    <p class="lead">${t("用户在两个应用里聊了几千句。<br>换到第三个，提起一把钥匙，助手该想起什么？","Thousands of messages in two apps.<br>In a third, one mention of a key. Which lines matter?")}</p>
    <img class="axis" alt="${t("5,000 条消息里选出的三句原话","Three messages selected from a history of 5,000")}" src="${asset("axis.webp")}">
    <nav class="index">${mark(2,t("本地运行","Run locally"))}${mark(3,t("核对原话","Check sources"))}${mark(5,t("账号与授权","Permissions"))}${mark(7,t("成本与验收","Costs and tests"))}</nav>
  `,"cover");
  chapter(t("本地运行","Local setup"),t("下载离线示例包","Get the offline kit"),kit,`
    ${topic(t("换个应用，还能接着聊吗？","Pick up in a different app."),
      t("下载示例包并解压。电脑装好 Node.js 24 后，在终端进入 <code>timeply-start</code> 文件夹，运行这一行。","Download and extract the kit. With Node.js 24 installed, open a terminal in <code>timeply-start</code> and run this command."))}
    <div class="command"><code>${t("node start.mjs","node start.mjs --en")}</code><span>Node.js 24</span></div>
    <p>${t("不用安装依赖或填写模型密钥。可以断网运行。部分 Node 版本会提示 SQLite 仍属实验功能。","The command works offline without npm install or a model key. Some Node versions print an experimental SQLite warning.")}</p>
    ${list([
      [t("写进两个应用","Two sources"),t("虚构用户同意日记和陪伴助手共享发言。脚本分别导入 1,000 和 5,000 条，再次导入相同内容，新增应为零。","A fictional owner approves sharing in a journal and a companion. Test 1,000 and 5,000 messages. Replaying each import adds zero copies.")],
      [t("关库，重开","Reopen"),t("数据保存在加密的 SQLite 临时库。关库后，模拟同一个人在倾诉助手登录。未授权之前，不能查询。","Close the encrypted SQLite file. The same person signs in to a third app. Search is blocked until they opt in there too.")],
      [t("查，再撤回","Withdraw"),t("检查三句原话的产品、时间、会话和消息编号。撤回一条，再关闭一个来源，核对旧结果是否失效。","Check the app, date, conversation and message ID for each quote. Remove one message and revoke one source. Check that old results expire.")]
    ])}
    ${note(t("这次验证了什么？","What actually runs?"),t("原话和登录是模拟的。数据库读写、搜索和撤回都运行真实代码。脚本结束后删除临时库。","The quotes and sign-ins are fictional. Storage, search and withdrawal run the stable SDK. The temporary database is removed at the end."))}
    ${links([kit,t("示例 ZIP","Starter ZIP")],[home+"downloads/timeply-start.sha256","SHA-256"],[src,t("打开源码","Source code")])}
  `);
  chapter(t("修表铺的钥匙","The repair shop"),t("试着撤回十月那句","Try removing October"),base+"#path",`
    ${topic(t("“今天，我把店里的钥匙交了。”","“I handed back the keys today.”"),
      t("只看二月，很容易把交钥匙理解为失去。再看两句，故事多了一层。","February alone suggests a story of loss. Two more messages make another reading possible."))}
    <div class="quoteList">${memories.map((m,i)=>`<div class="entry"><div class="date">${sample.dates[i]}<span>${sample.names[m.product]}</span></div><blockquote>${m[lang]}</blockquote></div>`).join("")}</div>
    <div class="response"><h3>${t("如果助手要接下一句","One way to respond")}</h3>
      <p>${t("三句都在时，可以问「今天把钥匙交出去，心里是什么滋味？」她可能松了一口气，也可能哭了。","With all three lines, the assistant could ask, “What was it like to hand back the keys?” The owner might have felt relieved, tearful or both.")}</p>
      <p>${t("如果撤回十月那句，只剩六月的打算。<b>「你当时想把工作台搬回家。后来搬了吗？」</b>","After October is withdrawn, June only records a plan. <b>“You wanted to bring the workbench home. Did you get to do that?”</b>")}</p>
    </div>
    ${note(t("当下的感受，留给本人说。","Leave today’s feelings open."),t("这里的回复是举例。SDK 交还可核对的原话，应用决定要不要引用。","These replies are illustrative. The SDK supplies leads for review. Your application decides what it can responsibly use."))}
  `);
  chapter(t("检索原理","Retrieval"),t("查阅检索原理","See how retrieval works"),base+"how-it-works/",`
    ${topic(t("从「钥匙」找到「闹钟」。","From keys to an alarm clock."),
      t("这三句没有预先标注同一个话题。六月的发言同时提到了钥匙、修表铺和工作台。","The three messages share no preassigned topic. June mentions the keys, the shop and the workbench together."))}
    <div class="strip"><b>${t("钥匙","Keys")}</b><i>→</i>${t("6 月 4 日","June 4")}<i>→</i><b>${t("修表铺　/　工作台","Shop  /  Workbench")}</b><i>→</i>${t("二月和十月","Feb and Oct")}</div>
    ${list([
      [t("先定位","First pass"),t("在当前账号、空间和允许参与的产品里，用提问中的字词找原话。如果另有一家分店也有钥匙，先问清是哪一把。","Look up literal clues within the permitted account, space and apps. A second shop with another set of keys can trigger a request to clarify.")],
      [t("再找前后文","Second pass"),t("从第一句提取有区分度的词组，再查相关原话。读回正文核实，按发言时间排列给人看。","Use distinctive phrases from the first match to find other messages. Check the original text and show the lines in time order.")]
    ])}
    <div class="figure"><pre>const hit = reader.trail(question, { maxReads: 128 });
if (hit.state === "refine") return askForDetail();
if (hit.state !== "ok" || !reader.isCurrent(hit)) return;
if (hit.reason === "ask-which") return askWhich();
return hit.evidence;</pre>
    <p class="small">${t("示意代码。提问函数和登录校验由接入方实现。","Illustrative host logic. Supply the clarification functions and validate the active login.")}</p></div>
    ${note(t("词相同，可能说的是两个人。","Same words, different people."),t("「对面店主换了布袋」无法证明自己的店也换了。阅读原句时要核对人、事、时间与否定词。没有证据就停下来。","“The shop across the road switched to cloth bags” cannot settle what happened in my shop. Check the actor, event, date and any negation. Leave gaps open."))}
  `);
chapter(t("同一账号","Across apps"),t("切换来源，观察权限变化","Change sharing settings"),base+"#api",`
    ${topic(t("同一个人，分开授权。","One person, separate grants."),
      t("登录只能证明账号归属。今天在倾诉助手里说的话，明天能不能出现在日程助手里，还要看本人的选择。","An account tells you who signed in. The owner decides whether today’s conversation belongs in tomorrow’s planner."))}
    ${list([
      [t("确认身份","Identity"),t("各产品在服务端核验登录，依据已确认的账号绑定找到统一用户编号。昵称相同或经历相似，都不能合并账号。","Resolve each sign-in on the server. Use verified links to one internal user ID. Shared nicknames or similar histories cannot establish identity.")],
      [t("划分范围","Scope"),t("用租户、用户和空间分开数据。每款产品分别征求同意，第三款产品只读允许参与的来源。个人和工作空间独立。","Separate tenants, users and spaces. Each app needs permission. The third app can read only approved sources. Keep work separate from personal use.")],
      [t("让用户改口","Corrections"),t("撤回某句话用 <code>forget</code>，整个产品退出共享用 <code>revoke</code>。已发送到外部服务的内容无法靠一次撤回自动收回。","Use <code>forget</code> for one record and <code>revoke</code> for a whole source. A local withdrawal cannot recall copies already sent to other services.")],
      [t("发出前再确认","Before delivery"),t("用户切换账号、停止分享或不愿再谈时，停止旧回复。检查当前登录和 <code>isCurrent</code>。清理宿主保存的旧结果。","Check the active login and <code>isCurrent</code>. Stop a pending response if the person signs out, revokes access or asks to stop. Clear stale host caches.")]
    ])}
    ${note(t("一项容易遗漏的检查","A test worth running"),t("让助手开始写回答，再撤回刚引用的日记。旧回答应该停止。下一次查询也不应看见那段日记。","Start drafting a reply. Revoke its journal source while it is still being written. Discard the draft. Search again without the withdrawn lines."))}
  `);
  chapter(t("迁移历史","Bring existing chats"),t("预览可导入的发言","Preview an import"),base+"import/",`
    ${topic(t("过去的聊天，不必再说一遍。","Bring the chats you already have."),
      t("先确认哪些话由本人说出，哪些可以跨产品使用。来源清楚、用户同意后，批量迁移可以自动完成。","Check who wrote each line and where the owner wants to use it. With reliable sources and permission, the backfill can run in batches."))}
    ${list([
      [t("已有导出文件","Export files"),t("在导入页本地预览支持的 ChatGPT、Claude 导出文件，或 Codex、Claude Code 的部分记录格式。核对作者、日期和会话后再选择。","Preview supported exports from ChatGPT and Claude, or selected Codex and Claude Code formats. Review authorship, dates and conversations before choosing.")],
      [t("已有数据库","A database"),t("由服务端连接 <code>importPages</code>，保留来源、原始时间和稳定消息编号。只在成功提交后保存进度，每批重新核对账号与授权。","Connect <code>importPages</code> on the server. Keep source IDs, stable turn IDs and original times. Save progress after a successful commit and verify access on each batch.")]
    ])}
    <div class="figure"><pre>const preview = journal.previewImport(history);
const result = journal.commitImport(preview, selected);</pre>
    <p class="small">${t("两次调用之间先展示预览。<code>selected</code> 是用户批准导入的条目序号。","Show the preview first. <code>selected</code> holds the entry indices approved by the owner.")}</p></div>
    ${note(t("谁写的，比写了什么更早确认。","Check the speaker first."),t("一段聊天里可能有助手回复、工具输出、转述和多人共用的账号。跳过不能确认的内容。个人预览不代登录，也不直接写入客户账号。","Skip assistant replies, tool output and uncertain authorship. Watch for shared accounts and quoted speech. A local preview cannot sign in to another service or write to a customer account."))}
    ${links([base+"import/",t("支持的格式","Formats")],[github+"/blob/v0.6.4/examples/import/backfill.mjs",t("分批迁移代码","Backfill code")])}
  `);
  const results=JSON.parse(read("../examples/quickstart/results.json"));
  const med=items=>{const a=[...items].sort((a,b)=>a-b);return (a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2};
  const measured=[1000,5000].map(n=>{
    const {lookupMs,bytes}=results.cold.zh[n];
    const sets=Object.values(results.budgets).map(set=>set[n]);
    const sum=cap=>sets.reduce((s,item)=>s+item.allThree[cap],0);
    const observed=sets.flatMap(set=>Object.entries(set.successfulReadCountAt256).flatMap(([k,c])=>Number(k)<=128?Array(c).fill(Number(k)):[]));
    if(observed.length!==sum(128)||!Number.isFinite(med(observed)))throw Error("Read count mismatch");
    return `<tr><td>${amount(n)}</td><td>${sum(64)} / 200</td><td>${sum(128)} / 200</td><td>${med(observed)}</td><td>${med(lookupMs).toFixed(1)} ms</td><td>${(med(bytes)/1e6).toFixed(2)} MB</td></tr>`;
  }).join("");
  chapter(t("读取与成本","Cost of a lookup"),t("查看逐项测量","Inspect the data"),src.replace("/tree/","/blob/")+"/results.json",`
    ${topic(t("5,000 条发言，读了几次原文？","How many rows did it read?"),
      t("用修表铺的同一个中文问题，每次新建数据库并更换密钥。查到全部三句原话，算一次找齐。","We rebuilt the Chinese repair shop example with a new file and key each time. Success means finding all three quotes for the same question."))}
    <table><thead><tr>${t(["发言数","上限 64","上限 128","读取次数","查找耗时","主文件"],["Messages","Cap 64","Cap 128","Reads","Lookup","File"]).map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${measured}</tbody></table>
    <p class="small">${t("两档上限列出找齐次数。其余三列为中位数。读取含重复核对，不计索引。1 MB 为 100 万字节。","Cap columns count complete results. Other values are medians. Source reads include repeat checks and exclude index traffic. MB is decimal.")}</p>
    ${list([
      [t("读取上限","Read limit"),t("首批 100 次后选定上限 128。再跑 100 次，千条库有一次要读 129 次，超限就留空。读取次数只计 128 以内成功的查询。","Two batches of 100 per size. The first informed the 128 cap. In the second, one 1,000-row run needed 129 reads. It returned no quotes at 128. Read medians cover successes at 128.")],
      [t("速度与空间","Time and size"),t("Apple M2，Node 24.14，SDK 0.6.4。各起 20 个进程，计关库后的主文件和重开首查。导入、建索引、登录与模型另计。","20 separate processes per size. First search after reopening on Apple M2, Node 24.14, SDK 0.6.4. Closed SQLite file only. Import, indexing, sign-in and inference are excluded.")],
      [t("模型输入","Model input"),t("查原话不调用模型。要发给模型时，再按它的分词器计数。前后文一起读才成立时，宁可不引，也不截断。","Retrieval made no model calls. To draft a reply, check the words and source, then count the packet with your model’s tokenizer. Omit a quote if a cut would change its meaning.")]
    ])}
    ${note(t("如何理解这些数字","The limits of this test"),t("背景句短而重复，问题保留了关键词。它测的是同一个案例，不能预测任意聊天的准确率或线上延迟。","Short, repetitive background messages and a literal clue make this tractable. These runs cannot predict recall on natural conversations or production latency."))}
  `);
  const items=t([
    ["换个问法。","去掉「钥匙」两字。只说「那家店后来怎样了」，还找得回后文吗？把漏掉的句子也记下来。"],
    ["换个人。","两位都叫林姐，一位参加过编辑部，另一位没有。只问「林姐」时，助手要先弄清问的是谁。"],
    ["换个时间。","上次说不再上台，今天却主动报名。旧话能解释过去的顾虑，今天的决定以新消息为准。"],
    ["换个账号。","退出后登录另一账号，再换到工作空间。旧消息、引用卡片和正在生成的回答都不应跟过去。"],
    ["撤回一句。","把十月从共享范围里移除。重开后，助手可以问工作台后来搬了吗，不能再说已经搬了。"]
  ],[
    ["Rephrase.","Drop the word “keys”. Ask what happened to the shop. Note missing evidence as carefully as correct matches."],
    ["Change the person.","Two people called Lin describe opposite experiences. Check that the assistant asks which Lin before drawing a conclusion."],
    ["Change the date.","Last time the person ruled out performing. Today they volunteer. An older hesitation cannot override that choice."],
    ["Switch accounts.","Sign in as someone else or use a work space. Check old messages, citations, cached excerpts and unfinished replies."],
    ["Withdraw one line.","Remove October. Reopen. The assistant may ask whether the bench came home. It can no longer say that it did."]
  ]);
  chapter(t("接入验收","Acceptance tests"),t("阅读开发文档","Read the integration docs"),base+"guide/",`
    ${topic(t("上线前，故意考它五次。","Five checks before launch."),t("用符合你产品场景的虚构样本。分开检查找到了哪句、助手看到了哪句、最后回答了什么。","Use synthetic cases from your product. Score what search finds, what reaches the assistant and what its answer actually says."))}
    ${list(items.map(([title,body],i)=>["0"+(i+1),"<b>"+title+"</b> "+body]))}
    <p class="end">${t("让用户能问「我什么时候说过？」也能说「现在不一样了」。","Give people room to ask “When did I say that?” and to say “Things have changed.”")}</p>
    ${links([base+"benchmarks/",t("公开评测","Benchmarks")],[base+"compare/",t("同题对比","Comparisons")],[github,"GitHub · MIT"])}
  `,"checks");
  return `<!doctype html><html lang="${t("zh-CN","en")}"><head><meta charset="utf-8"><title>${manual}</title><style>${read("./quickstart.css")}</style></head><body>${pages.join("")}</body></html>`;
}
