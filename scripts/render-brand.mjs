// Manual asset regeneration on a machine with Chinese fonts. The website serves these locally.
import {chromium} from "playwright";
import {execFileSync} from "node:child_process";
import {mkdtempSync,readFileSync,copyFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
const browser=await chromium.launch();
const working=mkdtempSync(join(tmpdir(),"meetanew-art-"));
try{
  for(const [name,asset,size,height,white] of [
    ["icon-180","symbol",180,180,true],["icon-512","symbol",512,512,true],
    ["symbol","symbol",1024,1024,false],["meetanew","meetanew",3464,512,false],
  ]){
    const page=await browser.newPage({viewport:{width:size,height}});
    const svg=readFileSync(`site/brand/${asset}.svg`,"utf8");
    await page.setContent(`<style>body{display:grid;place-items:center;margin:0;height:100vh;background:${white?"#faf8f5":"transparent"}}svg{width:${white?"74%":"100%"};display:block}</style>${svg}`);
    await page.screenshot({path:`site/brand/${name}.png`,omitBackground:!white});
    await page.close();
  }
  for(const zh of [true,false]){
    const page=await browser.newPage({viewport:{width:1200,height:630},colorScheme:"light"});
    const local=pathToFileURL(resolve("site")+"/").href;
    await page.route("**/*",r=>r.request().url().startsWith(local)&&!r.request().url().endsWith(".js")?r.continue():r.abort());
    page.setDefaultTimeout(12000);
    await page.goto(pathToFileURL(resolve(zh?"site/zh/index.html":"site/index.html")).href);
    await page.addStyleTag({content:`
      body { height:630px; overflow:hidden; }
      .mast,footer,.skip,main > :not(.cover),.cover-story > :not(h1),.answer-modes,.bench-links {display:none}
      .cover { width:1040px; height:630px; padding:0; grid-template-columns:445px 535px; gap:60px; }
      .cover-story { padding: 0; }
      .cover-story::before { content:""; display:block; width:${zh?220:158}px; height:52px; margin-bottom:48px;
        background:url("${pathToFileURL(resolve("site/brand/"+(zh?"meetanew":"en")+".svg")).href}") no-repeat left center / contain; }
      .cover h1 { font-size:42px; margin:0; }
      .cover-story::after { content:"${zh?"开源记忆系统　 ·　TypeScript　 ·　MCP":"Open source    /    TypeScript    /    MCP"}"; display:block; margin-top:44px; color:var(--muted); font-size:17px; }
      .bench-still { width:100%; max-width:446px; }
      .key-quote { font-size:24px; padding-bottom:28px; border-bottom:1px solid var(--line) }
      .key-reply { font-size:18px; margin:24px auto 0; min-height:0 }
      .key-reply img {margin-top:5px}
    `});
    await page.evaluate(async()=>{await document.fonts.ready;});
    await page.screenshot({path:`site/social${zh?"-zh":""}.png`});
    await page.close();
  }
  const files=["LICENSE","site/social.png","site/social-zh.png",
    ...["README.md","symbol.svg","symbol-ink.svg","symbol-reverse.svg","meetanew.svg","zh.svg","en.svg","ink.svg","reverse.svg","icon-180.png","icon-512.png","symbol.png","meetanew.png"].map(x=>"site/brand/"+x)];
  execFileSync("zip",["-q","-X","-j",join(working,"brand.zip"),...files]);
  copyFileSync(join(working,"brand.zip"),"site/brand/meetanew-brand.zip");
}finally{
  await browser.close();
  rmSync(working,{recursive:true,force:true});
}
