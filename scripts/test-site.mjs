// Serve only static site files, under the actual Pages path, and the just-built ESM module.
import assert from "node:assert/strict";
import {checkScenarios,checkYear,verifyDemos} from "./verify-demos.mjs";
import {verifyLab} from "../examples/search-lab/test-browser.mjs";
import {offline,tryInspector} from "./verify-inspector.mjs";
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { join, extname } from "node:path";
process.env.PLAYWRIGHT_BROWSERS_PATH ??= join(process.cwd(),"node_modules/.cache/ms-playwright");
const {chromium}=await import("playwright");
const prefix="/here-evidence-memory/";
const live="https://joyozhang333-lgtm.github.io"+prefix;

const xml=readFileSync("site/sitemap.xml","utf8");
const pages=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([,url])=>{assert(url.startsWith(live));return url.slice(live.length)});
assert.equal(new Set(pages).size,38);
const {scenarios}=await import("../site/scenarios.js");
const mime={".webp":"image/webp",".zip":"application/zip",".txt":"text/plain",".json":"application/json",".js":"text/javascript",".html":"text/html",".css":"text/css",".png":"image/png",".svg":"image/svg+xml",".xml":"application/xml"};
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
  await verifyDemos(browser);
  await offline(browser);
  await verifyLab(browser);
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
    if(path==="continuity/")await checkYear(page,{extended:true});
    if (["use-cases/coaching/","use-cases/growth/"].includes(path)) {
      const component=page.locator("[data-period]");
      const lines=component.locator("blockquote");
      const texts=await lines.allTextContents();
      const reply=component.locator("[data-response]");
      const original=await reply.textContent();
      assert.equal(texts.length,2);
      assert(texts.every(Boolean));
      for(const [key,number] of [["first",1],["skip",0],["both",2]]){
        const action=component.locator('[data-moment="'+key+'"]');
        await action.click();
        assert.equal(await action.getAttribute("aria-pressed"),"true");
        assert.deepEqual((await lines.allTextContents()).filter(Boolean),texts.slice(0,number));
        assert.equal(await component.locator("blockquote:visible").count(),number);
        assert.equal((await reply.textContent())===original,number===2);
      }
    }
    if (guide || scene) await page.waitForSelector("#scenarios:enabled",{timeout:15000});
    if (guide) {
      const downloads=live+"downloads/v0.6.4/";
      const example=page.locator("#local");
      assert.equal(await example.locator("code").textContent(),zh?"node start.mjs":"node start.mjs --en");
      assert.equal(await example.locator("a[download]").getAttribute("href"),live+"downloads/timeply-start.zip");
      assert.equal(await example.locator('a[href$=".pdf"]').getAttribute("href"),live+"downloads/timeply-"+lang+".pdf");
      assert.equal(await example.locator('a[href$=".sha256"]').getAttribute("href"),live+"downloads/timeply-start.sha256");
      const mirror=page.locator("#alternate");
      await mirror.locator("summary").click();
      const install=mirror.locator("#mirror-install");
      assert(await install.isVisible());
      assert.equal(await install.textContent(),"npm install "+downloads+"here-evidence-memory-0.6.4.tgz");
      assert.equal(await mirror.locator('[data-copy="mirror-install"]').count(),1);
      assert.equal(await mirror.locator("a[download]").getAttribute("href"),downloads+"here-evidence-memory-0.6.4.tgz");
      assert.equal(await mirror.locator("p code").textContent(),"npm install ./here-evidence-memory-0.6.4.tgz");
      assert.equal(await mirror.locator('a[href$="/SHA256SUMS.txt"]').getAttribute("href"),downloads+"SHA256SUMS.txt");
      assert.equal(await page.locator('a[href$="/meetanew-handbook-zh.pdf"]').getAttribute("href"),downloads+"meetanew-handbook-zh.pdf");
      const manifest=readFileSync("site/downloads/v0.6.4/SHA256SUMS.txt","utf8");
      assert.match(manifest,/^[a-f0-9]{64}  meetanew-handbook-zh\.pdf\n[a-f0-9]{64}  here-evidence-memory-0\.6\.4\.tgz\n$/);
      // Leave the fallback open for the mobile overflow checks below.
    }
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
      assert.match(await page.locator("#press-intro").textContent(),/Timeply/);
      for(const story of scenarios){
        const expected=`brand/prints/${story.id}-${lang}.png`;
        const poster=readFileSync(join("site",expected));
        assert.equal(poster.readUInt32BE(16),1080);
        assert.equal(poster.readUInt32BE(20),1440);
        assert.equal(await page.locator('.print-shelf a[download][href$="'+expected+'"]').count(),1);
      }
      const kit=page.locator('a[download][href$="timeply-brand.zip"]');
      assert.equal(await kit.count(),1);
      assert.equal(readFileSync("site/brand/timeply-brand.zip").toString("ascii",0,2),"PK");
    }
    const structured=JSON.parse(await page.locator('script[type="application/ld+json"]').first().textContent());
    assert(JSON.stringify(structured).includes('Here Evidence Memory'));
    assert.equal(structured['@graph'][0].name,'Timeply');
    if(path==="continuity/"){
      const graph=structured["@graph"],sample=graph.find(v=>v["@id"]===graph[2].about["@id"]);
      assert.equal(sample.version,"0.7.0-rc.4");
      assert.equal(graph[0].softwareVersion,"0.6.4");
      const data=graph.filter(v=>v["@type"]==="Dataset");
      assert.equal(data.length,2);
      for(const asset of [sample.encoding.contentUrl,...data.map(v=>v.distribution.contentUrl)]){
        assert(asset.startsWith(live));
        const path=asset.slice(live.length);
        assert(existsSync("site/"+path));
        const scope=path.endsWith(".zip")?"#start":path.endsWith("-scale.json")?"#scale":"#results";
        assert.equal(await page.locator(scope+' a[href$="'+path+'"]').count(),1);
      }
      await page.goto(origin+prefix+pagePath+"#scale");
      await page.waitForFunction(()=>document.getElementById("scale")?.open);
      await page.locator("#scale summary").click();
    }
    if(guide){
      const type=name=>structured["@graph"].find(v=>v["@type"]===name);
      const kit=page.locator("#local");
      for(const target of [type("Dataset").distribution.contentUrl,type("TechArticle").url,type("SoftwareSourceCode").encoding.contentUrl]){
        assert.equal(await kit.locator('a[href="'+target+'"]').count(),1);
      }
      await kit.locator("summary").click();
      assert(await kit.locator('a[href$="quickstart.json"]').isVisible());
      assert.equal(readFileSync("site/benchmarks/quickstart.json","utf8"),readFileSync("examples/quickstart/results.json","utf8"));
    }
    assert((await page.locator('.mast .brand img').getAttribute('alt')).includes('Timeply'));
    const links=await page.locator('a[href]').evaluateAll(nodes=>nodes.map(a=>a.href));
    for (const dest of links.filter(x=>x.startsWith(origin))) {
      const u=new URL(dest);
      assert(u.pathname.startsWith(prefix),dest);
      const rel=u.pathname.slice(prefix.length);
      const file=join("site",rel,rel===""||rel.endsWith("/")?"index.html":"");
      assert(existsSync(file),dest);
      if(u.hash) assert(readFileSync(file,"utf8").includes('id="'+u.hash.slice(1)+'"'),dest);
    }
    if(path==="learning/"){
      const data=structured["@graph"].find(v=>v["@type"]==="Dataset");
      assert.equal(data.url,live+pagePath+"#mine");
      assert.equal(data.version,"0.7.0-rc.3");
      const part=page.locator("#mine");
      assert.equal(await part.locator('a[href$="/benchmarks/my-story.json"]').count(),1);
      for(const i of [90,121]){
        const story=part.locator('[data-question="'+i+'"]');
        assert.equal(await story.locator("blockquote:visible").count(),2);
        await story.locator("summary").click();
        assert.equal(await story.locator("blockquote:visible").count(),3);
        assert(/三天|three days|发了句|texted/.test(await story.locator("details blockquote").textContent()));
      }
      await part.locator("[data-rank-report] summary").click();
      assert(/295\/342/.test(await part.locator("[data-rank-report]").innerText()));
    }
    if(path==="tonight/"){
      const graph=structured["@graph"];
      assert.equal(graph[0].softwareVersion,"0.6.4");
      assert.equal(graph.find(v=>v["@id"]===graph[2].about["@id"]).version,"0.7.0-rc.2");
      const datasets=graph.filter(v=>v["@type"]==="Dataset");
      assert.equal(datasets.length,3);
      for(const d of datasets){
        assert.equal(d.version,d.url.endsWith("#replies")?"0.7.0-rc.3":"0.7.0-rc.2");
        assert(d.url.startsWith(live+pagePath+"#"));
        assert.equal(await page.locator(new URL(d.url).hash).count(),1);
        assert.equal(await page.locator('a[href$="/'+d.distribution.contentUrl.split("/").at(-1)+'"]').count(),1);
      }
      const root=page.locator("#tonight"),panel=root.locator("[data-evening]");
      const act=key=>panel.locator('[data-step="'+key+'"]').click({timeout:10000});
      for(const step of ["unsure","journal","read"]){
        await act(step);
        if(step==="unsure"){
          assert.equal(await panel.getAttribute("data-stage"),"unsure");
          assert.equal(await panel.locator("li").count(),0);
        }else{
          assert.equal(await panel.locator("li").count(),2);
          const task=step==="journal"?/三件好事|three good things/:/十分钟书|ten minutes/;
          assert.match(await panel.locator("li").first().textContent(),task);
          assert.match(await panel.locator(".night-question").textContent(),task);
          const preview=panel.locator(".night-preview");
          const output=preview.locator("pre");
          const expected=zh?(step==="journal"?62:59):(step==="journal"?61:60);
          await preview.locator("summary").click();
          await output.waitFor({state:"visible"});
          for(const cap of [64,48,60,64]){
            await preview.locator('[data-budget="'+cap+'"]').click();
            const visible=expected<=cap;
            assert.equal(await output.isVisible(),visible);
            assert.equal(await preview.locator('[aria-pressed="true"]').getAttribute("data-budget"),String(cap));
            assert.match(await preview.locator('[role="status"]').textContent(),new RegExp(visible?String(expected):"^0 "));
            if(visible){
              assert.match(await output.textContent(),task);
              assert.doesNotMatch(await output.textContent(),step==="journal"?/十分钟书|ten minutes/:/三件好事|three good things/);
              assert.equal((await output.textContent()).split("\n").length,3);
            }else assert.equal(await output.textContent(),"");
          }
          await act(step==="journal"?"once":"alone");
          assert.equal(await preview.count(),0);
          assert.equal(await panel.locator("li").count(),3);
          await act("withdraw");
          assert.equal(await panel.locator("li").count(),2);
          assert.doesNotMatch(await root.innerText(),/下夜班|my shift/);
        }
        await act("reset");
        assert.equal(await panel.getAttribute("data-stage"),"choose");
      }
      await act("journal");
      await panel.locator(".night-preview summary").click();
      await panel.locator(".night-preview pre").waitFor({state:"visible"});
      await act("withdraw");
      assert.equal(await panel.locator(".night-preview").count(),0);
      assert.doesNotMatch(await panel.textContent(),/下夜班|my shift/);
      await act("reset");
      await page.locator(".night-method summary").click();
      assert.equal(await page.locator(".night-bars meter").count(),2);
      const budget=page.locator(".night-cost tbody tr");
      assert.equal(await budget.count(),4);
      assert.deepEqual(await budget.nth(1).locator("th,td").allTextContents(),["64","31","10","7"]);
      assert.equal(await page.locator('#tokens a[href$=".tgz"]').getAttribute("href"),live+"downloads/preview/here-evidence-memory-0.7.0-rc.2.tgz");
      assert.match(await page.locator(".night-method").textContent(),/303.{0,5}342|303 of 342/);
      assert.equal(await root.locator("[data-evening-error]:visible").count(),0);
      const story=page.locator("#replies");
      const scene=story.locator("[data-recital]");
      const choose=option=>scene.locator('[data-recital-action="'+option+'"]').click({timeout:8000});
      await choose("expand");
      assert.match(await scene.innerText(),/安心|feels safe/);
      await choose("different");
      assert.doesNotMatch(await scene.innerText(),/安心|feels safe/);
      assert.match(await scene.innerText(),/室友|roommate/);
      await choose("withdraw");
      assert.doesNotMatch(await scene.innerText(),/室友|roommate/);
      await choose("unsure");
      assert.match(await scene.innerText(),/还没想好|haven’t decided/);
      await choose("reset");await choose("expand");await choose("once");
      assert.match(await scene.innerText(),/这一次|This time/);
      await choose("reset");await choose("different");await choose("pause");
      assert.equal(await scene.locator(".recital-source").count(),0);
      assert.doesNotMatch(await scene.innerText(),/合唱团|choir/);
      await story.locator("summary").click();
      assert.equal(await story.locator("tbody tr").count(),6);
      assert.equal(await story.locator("[data-solo-error]:visible").count(),0);
    }
    if (path==="whose-story/") {
      const letters=page.locator("#letters");
      const questions=letters.locator("details[data-letter]");
      assert.equal(await questions.count(),4);
      await letters.locator(".letter-next").click();
      assert(await letters.locator(".letter-today").isVisible());
      assert(!await letters.locator('[data-letter="changed"] .letter-opening').isVisible());
      assert.match(await letters.locator(".letter-today").innerText(),/只听我说|Just listen/);
      await letters.locator(".letter-back").click();
      assert(!await letters.locator(".letter-today").isVisible());
      for(const [name,pattern] of [["changed",/撕掉了|tore up/],["other",/交到了我手里|handed me/],
        ["prior",/一周|a week/],["unknown",/留了一周|a week/]]){
        const choice=letters.locator('[data-letter="'+name+'"]');
        if(name!=="changed")await choice.locator("summary").click();
        assert.equal(await letters.locator("details[open]").count(),1);
        assert.match(await choice.locator(".letter-opening blockquote").innerText(),pattern);
        assert.equal(await choice.locator(".letter-opening blockquote").isVisible(),true);
      }
      assert.match(await letters.locator('[data-letter="unknown"] .letter-reading').innerText(),/不知道|don’t know/);
      await letters.locator(".letter-method summary").click();
      assert.match(await letters.locator(".letter-method").innerText(),/LifeBench/);
      const root=page.locator("#choose");
      await root.locator("[data-case]:enabled").first().waitFor({timeout:15000});
      const quote=root.locator("#which-note blockquote");
      const other=root.locator('[data-which="0"]');
      const mine=root.locator('[data-which="1"]');
      const tabs=root.locator("[data-case]");
      assert.equal(await tabs.count(),4);
      for(const [i,pattern] of [/退回|sent.+back/i,/两回|twice/i,/票根|ticket stub/i,/三个月|three months/i].entries()){
        await tabs.nth(i).click();
        await other.click();
        assert.equal(await quote.isVisible(),false);
        assert.equal(await root.locator("#which-now").isVisible(),false);
        await mine.click();
        assert.match(await quote.innerText(),pattern);
        await root.locator("#which-now").click();
        assert.doesNotMatch(await quote.innerText(),pattern);
        assert.equal(await mine.isEnabled(),false);
        await root.locator("#which-reset").click();
        assert.equal(await quote.textContent(),"");
        await mine.click();
        await root.locator("#which-revoke").click();
        assert.doesNotMatch(await quote.innerText(),pattern);
        assert.equal(await quote.innerText(),await mine.locator("strong").innerText());
        assert.match(await root.locator(".which-context").innerText(),/失效|expired/);
      }
      await tabs.first().click();
      await mine.click();
      assert.match(await root.locator(".which-context").innerText(),/第 4 条|fourth/);
    }
    if (!path) {
      assert.equal(await page.locator('.cover a[data-standalone][download][href$="/timeply-'+lang+'.html"]').count(),1);
      await page.locator(".strip img").evaluate(i=>i.decode());
      assert.equal(await page.locator(".strip img").evaluate(i=>i.naturalWidth),2560);
      await checkScenarios(page);
      for(const key of ["growth","coaching","listening","counseling"]){
        await page.evaluate(id=>{location.hash="case-"+id},key);
        await page.locator("#case-"+key).waitFor({state:"visible"});
        assert.equal(await page.locator("#stories [aria-pressed=true][data-scene]").getAttribute("data-scene"),key);
      }
      await page.evaluate(()=>history.replaceState(null,"",location.pathname));
      const pin=i=>page.locator('[data-layer="'+i+'"]');
      for(const [i,words,source] of [[0,/爸爸走了|After Dad/,/日记|Journal/],[2,/周六|Saturday/,/日记|Journal/],[1,/不续租|renew/,/陪伴助手|Companion/]]){
        await pin(i).click();
        assert.match(await page.locator("#peek-quote").textContent(),words);
        assert.match(await page.locator("#peek-info").textContent(),source);
        assert.equal(await pin(i).getAttribute("aria-pressed"),"true");
      }
      await pin(1).press("ArrowLeft");
      assert.equal(await pin(0).getAttribute("aria-pressed"),"true");
      await pin(0).press("ArrowRight");
      for(const [id,seen] of [["all","111"],["other","110"],["revoke","000"],["two","110"]]){
        await page.locator('[data-account="'+id+'"]').click();
        assert.equal(await page.locator("[data-app]").evaluateAll(apps=>apps.map(el=>Number(el.dataset.found==="true")).join("")),seen);
        if(id==="other")assert.match(await page.locator('[data-app="2"] b').textContent(),/ B/);
        if(id==="revoke")assert.match(await page.locator("#account-help").textContent(),/复核|final check/);
      }
      await page.locator("#try-it > summary").click();
      await page.waitForSelector("#try-memory:visible",{timeout:15000});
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
      const run=async text=>{await box.fill(text);await submit.click({timeout:15000});};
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
    if(!path)await page.locator("#try-it > summary").click();
    if(path==="import/"){
      const graph=structured["@graph"];
      assert.equal(graph.find(v=>v["@id"]===graph[2].about["@id"]).version,"0.7.0-rc.3");
      const data=graph.find(v=>v["@type"]==="Dataset");
      assert.equal(data.version,"0.7.0-rc.3");
      assert.equal(data.url,live+pagePath+"#growth");
      assert.equal(await page.locator('#growth a[href="'+data.distribution.contentUrl+'"]').count(),1);
      assert.match(await page.locator("#growth").innerText(),/722,096/);
      assert.equal(await page.locator('#growth a[href$=".tgz"]').getAttribute("href"),
        live+"downloads/preview/0.7.0-rc.3/here-evidence-memory-0.7.0-rc.3.tgz");
      const inspector=page.frameLocator("#inspector");
      const archive=live+"downloads/preview/0.7.0-rc.3/meetanew-import.zip";
      const stable=live+"downloads/v0.6.4/meetanew-import.zip";
      assert.equal(await page.locator('a[href="'+stable+'"]').count(),1);
      assert.equal(await page.locator('a[href="'+stable+'.sha256"]').count(),1);
      assert.equal(await page.locator('a[download][href$="meetanew-import.zip"]').getAttribute("href"),archive);
      assert.equal(await page.locator('a[href="'+archive+'.sha256"]').getAttribute("href"),archive+".sha256");
      assert.match(readFileSync("site/downloads/v0.6.4/meetanew-import.zip.sha256","utf8"),/^[a-f0-9]{64}  meetanew-import\.zip\n$/);
      assert.equal(await page.locator("#inspector").getAttribute("sandbox"),"allow-scripts");
      const story=page.locator("#desk");
      await story.locator("fieldset:enabled").waitFor({timeout:15000});
      network.length=0;
      for(const [mode,words,count] of [
        ["wide","1,250",1],["pair",zh?"还是没进去":"never went in",2],
        ["gap",zh?"中间有一句":"One turn was left out",1],
        ["today",zh?"一起做的":"together",1],["pair",zh?"还是没进去":"never went in",2]
      ]){
        await story.locator("label").filter({has:page.locator('input[value="'+mode+'"]')}).click();
        const panel=story.locator("[data-desk-panel]");
        await panel.getByText(words,{exact:false}).first().waitFor({timeout:12000});
        assert.equal(await panel.locator("li").count(),count);
        if(mode==="gap"||mode==="today")assert(!(await panel.innerText()).includes(zh?"门口":"door"));
      }
      assert.equal(await story.locator('a[href$="/benchmarks/#clues"]').count(),1);
      await tryInspector(inspector,lang);
      assert.deepEqual(network,[]);
    }
    if (path==="how-it-works/") {
      const action=page.locator("#confirm-thread");
      await action.waitFor({state:"visible",timeout:15000});
      assert.equal(await page.locator("#link-results li").count(),1);
      await action.click();
      assert.equal(await page.locator("#link-results li").count(),2);
      assert.match(await page.locator("#link-results").textContent(),/决定留下来|decided to stay/);
      await action.click();
      assert.equal(await page.locator("#link-results li").count(),1);
    }
    if (path==="compare/") {
      const study=page.locator("#source-budget");
      await study.locator("fieldset").waitFor({state:"visible",timeout:10000});
      assert.equal(await study.locator("input:checked").getAttribute("value"),"128");
      assert.equal(await page.locator('a[href$="/benchmarks/source-comparison.json"]').count(),1);
      const snapshots=JSON.parse(readFileSync("site/benchmarks/source-comparison.json","utf8")).results;
      if(zh)snapshots.reverse();
      network.length=0;
      for(const cap of ["64","256","full","128"]){
        await study.locator('label:has(input[value="'+cap+'"])').click();
        const shown=study.locator("[data-cap]:visible");
        assert.equal(await shown.getAttribute("data-cap"),cap);
        assert.equal(await shown.locator("tbody tr").count(),5);
        for(const name of ["langgraph","mem0","local","hybrid","fitted"]){
          const tr=shown.locator('[data-method="'+name+'"]');
          assert.deepEqual(await tr.locator("td strong").allTextContents(),
            snapshots.map(r=>r.systems[name][cap==="full"?"turn5":"turn"+cap]+" / "+r.labeledTurns));
          assert.deepEqual((await tr.locator("td small").allTextContents()).map(s=>s.split(" ").at(-1)),
            snapshots.map(r=>(r.systems[name][cap==="full"?"tokens":"tokens"+cap]/r.questions).toFixed(1)));
        }
      }
      assert.deepEqual(network,[]);
    }
    if (path==="benchmarks/") {
      const comparison=page.locator("#token-comparison");
      await comparison.locator("fieldset:enabled").waitFor({timeout:15000});
      assert.equal(await comparison.locator("input:checked").getAttribute("value"),"256");
      for(const [n,values] of [[128,[47,49,59,61]],[192,[106,111,121,131]],[384,[137,172,145,196]],
        [512,[138,175,147,202]],[256,[126,150,140,174]]]){
        await comparison.locator('label:has(input[value="'+n+'"])').click();
        const chart=comparison.locator("[data-cap]:visible");
        assert.equal(await chart.getAttribute("data-cap"),String(n));
        const actual=await chart.locator("strong").allTextContents();
        assert.deepEqual(actual.map(s=>parseInt(s)),values);
        await chart.locator(".mark i").evaluateAll(bars=>{
          if(bars.length!==4||bars.some(el=>!el.getBoundingClientRect().width))throw Error("Missing bars");
        });
      }
      assert.equal(await page.locator('a[href$="/benchmarks/budgets.json"]').count(),1);
      const cases=page.locator("#answer-check");
      assert.equal(await cases.locator('a[href$="/benchmarks/decisions.json"]').count(),1);
      for(const [variant,match] of [["first",/北街|North Street/],["pending",/等我确定|still deciding/],["off",null],["latest",/南巷|South Lane/]]){
        const selected=cases.locator('[data-when="'+variant+'"]');
        if(!await selected.evaluate(el=>el.open))await selected.locator("summary").click();
        assert(await selected.locator("p").isVisible());
        if(match)assert.match(await selected.locator("blockquote").textContent(),match);
        else assert.equal(await selected.locator("blockquote").count(),0);
      }
      assert.equal(await cases.locator("tbody tr").count(),3);
      const literal=page.locator("#clues");
      assert.equal(await literal.locator("tbody tr").count(),4);
      assert.equal(await literal.locator("tbody tr").last().locator("td").last().innerText(),"98");
      assert.equal(await literal.locator('a[href$="/benchmarks/clues.json"]').count(),1);
      assert.equal(await literal.locator("#rounds").count(),1);
      assert.equal(await literal.locator('a[href$="/benchmarks/rounds.json"]').count(),1);
      assert.equal(await literal.locator('a[href$="/scripts/benchmark-roundtrip.mjs"]').count(),1);
      const originals=page.locator("#originals");
      await originals.locator("fieldset:enabled").waitFor({timeout:15000});
      const originalList=originals.locator("[data-original-list] li");
      const originalReset=originals.locator("[data-original-reset]");
      assert.equal(await originalList.count(),2);
      assert.equal(await originalList.first().locator("p").innerText(),await originalList.last().locator("p").innerText());
      assert.notEqual(await originalList.first().locator("small").innerText(),await originalList.last().locator("small").innerText());
      await originals.locator('label:has(input[value="all"])').click();
      assert.equal(await originalList.count(),3);
      assert.match(await originalList.nth(1).innerText(),/陪妈妈|Mum/);
      await originals.locator('label:has(input[value="off"])').click();
      assert.equal(await originalList.count(),2);
      assert.doesNotMatch(await originals.innerText(),/陪妈妈|Mum/);
      assert.equal(await originals.locator('input[value="all"]').isEnabled(),false);
      assert.match(await originals.locator("[data-original-note]").innerText(),/失效|expired/);
      await originalReset.click();
      assert.equal(await originalList.count(),2);
      assert.equal(await originals.locator('input[value="both"]').isChecked(),true);
      assert.equal(await originals.locator('input[value="all"]').isEnabled(),true);
      assert.equal(await originals.locator('a[href$="/benchmarks/originals.json"]').count(),1);
      const gift=page.locator("#gift");
      await gift.locator("fieldset:enabled").waitFor({timeout:15000});
      for(const [variant,count,content] of [["bought",2,/买了|bought/],["different",1,/选了什么|choosing/],
          ["off",0,/不引用|No journal/],["picked",2,/还不知道|don’t know/]]){
        await gift.locator('label:has(input[value="'+variant+'"])').click();
        const current=gift.locator('[data-variant="'+variant+'"]');
        await current.waitFor();
        assert.equal(await current.getAttribute("data-references"),String(count));
        assert.match(await current.locator(".gift-reply").textContent(),content);
        assert.equal(await current.locator(".gift-sources").isVisible(),count>0);
        if(!count)assert.equal((await current.locator("blockquote").allTextContents()).join(""),"");
      }
      await gift.locator("details summary").click();
      assert.equal(await gift.locator('a[href$="/benchmarks/continuation.json"]').count(),1);
      await page.locator("#alias-try:enabled").click({timeout:15000});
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
        if(width===320||width===390){
          const dropdown=page.locator(".mast .mobile");
          await dropdown.locator("summary").click();
          assert.equal(await dropdown.locator("nav a:visible").count(),6);
          await page.keyboard.press("Escape");
          assert.equal(await dropdown.locator("nav a:visible").count(),0);
        }
        const targets=page.locator(".strip button:visible");
        assert.equal(await targets.count(),3);
        assert(await targets.evaluateAll(arr=>arr.every(n=>{
          const b=n.getBoundingClientRect();
          const caption=n.querySelector("span").getBoundingClientRect();
          return b.width>=44&&b.height>=44&&caption.left>=0&&caption.right<=innerWidth;
        })));
        for(const [mode,expected] of [["none",/什么店|keys for/],["first",/一定很难过|heartbroken/],["all",/第一只闹钟|alarm clock/]]){
          await page.locator('[data-memory="'+mode+'"]').click({timeout:15000});
          assert.match(await page.locator("#key-reply").textContent(),expected);
          assert.equal(await page.locator("[data-memory][aria-pressed=true]").count(),1);
        }
        if(!await page.locator(".behind").evaluate(node=>node.open))await page.locator(".behind > summary").click();
        assert(await page.locator("#path").isVisible());
        for(const [i,pattern] of [[0,/爸爸走了|After Dad/],[1,/不续租|renew/],[2,/周六|Saturday/]]){
          await page.locator('[data-source="'+i+'"]').click({timeout:15000});
          assert(await page.locator("dialog[open]").isVisible());
          assert.match(await page.locator("#detail-from").textContent(),[/02-17/,/06-04/,/10-12/][i]);
          assert.match(await page.locator("#detail-quote").textContent(),pattern);
          if(i===0)await page.keyboard.press("Escape");else await page.locator("#close-source").click();
          assert.equal(await page.locator("dialog[open]").count(),0);
        }
        for (const [i,pattern] of [[1,/眼泪|cried/],[2,/今天就聊|leave it there/],[3,/另一家|mixed up/],[0,/松了|Relieved/]]){
          await page.locator('[data-now="'+i+'"]').click({timeout:15000});
          assert.match(await page.locator("#today-reply").textContent(),pattern);
          const effect=page.locator("#today-effect");
          assert.equal(await effect.getAttribute("data-action"),["listen","listen","pause","clarify"][i]);
          assert.match(await effect.textContent(),/0 句旧话|turn: 0/);
        }
        const idle=()=>page.locator(".evidence-stack[aria-busy=false]").waitFor({timeout:20000});
        const act=async value=>{
          await page.locator('[data-run="'+value+'"]').click({timeout:15000});
          await idle();
        };
        if(width===390||width===1280){
          await act("long");
          await page.locator(".evidence-stack[aria-busy=false]").waitFor({timeout:20000});
          assert.match(await page.locator("#trail-result").textContent(),/5,000.*3 句|3 of the 3.*5,000/u);
          assert.equal(await page.locator("[data-source]:visible").count(),3);
          assert(network.every(([method,u])=>method==="GET"&&u.startsWith(origin+prefix)&&/\/(story-worker|agent|workbench)\.js$/u.test(u)),JSON.stringify(network));
          network.length=0;
        }
        if(width===390||width===1280||width===320){
          const remove=async i=>{
            await page.locator('[data-source="'+i+'"]').click();
            await page.locator("#forget-source").click();
            await idle();
            assert.equal(await page.locator("#detail-quote").textContent(),"");
            assert.equal(await page.locator('[data-layer="'+i+'"]').isVisible(),false);
            return page.locator(".strip").getAttribute("data-mask");
          };
          assert.equal(await remove(2),"110");
          assert.match(await page.locator("#key-reply").textContent(),/之前打算|wanted/);
          assert.equal(await remove(1),"000");
          assert.equal(await page.locator("#peek-quote").textContent(),"");
          await act("reset");
          assert.equal(await remove(0),"011");
          assert.match(await page.locator("#key-reply").textContent(),/搬回家了|brought/);
          assert.equal(await page.locator('[data-memory="first"]').isDisabled(),true);
          await act("reset");
        }
        await act("collision");
        assert.equal(await page.locator("[data-source]:visible").count(),0);
        assert.equal(await page.locator("[data-layer]:visible").count(),0);
        assert.equal(await page.locator("#peek-quote").textContent(),"");
        assert.match(await page.locator("#key-reply").textContent(),/哪一把|Which keys/);
        await act("revoke");
        assert.equal(await page.locator("[data-source]:visible").count(),0);
        assert.match(await page.locator("#trail-result").textContent(),/陪伴助手|companion app/);
        assert.match(await page.locator("#key-reply").textContent(),/哪一把|Which keys/);
        await act("drop-key");
        assert.equal(await page.locator("[data-source]:visible").count(),1);
        assert.equal(await page.locator("[data-layer]:visible").count(),1);
        assert.match(await page.locator("#peek-quote").textContent(),/不续租|renew/);
        assert.doesNotMatch(await page.locator("#peek").textContent(),/周六|Saturday|闹钟|alarm clock/);
        assert.match(await page.locator("#key-reply").textContent(),/之前打算|wanted/);
        assert.equal(await page.locator("#detail-quote").textContent(),"");
        await act("collision");
        assert.match(await page.locator("#key-reply").textContent(),/哪一把|Which keys/);
        await act("drop-key");
        assert.equal(await page.locator(".strip").getAttribute("data-mask"),"010");
        await act("reset");
        assert.equal(await page.locator("[data-source]:visible").count(),3);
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
  console.log("Verified 38 pages, local links and anchors, bilingual metadata, bilingual source trials and interactive examples and widths 320/390/821/1280.");
} finally {await browser?.close();server.close();}
