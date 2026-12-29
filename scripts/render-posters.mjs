// Browser render for the print series. Run on a system with Chinese typography and Playwright Chromium.
// The QR encodes only the public, language-specific scenario URL, with no tracker.
import {chromium} from "playwright";
import qrCode from "qrcode-generator";
import {readFileSync, mkdirSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {scenarios} from "../site/scenarios.js";
import {prints} from "../content/prints.mjs";

const esc=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const base="https://joyozhang333-lgtm.github.io/here-evidence-memory/";
const logo=file=>readFileSync("site/brand/"+file+".svg","utf8");
const grain=pathToFileURL(resolve("site/grain.svg")).href;
const art = {
  counseling:`<path stroke-width="1" d="M18 125h118M8 132h57M105 132h25M39 125V24h68v101M45 125V30h56v95"/>
    <path opacity=".55" d="M73 30v95M45 103l28 8 28-8M45 41l56 11"/>
    <path fill="#f5f0e8" d="M57 24V12h32v12Z"/>
    <path stroke-width="2" d="m66 21 3-4 3 4m4-4 3 4 3-4"/>
    <path stroke-width="1" d="M115 70h8v17h-8zM118 75h2m-2 7h2M23 53v38M28 45v46"/>
    <path fill="#faf8f5" d="M72 53h62q8 0 8 8v15q0 8-8 8h-29L91 94l2-10H72q-8 0-8-8V61q0-8 8-8Z"/>
    <g fill="#8b7355"><circle cx="90" cy="69" r="1.6"/><circle cx="103" cy="69" r="1.6"/><circle cx="116" cy="69" r="1.6"/></g>`,
  companion:`<path d="M16 100q48 7 120-2l-19 20q-28 7-82 0Z" fill="#f0ece6"/>
    <path d="M73 103V15M77 103V19l27 6-27 7M69 28Q46 65 17 91q29-8 52 1ZM82 38q11 30 46 50-24-4-46 4Z"/>
    <path stroke-width=".9" stroke-dasharray="3 3" d="m65 86-36 1q23-21 36-43Zm21-33 30 31-30 2Z"/>
    <path d="M27 109q46 6 99-2M9 125q10-3 18 0t19 0 20 0 20 0 19 0 19 0 19 0M37 134q10-3 21 0t21 0 21 0"/>
    <path stroke-width="1" d="M100 16c15-10 27 1 31-10M111 36c12-1 19-11 31-8"/>`,
  listening:`<path stroke-width=".9" d="M14 111h123M27 118h56m31 0h27"/>
    <g transform="rotate(-9 74 75)">
    <path fill="#f0ece6" d="M23 54l51-34 53 34v58H23Z"/>
    <path fill="#faf8f5" d="M34 70V28h82v42L73 91Z"/>
    <path d="M22 54l52 34 53-34M23 112l41-30m22 0 41 30"/>
    <path d="M48 42h37M48 52h49M48 62h24m4 0h4m5 0h4" stroke-width="1.2"/>
    <path d="M102 40v12m6-12v12" stroke-width="2.6"/>
    </g><path d="M126 27l6-8m2 15 10-5M23 42l-12-5M24 32l-6-10"/>`,
  "personal-agent":`<path d="M14 123h125m-102 6h84M21 51V23h92v47M21 50v61h51" stroke-width="1"/>
    <path d="M21 43h92M34 15v15m15-15v15m15-15v15m15-15v15m15-15v15" stroke-width="2"/>
    <path stroke-width="1" d="M31 58h8m8 0h8m8 0h8m8 0h8m8 0h8M31 75h8m8 0h8m8 0h8M31 92h8m8 0h8"/>
    <circle cx="100" cy="92" r="31" fill="#faf8f5"/><circle cx="100" cy="92" r="26" stroke-width="1"/>
    <path d="M100 71v21L84 83M100 114v-3m-22-19h3m41 0h-3" stroke-width="2"/>
    <circle cx="67" cy="58" r="7"/><path d="M127 59l6-9m2 16 9-4"/>`
};
function code(url){
  const qr=qrCode(0,"M");
  qr.addData(url);
  qr.make();
  const n=qr.getModuleCount();
  let data="";
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))data+=`M${x} ${y}h1v1h-1Z`;
  return `<svg width="${(n+8)*4.125}" viewBox="-4 -4 ${n+8} ${n+8}" shape-rendering="crispEdges"><path fill="#2c2a27" d="${data}"/></svg>`;
}
const style=`
*{box-sizing:border-box}html,body,h1,p{margin:0}html{background:#faf8f5}body{height:720px;width:540px;padding:0 40px;
color:#2c2a27;font:16px/1.65 "PingFang SC","Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
body:before{content:"";position:fixed;inset:0;background-image:url("${grain}");opacity:.042;pointer-events:none}
header,section,footer{display:flex;align-items:center;justify-content:space-between}header{height:94px;border-bottom:1px solid #dcd2c5}
header svg{height:32px}
small{font-size:13px;color:#6b6560;font-weight:400;letter-spacing:.02em}
section{height:178px}
h1{font:400 36px/1.4 "Noto Serif SC","Songti SC",Georgia,serif;letter-spacing:-.032em}
section svg{width:150px;height:150px;position:relative;right:-5px}
main{height:252px}
article{position:relative;border-left:1px solid #c4a882;padding:0 0 0 25px;margin-left:5px}
p{margin:0;text-wrap:balance}article small{display:block;color:#7a6449;margin:0 0 4px}
article small:before{content:"";position:absolute;width:7px;height:7px;border-radius:50%;left:-4px;transform:translateY(8px);background:#8b7355}
article p{font-size:17px;line-height:1.7}
article p+small{padding-top:17px}
aside{text-wrap:pretty;margin:24px 0 0;max-width:98%;color:#6b6560}
footer{height:196px;border-top:1px solid #dcd2c5}
footer svg{margin-right:-12px}
strong{display:block;font-size:17px;font-weight:500;margin-bottom:5px}
:lang(en) h1{font-size:35px;letter-spacing:-.038em}
:lang(en) article p{font-size:16px;line-height:1.5}
:lang(en) aside{font-size:15px;line-height:1.6}
`;
const landscape=`
body{height:315px;width:600px;padding:0 42px;position:relative}
header{height:87px;border:0}
header small{font-size:15px;color:#7a6449}
header svg{height:31px}
section{height:158px}
section svg{width:188px;height:188px;right:-6px;top:12px}
h1,:lang(en) h1{font-size:33px;line-height:1.4}
main,footer svg,footer small{display:none}
footer{height:44px;border:0}
strong{font-size:15px;font-weight:400;color:#6b6560}
`;
const root="site/brand/prints";
mkdirSync(root,{recursive:true});
const browser=await chromium.launch();
try {
  const page=await browser.newPage({viewport:{width:540,height:720},deviceScaleFactor:2});
  await page.route("**/*",route=>route.request().url().startsWith("file:")&&!route.request().url().endsWith(".js")?route.continue():route.abort());
  await page.goto(pathToFileURL(resolve("site/index.html")).href);
  mkdirSync("site/brand/social",{recursive:true});
  for(const lang of ["zh","en"]){
    const zh=lang==="zh",t=(zhCopy,enCopy)=>zh?zhCopy:enCopy;
    for(const [index,entry] of scenarios.entries()){
      const {id}=entry,s=entry[lang];
      const [line1,line2,caption]=prints[id][lang];
      const url=base+t("zh/","")+"use-cases/"+id+"/";
      await page.setContent(`<!doctype html><html lang="${lang}"><meta charset="utf-8"><style>${style}</style>
      <body><header>${logo(t("meetanew","en"))}<small>${s.name}　/　0${index+1}</small></header>
      <section><h1>${esc(line1)}<br>${esc(line2)}</h1>
      <svg viewBox="0 0 150 150" stroke="#8b7355" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.6">${art[id]}</svg></section>
      <main><article><small>${t("上一次","Last time")}</small><p>${esc(s.first)}</p>
      <small>${t("后来","Later")}</small><p>${esc(s.updated)}</p></article><aside>${esc(caption)}</aside></main>
      <footer><div><strong>${t("给 AI 助手加上长期记忆","Long-term memory for AI agents")}</strong>
      <small>${t("虚构对话　·　扫码试用知今开源版","Fictional example  ·  Scan to try MeetAnew")}</small></div>${code(url)}</footer></body></html>`);
      const space=await page.evaluate(async()=>{
        await document.fonts.ready;
        const rect=selector=>document.querySelector(selector).getBoundingClientRect();
        return Math.min(rect("footer").top-rect("aside").bottom,rect("section").bottom-rect("h1").bottom,rect("section svg").left-rect("h1").right);
      });
      if(space<8)throw Error(`Print layout overflow: ${lang} ${id} (${space})`);
      await page.screenshot({path:`${root}/${id}-${lang}.png`});
      await page.setViewportSize({width:600,height:315});
      await page.addStyleTag({content:landscape});
      if(await page.evaluate(()=>document.querySelector("h1").offsetHeight>130))throw Error("Share title wrapped");
      await page.screenshot({path:`site/brand/social/${id}-${lang}.png`});
      await page.setViewportSize({width:540,height:720});
    }
  }
}finally{await browser.close()}
