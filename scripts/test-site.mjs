// Serve only static site files, under the actual Pages path, and the just-built ESM module.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { join, extname } from "node:path";
process.env.PLAYWRIGHT_BROWSERS_PATH ??= join(process.cwd(),"node_modules/.cache/ms-playwright");
const {chromium}=await import("playwright");
const prefix="/here-evidence-memory/";
const live="https://joyozhang333-lgtm.github.io"+prefix;
const pages=["","zh/"];
const xml=readFileSync("site/sitemap.xml","utf8");
const mime={".js":"text/javascript",".html":"text/html",".css":"text/css",".png":"image/png",".svg":"image/svg+xml",".xml":"application/xml"};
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
    const page=await browser.newPage();
    const errors=[];
    page.on("pageerror",err=>errors.push(err.message));
    page.on("response",r=>{if(r.status()>=400)errors.push(r.url());});
    await page.route("**/*",route=>route.request().url().startsWith(origin+"/")?route.continue():route.abort());
    assert(xml.includes("<loc>"+live+pagePath+"</loc>"));
    await page.goto(origin+prefix+pagePath);
    await page.waitForSelector("#scenarios:enabled",{timeout:5000});
    assert.equal(await page.locator("h1").count(),1);
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"),live+pagePath);
    for(const alt of ["en","zh-Hans","x-default"]) {
      const actual=await page.locator('link[rel="alternate"][hreflang="'+alt+'"]').getAttribute("href");
      assert.equal(actual,live+(alt==="zh-Hans"?"zh/":""));
    }
    const image=await page.locator('meta[property="og:image"]').getAttribute("content");
    assert(image.startsWith(live)&&existsSync(join("site",image.slice(live.length))));
    const structured=JSON.parse(await page.locator('script[type="application/ld+json"]').first().textContent());
    assert(JSON.stringify(structured).includes('Here Evidence Memory'));
    for(const width of [360,1280]) {
      await page.setViewportSize({width,height:820});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
      for(const [key, expected] of [["update",/成都|Chengdu/],["other",/另一个|different user/],["revoke",/撤销|removed/],["original",/杭州|Hangzhou/]]) {
        await page.locator('label:has([value="'+key+'"])').click({timeout:3000});
        assert.match(await page.locator("#evidence").textContent(),expected);
      }
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('a[href^="#"]')].filter(a=>!document.getElementById(a.hash.slice(1))).map(a=>a.hash)),[]);
    await page.close();
  }
  console.log("Verified bilingual static pages, local ESM demo, metadata and mobile layout.");
} finally {await browser?.close();server.close();}
