import {prints} from "./prints.mjs";
export {brandGuide};
function brandGuide({lang,t,shell,go,prefix,scenarios,casePath,link,e}){
  const asset=name=>prefix+"brand/"+name;
  const title=t("忆序的名字与品牌素材","The Timeply name and brand kit");
  const intro=t("忆序 Timeply 是一套开源的 AI 助手长期记忆系统。换个对话，助手也能找回用户当时的原话，看出后来有哪些变化。经本人同意，同一账号下的应用可以共享记忆。",
    "Timeply is an open-source long-term memory system for AI agents. It finds a person’s original words across conversations and shows how their decisions changed. With permission, apps on the same account can share memory.");
  const file=(src,label,cls="")=>`<a href="${src}"${cls?` class="${cls}"`:""} download>${label}</a>`;
  const head=`<section class="edition wrap">
    <div>
      <h1>${t("为什么叫忆序？","Why Timeply?")}</h1>
      <p>${t("六月，你说「爸爸的工作台我想搬回家」。十月，你说「工作台搬回家了」。","In June, you wanted to bring Dad’s workbench home. In October, you said you had.")}</p>
      <p>${t("「忆」是你说过的原话，「序」是事情发生的先后。顺序对了，助手才分得清当初的打算和后来的结果。","The two characters in 忆序 mean memory and order. Sequence is what lets an agent distinguish the initial plan from the eventual outcome.")}</p>
      <p>${t("英文名 Timeply，取 time 和 ply。每段对话像一页薄片，按时间叠在一起。","In Timeply, time gives the order and ply is a layer. Each conversation adds another layer to the record.")}</p>
      <div class="actions">${file(asset("timeply-brand.zip"),t("下载标识包","Download brand kit"),"button")}${link("#prints",t("场景海报 ↓","Posters ↓"))}</div>
    </div>
    <figure>
      <div class="spread" aria-hidden="true"><img src="${asset("symbol.svg")}" width="188" height="188" alt=""></div>
      <figcaption>${t("三页记录错开，组成 Timeply 的首字母 T。","Three offset sheets form the initial T.")}</figcaption>
    </figure>
  </section>`;
  const text=`<section class="identity-intro wrap">
    <div><h2>${t("介绍忆序","About Timeply")}</h2>
      <button type="button" hidden data-copy="press-intro">${t("复制介绍","Copy description")}</button></div>
    <div><p id="press-intro">${intro}</p>
      <p>${t("在自己的电脑上就能离线试用，无需申请模型服务的密钥。想在没网的地方给同事演示？提前把网页下载到电脑，用浏览器打开 HTML 文件。从 5,000 条虚构消息里找到原话，撤回一句，再查一次。","Try it on a laptop. Open one HTML file offline in a desktop browser. No model API key needed. Find a source in 5,000 fictional messages, remove it and try again.")}</p>
      <div class="actions">${file(prefix+"downloads/timeply-zh.html",t("中文演示 ↓","Chinese demo ↓"))}${file(prefix+"downloads/timeply-en.html",t("英文演示 ↓","English demo ↓"))}</div>
      <p class="caption">${t("原名知今 MeetAnew。已安装的项目无需换包。新项目也沿用","Formerly MeetAnew. You can keep the same package. For a new project, install")} <code>here-evidence-memory</code>${t("。",".")} ${link(go("guide/"),t("查看接入方式 →","Integration guide →"))}</p>
    </div></section>`;
  const signatures=[
    ["timeply",t("中英文组合","Bilingual signature"),"timeply.png"],
    ["reverse",t("深色底用反白","For dark backgrounds")],
    ["symbol",t("独立图形","Symbol"),"symbol.png"],
    ["en",t("英文字标","English signature")],
    ["zh",t("中文字标","Chinese signature")],
    ["ink",t("单色印刷","One-color print")]
  ];
  const signs=`<section class="identity-shelf wrap" id="logos">
    <h2>${t("标识与字标","Logos and lettering")}</h2>
    <p>${t("保持原比例，四周留出图形高度四分之一的空白。组合标建议至少 128 像素宽，独立图形至少 16 像素。","Keep the original proportions and leave a quarter of the symbol height clear on each side. Allow at least 128 px for the full signature or 16 px for the symbol.")}</p>
    <div class="signatures">${signatures.map(([key,name,png])=>`<figure><div class="sign-print ${key}"><img src="${asset(key+".svg")}" alt="${t("忆序","Timeply")} · ${name}"></div>
        <figcaption>${name}<span>${file(asset(key+".svg"),"SVG")}${png?file(asset(png),"PNG"):""}</span></figcaption></figure>`).join("")}</div>
    <ul class="swatches">${[["#1659e6",t("钴蓝","Cobalt")],["#111215",t("石墨","Graphite")],["#ffffff",t("白色","White")]].map(([hex,word])=>`<li>${word} <code>${hex}</code></li>`).join("")}</ul>
  </section>`;
  const cards=`<section class="identity-shelf wrap" id="prints">
    <h2>${t("四段对话，四张海报","Four conversations to share")}</h2>
    <p>${t("每张海报用一个虚构例子说明长期记忆有什么用。扫码可以试着切换账号或撤回授权。","Each poster uses a fictional conversation. Scan the code to try changing accounts or withdrawing permission.")}</p>
    <div class="print-shelf">${scenarios.map(s=>{
      const src=asset(`prints/${s.id}-${lang}.png`),alt=prints[s.id][lang].slice(0,2).join(t(""," "));
      return `<figure><a href="${src}"><img loading="lazy" width="1080" height="1440" src="${src}" alt="${e(alt)}"></a>
        <figcaption>${link(go(casePath(s)),s[lang].name+" ↗")} ${file(src,t("保存","Save"))}</figcaption></figure>`;
    }).join("")}</div>
    <div class="actions">${link(go(""),t("试用忆序","Try Timeply"),"button")}${file(prefix+t("social-zh.png","social.png"),t("下载横版分享图","Download landscape image"))}</div>
  </section>`;
  shell("brand/",title,intro,head+text+signs+cards);
}
