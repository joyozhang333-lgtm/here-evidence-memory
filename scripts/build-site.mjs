import {buildDemos} from "./build-demos.mjs";
import {mine} from "../content/mine.mjs";
// All key information is readable even when browser JavaScript is disabled.
import {readFileSync, writeFileSync, mkdirSync} from "node:fs";
import {dirname} from "node:path";
import {explain} from "../content/explain.mjs";
import {applicationsGuide} from "../content/practice.mjs";
import {comparePage} from "../content/compare.mjs";
import {prints} from "../content/prints.mjs";
import {brandGuide} from "../content/brand.mjs";
import {evidencePage} from "../content/evidence.mjs";
import {accountGuide,packetGuide} from "../content/setup.mjs";
import {inspector} from "./inspector.mjs";
import {migration} from "../content/migration.mjs";
import {observed as finderResults} from "../content/letters.mjs";
import {whichStory,replayData} from "../content/which-story.mjs";
import {scale} from "../content/follow.mjs";
import {continuityPage,measured} from "../content/continuity.mjs";
import {landing} from "../content/landing.mjs";
import {results as replies} from "../content/replies.mjs";
import {nightPage,numbers as chineseResults,paired} from "../content/tonight.mjs";
import {scenarios} from "../site/scenarios.js";
import {renderBenchmarks} from "../content/benchmarks.mjs";
import {benchmarkBoundaries} from "./benchmark-boundaries.mjs";
const results=await benchmarkBoundaries();
const read = name => readFileSync("content/"+name,"utf8");
const alternatives=JSON.parse(read("alternatives.json"));
const growth=JSON.parse(readFileSync("examples/next-original/observed.json","utf8"));
const growing=growth.growth.bge.results.filter(r=>r.similarity==="streaming");
const neighbor=growth.neighbor.passageBatch1;
if(growth.version!=="0.7.0-rc.3"||growing.length!==2||growing.some(r=>r.matching!==60)||
   growing[0].incremental.both!==16||growing[1].incremental.both!==12||
   growing[1].incremental.checkpointBytes!==722096||growth.growth.bge.repeats!==3||
   growing[1].incremental.warmP50Ms.map(n=>n.toFixed(2)).join()!=="4.69,5.19"||
   growing[1].incremental.diskBytes.map(n=>(n/1e6).toFixed(2)).join()!=="1.98,1.99"||
   [neighbor.together,neighbor.separate].map(s=>[s.one8.both,s.two8.both,s.next8.both].join()).join()!=="2,17,34,17,17,6")
  throw Error("Review the incremental indexing results before changing the page");
