// Serve only static site files, under the actual Pages path, and the just-built ESM module.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { join, extname } from "node:path";
process.env.PLAYWRIGHT_BROWSERS_PATH ??= join(process.cwd(),"node_modules/.cache/ms-playwright");
const {chromium}=await import("playwright");
const prefix="/here-evidence-memory/";
const live="https://joyozhang333-lgtm.github.io"+prefix;

const xml=readFileSync("site/sitemap.xml","utf8");
const pages=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([,url])=>{assert(url.startsWith(live));return url.slice(live.length)});
assert.equal(new Set(pages).size,24);
const {scenarios}=await import("../site/scenarios.js");
const mime={".zip":"application/zip",".txt":"text/plain",".json":"application/json",".js":"text/javascript",".html":"text/html",".css":"text/css",".png":"image/png",".svg":"image/svg+xml",".xml":"application/xml"};
const server = createServer((req,res)=>{
  const url=new URL(req.url,"http://localhost");
  const file=url.pathname.slice(prefix.length) + (url.pathname.endsWith("/")?"index.html":"");
  const local=file==="agent.js"?"dist/agent.js":join("site",file);
  if (!url.pathname.startsWith(prefix)||file.includes("..")||!mime[extname(file)]||!existsSync(local)) {
    res.writeHead(404);res.end();return;
  }
  res.writeHead(200,{"content-type":mime[extname(file)]});res.end(readFileSync(local));
});
let browser;
try {
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const origin="http://127.0.0.1:"+server.address().port;
  browser=await chromium.launch();
  for(const pagePath of pages) {
    const page=await browser.newPage({reducedMotion:"reduce"});
    const zh=pagePath.startsWith("zh/"), path=zh?pagePath.slice(3):pagePath;
    const lang=zh?"zh":"en";
    const scene=scenarios.find(x=>path==="use-cases/"+x.id+"/")?.[lang];
    const errors=[];
    const network=[];
    page.on("request",r=>network.push([r.method(),r.url()]));
    page.on("pageerror",err=>errors.push(err.message));
    page.on("response",r=>{if(r.status()>=400)errors.push(r.url());});
    await page.route("**/*",route=>route.request().url().startsWith(origin+"/")?route.continue():route.abort());
    assert(xml.includes("<loc>"+live+pagePath+"</loc>"));
    await page.goto(origin+prefix+pagePath);
    const guide=path==="guide/";
    if (guide || scene) await page.waitForSelector("#scenarios:enabled",{timeout:6000});
    assert.equal(await page.locator("h1").count(),1);
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"),live+pagePath);
    for(const alt of ["en","zh-Hans","x-default"]) {
      const actual=await page.locator('link[rel="alternate"][hreflang="'+alt+'"]').getAttribute("href");
      assert.equal(actual,live+(alt==="zh-Hans"?"zh/":"")+path);
    }
    const image=await page.locator('meta[property="og:image"]').getAttribute("content");
    assert(image.startsWith(live)&&existsSync(join("site",image.slice(live.length))));
    assert.equal(await page.locator('meta[name="twitter:image"]').getAttribute("content"),image);
    assert.equal(await page.locator('meta[name="twitter:image:alt"]').getAttribute("content"),
      await page.locator('meta[property="og:image:alt"]').getAttribute("content"));
    const header=readFileSync(join("site",image.slice(live.length)));
    assert.equal(header.readUInt32BE(16),1200);
    assert.equal(header.readUInt32BE(20),630);
    if(scene)assert.equal(image,live+"brand/social/"+path.split("/")[1]+"-"+lang+".png");
    if(path==="brand/"){
      assert.equal(await page.locator('.signatures figure').count(),6);
      assert.equal(await page.locator('.print-shelf figure').count(),4);
      assert.match(await page.locator("#press-intro").textContent(),/Xuye/);
      for(const story of scenarios){
        const expected=`brand/prints/${story.id}-${lang}.png`;
        const poster=readFileSync(join("site",expected));
        assert.equal(poster.readUInt32BE(16),1080);
        assert.equal(poster.readUInt32BE(20),1440);
        assert.equal(await page.locator('.print-shelf a[download][href$="'+expected+'"]').count(),1);
      }
      const kit=page.locator('a[download][href$="xuye-brand.zip"]');
      assert.equal(await kit.count(),1);
      assert.equal(readFileSync("site/brand/xuye-brand.zip").toString("ascii",0,2),"PK");
    }
    const structured=JSON.parse(await page.locator('script[type="application/ld+json"]').first().textContent());
    assert(JSON.stringify(structured).includes('Here Evidence Memory'));
    assert.equal(structured['@graph'][0].name,'Xuye');
    assert((await page.locator('.mast .brand img').getAttribute('alt')).includes('Xuye'));
    const links=await page.locator('a[href]').evaluateAll(nodes=>nodes.map(a=>a.href));
    for (const dest of links.filter(x=>x.startsWith(origin))) {
      const u=new URL(dest);
      assert(u.pathname.startsWith(prefix),dest);
      const rel=u.pathname.slice(prefix.length);
      const file=join("site",rel,rel===""||rel.endsWith("/")?"index.html":"");
      assert(existsSync(file),dest);
      if(u.hash) assert(readFileSync(file,"utf8").includes('id="'+u.hash.slice(1)+'"'),dest);
    }
    if (!path) {
      await page.waitForSelector("#try-memory:visible",{timeout:6000});
      const readings=page.locator(".reading details");
      assert.equal(await readings.count(),3);
      for(const i of [0,2,1]){
        const row=readings.nth(i);
        await row.locator("summary").click();
        assert.equal(await row.locator("p").isVisible(),true);
        assert.equal(await row.getAttribute("data-reading"),i?"check-now":"use-latest");
      }
      const box=page.locator("#fourth");
      const submit=page.locator("#try-memory button[type=submit]");
      await box.fill(zh?"这次很开心。":"I am happy.");
      await box.press("Enter");
      assert.match(await page.locator("#trial-note").textContent(),/感受|feeling/);
      const run=async text=>{await box.fill(text);await submit.click({timeout:5000});};
      await page.waitForLoadState("load");
      network.length=0;
      await run(zh?"我不确定要不要再报名。":"I might do it again.");
      assert.match(await page.locator("#trial-note").textContent(),/犹豫|tentative/);
      await run(zh?"我很开心。":"I felt happy.");
      assert.match(await page.locator("#trial-note").textContent(),/感受|feeling/);
      const multi=zh?"我去讲了。读书会的人问得很认真。":"I went. The book club asked good questions.";
      await run(multi);
      await page.locator("#trial-full summary").click();
      assert.equal(await page.locator("#trial-full p").innerText(),multi);
      await run(zh?"这句不要记住。":"Do not remember this.");
      assert.match(await page.locator("#trial-title").textContent(),/没有写入|skipped/);
      assert.equal(await page.locator("#trial-quote").textContent(),"");
      assert.equal(await page.locator("#trial-full p").textContent(),"");
      assert.equal(await page.locator("#trial-full").isVisible(),false);
      await run("<em>page-only</em>");
      assert.equal(await page.locator("#trial-quote").textContent(),"“<em>page-only</em>”");
      assert.equal(await page.locator("#trial-quote em").count(),0);
      await page.locator("#try-memory button[type=reset]").click();
      assert.equal(await box.inputValue(),"");
      assert.equal(await page.locator("#trial-quote").textContent(),"");
      assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
      assert.deepEqual(network,[]);
    }
    if (path==="how-it-works/") {
      const action=page.locator("#confirm-thread");
      await action.waitFor({state:"visible",timeout:5000});
      assert.equal(await page.locator("#link-results li").count(),1);
      await action.click();
      assert.equal(await page.locator("#link-results li").count(),2);
      assert.match(await page.locator("#link-results").textContent(),/决定留下来|decided to stay/);
      await action.click();
      assert.equal(await page.locator("#link-results li").count(),1);
    }
    if (path==="benchmarks/") {
      await page.locator("#alias-try:enabled").click({timeout:5000});
      assert.match(await page.locator("#alias-output").textContent(),/决定谈话方向|kettle boils/);
      await page.locator("#alias-try").click();
      assert.match(await page.locator("#alias-output").textContent(),/未找到|No matching/);
    }
    for(const width of (path?[320,390,821,1280]:[320,360,375,390,560,820,821,990,1025,1280])) {
      await page.setViewportSize({width,height:820});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),pagePath+" overflow at "+width);
      if(process.env.SITE_SHOTS && width!==320 && ["zh/","","zh/brand/","brand/","zh/compare/","zh/benchmarks/","zh/use-cases/companion/","zh/guide/"].includes(pagePath)) {
        await page.screenshot({path:join(process.env.SITE_SHOTS,(pagePath.replaceAll("/","-")||"en")+width+".png")});
      }
      const split=await page.locator("header.mast a").evaluateAll(links=>links.filter(a=>a.offsetHeight>48).map(a=>a.innerText));
      assert.deepEqual(split,[],pagePath+" navigation wrapped at "+width);
      if(!path){

        for(const on of [false,true]){
          await page.locator(on?'[data-with=yes]':'[data-with=no]').click({timeout:5000});
          assert.match(await page.locator("#piano-reply").textContent(),on?/早上七点|7 am/:/平时几点|usually practice/);
          assert.equal(await page.locator('[data-with][aria-pressed=true]').count(),1);
          assert.match(await page.locator("#source-count").innerText(),on?/2/:/没有|No/);
          for(const index of [0,1]){
            const button=page.locator('[data-slip="'+index+'"]');
            await button.locator(".slip-quote").click({timeout:4000});
            assert(await page.locator("dialog[open]").isVisible());
            assert.match(await page.locator("#detail-from").innerText(),index?/09-18/:/03-12/);
            assert.match(await page.locator("#detail-quote").innerText(),index?/早上七点|7 am/:/晚上八点|8 pm/);
            if(!on)assert.match(await page.locator("#detail-state").innerText(),/读不到|cannot access/);
            if(index===0)await page.keyboard.press("Escape");else await page.locator("#source-detail button").click();
            assert(!(await page.locator("dialog[open]").count()));
          }
        }
        const collision=await page.evaluate(()=>[...document.querySelectorAll(".slip-quote")].some(node=>{
          const rect=node.getBoundingClientRect();
          const after=node.closest("button").nextElementSibling.getBoundingClientRect();
          return rect.bottom>after.top+3;
        }));
        assert(!collision,pagePath+" hidden source at width "+width);
        assert.deepEqual(network,[]);
      }
      if(!scene&&!guide)continue;
      for(const [key, expected] of [["update",/成都|Chengdu/],["other",/另一个|different user/],["revoke",/撤销|removed/],["original",/杭州|Hangzhou/]]) {
        await page.locator('label:has([value="'+key+'"])').click({timeout:3000});
        const quote=await page.locator("#evidence").textContent();
        if(scene && (key==="update"||key==="original")) {
          assert.equal(quote,key==="update"?scene.updated:scene.first);
          assert((await page.locator("#source").textContent()).includes(scene.source));
        } else assert.match(quote,key==="other"?/另一|不同|different (user|account)/i:key==="revoke"?/撤销|revoked|removed/i:expected);
      }
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('a[href^="#"]')].filter(a=>!document.getElementById(a.hash.slice(1))).map(a=>a.hash)),[]);
    await page.close();
  }
  console.log("Verified 24 pages, local links and anchors, bilingual metadata, bilingual source trials and interactive examples and widths 320/390/821/1280.");
} finally {await browser?.close();server.close();}
