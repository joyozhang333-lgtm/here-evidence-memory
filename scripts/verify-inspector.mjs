import assert from "node:assert/strict";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";

const digest=x=>createHash("sha256").update(x).digest("base64");
export async function tryInspector(frame,lang){
  const zh=lang==="zh";
  const find=id=>frame.locator("#"+id);
  await find("sample").click();
  const box=frame.locator("#rows input");
  assert.equal(await box.count(),3);
  assert.equal(await find("apply").isDisabled(),true);
  await box.nth(1).check();
  await find("apply").click();
  assert.equal(await frame.locator("#rows label").count(),0);
  await find("q").fill(zh?"外婆":"Grandma");
  await find("look").click();
  assert.equal(await frame.locator("#results .excerpt").count(),1);
  assert.match(await find("results").innerText(),/晕船|seasick/u);
  await find("clear").click();
  assert.equal(await find("q").inputValue(),"");
  assert(!(await frame.locator("main").textContent()).match(/晕船|seasick/u));
  const injection='<img src="//example.invalid/preview">';
  const sample=Array.from({length:8},(_,n)=>({sessionId:"s"+n,role:"user",turnId:"turn"+n,
    at:1600000000000+n,text:injection+" "+n,private:n===5}));
  const load=async text=>find("history").setInputFiles({name:"test.jsonl",mimeType:"application/json",buffer:Buffer.from(text)});
  await load(sample.map(x=>JSON.stringify(x)).join("\n"));
  await find("ready").waitFor({state:"visible",timeout:5000});
  assert.equal(await box.count(),4);
  assert.equal(await frame.locator("#rows img").count(),0);
  assert((await find("rows").innerText()).includes(injection));
  await box.first().check();
  await find("next").click();
  assert.equal(await box.count(),3);
  assert(!(await find("rows").innerText()).includes(injection+" 5"));
  await find("prior").click();
  assert(await box.first().isChecked());
  await load("NOT JSON: do not print this source");
  await find("note").getByText(/解压后|Unzip/u).waitFor({timeout:5500});
  assert(!/do not print|example\.invalid/u.test(await frame.locator("main").textContent()));
  assert.equal(await box.count(),0);
  assert.equal(await find("history").inputValue(),"");
  await find("clear").click();
  assert(await frame.locator("html").evaluate(el=>el.scrollWidth<=el.clientWidth));
}
export async function offline(browser) {
  for(const lang of ["zh","en"]){
    const file=resolve("site",lang==="zh"?"zh/":"","import/meetanew-"+lang+".html");
    const html=readFileSync(file,"utf8");
    for(const tag of ["script","style"]){
      const section=html.split("<"+tag+">")[1].split("</"+tag+">")[0];
      assert(html.includes("'sha256-"+digest(section)+"'"),tag+" must match its CSP");
    }
    assert(html.includes("connect-src 'none'"));
    const url=pathToFileURL(file).href;
    const page=await browser.newPage({offline:browser.browserType().name()!=="webkit",serviceWorkers:"block",viewport:{width:320,height:700}});
    page.setDefaultTimeout(5000);
    // WebKit's network-offline emulation also blocks file:// navigation.
    await page.route(/^https?:/u,route=>route.abort());
    const errors=[],requests=[];
    page.on("request",req=>{if(req.url()!==url)requests.push(req.url());});
    page.on("pageerror",err=>errors.push(err.message));
    try {
      await page.goto(url);
      await tryInspector(page,lang);
      await page.locator("#sample").click();
      await page.reload();
      assert.equal(await page.locator("#rows input").count(),0);
      assert.deepEqual(errors,[]);
      assert.deepEqual(requests,[]);
    } finally {await page.close();}
  }
}
