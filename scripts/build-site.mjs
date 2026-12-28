// All key information is readable even when browser JavaScript is disabled.
import {readFileSync, writeFileSync, mkdirSync} from "node:fs";
import {dirname} from "node:path";
import {scenarios} from "../site/scenarios.js";
import {renderBenchmarks} from "../content/benchmarks.mjs";
import {benchmarkBoundaries} from "./benchmark-boundaries.mjs";
const results=await benchmarkBoundaries();
const read = name => readFileSync("content/"+name,"utf8");
const alternatives=JSON.parse(read("alternatives.json"));
const base="https://joyozhang333-lgtm.github.io/here-evidence-memory/";
const github="https://github.com/joyozhang333-lgtm/here-evidence-memory";
const release=github+"/releases/tag/v0.4.0";
const download=github+"/releases/download/v0.4.0/here-evidence-memory-0.4.0.tgz";
const brand="Here Evidence Memory";
const e = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const put = (file,body)=>{
  const dest="site/"+file;
  const output=body.trim()+"\n";
  if (process.argv.includes("--check")) {
    if (readFileSync(dest,"utf8")!==output) throw Error("Rebuild the stale page "+dest);
  } else {mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,output);}
};
const all=[];
const casePath = item => "use-cases/"+item.id+"/";
const addr = (lang,path) => (lang==="zh"?"zh/":"")+path;
const url = (lang,path) => base+addr(lang,path);
const link = (href,txt,cls="") => `<a href="${e(href)}"${cls?' class="'+cls+'"':""}>${e(txt)}</a>`;
if(!scenarios.every(s=>s.zh.more.length>=2&&s.en.more.length>=2)||scenarios.length!==4||alternatives.length!==6) throw Error("Incomplete guide content");
function build(lang) {
  const zh=lang==="zh";
  const t=(z,en)=>zh?z:en;
  const other=t("en","zh");
  const language=t("zh-Hans","en");
  const guide=t("接入指南","Quickstart"), compare=t("产品对比","Compare"), data=t("公开评测","Benchmarks");
  const nav=[["#stories",t("应用场景","Use cases")],["compare/",compare],["benchmarks/",data],["guide/",guide]];
  const intro = [
    t("AI 心理咨询可以记住来访者选定的谈话起点和沟通偏好。应用可以引用那句话，但不应从一次表达推断人格或诊断。","An AI counseling app can retrieve the words someone chose to revisit and their preference for how to talk. A pause or a single phrase cannot establish a diagnosis."),
    t("AI 陪伴可以记住一件小事的进度。用户后来改口时，应用可以取回更新后的原话，仍然分得清“想试试”和“已经完成”。","An AI companion can remember a project in progress. When the user changes a plan, it can retrieve an updated statement while keeping an intention distinct from a finished step."),
    t("倾诉时，用户可以只留下沟通偏好。要让这次谈话保持私密，应用应跳过检索和写入，不把具体经历送去共享。","A listening app can retain a communication preference. For a private venting session, skip both retrieval and storage. The story itself can stay out of shared memory."),
    t("个人 Agent 可以用同一账号同步已授权的时间安排。工作与私人资料放进不同空间，修改日历前还要单独确认。","A personal agent can share a revised schedule across approved apps. Keep work and personal records in separate spaces, and ask separately before changing a calendar."),
  ];
  const themes=[t("谈话的起点","Where to begin"),t("未完成的小事","A work in progress"),t("怎样听我说","How to listen"),t("变化的日程","A change of plans")];
  const icons=[
    "M4 7q0-3 3-3h14q3 0 3 3v9q0 3-3 3h-8l-6 5v-5q-3 0-3-3z M9 10h10m-10 4h6",
    "M3 17h22l-4 6H8z M14 3v14m-1-13L6 14h7m4-7 5 7h-5",
    "M3 12v4m5-8v12m6-17v22m6-17v12m5-8v4",
    "M5 6h18v18H5z M5 11h18M9 3v5m10-5v5M9 16h3m4 0h3m-10 4h3"
  ];
  function routes(path){
    const prefix="../".repeat(addr(lang,path).split("/").length-1)||"./";
    return {prefix, go:dest=>prefix+addr(lang,dest)};
  }
  function shell(path,title,description,main,extra={}) {
    const {prefix,go}=routes(path);
    const name=title+" | "+brand;
    const canonical=url(lang,path);
    const image=base+t("social-zh.png","social.png");
    const product={"@type":["SoftwareSourceCode","SoftwareApplication"],"@id":base+"#sdk",name:brand,url:base,
      programmingLanguage:"TypeScript",codeRepository:github,license:github+"/blob/v0.4.0/LICENSE",
      softwareVersion:"0.4.0",downloadUrl:download,applicationCategory:"DeveloperApplication",operatingSystem:"Cross-platform",
      runtimePlatform:["Node.js 20+","Web browsers supporting ES2022"]};
    const graph=[product,{"@type":"WebSite","@id":base+"#project",name:brand,url:base,inLanguage:["zh-Hans","en"]},
      {"@type":extra.type||"WebPage","@id":canonical+"#page",name:title,description,inLanguage:language,url:canonical,
        isPartOf:{"@id":base+"#project"},about:{"@id":base+"#sdk"},...extra.fields}];
    if(path) graph.push({"@type":"BreadcrumbList",itemListElement:[{"@type":"ListItem",position:1,name:brand,item:url(lang,"")},{"@type":"ListItem",position:2,name:title,item:canonical}]});
    const logo=`<a class="brand" href="${go("")}"><img src="${prefix}mark.svg" width="36" height="36" alt="">${brand}</a>`;
    const body=`<!doctype html>
<html lang="${language}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${e(name)}</title>
  <meta name="description" content="${e(description)}">
  <meta name="robots" content="index,follow,max-image-preview:large">
  <link rel="canonical" href="${canonical}">
  <link rel="alternate" hreflang="en" href="${url("en",path)}">
  <link rel="alternate" hreflang="zh-Hans" href="${url("zh",path)}">
  <link rel="alternate" hreflang="x-default" href="${url("en",path)}">
  <link rel="sitemap" type="application/xml" href="${base}sitemap.xml">
  <link rel="alternate" type="application/atom+xml" title="${brand}" href="${url(lang,"feed.xml")}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${brand}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:locale" content="${t("zh_CN","en_US")}">
  <meta property="og:locale:alternate" content="${t("en_US","zh_CN")}">
  <meta property="og:title" content="${e(name)}">
  <meta property="og:description" content="${e(description)}">
  <meta property="og:image" content="${image}">
  <meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${brand} · ${t("AI Agent 长期记忆","Long-term AI agent memory")}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${e(name)}"><meta name="twitter:description" content="${e(description)}">
  <meta name="twitter:image" content="${image}">
  <link rel="icon" href="${prefix}mark.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@300;400;500&amp;display=swap" rel="stylesheet">
  <link rel="stylesheet" href="${prefix}style.css">
  <script type="application/ld+json">${JSON.stringify({"@context":"https://schema.org","@graph":graph}).replaceAll("<","\\u003c")}</script>
  <script type="module" src="${prefix}${path==="guide/"?"demo":"explore"}.js"></script>
</head>
<body id="top">
<a class="skip" href="#main">${t("跳到正文","Skip to content")}</a>
<header class="mast"><div class="wrap">${logo}
<nav class="links" aria-label="${t("主要导航","Main navigation")}">${nav.map(([dest,label])=>`<a href="${go(dest)}"${path===dest?' aria-current="page"':""}>${label}</a>`).join("")}</nav>
<div class="external"><a class="lang" lang="${t("en","zh-Hans")}" href="${prefix+addr(other,path)}">${t("English","中文")}</a><a href="${github}" aria-label="GitHub">${read("github.svg")}<span class="github-word">GitHub</span></a></div>
</div></header>
<main id="main">${main}</main>
<footer><div class="wrap">${logo}<nav class="links" aria-label="${t("更多链接","Resources")}">${link(go("guide/"),guide)}${link(go("feed.xml"),t("订阅","Feed"))}${link(github+"/blob/v0.4.0/LICENSE","MIT")}${link(release,"v0.4.0")}${link(github,"GitHub")}</nav></div></footer>
</body></html>`;
    put(addr(lang,path)+"index.html",body);
    all.push({path,lang,title,description,canonical});
  }
  const section=(id,kicker,heading,lead,content,tail="")=>`<section class="chapter" id="${id}"><div class="intro"><div class="kicker">${kicker}</div><h2>${heading}</h2><p>${lead}</p>${tail}</div><div>${content}</div></section>`;
  const mast=(kicker,title,lead,actions="")=>`<section class="pagehead"><div class="wrap"><p class="kicker">${kicker}</p><h1>${title}</h1><p class="lead">${lead}</p>${actions}</div></section>`;
  const more=(go)=>`<aside class="next"><div><h2>${t("把同一个问题交给你的产品","Try the same test in your app")}</h2><p>${t("用虚构账号走一遍授权、更正和撤回。","Use fictional accounts to test corrections and revocation.")}</p></div><div class="actions">${link(go("guide/"),t("查看接入示例","See the code"),"button")}${link(download,t("下载 SDK","Download SDK"))}</div></aside>`;
  function lab(scenario){
    const c=scenario[lang];
    return `<section id="demo" class="lab story-lab" data-example="${scenario.id}" aria-label="${t("记忆演示","Memory demo")}">
    <header><h2>${t("试试这段记忆","Test a memory")}</h2><span class="demo-label" id="demo-state">${t("合成示例","Example")}</span></header>
    <fieldset id="scenarios" class="choices" disabled>
    <legend class="sr">${t("选择一次变动","Choose a change")}</legend>
    ${[["original",t("同一账号","Same user")],["update",t("后来改口","Update")],["other",t("切换账号","Switch user")],["revoke",t("撤回授权","Revoke")]].map(([v,l])=>`<label><input type="radio" name="scenario" value="${v}" ${v==="original"?"checked":""}>${l}</label>`).join("")}
    </fieldset>
    <div class="row"><span class="node" aria-hidden="true">01</span><div><div class="row-title"><strong>${e(c.source)}</strong>${t("获授权的原话","Shared by choice")}</div><p id="statement">${e(c.first)}</p></div></div>
    <div class="row"><span class="node" aria-hidden="true">02</span><div><div class="row-title"><strong>${e(c.reader)}</strong><span id="reader">${t("另一次对话","Later session")}</span></div><p id="question">${e(c.query)}</p></div></div>
    <div class="answer" aria-live="polite"><strong id="evidence-label">${t("可引用的原话","Retrieved words")}</strong><blockquote id="evidence">${e(c.first)}</blockquote><div id="source" class="byline">${e(c.source)} · ${t("会话 1 · 第 1 轮","session 1 · turn 1")}</div></div>
    <noscript><p class="caption">${t("启用 JavaScript 可切换示例。","Enable JavaScript to change the scenario.")}</p></noscript></section>`;
  }
  function collection(go,except=""){
    return `<div class="story-list">${scenarios.map((s,i)=>s.id===except?"":`<a class="story" href="${go(casePath(s))}"><svg width="30" height="30" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[i]}"></path></svg><div><h3>${s[lang].name}</h3><p>${e(s[lang].headline)}</p></div><span aria-hidden="true">↗</span></a>`).join("")}</div>`;
  }
  const detailList=items=>`<dl>${items.map(([head,body])=>`<div><dt>${head}</dt><dd>${body}</dd></div>`).join("")}</dl>`;
  const share=()=>`<button class="share" hidden data-share>${t("复制本页链接","Copy page link")}</button>`;
  function chart(){
    return `<figure class="bars"><figcaption>${t("前 3 条找回指定原话的题数","Questions with the source in the first 3 results")}</figcaption>
      ${[[t("最近 20 条","Latest 20"),12],[t("完整授权历史","All authorized history"),24]].map(([name,n])=>`<div class="bar"><div><span>${name}</span><strong>${n} / 32</strong></div><div class="track"><i style="width:${100*n/32}%"></i></div></div>`).join("")}
      <p>${t("同一 SDK，8 组合成对话，每组 32 条。16 个问题询问较早的记录。","Same SDK, eight synthetic histories of 32 entries each. Half the questions target older records.")}</p></figure>`;
  }
  function home(){
    const {go}=routes("");
    const title=t("AI Agent 长期记忆，跨产品找回用户原话","Long-term memory for AI agents with source-linked recall");
    const description=t("Here Evidence Memory 是开源 TypeScript 记忆 SDK。用 12 个心理咨询、AI 陪伴、倾诉和个人 Agent 的虚构案例，体验跨会话检索、事实更正与撤销共享。","An open-source TypeScript SDK for long-term agent memory. Explore 12 examples in counseling, AI companionship, listening and personal agents. Test corrections and consent.");
    const headline=t("用户改了主意，<br>AI 该记住哪一句？","When someone changes their mind, what should AI remember?");
    const summary=t("Here Evidence Memory 是给 AI Agent 用的开源长期记忆库。两个应用分别获得授权后，就能跨会话找到用户的原话，核对出处，并在用户撤回授权时停止引用。","Here Evidence Memory is an open-source TypeScript library for AI agents. Retrieve a user’s own words across authorized apps, check the source and catch a withdrawal before the reply goes out.");
    const actions=`<div class="actions">${link("#stories",t("看 12 个应用实例","Explore 12 examples"),"button")}${link(go("guide/"),t("接入 SDK →","Quickstart →"))}</div>`;
    const hero=`<section class="hero"><div class="wrap"><div><p class="kicker">${t("AI Agent 长期记忆","Long-term agent memory")}</p>
      <h1>${headline}</h1><p class="lead">${summary}</p>${actions}
      <p class="caption">${t("MIT 开源 · TypeScript · 零运行依赖 · 可选加密 SQLite","MIT · Zero runtime dependencies · Optional encrypted SQLite")}</p></div>
      ${lab(scenarios[2])}</div></section>`;
    const stories=section("stories",t("应用场景","Use cases"),t("同一个人，四种不同的记法","What matters depends on the conversation"),
      t("一段倾诉可能只需要记住怎样听。做了一半的小木船，却值得下回接着问。每个场景都有一段可操作的演示和两个延伸例子，全部为虚构。","A listener might keep just one preference. A companion might pick up an unfinished craft project. Each fictional case includes a working demo and two more examples."),collection(go));
    const difference=section("api",t("产品选择","Design choices"),t("这句话从哪里来，还能不能用？","Where did this come from? Can I still use it?"),
      t("适合希望在自己的应用里掌握证据、权限与改口规则的团队。身份验证、征求同意和最后的发送检查由接入方负责。","For teams that want to control evidence, permissions and corrections in their own apps. The host authenticates users, obtains consent and checks the reply before delivery."),
      detailList([
        [t("能查回原话","Trace a statement"),t("返回记录包含用户原文、产品、会话、轮次和时间。模型如何理解，和用户说过什么，可以分开核对。","Each result includes the user's wording, product, session, turn and time. Check what the user said separately from a model's interpretation.")],
        [t("让后来的决定优先","Give corrections priority"),t("给同一项偏好一个稳定的 <code>factKey</code>。默认在检索前选取授权范围内的最新值。询问过去时可以显式查历史。","Set the same <code>factKey</code> for revisions of one preference. The latest visible value wins before ranking. Ask for history explicitly to review previous versions.")],
        [t("发送前还能拦住","Recheck before sending"),t("用户可能在生成回答时撤回同意。宿主重新核实登录状态并调用 <code>isCurrent()</code>，就能丢弃过期结果。已经发送的内容无法收回。","If a user withdraws consent while an answer is being generated, the host can recheck login and <code>isCurrent()</code> and discard the stale reply. Already sent content cannot be recalled.")],
      ]),link(go("compare/"),t("对比 6 种记忆方案 →","Compare six alternatives →"),"inline"));
    const results=section("research",t("可复现实验","Reproducible test"),t("只看最近 20 条，会漏掉什么？","What falls outside the last 20 entries?"),
      t("在这组中英文测试里，查询完整授权历史多找回了 12 条早期原话。仍有 8 题没有命中。可以查看漏掉的问题，自己试着改进检索。","Searching the authorized history recovered 12 more early statements in this bilingual test. Eight questions still missed. Inspect a miss and try a fix."),chart(),link(go("benchmarks/"),t("看问题、结果与局限 →","Inspect the test and its limits →"),"inline"));
    const start=section("quickstart",guide,t("把记忆接到下一次登录","Keep memory across logins"),
      t("从 GitHub 下载可安装的 SDK，或直接用下方命令安装。","Install the SDK directly from its GitHub release."),
      `<h3 id="storage">${t("应用重启后还能找回吗？","Will it survive a restart?")}</h3><p>${t("默认在内存中运行。要跨设备、跨登录继续，需由可信后端使用同一份持久化存储。单机可用加密 SQLite，需 Node.js 22.13+、启用内置 SQLite 并妥善保存密钥。","The default store lives in memory. To persist across logins, connect a trusted backend to shared storage. For a single host, use encrypted SQLite on Node.js 22.13+ with built-in SQLite and retain the key securely.")}</p>
      <div class="terminal install"><div class="block-title">Shell<button class="copy" data-copy="cmd" hidden>${t("复制命令","Copy")}</button></div><pre><code id="cmd">npm install ${download}</code></pre></div>
      <div id="faq">${link(go("guide/#faq"),t("接入常见问题 →","Integration FAQ →"),"inline")}</div>`,
      `<div class="actions">${link(download,t("下载 SDK","Download SDK"),"button")}${link(release,t("校验文件","Checksums"))}</div>`);
    shell("",title,description,hero+`<div class="wrap">${stories}${difference}${results}${start}</div>`);
  }
  home();
  for (const [i,s] of scenarios.entries()) {
    const path=casePath(s), c=s[lang], {go}=routes(path);
    const title=[t("AI 心理咨询的跨会话记忆与沟通偏好","Memory for AI counseling conversations"),t("AI 陪伴怎样记住一件事的进度","Memory for AI companions and changing plans"),t("倾诉产品怎样尊重“只说这一次”","Private venting and memory in listening apps"),t("个人 Agent 如何同步日程与隔离工作空间","Personal agent memory across apps and workspaces")][i];
    const hero=`<section class="hero case"><div class="wrap"><div>
      <p class="kicker">${c.name}　/　${themes[i]}</p>
      <h1>${e(c.headline)}</h1>
      <p class="lead">${e(c.lead)}</p><p class="synthetic">${t("虚构应用情境 · 由浏览器本地运行","Fictional example · Runs in your browser")}</p>
      <div class="actions">${link("#practice",t("继续读案例","Read the examples"),"button")}${share()}</div></div>
      ${lab(s)}</div></section>`;
    const policy=[
      t("应用可以单独保存用户选中的一句话。把应用生成的解释、对方说过什么和本人原话分开。这里展示的是软件行为，不评估心理咨询效果。","Let the person choose one line. Keep it distinct from the app’s interpretation or another person’s account. This demo covers software behavior and makes no claim about counseling outcomes."),
      t("如果用户问最初的打算，再用 <code>history: true</code> 查看仍获授权的旧版本。已撤销的资料不会因此恢复。","Use <code>history: true</code> if the person asks what they originally planned. It can only surface versions that are still authorized."),
      t("应用应提供明确的私密模式。整次倾诉可跳过读写。单条标记为 <code>private: true</code> 时会跳过本次写入。只同意保留一句，就只将那句话写入专用共享空间。空间内后来加入的获准应用也能读到它。","Offer a private mode that skips both reads and writes. Marking a new turn <code>private: true</code> prevents that write. Write only the chosen sentence to a dedicated space. Apps granted access to that space later can read it too."),
      t("用 <code>space</code> 分别指定工作和个人空间。每个空间独立授权，不能靠筛选提示词隔开两边。共享记忆不等于获得代发消息或预约的权限。","Set separate work and personal values for <code>space</code>. Each space has its own grants. Memory access does not authorize a booking or a message.")
    ];
    const changes=`<div class="thread"><div><span>${t("最初说","First entry")}</span><blockquote>${e(c.first)}</blockquote></div><div><span>${t("后来补充","Updated entry")}</span><blockquote>${e(c.updated)}</blockquote></div></div>
    <p class="outcome">${e(c.why)}</p><p class="caution">${e(c.limit)}</p>`;
    const nextQuestion=[
      t("AI 心理咨询如何记住谈话偏好？","How can a counseling app remember a preference?"),
      t("用户改口后，陪伴 AI 该怎么回应？","How should an AI companion respond to a changed preference?"),
      t("只想倾诉一次，可以不写进长期记忆吗？","Can a venting session stay private?"),
      t("个人 Agent 怎样分开工作与私人安排？","How can personal agents separate work and private plans?")
    ][i];
    const practice=section("practice",t("01　原话与变化","01　A change over time"),nextQuestion,intro[i],changes);
    const others=section("examples",t("02　更多用法","02　More examples"),t("同一种记忆，还有两种用法","Two more ways to use this memory"),
      t("这些例子演示应用如何使用检索结果。对话文案经过编写，SDK 本身只返回记录。","These are written examples of how an app could use evidence. The SDK retrieves records and leaves the response to the host."),
      c.more.map(x=>`<article class="vignette"><h3>${e(x.title)}</h3><blockquote>${e(x.before)}</blockquote><p>${e(x.after)}</p><p class="caution">${e(x.guard)}</p></article>`).join(""));
    const followUp=[
      [t("下次咨询怎样接上上回的话题？","How can a counseling chatbot pick up a conversation next week?"),
       t("上次说“今天不想见人”，下次可以先问是否想继续聊那天的事。如果愿意，再引述带日期的原话。别把一次感受存成性格或诊断。","If a person said “I didn't want to see anyone today,” ask if they want to revisit that day. Only then bring back the dated quote. Keep a passing feeling out of any diagnosis or permanent profile.")],
      [t("换设备后，陪伴 AI 怎么记住用户喜欢的称呼？","Can a companion remember a preferred name across devices?"),
       t("征得同意后，将“以后叫我小满”写入服务端的持久化存储，例如加密 SQLite。新设备登录后，由服务端核对账号并连接同一个空间。只存在浏览器内存里的偏好无法随登录恢复。","With permission, save “Call me Sam” in a persistent store such as encrypted SQLite on the server. Verify the new login and reconnect to the same space. A preference kept only in browser memory will not follow a person to another device.")],
      [t("倾诉过的事，什么时候适合再提？","When should a listening app bring up an earlier story?"),
       t("树洞类应用可以把“接着上次聊”做成用户选择。先等用户选择，再检索获准保留的原话。用户只是来聊新话题时，跳过旧事。已选择不保存的谈话无法恢复。","Offer a “Continue our last conversation” choice. Wait for that choice before retrieving any approved text. For a new topic, skip the old story. An unsaved session cannot be restored from memory.")],
      [t("日历里已经改了时间，助手还按旧时间提醒怎么办？","What if a calendar reminder still uses the old time?"),
       t("用日程 ID 区分同名的会议。生成提醒前再查日历，核对最新时间和权限。日历变动不会自动写进这套 SDK，接入方需要同步更新。","Use event IDs to distinguish meetings with the same name. Recheck the calendar and permissions before sending a reminder. The host must synchronize changes because the SDK does not watch the calendar.")],
    ][i];
    const implementation=section("implement",t("03　开发接入","03　Implementation"),t("如何把决定权留给用户？","How do people stay in control?"),
      t("同一账号、同一共享空间内，两个应用都要取得用户的同意。换账号时丢弃旧的检索结果。","Get consent in both apps for the same user and sharing space. Drop old results when the active login changes."),
      `<h3>${t("给这条变化一个稳定的键","Identify revisions explicitly")}</h3>
       <p>${t(`给前后两次发言标记 <code>factKey: "${e(c.factKey)}"</code>，查询会先从当前有权读取的记录里选出同一键的最新值。`,`Pass <code>factKey: "${e(c.factKey)}"</code> on both entries. Retrieval considers the latest permitted revision for that key first.`)}</p>
       <h3>${followUp[0]}</h3><p>${followUp[1]}</p>
       <p class="outcome">${policy[i]}</p><p class="outcome">${t("将回答交给用户前，复核登录并检查 <code>isCurrent()</code>。授权已经变动时丢弃旧回答。","Check the login and call <code>isCurrent()</code> before sending a reply. Discard it if consent has changed.")}</p>`,
       link(go("guide/"),guide+" →","inline"));
    shell(path,title,intro[i],hero+`<div class="wrap">${practice}${others}${implementation}
      ${section("related",t("继续阅读","Next"),t("换一种场景试试","Explore other use cases"),t("另外三种应用，也能切换账号或撤回授权。","See how the same SDK handles different conversations."),collection(go,s.id),link(go("benchmarks/"),data+" →","inline"))}</div>`);
  }
  {
    const path="compare/", {go}=routes(path);
    const title=t("AI 长期记忆选型与 6 种方案对比","Agent memory comparison with six alternatives");
    const description=t("对比 Here Evidence Memory、Mem0、Zep / Graphiti、Letta、LangGraph、Hindsight 与 Supermemory。按原话引用、事实更新、授权撤回、托管方式和工作流选型。","Compare Here Evidence Memory, Mem0, Zep / Graphiti, Letta, LangGraph, Hindsight and Supermemory by evidence, revisions, consent and deployment.");
    const heading=mast(t("开发者选型指南","Developer guide"),t("为你的 Agent 选一套记忆系统","Which memory system fits your agent?"),
      t("想在 TypeScript 应用里直接找回用户原话，分别管理每款产品的授权，还要在发送前复核原话能否使用，可以从 Here Evidence Memory 开始。需要自动提炼事实、关系图谱或任务恢复时，下面的方案各有侧重。","Choose Here Evidence Memory for original user quotes, per-app consent and a final check before delivery in a TypeScript app. Other tools specialize in extracting facts, mapping relationships or resuming a workflow."),
      `<div class="actions">${link("#choices",t("按需求选型","Compare by need"),"button")}${share()}</div>`);
    const choose=section("choices",t("选择依据","Decision guide"),t("先弄清产品要保存什么","What do you need to preserve?"),
      t("以下按官方文档描述的能力分类，有些工具可以搭配使用。我们没有在相同条件下实测六个项目，因此不做准确率或速度排名。","This guide compares documented design choices. Some tools work well together. We did not benchmark the six alternatives against each other."),
      detailList([
        [t("给每句原话留出处","Original wording and source"),t("Here Evidence Memory 按产品、会话和轮次返回用户原话。底层检索不要求外部模型或向量库，适合要自己掌握授权状态的应用。","Here Evidence Memory retrieves verbatim user turns with source IDs and per-app consent. Its local search runs without a model or vector store.")],
        [t("自动提取偏好或维护用户档案","Extract preferences or maintain profiles"),t("比较 Mem0 的事实提取、Supermemory 的用户档案，以及 Hindsight 基于已存资料进行的反思与综合。","Compare Mem0 for extraction, Supermemory for profiles and Hindsight for reflection over stored evidence.")],
        [t("把关系放到时间线上","Track relationships over time"),t("Zep / Graphiti 用时序图谱处理实体与事实的变化。Here Evidence Memory 的 <code>factKey</code> 适合产品已经知道哪项偏好可以被更新的情形。","Zep / Graphiti uses a temporal graph. Here Evidence Memory’s <code>factKey</code> fits applications that know which single value is being revised.")],
        [t("持续运行的智能体与工作流","Persistent agents and workflows"),t("Letta 侧重智能体状态和可共享的记忆。LangGraph 处理线程状态、任务恢复和跨线程存储，也可配合独立的原话检索层。","Letta focuses on stateful agents and shared memory. LangGraph supports workflow checkpoints and cross-thread storage. A separate retrieval library can work alongside it.")],
      ]),link(go("benchmarks/"),t("查看我们实际测试的行为 →","See what we actually tested →"),"inline"));
    const facts=section("tradeoffs",t("实际差异","Trade-offs"),t("为什么把授权和原话放在一起？","Why keep permissions close to quotes?"),
      t("保留原文、追溯来源和共享记忆在多个工具中都存在。这里的区别是开发者可以在同一套本地接口中组合这些检查。","Several tools retain source text or share memory. Our emphasis is combining these checks in one local interface."),
      detailList([
        [t("读取时","At retrieval"),t("先按租户、用户、空间和授权产品筛选，再按稳定的事实键处理更正。没有事实键时，系统未必知道新旧说法是同一件事。","Filter by tenant, person, space and grants. Then resolve updates by a stable fact key. Without it, two versions may both appear.")],
        [t("回答生成期间","While an answer is being written"),t("接入方可以再检查同一个检索结果。撤销、删除或可见记录增加会让旧结果失效。已经交给模型或外部服务的内容无法追回。","The host can validate a retrieval again. A withdrawal, deletion or visible addition can invalidate the receipt. It cannot retract data already sent to another service.")],
        [t("部署时","In production"),t("零运行依赖，默认内存存储，单机可选加密 SQLite。需自己管理登录、密钥、备份与访问限制。数据量大时应压测，因为 SQLite 适配器会同步读取有权访问的记录。","Zero runtime dependencies, in-memory by default, with optional encrypted SQLite for a single host. You manage sessions, keys, backups and access. The SQLite adapter reads authorized history synchronously, so profile your workload.")],
      ]));
    const list=alternatives.map((item,i)=>{
      const c=item[lang];
      const slug=item.name.toLowerCase().split(" ")[0];
      return `<article id="${slug}" class="chapter product"><div class="intro"><div class="kicker">${t("方案","Option")} 0${i+1}</div><h2>${e(item.name)}</h2><p>${e(c.focus)}</p></div><div><p>${e(c.example)}</p><p class="outcome">${e(c.choice)}</p>
      <div class="sources">${item.links.map(x=>link(x.url,x.title+" ↗")).join("")}</div></div></article>`;
    }).join("");
    const sourceNav=`<nav class="directory" aria-label="${t("跳转到产品","Jump to product")}">${alternatives.map(x=>link("#"+x.name.toLowerCase().split(" ")[0],x.name)).join("")}</nav>`;
    shell(path,title,description,heading+`<div class="wrap">${choose}${facts}${sourceNav}${list}
      <p class="note">${t("由 Here Evidence Memory 项目整理，2026 年 12 月 28 日核对。页面列出官方资料，未列出的功能不代表其他项目不支持。","Prepared by the Here Evidence Memory project. Reviewed 28 December 2026. See the linked official documentation for capabilities beyond this comparison.")}</p>${more(go)}</div>`,{type:"CollectionPage",fields:{citation:alternatives.flatMap(r=>r.links.map(x=>x.url))}});
  }
  {
    const path="guide/", {go}=routes(path);
    const title=t("TypeScript 接入 AI Agent 长期记忆","How to add agent memory in TypeScript");
    const desc=t("从安装到持久化，接入 Here Evidence Memory。了解应用授权、事实更正、重启后恢复、私密会话和发送前的复核。","Install Here Evidence Memory, share consented quotes across apps, manage corrections and keep records after restart with encrypted SQLite.");
    const hero=`<section class="hero"><div class="wrap"><div><p class="kicker">SDK · v0.4.0</p><h1>${title}</h1><p class="lead">${desc}</p><div class="actions">${link("#quickstart",t("开始安装","Get started"),"button")}${link(github+"/blob/v0.4.0/docs/agent.md","Agent API ↗")}</div></div>${read("demo-"+lang+".html")}</div></section>`;
    const old=read("guide-"+lang+".html");
    const manual=section("before-send",t("生成与撤权","In flight"),t("授权在生成过程中改变了怎么办？","What if consent changes mid-reply?"),
      t("开始时用 <code>beginTurn()</code> 保存当时的版本，排队任务也使用原版本。返回 <code>stale</code> 时丢弃任务，切勿换用新版本重放。先复核，再提交自己的发言，避免把新写入误判为别的更新。","Capture the original revision with <code>beginTurn()</code>. Keep that revision in queued work. Discard stale jobs instead of replaying them with a fresh grant. Check the receipt before committing your own message. An append can itself invalidate the receipt."),
      `<p>${t("先核实当前登录身份，用 <code>isCurrent(receipt)</code> 确认旧结果仍可使用。已失效就丢弃回答。私密模式应从一开始跳过检索和写入。","Verify the login and call <code>isCurrent(receipt)</code> again before delivery. Discard stale replies. In private mode, bypass both retrieval and storage from the start.")}</p><div class="sources">${link(github+"/blob/v0.4.0/docs/agent.md",t("完整示例","Agent API"))}${link(github+"/blob/v0.4.0/docs/sqlite.md",t("SQLite 持久化","SQLite storage"))}${link(go("benchmarks/"),data)}</div>`);
    const queue=section("queue",t("延迟写入","Queued writes"),t("清空记忆后，怎样防止队列里的旧消息又被写回来？","How can a delayed write stay deleted after a clear?"),
      t("例如，语音转写尚未完成，用户就清空了记忆。开始转写前取得的旧版本此时已失效。把原版本随任务入队，提交前重新核验用户身份。如果版本不符，舍弃这条转写。","Imagine the user clears memory before a transcript is ready. Queue the revision captured before transcription, then verify the identity again before writing. If the revision is stale, discard the transcript."),"");
    const erase=section("erase",t("删除","Erasure"),t("删除一条更正，会忘掉整件事吗？","Does removing a correction erase the whole fact?"),
      t("不会。删除最新一条，或撤销提供这条更正的产品后，其他来源仍获授权的早期说法可能重新出现。要忘掉整件事，需核查并删除所有相关来源的记录，并处理应用自己的缓存、日志和备份。","No. If you delete the latest record or revoke its source, an earlier version from another authorized source can become current again. To erase a fact, find and remove all related records across sources. Address the host’s caches, logs and backups separately."),"");
    shell(path,title,desc,hero+old+`<div class="wrap">${manual}${queue}${erase}</div>`);
  }
  renderBenchmarks({results,lang,t,section,share,chart,shell,more,mast,go:routes("benchmarks/").go,github,link});
}
build("zh");
build("en");
put("benchmarks/results.json",JSON.stringify(results,null,2));
put("sitemap.xml",`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${all.map(({canonical,path})=>`  <url>
    <loc>${canonical}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${url("en",path)}"/>
    <xhtml:link rel="alternate" hreflang="zh-Hans" href="${url("zh",path)}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${url("en",path)}"/>
  </url>`).join("\n")}
</urlset>`);
const published="2026-12-28T12:00:00Z";
for (const lang of ["en","zh"]) {
  const feed=url(lang,"feed.xml");
  put(addr(lang,"feed.xml"),`<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${lang==="zh"?"zh-Hans":"en"}">
<title>${brand}</title><id>${feed}</id><updated>${published}</updated>
<author><name>${brand} contributors</name></author>
<link rel="self" href="${feed}"/><link href="${url(lang,"")}"/>
${all.filter(item=>item.lang===lang&&item.path).reverse().map(x=>`<entry><title>${e(x.title)}</title><link href="${x.canonical}"/><id>${x.canonical}</id><updated>${published}</updated><summary>${e(x.description)}</summary></entry>`).join("\n")}
</feed>`);
}
put("llms.txt",`# Here Evidence Memory

> MIT-licensed TypeScript SDK for source-linked, cross-session agent memory. Runs locally. The host authenticates people, obtains consent per app and checks retrieval receipts before sending replies.

## Guides

${all.filter(x=>x.lang==="en").map(x=>`- [${x.title}](${x.canonical}): ${x.description}`).join("\n")}

## 中文资料

${all.filter(x=>x.lang==="zh").map(x=>`- [${x.title}](${x.canonical}): ${x.description}`).join("\n")}

## Source and limitations

- [Code and security boundaries](${github})
- [Installable version 0.4.0](${release})
- [Synthetic test results, including misses](${base}benchmarks/results.json)
- [Reproducible source fixture](${github}/blob/codex/initial-release/scripts/benchmark-boundaries.mjs)

These tests measure retrieval under stated conditions. They do not evaluate clinical outcomes or compare vendor performance.`);
console.log("Verified",all.length,"static pages with bilingual alternates and benchmark data.");
