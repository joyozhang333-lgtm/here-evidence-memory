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
assert.equal(new Set(pages).size,16);
const {scenarios}=await import("../site/scenarios.js");
const mime={".txt":"text/plain",".json":"application/json",".js":"text/javascript",".html":"text/html",".css":"text/css",".png":"image/png",".svg":"image/svg+xml",".xml":"application/xml"};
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
    const scene=scenarios.find(x=>path==="use-cases/"+x.id+"/"||(!path&&x.id==="listening"))?.[lang];
    const errors=[];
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
    const structured=JSON.parse(await page.locator('script[type="application/ld+json"]').first().textContent());
    assert(JSON.stringify(structured).includes('Here Evidence Memory'));
    const links=await page.locator('a[href]').evaluateAll(nodes=>nodes.map(a=>a.href));
    for (const dest of links.filter(x=>x.startsWith(origin))) {
      const u=new URL(dest);
      assert(u.pathname.startsWith(prefix),dest);
      const rel=u.pathname.slice(prefix.length);
      const file=join("site",rel,rel===""||rel.endsWith("/")?"index.html":"");
      assert(existsSync(file),dest);
      if(u.hash) assert(readFileSync(file,"utf8").includes('id="'+u.hash.slice(1)+'"'),dest);
    }
    if (path==="benchmarks/") {
      await page.locator("#alias-try:enabled").click({timeout:5000});
      assert.match(await page.locator("#alias-output").textContent(),/决定谈话方向|kettle boils/);
      await page.locator("#alias-try").click();
      assert.match(await page.locator("#alias-output").textContent(),/未找到|No matching/);
    }
    for(const width of [320,390,1280]) {
      await page.setViewportSize({width,height:820});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),pagePath+" overflow at "+width);
      if(process.env.SITE_SHOTS && width!==320 && ["zh/","","zh/compare/","zh/benchmarks/","zh/use-cases/companion/","zh/guide/"].includes(pagePath)) {
        await page.screenshot({path:join(process.env.SITE_SHOTS,(pagePath.replaceAll("/","-")||"en")+width+".png")});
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
  console.log("Verified 16 pages, local links and anchors, bilingual metadata, 12 interactive examples and widths 320/390/1280.");
} finally {await browser?.close();server.close();}
