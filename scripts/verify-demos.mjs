import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";

export async function verifyDemos(browser){
  for(const lang of ["zh","en"]){
    const path=resolve("site/downloads/timeply-"+lang+".html");
    const file=readFileSync(path,"utf8");
    const source=file.match(/<script>([\s\S]+?)<\/script>/u)?.[1];
    assert(source);
    const digest=createHash("sha256").update(source).digest("base64");
    assert(file.includes("script-src 'sha256-"+digest+"'")&&file.includes("connect-src 'none'"));
    const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"});
    const problems=[];
    try{
      page.on("pageerror",err=>problems.push(err.message));
      page.on("request",req=>{
        if(!/^(file:|data:|blob:)/u.test(req.url()))problems.push(req.url());
      });
      await page.context().setOffline(true);
      await page.goto(pathToFileURL(path).href);
      const one=key=>page.locator(key).first();
      const act=async key=>{
        await one(key).click();
        await one('.evidence-stack[aria-busy="false"]').waitFor();
      };
      assert(await page.evaluate(()=>[...document.images].every(i=>i.complete&&i.naturalWidth)));
      assert(await page.evaluate(()=>[...document.links].every(a=>a.href.startsWith("https://")||a.hash)));
      await act('[data-run="long"]');
      assert.match(await one("#trail-result").innerText(),/5,000.*3 句|3 of the 3.*5,000/u);
      await one('[data-source="2"]').click();
      await act("#forget-source");
      assert.equal(await one(".strip").getAttribute("data-mask"),"110");
      await act('[data-run="collision"]');
      await act('[data-run="revoke"]');
      assert.match(await one("#key-reply").textContent(),/哪一把|Which keys/);
      await act('[data-run="drop-key"]');
      assert.equal(await one(".strip").getAttribute("data-mask"),"010");
      await one('[data-account="other"]').click();
      assert.equal(await one('[data-app="2"]').getAttribute("data-found"),"false");
      await one('[data-account="all"]').click();
      assert.equal(await one('[data-app="2"]').getAttribute("data-found"),"true");
      await one('[data-account="revoke"]').click();
      assert.equal(await page.locator('[data-app][data-found="true"]').count(),0);
      assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
      assert.deepEqual(problems,[]);
    }finally{
      await page.close();
    }
  }
  console.log("Both standalone demos passed without network access.");
}
