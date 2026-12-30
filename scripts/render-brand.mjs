// Manual asset regeneration on a machine with Chinese fonts. The website serves these locally.
import {chromium} from "playwright";
import {execFileSync} from "node:child_process";
import {mkdtempSync,readFileSync,copyFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
const browser=await chromium.launch();
const working=mkdtempSync(join(tmpdir(),"timeply-art-"));
try{
  for(const [name,asset,size,height,white] of [
    ["icon-180","symbol",180,180,true],["icon-512","symbol",512,512,true],
    ["symbol","symbol",1024,1024,false],["timeply","timeply",2824,512,false],
  ]){
    const page=await browser.newPage({viewport:{width:size,height}});
    const svg=readFileSync(`site/brand/${asset}.svg`,"utf8");
    await page.setContent(`<style>body{display:grid;place-items:center;margin:0;height:100vh;background:${white?"#ffffff":"transparent"}}svg{width:${white?"74%":"100%"};display:block}</style>${svg}`);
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
      body {height:630px;overflow:hidden}
      header.mast .wrap {border:0;justify-content:center;padding:38px 0 0}
      .mast .wrap>*:not(.brand),footer,.skip,main>:not(.cover),.query,.pitch .actions,.strip .pin,.peek,.offlink {display:none}
      header.mast .wrap .brand img {height:39px}
      header.mast {border:none}
      .cover .wrap {width:1100px}
      .cover .pitch{padding-top:40px}
      .cover .pitch h1 {font-size:${zh?70:57}px;letter-spacing:${zh?"-.032em":"-.052em"}}
      .pitch>p{font-size:25px;margin:17px auto 0}
      .strip,.query+.strip{width:1200px;margin:5px auto 0}
    `});
    await page.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all([...document.querySelectorAll(".brand img,.strip img")].map(img=>img.decode()));
      if(document.querySelector(".strip").getBoundingClientRect().bottom>637)throw Error("Review landscape crop");
    });
    await page.screenshot({path:`site/social${zh?"-zh":""}.png`});
    await page.close();
  }
  const files=["LICENSE","site/social.png","site/social-zh.png",
    ...["README.md","axis.webp","symbol.svg","symbol-ink.svg","symbol-reverse.svg","timeply.svg","zh.svg","en.svg","ink.svg","reverse.svg","icon-180.png","icon-512.png","symbol.png","timeply.png"].map(x=>"site/brand/"+x)];
  execFileSync("zip",["-q","-X","-j",join(working,"brand.zip"),...files]);
  copyFileSync(join(working,"brand.zip"),"site/brand/timeply-brand.zip");
}finally{
  await browser.close();
  rmSync(working,{recursive:true,force:true});
}
