import {prints} from "./prints.mjs";
export {brandGuide};
function brandGuide({lang,t,shell,go,prefix,scenarios,casePath,link,e}){
  const asset=name=>prefix+"brand/"+name;
  const title=t("知今的名字与品牌素材","The MeetAnew name and brand kit");
  const intro=t("知今 MeetAnew 是一套开源的 AI 助手长期记忆系统。换个对话，助手也能找回用户当时的原话，看出后来有哪些变化。经本人同意，同一账号下的应用可以共享记忆。",
    "MeetAnew is an open-source long-term memory system for AI agents. It finds a person’s original words across conversations and shows how their decisions changed. With permission, apps on the same account can share memory.");
  const file=(src,label,cls="")=>`<a href="${src}"${cls?` class="${cls}"`:""} download>${label}</a>`;
  const head=`<section class="edition wrap">
    <div>
      <h1>${t("为什么叫知今？","Why MeetAnew?")}</h1>
      <p>${t("你说，爸爸走后，这家修表铺不能关。半年后，你把钥匙交了。","You once said you couldn’t close Dad’s shop. Six months later you handed back the keys.")}</p>
      <p>${t("知今，意思是记得过去，也愿意认识今天的你。英文名 MeetAnew，取自「重新相识」。","知今 means knowing you as you are today. MeetAnew is an invitation to meet again, with room for what has changed.")}</p>
      <div class="actions">${file(asset("meetanew-brand.zip"),t("下载标识包","Download brand kit"),"button")}${link("#prints",t("场景海报 ↓","Posters ↓"))}</div>
    </div>
    <figure>
      <div class="spread" aria-hidden="true"><img src="${asset("symbol.svg")}" width="188" height="188" alt=""></div>
      <figcaption>${t("两道开口的年轮，留出今天的位置。圆点是此刻正在说话的人。","Two growth rings stay open. The dot is the person speaking today.")}</figcaption>
    </figure>
  </section>`;
  const text=`<section class="identity-intro wrap">
    <div><h2>${t("介绍知今","About MeetAnew")}</h2>
      <button type="button" hidden data-copy="press-intro">${t("复制介绍","Copy description")}</button></div>
    <div><p id="press-intro">${intro}</p>
      <p class="caption">${t("开发者可以沿用原包名","The SDK keeps its package name")} <code>here-evidence-memory</code>${t("。",".")} ${link(go("guide/"),t("查看接入方式 →","Integration guide →"))}</p>
    </div></section>`;
  const signatures=[
    ["meetanew",t("中英文组合","Bilingual signature"),"meetanew.png"],
    ["reverse",t("深色底用反白","For dark backgrounds")],
    ["symbol",t("独立图形","Symbol"),"symbol.png"],
    ["en",t("英文字标","English signature")],
    ["zh",t("中文字标","Chinese signature")],
    ["ink",t("单色印刷","One-color print")]
  ];
  const signs=`<section class="identity-shelf wrap" id="logos">
    <h2>${t("标识与字标","Logos and lettering")}</h2>
    <p>${t("保持原比例，四周留出图形高度四分之一的空白。组合标建议至少 128 像素宽，独立图形至少 16 像素。","Keep the original proportions and leave a quarter of the symbol height clear on each side. Allow at least 128 px for the full signature or 16 px for the symbol.")}</p>
    <div class="signatures">${signatures.map(([key,name,png])=>`<figure><div class="sign-print ${key}"><img src="${asset(key+".svg")}" alt="${t("知今","MeetAnew")} · ${name}"></div>
        <figcaption>${name}<span>${file(asset(key+".svg"),"SVG")}${png?file(asset(png),"PNG"):""}</span></figcaption></figure>`).join("")}</div>
    <ul class="swatches">${[["#8b7355",t("暖褐","Brown")],["#2c2a27",t("墨色","Ink")],["#faf8f5",t("纸色","Paper")]].map(([hex,word])=>`<li>${word} <code>${hex}</code></li>`).join("")}</ul>
  </section>`;
  const cards=`<section class="identity-shelf wrap" id="prints">
    <h2>${t("四段对话，四张海报","Four conversations to share")}</h2>
    <p>${t("每张海报用一个虚构例子说明长期记忆有什么用。扫码可以试着切换账号或撤回授权。","Each poster uses a fictional conversation. Scan the code to try changing accounts or withdrawing permission.")}</p>
    <div class="print-shelf">${scenarios.map(s=>{
      const src=asset(`prints/${s.id}-${lang}.png`),alt=prints[s.id][lang].slice(0,2).join(t(""," "));
      return `<figure><a href="${src}"><img loading="lazy" width="1080" height="1440" src="${src}" alt="${e(alt)}"></a>
        <figcaption>${link(go(casePath(s)),s[lang].name+" ↗")} ${file(src,t("保存","Save"))}</figcaption></figure>`;
    }).join("")}</div>
    <div class="actions">${link(go(""),t("试用知今","Try MeetAnew"),"button")}${file(prefix+t("social-zh.png","social.png"),t("下载横版分享图","Download landscape image"))}</div>
  </section>`;
  shell("brand/",title,intro,head+text+signs+cards);
}