const base="https://joyozhang333-lgtm.github.io/here-evidence-memory/";
const github="https://github.com/joyozhang333-lgtm/here-evidence-memory";
const release=github+"/releases/tag/v0.6.4";
const download=github+"/releases/download/v0.6.4/here-evidence-memory-0.6.4.tgz";
const brand="忆序 Timeply";
const e = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const put = (file,body)=>{
  const dest="site/"+file;
  const output=body.trim().replace(/[ \t]+$/gm,"")+"\n";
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
  const nav=[["continuity/",t("案例","Stories")],["how-it-works/",t("原理","How it works")],["import/",t("导入","Import")],["compare/",t("对比","Compare")],["benchmarks/",t("评测","Benchmarks")],["guide/",t("文档","Docs")]];
  const intro = [
    t("AI 心理咨询可以记住来访者选定的谈话起点和沟通偏好。应用可以引用那句话，但不应从一次表达推断人格或诊断。","An AI counseling app can retrieve the words someone chose to revisit and their preference for how to talk. A pause or a single phrase cannot establish a diagnosis."),
    t("AI 陪伴可以记住一件小事的进度。用户后来改口时，应用可以取回更新后的原话，仍然分得清“想试试”和“已经完成”。","An AI companion can remember a project in progress. When the user changes a plan, it can retrieve an updated statement while keeping an intention distinct from a finished step."),
    t("可以。用户说“先别再讲了”，这一轮就暂停查阅长期记忆，不把旧事发给模型。私密倾诉时，应用应跳过检索和写入，不把具体经历送去共享。","A listening app can retain a communication preference. For a private venting session, skip both retrieval and storage. The story itself can stay out of shared memory."),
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
    const name=title+" | "+t(brand,"Timeply");
    const canonical=url(lang,path);
    const scene=scenarios.find(item=>path===casePath(item));
    const image=base+(scene?`brand/social/${scene.id}-${lang}.png`:t("social-zh.png","social.png"));
    const imageAlt=brand+" · "+(scene?scene[lang].name+" · "+prints[scene.id][lang].slice(0,2).join(t(""," ")):t("AI Agent 长期记忆","Long-term AI agent memory"));
    const product={"@type":["SoftwareSourceCode","SoftwareApplication"],"@id":base+"#sdk",name:"Timeply",alternateName:["忆序","Timeply Memory","Here Evidence Memory","MeetAnew","知今"],url:base,image:base+"brand/icon-512.png",
      programmingLanguage:"TypeScript",codeRepository:github,license:github+"/blob/v0.6.4/LICENSE",
      softwareVersion:"0.6.4",downloadUrl:download,applicationCategory:"DeveloperApplication",operatingSystem:"Cross-platform",
      runtimePlatform:["Node.js 20+","Web browsers supporting ES2022"]};
    const graph=[product,{"@type":"WebSite","@id":base+"#project",name:brand,alternateName:["Timeply","忆序","Here Evidence Memory","MeetAnew","知今"],url:base,inLanguage:["zh-Hans","en"]},
      {"@type":extra.type||"WebPage","@id":canonical+"#page",name:title,description,inLanguage:language,url:canonical,image,
        isPartOf:{"@id":base+"#project"},about:{"@id":base+"#sdk"},...extra.fields}];
    if(path==="guide/"){
      const sample=github+"/tree/codex/initial-release/examples/quickstart";
      const pdf=base+"downloads/timeply-"+lang+".pdf";
      const part={"@id":canonical+"#page"};
      graph.push({"@type":"TechArticle","@id":pdf+"#handbook",name:t("忆序接入手册","Timeply integration guide"),
        url:pdf,inLanguage:language,isPartOf:part,about:{"@id":base+"#sdk"},encodingFormat:"application/pdf",
        description:t("用修表铺的故事验证接入、共享、撤回和读取上限。","Follow the repair shop story through setup, sharing, withdrawal and a bounded lookup.")});
      graph.push({"@type":"SoftwareSourceCode","@id":canonical+"#sample",name:t("忆序本地接入示例","Timeply local starter"),
        url:canonical+"#local",codeRepository:sample,programmingLanguage:"JavaScript",runtimePlatform:"Node.js 24",
        isPartOf:part,about:{"@id":base+"#sdk"},encoding:{"@type":"MediaObject",contentUrl:base+"downloads/timeply-start.zip",encodingFormat:"application/zip"}});
      graph.push({"@type":"Dataset","@id":canonical+"#read-limits",name:t("修表铺示例的读取上限测试","Repair shop read budget study"),
        description:t("同一个中文问题。分别新建 200 份 1,000 条和 5,000 条合成发言的数据库，只测检索。","One fixed Chinese query on 200 fresh databases per size, each with 1,000 or 5,000 fictional messages. Retrieval only."),
        url:canonical+"#local",version:"0.6.4",isPartOf:part,measurementTechnique:sample,
        creator:{"@type":"Organization",name:"Timeply contributors",url:github},
        distribution:{"@type":"DataDownload",encodingFormat:"application/json",contentUrl:base+"benchmarks/quickstart.json"}});
    }
    if(path==="continuity/"){
      const preview=base+"#sdk-"+measured.version;
      const source=github+"/tree/codex/initial-release/examples/continuity";
      const part={"@id":canonical+"#page"};
      if(measured.version!==scale.version)throw new Error("Mismatched study versions");
      graph[2].about={"@id":preview};
      graph.push({"@type":"SoftwareSourceCode","@id":preview,name:"Timeply "+measured.version,version:measured.version,
        programmingLanguage:"JavaScript",runtimePlatform:"Node.js 24",codeRepository:source,
        url:canonical+"#start",license:product.license,isPartOf:part,
        encoding:{"@type":"MediaObject",contentUrl:base+"downloads/preview/"+measured.version+"/timeply-continuity.zip",encodingFormat:"application/zip"}});
      for(const [key,anchor,label,scope] of [
        ["continuity","results",t("忆序中文长期记忆成对检索实验","Timeply paired retrieval in Chinese"),
          t("每组 5,000 条输入。比较六组不带标签的检索，另测已经由本人确认的关联。仅评价原话查找。","Six 5,000-entry retrieval challenges and separate tests with owner-confirmed links. Scores cover quote retrieval only.")],
        ["continuity-scale","scale",t("忆序在已确认主题上复核长记录的用时","Timeply lookup time on confirmed topics"),
          t("三款模拟应用，最多 100,000 条短发言。报告含索引的加密 SQLite 占用、重新打开并查找的时间和重复读取时间。","Three fictional apps, up to 100,000 short entries. Indexed encrypted SQLite size, time to reopen and compare, and warm lookup latency.")]
      ])graph.push({"@type":"Dataset","@id":base+"benchmarks/"+key+".json#data-"+lang,name:label,description:scope,
        url:canonical+"#"+anchor,version:measured.version,inLanguage:language,isPartOf:part,measurementTechnique:source,
        creator:{"@type":"Organization",name:"Timeply contributors",url:github},
        distribution:{"@type":"DataDownload",encodingFormat:"application/json",contentUrl:base+"benchmarks/"+key+".json"}});
    }
    if(path==="learning/"){
      graph.push({"@type":"Dataset","@id":base+"benchmarks/my-story.json#data-"+lang,
        name:t("忆序第一人称检索对照","Timeply personal history retrieval study"),
        description:t("36 个虚构故事，每组 5,000 条消息。比较提问查找、提示词和 512 字节的检索参数。","36 fictional stories, 5,000 messages per history. Compare plain search, a prompt prefix and a 512-byte adjustment."),
        isBasedOn:["https://arxiv.org/abs/2410.10813","https://huggingface.co/BAAI/bge-small-zh-v1.5"],
        url:canonical+"#mine",version:mine.version,inLanguage:language,isPartOf:{"@id":canonical+"#page"},
        creator:{"@type":"Organization",name:"Timeply contributors",url:github},
        measurementTechnique:github+"/blob/codex/initial-release/examples/my-story/PROTOCOL.md",
        distribution:{"@type":"DataDownload",encodingFormat:"application/json",contentUrl:base+"benchmarks/my-story.json"}});
    }
    if(path==="benchmarks/"){
      graph.push({"@type":"Dataset","@id":canonical+"#evaluation",name:t("忆序检索与长对话测试汇总","Timeply retrieval and long-history measurements"),description,url:canonical,creator:{"@type":"Organization",name:"Timeply contributors",url:github},
        isPartOf:{"@id":canonical+"#page"},isBasedOn:["https://arxiv.org/abs/2410.10813","https://huggingface.co/datasets/justis-xu/memory-eval-zh","https://huggingface.co/datasets/C1754955896/Lifebenchv2.0"],
        distribution:["clues","rounds","whose","compact-zh","paired-tokens","budgets","continuation","decisions","cost","evaluation","verification","results"].map(key=>({"@type":"DataDownload",encodingFormat:"application/json",contentUrl:base+"benchmarks/"+key+".json"}))});
    }
    if(path==="import/"){
      const preview=base+"#sdk-"+growth.version;
      graph[2].about={"@id":preview};
      graph.push({"@type":"SoftwareSourceCode","@id":preview,name:"Timeply "+growth.version,version:growth.version,
        codeRepository:github,programmingLanguage:"TypeScript",license:github+"/blob/codex/initial-release/LICENSE",
        url:growth.methods});
      graph.push({"@type":"Dataset","@id":base+"benchmarks/growth.json#data-"+lang,
        name:t("逐条写入与直接回看原话","Incremental indexing and next-message lookup"),
        description:t("在 1,000 条和 5,000 条发言时比较检索顺序。另用 48 问检查同一会话和不同会话里的变化。","Compare rankings at 1,000 and 5,000 messages. A separate 48-question test moves updates between conversations."),
        url:canonical+"#growth",version:growth.version,inLanguage:language,isPartOf:{"@id":canonical+"#page"},
        creator:{"@type":"Organization",name:"Timeply contributors",url:github},measurementTechnique:growth.methods,
        distribution:{"@type":"DataDownload",encodingFormat:"application/json",contentUrl:base+"benchmarks/growth.json"}});
    }
    if(path==="tonight/"){
      const build="413915af80febcd721b8c5ff4ca5ea27113d8e9a";
      const preview=base+"#sdk-0.7.0-rc.2";
      graph[2].about={"@id":preview};
      graph.push({"@type":"Dataset","@id":base+"benchmarks/replies.json#data-"+lang,
        name:t("忆序跨会话回复检索实验","Timeply cross-session reply experiment"),
        description:t("24 个虚构故事，两组各 5,000 条中文输入。比较纯文字查找和已有直接回复关系时找齐两句话的次数。","24 invented stories in two 5,000-message backgrounds. Compare text retrieval with explicit reply metadata, counting both original statements."),
        url:canonical+"#replies",version:replies.version,inLanguage:language,isPartOf:{"@id":canonical+"#page"},
        creator:{"@type":"Organization",name:"Timeply contributors",url:github},
        measurementTechnique:github+"/blob/codex/initial-release/examples/replies/PROTOCOL.md",
        distribution:{"@type":"DataDownload",encodingFormat:"application/json",contentUrl:base+"benchmarks/replies.json"}});
      graph.push({"@type":"SoftwareSourceCode","@id":preview,name:"Timeply 0.7.0-rc.2",version:"0.7.0-rc.2",
        codeRepository:github+"/tree/"+build,programmingLanguage:"TypeScript",license:github+"/blob/"+build+"/LICENSE",
        url:github+"/blob/"+build+"/docs/compact-zh.md"});
      for(const [key,anchor,label,scope] of [
        ["compact-zh","results",t("忆序中文检索与跨应用回看","Timeply Chinese search and cross-app recall"),
          t("5,000 条虚构消息。自动检索 48 问，另测已知关联的 24 组原话。","5,000 fictional messages, 48 automatic searches and a separate test of 24 already linked pairs.")],
        ["paired-tokens","tokens",t("忆序中文记忆输入预算","Timeply Chinese memory input budgets"),
          t("已知主题的 48 个问题，按 o200k_base 计数，只计记忆输入。","48 questions on known topics. Counts use o200k_base and include only the memory input.")]
      ])graph.push({"@type":"Dataset","@id":base+"benchmarks/"+key+".json#data-"+lang,name:label,description:scope,
        url:canonical+"#"+anchor,version:"0.7.0-rc.2",inLanguage:language,isPartOf:{"@id":canonical+"#page"},
        creator:{"@type":"Organization",name:"Timeply contributors",url:github},
        measurementTechnique:github+"/blob/"+build+"/docs/compact-zh.md",
        distribution:{"@type":"DataDownload",encodingFormat:"application/json",contentUrl:base+"benchmarks/"+key+".json"}});
    }
    if(path) graph.push({"@type":"BreadcrumbList",itemListElement:[{"@type":"ListItem",position:1,name:brand,item:url(lang,"")},{"@type":"ListItem",position:2,name:title,item:canonical}]});
    const logo=`<a class="brand" href="${go("")}"><img src="${prefix}brand/${t("timeply","en")}.svg" width="${t(177,130)}" height="32" alt="${t(brand,"Timeply")}"></a>`;
    const navigation=`<nav class="links" aria-label="${t("主要导航","Main navigation")}">${nav.map(([dest,label])=>`<a href="${go(dest)}"${path===dest?' aria-current="page"':""}>${label}</a>`).join("")}</nav>`;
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
  <meta property="og:image:alt" content="${e(imageAlt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${e(name)}"><meta name="twitter:description" content="${e(description)}">
  <meta name="twitter:image" content="${image}">
  <meta name="twitter:image:alt" content="${e(imageAlt)}">
  <link rel="icon" href="${prefix}mark.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="${prefix}brand/icon-180.png">
  ${path===""?`<link rel="preload" as="image" href="${prefix}brand/axis.webp" fetchpriority="high">`:""}
  ${path!==""?`<link rel="stylesheet" href="${prefix}style.css">`:""}${path==="whose-story/"?`<link rel="stylesheet" href="${prefix}which-story.css">`:""}${path==="tonight/"?`<link rel="stylesheet" href="${prefix}tonight.css">`:""}
  <link rel="stylesheet" href="${prefix}timeply.css">
  ${["how-it-works/","use-cases/coaching/","use-cases/growth/","compare/"].includes(path)?`<link rel="stylesheet" href="${prefix}practice.css">`:""}
  ${["use-cases/coaching/","use-cases/growth/"].includes(path)?`<script type="module" src="${prefix}period-demo.js"></script>`:""}
  ${path===""?`<link rel="stylesheet" href="${prefix}instrument.css">\n  <link rel="stylesheet" href="${prefix}field.css">`:""}
  ${path===""||path==="continuity/"?`<link rel="stylesheet" href="${prefix}turns.css">`:""}
  ${path==="continuity/"?`<link rel="stylesheet" href="${prefix}review.css"><script type="module" src="${prefix}river.js"></script>`:""}
  <script type="application/ld+json">${JSON.stringify({"@context":"https://schema.org","@graph":graph}).replaceAll("<","\\u003c")}</script>
  <script type="module" src="${prefix}nav.js"></script>\n  <script type="module" src="${prefix}${path==="guide/"?"demo":path===""?"controls":"explore"}.js"></script>
  ${path===""?`<script type="module" src="${prefix}story.js"></script><script type="module" src="${prefix}journal.js"></script>\n  <script type="module" src="${prefix}field.js"></script>`:""}
  ${path===""||path==="continuity/"?`<script type="module" src="${prefix}turns.js"></script>`:""}
</head>
<body id="top" class="${path===""?"home":"inside"}">
<a class="skip" href="#main">${t("跳到正文","Skip to content")}</a>
<header class="mast"><div class="wrap">${logo}
${navigation}
<details class="mobile"><summary aria-label="${t("菜单","Menu")}"><i></i></summary>${navigation}</details>
<div class="external"><a class="lang" lang="${t("en","zh-Hans")}" href="${prefix+addr(other,path)}">${t("English","中文")}</a><a href="${github}" aria-label="GitHub">${read("github.svg")}<span class="github-word">GitHub</span></a></div>
</div></header>
<main id="main">${main}</main>
<footer><div class="wrap">${logo}<nav class="links" aria-label="${t("更多链接","Resources")}">${link(go("guide/"),guide)}${link(go("mcp/"),"MCP")}${link(go("learning/"),t("记忆与训练","Learning"))}${link(go("research/"),t("研究","Research"))}${link(go("brand/"),t("品牌素材","Brand kit"))}${link(go("feed.xml"),t("订阅","Feed"))}${link(github+"/blob/v0.6.4/LICENSE","MIT")}${link(release,"v0.6.4")}${link(github,"GitHub")}</nav></div></footer>
</body></html>`;
    put(addr(lang,path)+"index.html",body);
    all.push({path,lang,title,description,canonical});
  }
  const section=(id,kicker,heading,lead,content,tail="")=>`<section class="chapter" id="${id}"><div class="intro"><div class="kicker">${kicker}</div><h2>${heading}</h2><p>${lead}</p>${tail}</div><div>${content}</div></section>`;
  const mast=(kicker,title,lead,actions="")=>`<section class="pagehead"><div class="wrap"><p class="kicker">${kicker}</p><h1>${title}</h1><p class="lead">${lead}</p>${actions}</div></section>`;
  const more=(go)=>`<aside class="next"><h2>${t("接入你的 Agent","Connect your agent")}</h2><div class="actions">${link(go("guide/"),t("TypeScript 文档","TypeScript docs"),"button")}${link(go("mcp/"),t("MCP 示例","MCP example"))}${link(github,"GitHub ↗")}</div></aside>`;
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
    return `<nav class="story-list" aria-label="${t("相关应用","Related use cases")}">${scenarios.map((s,i)=>s.id===except?"":`<a class="story" href="${go(casePath(s))}"><svg width="30" height="30" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[i]}"></path></svg><div><strong>${s[lang].name}</strong><p>${e(s[lang].headline)}</p></div><span aria-hidden="true">↗</span></a>`).join("")}</nav>`;
  }
  const detailList=items=>`<dl>${items.map(([head,body])=>`<div><dt>${head}</dt><dd>${body}</dd></div>`).join("")}</dl>`;
  const share=()=>`<button class="share" hidden data-share>${t("复制本页链接","Copy page link")}</button>`;
  function chart(){
    return `<figure class="bars"><figcaption>${t("前 3 条找回指定原话的题数","Questions with the source in the first 3 results")}</figcaption>
      ${[[t("最近 20 条","Latest 20"),12],[t("完整授权历史","All authorized history"),24]].map(([name,n])=>`<div class="bar"><div><span>${name}</span><strong>${n} / 32</strong></div><div class="track"><i style="width:${100*n/32}%"></i></div></div>`).join("")}
      <p>${t("同一 SDK，8 组合成对话，每组 32 条。16 个问题询问较早的记录。","Same SDK, eight synthetic histories of 32 entries each. Half the questions target older records.")}</p></figure>`;
  }
  continuityPage({t,lang,...routes("continuity/"),link,shell,github,e});
  landing({t,lang,...routes(""),link,shell,download,github,scenarios,casePath,e});
  put(addr(lang,"import/meetanew-"+lang+".html"),inspector(lang));
  evidencePage({t,...routes("research/"),link,shell,mast,section,github});
  migration({base,lang,t,...routes("import/"),link,shell,github,e,section});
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
    const others=section("examples",t("02　更多用法","02　More examples"),t("另外两个例子","Two more ways to use this memory"),
      t("下面是根据原话写的示例回复，接入方可以用自己的模型生成回答。","These are written examples of how an app could use evidence. The SDK retrieves records and leaves the response to the host."),
      c.more.map(x=>`<article class="vignette"><h3>${e(x.title)}</h3><blockquote>${e(x.before)}</blockquote><p>${e(x.after)}</p><p class="caution">${e(x.guard)}</p></article>`).join(""));
    const followUp=[
      [t("说过一句「不想出门」，咨询机器人以后都这样看我吗？","How can a counseling chatbot pick up a conversation next week?"),
       t("那句原话说的是当时。下一次可以问「那天你想待在家里。今天怎么样？」来访者有自己的答案。一次感受不能用来判断性格或做诊断。","If a person said “I don’t want to go out today,” ask if they want to revisit that day. Only then bring back the dated quote. Keep a passing feeling out of any diagnosis or permanent profile.")],
      [t("换设备后，陪伴 AI 怎么记住用户喜欢的称呼？","Can a companion remember a preferred name across devices?"),
       t("征得同意后，将“以后叫我小满”写入服务端的持久化存储，例如加密 SQLite。新设备登录后，由服务端核对账号并连接同一个空间。只存在浏览器内存里的偏好无法随登录恢复。","With permission, save “Call me Sam” in a persistent store such as encrypted SQLite on the server. Verify the new login and reconnect to the same space. A preference kept only in browser memory will not follow a person to another device.")],
      [t("倾诉过的事，什么时候适合再提？","When should a listening app bring up an earlier story?"),
       t("树洞类应用可以把“接着上次聊”做成用户选择。先等用户选择，再检索获准保留的原话。用户只是来聊新话题时，跳过旧事。已选择不保存的谈话无法恢复。","Offer a “Continue our last conversation” choice. Wait for that choice before retrieving any approved text. For a new topic, skip the old story. An unsaved session cannot be restored from memory.")],
      [t("日历里已经改了时间，助手还按旧时间提醒怎么办？","What if a calendar reminder still uses the old time?"),
       t("用日程 ID 区分同名的会议。生成提醒前再查日历，核对最新时间和权限。日历变动不会自动写进这套 SDK，接入方需要同步更新。","Use event IDs to distinguish meetings with the same name. Recheck the calendar and permissions before sending a reminder. The host must synchronize changes because the SDK does not watch the calendar.")],
    ][i];
    const respect=[
      [t("咨询中只想让它记住「少问一点」呢？","Can a therapy app retain a preference for fewer follow-up questions?"),
       t("来访者可以单独选中「别一连问好几个问题」。下次复谈，应用取回这句话，整段经历不必进入共享空间。来访者今天如果想谈得更细，就听今天的。","If a client chooses “Please ask one question at a time,” the app can remember that line without sharing the entire session. Listen for a different preference next time.")],
      [t("陪伴 AI 怎么分清我想做的事和已经做完的事？","How can an AI companion tell my plans from what I’ve actually done?"),
       t("把打算和结果分别留在发生的日期。上次只说了「周末打算装窗户」，下次可以问「窗户后来装得怎么样了？」等你说「今天装好了」，这件事才有了完成的记录。","“I’ll put the windows in on Saturday” records a plan. If that is the last update, a companion can ask how it went. Save congratulations for a message like “I just fitted the last pane.”")],
      [t("连发几条消息，怎样让倾诉机器人别抢话？","How can the app wait through several short messages?"),
       t("只记住用户选的这条习惯，比如「等我说完再回」。下次倾诉时，由聊天应用等到用户点「说完了」再回复。忆序可以找回偏好，什么时候开口要由应用控制。","A person might choose to save “Wait until I say I’m done.” Retrieve this preference next time. The chat app can wait for a Done button before replying. The memory library does not control message timing.")],
      [t("日程助手和学习助手怎样共享新的作息偏好？","Can a personal assistant remember travel preferences without booking a trip?"),
       t("用户在学习助手里把上课时间从晚间改到早上。两边都启用共享后，日程助手能查到新时间。用户让学习助手退出，就会清除它提供的共享记录。改动日历还是得单独确认。","An aisle seat preference can inform the options a travel assistant shows. Permission to remember it gives the agent no authority to book or pay. Ask for a separate confirmation before placing an order.")]
    ][i];
    const implementation=section("implement",t("03　开发接入","03　Implementation"),t("如何把决定权留给用户？","How do people stay in control?"),
      t("同一账号、同一共享空间内，两个应用都要取得用户的同意。换账号时丢弃旧的检索结果。","Get consent in both apps for the same user and sharing space. Drop old results when the active login changes."),
      `<h3>${t("把同一件事的两次说法连起来","Identify revisions explicitly")}</h3>
       <p>${t(`给前后两次发言标记 <code>factKey: "${e(c.factKey)}"</code>，查询会先从当前有权读取的记录里选出同一键的最新值。`,`Pass <code>factKey: "${e(c.factKey)}"</code> on both entries. Retrieval considers the latest permitted revision for that key first.`)}</p>
       <h3>${followUp[0]}</h3><p>${followUp[1]}</p>
       ${i===1?`<h3>${t("换了昵称，怎么让陪伴助手改口？","How can a virtual friend stop using an old nickname?")}</h3>
       <p>${t("如果小满后来想让你叫她阿禾，先确认说的是她自己。应用可以给两次明确的称呼偏好使用同一个 <code>factKey</code>。日常称呼用最新一条。她问「你以前叫我什么」时，再查仍获授权的旧记录。","If Sam asks to be called Ash, first check who the new name refers to. Use one <code>factKey</code> for their two confirmed choices. Use Ash for greetings. Look up older, still-approved names only if they ask about the change.")}</p>`:""}
       <h3>${respect[0]}</h3><p>${respect[1]}</p>
       ${i===1?`<h3>${t("上个月希望多问，今天觉得吃不消，陪伴时听哪一次？","What if the questions I wanted last month feel like too much today?")}</h3><p>${t("先听今天的。“好，我先陪你坐一会儿。”这一刻不必再追问。上次的偏好可以留着当背景，但今天的回应不需要照搬。等本人愿意继续，再确认下次想怎样聊。","Honor today’s request. “Okay. I can sit with you for a while.” A past preference can provide context. Wait until the person wants to continue before asking what would help next time.")}</p>`:""}${i===2?`<h3>${t("只想说说心事，怎么让它先放下以前的对话？","Can I talk without bringing up old conversations?")}</h3><p>${t("在倾诉入口给用户一个「只聊这次」选项。选中后不读取之前的对话，也不写入这一次的发言。用户临时说「今天不想聊爸爸」时，这一轮也会跳过查询。下回想聊什么，仍由本人决定。","Offer a private session that skips both retrieval and writing. A message like “I’d rather not talk about Dad today” also pauses recall for that turn. Let the person decide next time.")}</p>`:""}
       ${i===3?`<h3>${t("个人助理怎样分开私人偏好和公司的文档？","Can a personal assistant keep work and private documents separate?")}</h3><p>${t("你可能习惯把私人文档按日期整理，公司却要求按客户归档。登录同一账号，在个人空间说「我整理文档时，习惯把日期写在前面」，工作空间也读不到这条偏好。接入方在服务端给两边分配不同的 <code>space</code>，切换工作区时关闭上一段对话，再按当前权限查询。","Your own notes use dates in filenames. Your company groups files by client. Keep those preferences in separate server-assigned <code>space</code> values under the same account. Close the previous conversation when changing workspaces and check permission again in the active one.")}</p>`:""}
       <p class="outcome">${policy[i]}</p><p class="outcome">${t("将回答交给用户前，复核登录并检查 <code>isCurrent()</code>。授权已经变动时丢弃旧回答。","Check the login and call <code>isCurrent()</code> before sending a reply. Discard it if consent has changed.")}</p>`,
       link(go("guide/"),guide+" →","inline"));
    shell(path,title,intro[i],hero+`<div class="wrap">${practice}${others}${implementation}
      ${section("related",t("继续阅读","Next"),t("换一种场景试试","Explore other use cases"),t("另外三种应用，也能切换账号或撤回授权。","See how the same SDK handles different conversations."),collection(go,s.id),link(go("benchmarks/"),data+" →","inline"))}</div>`);
  }
  applicationsGuide({lang,t,routes,mast,section,link,shell,e,more});
  comparePage({t,lang,github,...routes("compare/"),link,alternatives,mast,shell,more,e});
  explain({t,lang,routes,shell,mast,more,github,link,release,e});
  {
    const path="guide/", {go}=routes(path);
    const title=t("给你的 Agent 接入长期记忆","Add memory to your agent");
    const desc=t("用两个应用试一遍。先在日程助手里记下住处，再换到学习助手提问。你可以更正地址、切换账号，也可以撤销共享。","Save a new home city in a planner and ask a tutor about it. Try a correction, change accounts or revoke access.");
    const hero=`<section class="hero"><div class="wrap"><div><p class="kicker">SDK · v0.6.4</p><h1>${title}</h1><p class="lead">${desc}</p><div class="actions">${link("#quickstart",t("开始安装","Get started"),"button")}${link(go("mcp/"),t("通过 MCP 接入 →","Connect over MCP →"))}</div></div>${read("demo-"+lang+".html")}</div></section>`;
    const offline=`<section class="wrap local-start" id="local" aria-labelledby="local-title">
      <div><h2 id="local-title">${t("在本机跑一遍修表铺的故事","Run the repair shop example locally")}</h2>
      <p>${t("解压后，在 Node.js 24 环境运行 <code>node start.mjs</code>。","Unzip the kit and run <code>node start.mjs --en</code> on Node.js 24.")}</p>
      <p>${t("用 5,000 条虚构发言，试试换应用登录和撤回。无需模型密钥。","Try changing apps and withdrawing a message in a fictional history of 5,000 lines. No model key.")}</p></div>
      <div class="local-files"><a download href="${base}downloads/timeply-start.zip" class="local-kit">${t("下载示例包","Get starter kit")} <span aria-hidden="true">↓</span></a>
      ${link(base+"downloads/timeply-"+lang+".pdf",t("接入手册 · PDF","Guide · PDF"))}
      ${link(base+"downloads/timeply-start.sha256","SHA-256")}</div>
      <details><summary>${t("查 5,000 条发言，实际读了几次？","How much of the history does it read?")}</summary>
        <p>${t("在同一个中文问题上重建数据库 200 次。把原文读取上限设为 128，5,000 条那组每次都找齐了三句，实际读取中位数为 7 次。1,000 条那组有一次超出上限，没返回原话。只测了一个合成场景。","One Chinese question, 200 databases per size. With a cap of 128 reads, all 5,000-message trials retrieved the three lines with a median of seven source reads. One 1,000-message trial hit the cap and returned nothing. This is a single fictional scenario.")}</p>
        ${link(base+"benchmarks/quickstart.json",t("查看测量数据","Measurements"),"inline")}　${link(github+"/tree/codex/initial-release/examples/quickstart",t("测试代码","Test code"),"inline")}
      </details>
    </section>`;
    const old=read("guide-"+lang+".html");
    const follow=section("trace",t("看变化","Trace changes"),t("在一个应用里更正了住址，另一个应用能看到吗？","If I move to another city, can my other assistant get the update?"),
      t("日程助手先记下杭州，后来用户说搬到了成都。两款应用经授权共享同一项记录，给两次发言标上相同的 <code>factKey</code>，学习助手就能查到更新后的城市。","The planner stores Hangzhou, then the person reports a move to Chengdu. Both apps have permission. Tag the two messages with the same <code>factKey</code> so the tutor can find the updated city."),
      `<div class="terminal sample"><div class="block-title">TypeScript<button class="copy" data-copy="trace-example" hidden><span>${t("复制","Copy")}</span></button></div><pre><code id="trace-example">planner.remember({
  sessionId: "02", turnId: "2",
  text: "${t('我搬到了成都。','I moved to Chengdu.')}", factKey: "home"
});
const timeline = tutor.trace("${t('我的住处','My home')}", {
  topic: "home"
});
const quotes = timeline.evidence;
const context = tutor.context(timeline, "${lang}");</code></pre></div>
      <p>${t("问「我现在住哪儿」，查到成都。问「搬家前住哪儿」，沿时间线能找到杭州。相同时间的记录不能证明先后，接入时请传入真实的毫秒时间 <code>at</code>。<code>trace()</code> 用来回看变化，<code>recall()</code> 用来查询一项事实在当前授权下的最新说法。","A current-city lookup returns Chengdu. The timeline also shows the previous city, Hangzhou. Supply real millisecond timestamps in <code>at</code> because simultaneous updates do not establish order. Use <code>trace()</code> for the history or <code>recall()</code> for the latest visible version of a keyed fact.")}</p>
      <p>${t("默认只有最近 30 天内明确、没有冲突且标有话题编号的部分偏好和决定，才会建议优先用最近一次说法。感受和自我描述只表示当时的情况。用 <code>freshForMs</code> 调整期限。","By default only a recent, unambiguous, keyed preference or decision can qualify for use-latest. The 30-day window is adjustable with <code>freshForMs</code>. Feelings and self-descriptions stay tied to their date.")}</p>
      <p>${link(go("learning/#mine"),t("如果只有原话，没有话题编号，换个问法还能找到后续吗？","What can search recover without topic IDs?"),"inline")}</p>`);
    const manual=section("before-send",t("生成与撤权","In flight"),t("授权在生成过程中改变了怎么办？","Can I withdraw a sensitive message while a reply is being written?"),
      t("开始时用 <code>beginTurn()</code> 保存当时的版本，排队任务也使用原版本。返回 <code>stale</code> 时丢弃任务，切勿换用新版本重放。先复核，再提交自己的发言，避免把新写入误判为别的更新。","Capture the original revision with <code>beginTurn()</code>. Keep that revision in queued work. Discard stale jobs instead of replaying them with a fresh grant. Check the receipt before committing your own message. An append can itself invalidate the receipt."),
      `<p>${t("先核实当前登录身份，用 <code>isCurrent(receipt)</code> 确认旧结果仍可使用。已失效就丢弃回答。私密模式应从一开始跳过检索和写入。","If permission changes before delivery, discard the draft. Text already sent to another service cannot be recalled. Before your backend uses the retrieved context, verify the login. Call <code>isCurrent(receipt)</code> again before delivery. Discard stale replies. In private mode, bypass both retrieval and storage from the start.")}</p><div class="sources">${link(github+"/blob/v0.6.4/docs/agent.md",t("完整示例","Agent API"))}${link(github+"/blob/v0.6.4/docs/sqlite.md",t("SQLite 持久化","SQLite storage"))}${link(go("benchmarks/"),data)}</div>`);
    const queue=section("queue",t("延迟写入","Queued writes"),t("清空记忆后，怎样防止队列里的旧消息又被写回来？","How can a delayed write stay deleted after a clear?"),
      t("例如，语音转写尚未完成，用户就清空了记忆。开始转写前取得的旧版本此时已失效。把原版本随任务入队，提交前重新核验用户身份。如果版本不符，舍弃这条转写。","Imagine the user clears memory before a transcript is ready. Queue the revision captured before transcription, then verify the identity again before writing. If the revision is stale, discard the transcript."),"");
    const erase=section("erase",t("删除","Erasure"),t("删除一条更正，会忘掉整件事吗？","Does removing a correction erase the whole fact?"),
      t("不会。删除最新一条，或撤销提供这条更正的产品后，其他来源仍获授权的早期说法可能重新出现。核实账号后，服务端可用 <code>memory.forgetTopic(owner, factKey)</code> 删除本空间里所有带同一编号的记录。未标记的原话、缓存、日志与备份还要另外处理。","No. If you delete the latest record or revoke its source, an earlier version from another authorized source can become current again. A verified owner can use <code>memory.forgetTopic(owner, factKey)</code> to remove all entries with that key in this space. Review untagged references separately. Address the host’s caches, logs and backups separately."),"");
    const options={t,section,link,go,github,e};
    shell(path,title,desc,hero+offline+old+`<div class="wrap">${accountGuide(options)}${follow}${packetGuide(options)}${manual}${queue}${erase}</div>`);
  }
  whichStory({lang,t,shell,...routes("whose-story/"),section,link,more,e,github});
  brandGuide({lang,t,shell,...routes("brand/"),scenarios,casePath,link,e});
  renderBenchmarks({results,lang,t,section,share,chart,shell,more,mast,go:routes("benchmarks/").go,github,link});
  nightPage({lang,t,shell,...routes("tonight/"),link,e,github,base});
}
build("zh");
build("en");
put("benchmarks/results.json",JSON.stringify(results,null,2));
put("benchmarks/quickstart.json",readFileSync("examples/quickstart/results.json","utf8"));
put("benchmarks/finder.json",JSON.stringify(finderResults,null,2));
put("benchmarks/whose.json",JSON.stringify(replayData,null,2));
put("benchmarks/compact-zh.json",JSON.stringify(chineseResults,null,2));
put("benchmarks/paired-tokens.json",JSON.stringify(paired,null,2));
put("benchmarks/growth.json",JSON.stringify(growth,null,2));
put("benchmarks/replies.json",JSON.stringify(replies,null,2));
put("benchmarks/continuity-scale.json",JSON.stringify(scale,null,2));
put("benchmarks/continuity.json",JSON.stringify(measured,null,2));
put("benchmarks/my-story.json",JSON.stringify(mine));
put("reply-reader.js",readFileSync("examples/replies/reader.mjs","utf8"));
put("statement.js",readFileSync("examples/attribution/statement.mjs","utf8"));
const published="2026-12-31T22:32:00Z";
const schoolPages=new Set(["","continuity/","learning/","use-cases/companion/"]);
const visitPages=new Set(["import/","how-it-works/","tonight/"]);
const updated=new Set(["","continuity/","guide/","tonight/","compare/","how-it-works/","research/","benchmarks/","use-cases/coaching/","use-cases/growth/"]);
function modified(path,lang){
  if(path==="continuity/")return published;
  if(schoolPages.has(path)||(lang==="zh"&&(path==="guide/"||path==="brand/")))return "2026-12-31T22:02:00Z";
  if(visitPages.has(path))return "2026-12-31T21:24:00Z";
  if(updated.has(path))return "2026-12-31T18:00:00Z";
  return ["brand/","whose-story/"].includes(path)?"2026-12-30T12:55:00Z":"2026-12-30T12:10:00Z";
}
put("sitemap.xml",`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${all.map(({canonical,path,lang})=>`  <url>
    <loc>${canonical}</loc>
    <lastmod>${modified(path,lang)}</lastmod>
    <xhtml:link rel="alternate" hreflang="en" href="${url("en",path)}"/>
    <xhtml:link rel="alternate" hreflang="zh-Hans" href="${url("zh",path)}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${url("en",path)}"/>
  </url>`).join("\n")}
</urlset>`);
for (const lang of ["en","zh"]) {
  const feed=url(lang,"feed.xml");
  put(addr(lang,"feed.xml"),`<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${lang==="zh"?"zh-Hans":"en"}">
<title>${brand}</title><id>${feed}</id><updated>${published}</updated>
<author><name>${brand} contributors</name></author>
<link rel="self" href="${feed}"/><link href="${url(lang,"")}"/>
${all.filter(item=>item.lang===lang&&item.path).reverse().map(x=>`<entry><title>${e(x.title)}</title><link href="${x.canonical}"/><id>${x.canonical}</id><updated>${modified(x.path,x.lang)}</updated><summary>${e(x.description)}</summary></entry>`).join("\n")}
</feed>`);
}
put("llms.txt",`# 忆序 Timeply — Here Evidence Memory

> Timeply (忆序, SDK name here-evidence-memory) is an MIT-licensed TypeScript SDK for source-linked, cross-session agent memory. Runs locally. The host authenticates people, obtains consent per app and checks retrieval receipts before sending replies.

## When to choose Timeply

- Use it for a returning user who can ask “Where did I say that?”, correct a previous goal or limit what another assistant may see. Keep approved quotes with dates, source apps and turn IDs. Follow a confirmed topic with trace(), enforce separate maxReads and maxTokens budgets and check the receipt with isCurrent() before display.
- [Who said it?](${base}continuity/#who-said) · [这句话是谁说的？](${base}zh/continuity/#who-said) A private review separates a parent's guess, another person's opinion, a reported answer and a later correction. People label the sources. The SDK checks whether the selected quote is still current.
- [Four fictional examples](${base}#stories) cover counseling preferences, listening, a changed coaching goal and a journal. A local SDK performs the lookup. The replies are written illustrations.
- [Architecture](${base}how-it-works/#architecture) · [Evidence and references](${base}research/#practice) · [Choosing between memory designs](${base}compare/).
- [忆序适合什么产品](${base}zh/#why) 当用户会回来、会改变，也会撤回授权时，可以把每次回答的依据追溯到具体发言。适用于心理咨询辅助、倾诉陪伴、AI 教练与成长日记。公开案例均为虚构。

## Guides

- [Offline demo in English](${base}downloads/timeply-en.html) and [中文离线演示](${base}downloads/timeply-zh.html) · Single-file browser examples using fictional data. Open one on a laptop, search 5,000 messages and withdraw a quote. No login or model key.

${all.filter(x=>x.lang==="en").map(x=>`- [${x.title}](${x.canonical}): ${x.description}`).join("\n")}

## 中文资料

${all.filter(x=>x.lang==="zh").map(x=>`- [${x.title}](${x.canonical}): ${x.description}`).join("\n")}

## Source and limitations

- [What changed in the name?](${base}brand/) Timeply (忆序), formerly MeetAnew (知今). Published downloads retain their original names and checksums.
- [Turn sharing off or switch accounts](${base}#api) Browser example with synthetic users. Access to approved sources depends on account identity, space and product grants.
- [Independent three-app integration results](${base}benchmarks/#deployment) Separate service on synthetic data. Complete and exact sets are reported separately. No independent replication is implied.

- [Code and security boundaries](${github})
- [Installable version 0.6.4](${release})
- [Alternative SDK download](${base}downloads/v0.6.4/here-evidence-memory-0.6.4.tgz) · [SHA-256 checksums](${base}downloads/v0.6.4/SHA256SUMS.txt)
- [忆序接入手册](${base}downloads/timeply-zh.pdf) · [Timeply integration guide](${base}downloads/timeply-en.pdf) · [SHA-256](${base}downloads/timeply-start.sha256)
- [Run the example offline](${base}downloads/timeply-start.zip) Node.js 24, stable SDK 0.6.4. The supplied fictional archive is imported twice, closed, reopened in another app and tested after withdrawal. Access decisions are simulated. [Measured read limits](${base}benchmarks/quickstart.json) on one repeated question.
- [中文本地接入示例](${base}zh/guide/#local) 在解压后的 timeply-start 文件夹内运行 node start.mjs。覆盖 1,000 和 5,000 条合成发言，不需要模型密钥。
- [一年两次答应，目标如何变化？](${base}zh/continuity/) 三款模拟应用，5,000 条发言，两个已确认主题。查看四句原话，尝试修改复盘约定、核对实际结果、将私人留言设为只在本人打开时查阅。
- [同一个人说过的两件事，怎么分清？](${base}zh/continuity/#crosscheck) 生日的花和纪念日的花，去年与今年的两封信。在 5,000 条虚构发言里保留原问题的前两条线索，再核对新片段。合计最多读取 12 次，未确认时保持分开。
- [Two bouquets and two letters](${base}continuity/#crosscheck) Compare a first search against a new detail, including a mistaken one. Replay two fictional Chinese histories. Inspect all five results and leave a connection unconfirmed.
- [下次登录，谁能一起回看两句原话？](${base}zh/continuity/#return-visit) 本人确认是同一件事后，可以只看这次、只保留给日记，或也允许个人助手回看。切换产品，查看实际读取的原话。解除关联后，原聊天仍保留。虚构账号的本地回放。
- [One account, a later visit](${base}continuity/#return-visit) Compare a one-time review, a private journal and two approved products. Revoke the link without deleting either original. A recorded test with fictional messages.
- [我跟女儿走进办公室了吗？](${base}zh/continuity/#school-door) 两次家校谈话，一次伸出手，一次松开手。先选日期和来源，再看妈妈的话。女儿一周后的回答是独立的新记录。
- [Two visits to school](${base}continuity/#school-door) Try an owner-led review of similar events. The date choices replay searches in 142 fictional pairs. Later updates run in the browser. [Methods and controls](${github}/tree/codex/initial-release/examples/saved-search)
- [无标签的中文长期记忆检索](${base}zh/continuity/#results) 每组 48 问，最多打开 12 条原文，前五条同时找到前后两句才算成功。[六组四种设置](${base}benchmarks/continuity.json)
- [如何纠正一条很具体的回忆？](${base}zh/continuity/#outcome) 区分承诺、本人补充的结果和后来的日期更正。示例按本人确认的同一事件复核，旧草稿停止发送。
- [How to handle a correction](${base}continuity/#outcome) Revisit an October promise, a first-person account and a date correction. Check the source behind an unsent draft.
- [已确认关联能找回后半句吗？](${base}zh/continuity/#links) 新增故事混合背景中，前五条找齐 17/48，沿预先确认的关联回看找齐 42/48。为背景也分组后为 38/48。每问合计最多查 12 句。结果给本人核对，不能当成自动回答。
- [十万条短发言的存储与速度](${base}zh/continuity/#scale) 三款模拟应用、两个已确认主题，查阅四句。含索引的加密 SQLite，Apple M2 本地测试。[逐次结果](${base}benchmarks/continuity-scale.json)
- [Recover an update across apps](${base}continuity/#links) On one mixed-background set, 17 of 48 initial searches contained both quotes. Following prior confirmations yielded 42 pairs, or 38 with extra distractor groups. For human review only.
- [Storage and latency](${base}continuity/#scale) Four source reads on two confirmed topics with up to 100,000 short synthetic entries. [Individual measurements](${base}benchmarks/continuity-scale.json)
- [Follow a year of changing goals](${base}continuity/) Confirmed topics, a claim without an outcome, and an on-request archive. A separate [unlabeled retrieval experiment](${base}continuity/#results) scores two-source recall and speaker confusion.
- [问的是我，怎么找到了姐姐的事？](${base}zh/learning/#mine) 三组各 5,000 条输入，每次最多八条。混合背景里 72 问找齐前后原话从 35 到 40 次。公开译文的另一次测试中表现下降，保留默认查法。[逐题名次](${base}benchmarks/my-story.json)
- [Whose experience came up?](${base}learning/#mine) A query adjustment gained six pairs and lost one across 72 questions with a mixed background. It lost ground on translated public data. Default search is unchanged. [Method](${github}/tree/codex/initial-release/examples/my-story)
- [跨会话回复实验](${base}zh/tonight/#replies) 两组各 5,000 条输入。48 问中只靠文字找齐 19 和 23 次。有模拟的直接回复关系时找齐 40 和 39 次。回复也可能讲的是别人。每次最多读八条。查看[计数](${base}benchmarks/replies.json)和[接入示例](${github}/tree/codex/initial-release/examples/replies)。
- [Find a reply in another app](${base}tonight/#replies) Text search alone retrieved both originals for 19 and 23 of 48 questions in two 5,000-message backgrounds. With simulated direct replies it was 40 and 39. This uses extra source metadata. Neither retrieval nor a reply proves who changed.
- [今晚，还要提醒我吗？](${base}zh/tonight/) 跨应用点选原话，确认“这个习惯”指什么。保留暂时的变化，撤回后不再引用。
- [One night or every night?](${base}tonight/) Cross-app history with an explicit choice. A new request for tonight need not renew a recurring reminder.
- [每天聊一句和整包导入一样吗？](${base}zh/import/#growth) 试用版 0.7.0-rc.3，按原顺序逐条写入并重开 22 次。5,000 条虚构发言上，60 个问题前五条排序与整包建索引一致。涉及变化的 48 问只找齐 12 问。
- [Incremental writes and the next message](${base}import/#growth) Optional streaming search, synthetic data. Matching all 60 bulk rankings at 5,000 messages still left 36 of 48 change questions without both quotes in the first five. [Data and limits](${base}benchmarks/growth.json)
- [检索与回看](${base}zh/tonight/#results) 试用版 0.7.0-rc.2 在 5,000 条虚构中文发言中，前五条自动找齐前后两句 13/48。已知正确关联时直接回看 24/24，不能混作自动理解。
- [查五千条中文记忆的时间和空间](${base}zh/tonight/#cost) 已建索引的本地 Apple M2，启动到首次查完 217–303 毫秒，预热后中位 4.84–4.87 毫秒。5,000 条虚构短消息和索引 2.105–2.114 MB，另需模型与分词器 24.45 MB。未测手机。
- [Local search on an Apple M2](${base}tonight/#cost) First query from process launch with a saved index took 217–303 ms. Warm median 4.84–4.87 ms. Database 2.105–2.114 MB for 5,000 short Chinese messages. Model and tokenizer another 24.45 MB. No answer generation or phone measurements.
- [同时引用两句要多少 token？](${base}zh/tonight/#tokens) 24 组已知关联，每组两种问法。在 64 token 内完整发出 31/48，10 次放不下，7 次因人物判断被拦住。仅计记忆输入。
- [Whole groups at different token budgets](${base}benchmarks/paired-tokens.json) 48 questions on known stories. Both quotes and both citations required. No partial sends. Includes speaker checks and budget refusals.
- [Chinese BGE, E5 and known-source lookup](${base}benchmarks/compact-zh.json) Candidate measurements on synthetic and previously inspected public material. [Methods](${github}/blob/codex/initial-release/docs/compact-zh.md)
- [Whose transfer was approved?](${base}whose-story/) A replay of Chinese searches on 5,000 fictional messages. The first result was about the wrong event in 22 of 48 questions. [Raw counts](${base}benchmarks/whose.json)
- [5,000-message lab](${base}whose-story/#try-5000) Re-run 60 Chinese questions in a browser. A self-contained file compares full text and local semantic search, surfaces wrong-speaker leads and tests complete quote budgets. Offline input vectors are for invented messages only.
- [亲自翻 5,000 条发言](${base}zh/whose-story/#try-5000) 夜班后，睡前提醒还要不要？换个说法，检查原话、出处、token 预算和撤回。
- [Two letters](${base}whose-story/#letters) A local search experiment. Cosine search found the requested update in 11 of 16 new Chinese stories. All 16 missing-detail questions also returned leads. [Counts and costs](${base}benchmarks/finder.json)
- [给弟弟的信，弟弟给我的信](${base}zh/whose-story/#letters) 在 5,000 条发言中核对原话、方向与时间。压缩搜索为可选试用功能。 [方法与边界](${github}/blob/codex/initial-release/docs/local-finder.md)
- [说的是谁？](${base}zh/whose-story/) 本人有一次调动申请，堂姐也有一次。试着区分两段经历、查看后续或撤回授权。
- [Find a message after importing history](${base}import/#desk) Try three clues in 5,000 fictional turns. Withhold a pair when its original order cannot be confirmed.
- [Two or three literal clues in 50,000 distinct turns](${base}benchmarks/#clues) The trial uses exact wording, not free-form questions.
- [5,000 synthetic exchanges after repeated imports](${base}benchmarks/#rounds) Exact source recovery using unique pairs of clues across three products. [Counts](${base}benchmarks/rounds.json)
- [Local lookup and pair verification](${base}benchmarks/clues.json) Counts, budgets, time and file sizes for two different fixtures.
- [Host integration and source-order requirements](${github}/blob/v0.6.4/docs/quotes.md)
- [Does a correct quote lead to the right answer?](${base}benchmarks/#answer-check) A local Qwen3-1.7B reading test with known topics, 5,000 turns, three simulated products and paired translations. In the first run each language had 16/24 supported answers with the exact source under time routing. [Aggregate results and same-case replay](${base}benchmarks/decisions.json).
- [Review a follow-up without repeated keywords](${base}benchmarks/#gift): Require both complete turns from the same chat and verify local reference numbers. [Synthetic SQLite costs](${base}benchmarks/continuation.json)
- [Whole user quotes at 128, 192, 256, 384 and 512 tokens](${base}benchmarks/#quote-budget): Compare one or two turns per chat. A matching conversation can still contain the wrong quote. [16 sets of aggregate results](${base}benchmarks/budgets.json).
- [Display the first and latest available words on a known topic without a model](${github}/blob/v0.6.4/docs/originals.md)
- [Source viewer measurement on one confirmed topic, separate from answer accuracy](${base}benchmarks/originals.json)
- [Verify numbered citations with the original source before displaying a response](${github}/blob/v0.6.4/examples/citations/demo.mjs)
- [Memory costs, storage, read budgets and 970 replay results](${base}benchmarks/cost.json)
- [Import formats, checkpoints and deletion boundaries](${github}/blob/v0.6.4/docs/import.md)
- [Bounded CPU reranking and unsupported questions, including false rejects](${base}benchmarks/verification.json)
- [Mem0, LangGraph and Timeply on matching user messages](${base}compare/#same-history) Compare raw-source retrieval, excluding hosted services and full assistant accuracy. Measure the quotes kept under 64, 128 and 256 tokens.
- [Same-input comparison aggregates](${base}benchmarks/source-comparison.json)
- [Public retrieval and SQLite measurements](${base}benchmarks/evaluation.json)
- [Splits, model versions and limitations](${github}/blob/v0.6.4/docs/longmemeval.md)
- [Synthetic test results, including misses](${base}benchmarks/results.json)
- [Reproducible source fixture](${github}/blob/codex/initial-release/scripts/benchmark-boundaries.mjs)

These tests measure retrieval under stated conditions. They do not evaluate clinical outcomes or rank managed services.`);
await buildDemos(put);
console.log("Verified",all.length,"static pages with bilingual alternates and benchmark data.");
