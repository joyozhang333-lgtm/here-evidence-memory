import assert from "node:assert/strict";
import {fixture,archive,part} from "./export-fixture.mjs";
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
  await find("ready").waitFor({state:"visible"});
  assert.match(await find("status").innerText(),/2 份文件|2 files/u);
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
  await find("meeting").click();
  await find("ready").waitFor({state:"visible"});
  assert.equal(await box.count(),4);
  for(const i of [2,0,1])await box.nth(i).check();
  await find("apply").click();
  await find("q").fill(zh?"年会":"party");
  await find("look").click();
  const extra=/整晚没上台|flashlight/u;
  const third=/小杜|Du ended/u;
  assert(!extra.test(await find("results").innerText()));
  await frame.locator("#results summary").click();
  const revealed=frame.locator("#results details .excerpt");
  await revealed.waitFor();
  assert(await revealed.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    return rect.top>=0&&rect.bottom<=el.ownerDocument.documentElement.clientHeight+1;
  }),"The selected follow-up must be visible without a second scroll");
  assert(extra.test(await find("results").innerText()));
  assert(!third.test(await find("results").innerText()));
  await find("checkGroup").click();
  const review=await frame.locator("#story .excerpt").allTextContents();
  assert.equal(review.length,3);
  assert.match(review[0],/我答应|I agreed/u);
  assert.match(review[2],extra);
  await find("cancel").click();
  assert.equal(await frame.locator("#story .excerpt").count(),0);
  for(let n=0;n<2;n++){
    await find("checkGroup").click();
    await find("agree").click();
    await find("revokeStory").waitFor();
    assert.deepEqual(await frame.locator("#story .excerpt").allTextContents(),review);
    assert(!third.test(await frame.locator("main").textContent()));
    await find("revokeStory").click();
    assert(!extra.test(await frame.locator("main").textContent()));
    assert.match(await find("stage").innerText(),/收回|revoked/u);
    await find("cancel").click();
  }
  await find("clear").click();
  assert.equal(await frame.locator("#story .excerpt").count(),0);
  const files=fixture().map(p=>({name:p.name,mimeType:"application/json",buffer:Buffer.from(p.data)}));
  const checkLoaded=async()=>{
    await find("ready").waitFor({state:"visible",timeout:5500});
    assert.match(await find("skips").innerText(),/整段重复|duplicate conversations/u);
    assert.equal(await box.count(),3);
    assert(!(await find("rows").innerText()).includes("hidden turn"));
    assert(!(await find("rows").innerText()).includes("detached edit"));
    assert(!(await find("rows").innerText()).includes("assistant body"));
  };
  await find("history").setInputFiles(files);
  await checkLoaded();
  await find("narrow").locator("summary").click();
  await find("phrase").fill(zh?"车票":"train");
  assert.equal(await box.count(),2);
  await find("start").fill("2021-07-01");
  assert.equal(await box.count(),1);
  await find("end").fill("2021-06-30");
  assert.equal(await box.count(),0);
  assert(await find("add").isDisabled());
  await find("end").fill("2021-07-01");
  await find("start").fill("2021-06-01");
  assert.equal(await box.count(),2);
  await find("add").click();
  assert.equal(await frame.locator("#rows input:checked").count(),2);
  await find("phrase").fill("Dinner");
  assert.equal(await box.count(),0);
  await find("start").fill("2021-05-01");
  assert.equal(await box.count(),1);
  assert.match(await find("outside").innerText(),/2/u);
  await find("review").click();
  assert.equal(await box.count(),2);
  assert(!(await find("rows").innerText()).includes("Dinner"));
  // The review removes this checkbox after the click. Do not retry on the next row.
  await box.first().click();
  assert.equal(await frame.locator("#rows input:checked").count(),1);
  assert.equal(await box.count(),1);
  await find("undo").click();
  assert(await find("apply").isDisabled());
  await find("unfilter").click();
  assert.equal(await box.count(),3);
  await find("clear").click();
  const loadZip=async parts=>find("history").setInputFiles({name:"private-name.zip",mimeType:"application/zip",buffer:archive(parts)});
  await loadZip(fixture());
  await checkLoaded();
  assert.match(await find("status").innerText(),/ZIP/u);
  await box.nth(1).check();
  await find("apply").click();
  await find("q").fill("Train");
  await find("look").click();
  assert.match(await find("results").innerText(),/火车票 · Train/u);
  assert(!/Last train/u.test(await find("results").innerText()));
  await loadZip([fixture()[1],part(3,[])]);
  await find("note").getByText(/连续编号|consecutive parts/u).waitFor({timeout:5500});
  assert(!/private-name|Train|Dinner/u.test(await frame.locator("main").textContent()));
  assert.equal(await find("history").inputValue(),"");
  assert.equal(await find("phrase").inputValue(),"");
  assert.equal(await find("start").inputValue(),"");
  assert.equal(await find("end").inputValue(),"");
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
    const ids=[...html.split("<script>")[0].matchAll(/\bid="([^"]+)"/gu)].map(m=>m[1]);
    assert.equal(new Set(ids).size,ids.length,"Duplicate inspector element ID");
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
