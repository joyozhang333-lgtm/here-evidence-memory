import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";

export async function checkReplay(page){
  const panel=page.locator("[data-replay]");
  for(const i of [0,1]){
    const tab=panel.locator('[data-story-button="'+i+'"]');
    await tab.click();
    assert.equal(await tab.getAttribute("aria-pressed"),"true");
    const story=panel.locator("[data-replay-story]:visible");
    assert.equal(await story.getAttribute("data-replay-story"),String(i));
    const view=story.locator("[data-replay-view]:visible");
    assert.equal(await view.getAttribute("data-replay-view"),"1");
    assert.match(await view.locator(".proof-quote:last-child").innerText(),i?/去年|Last year/i:/纪念日|anniversary/i);
    await view.locator("summary").click();
    assert.equal(await view.locator("ol li:visible").count(),5);
    await view.locator("summary").click();
    await story.locator('[data-clue="0"]').click();
    assert.equal(await view.locator("blockquote").count(),1);
    await view.locator("[data-next-clue]").click();
    assert.equal(await view.getAttribute("data-replay-view"),"2");
    assert.match(await view.locator(".proof-quote:last-child").innerText(),i?/抽屉|drawer/i:/办公室|office/i);
    const reply=view.locator("[data-replay-answer]:visible");
    for(const decision of ["unknown","confirmed"]){
      await view.locator('[data-verdict="'+decision+'"]').click();
      assert.equal(await reply.getAttribute("data-replay-answer"),decision);
      await view.locator("[data-verdict=undo]").click();
      assert.equal(await reply.count(),0);
    }
    await view.locator("[data-verdict=confirmed]").click();
    await view.locator("[data-visit-go]").click();
    const visit=story.locator("[data-visit-sheet]:visible");
    const quotes=visit.locator("blockquote:visible");
    const as=app=>visit.locator("[data-visit-as="+app+"]").click();
    for(const [pick,journal,assistant] of [[0,0,0],[1,2,0],[2,2,2]]){
      await visit.locator('[data-visit-choice="'+pick+'"]').click();
      await as("journal");
      assert.equal(await quotes.count(),journal);
      if(journal){
        assert.match(await quotes.last().innerText(),i?/抽屉|drawer/i:/办公室|office/i);
        assert.match(await visit.locator(".proof-quote small").last().innerText(),/20\d\d-\d\d-\d\d/);
      }
      await as("assistant");
      assert.equal(await quotes.count(),assistant);
      assert.equal(await visit.locator("[data-visit-alone]").isVisible(),!assistant);
      if(pick){
        await visit.locator("[data-visit-remove]").click();
        assert.equal(await quotes.count(),0);
        await as("journal");
        assert.equal(await quotes.count(),0);
        assert.equal(await visit.locator("[data-visit-remove]").isVisible(),false);
      }
      await visit.locator("[data-visit-reset]").click();
    }
    await story.locator("[data-visit-back]").click();
    assert.equal(await visit.count(),0);
    const again=view.locator("[data-visit-go]");
    await again.click();
    await visit.locator('[data-visit-choice="1"]').click();
    await as("assistant");
    assert.equal(await quotes.count(),0);
    assert.equal(await visit.locator("[data-visit-as=assistant]").evaluate(el=>el===el.ownerDocument.activeElement),true);
    await page.keyboard.press("Escape");
    assert.equal(await visit.count(),0);
    assert.equal(await again.evaluate(el=>el===el.ownerDocument.activeElement),true);
    assert.equal(await reply.getAttribute("data-replay-answer"),"confirmed");
    await story.locator('[data-clue="1"]').click();
    assert.equal(await reply.count(),0);
    await story.locator('[data-clue="2"]').click();
    assert.equal(await reply.count(),0);
  }
  await panel.locator('[data-story-button="0"]').click();
}

export async function checkSchool(page){
  const box=page.locator("#school-door");
  const visible=q=>box.locator(q+":visible");
  assert.equal(await visible("[data-door-open]").count(),2);
  for(const i of [0,1]){
    await box.locator('[data-door-clue="'+i+'"]').click();
    const card=visible("[data-door-open]");
    assert.equal(await card.count(),1);
    assert.match(await card.innerText(),i?/2026-03-02/:/2025-09-05/);
    assert.equal(await visible("blockquote").count(),0);
    await card.click();
    assert.equal(await visible("blockquote").count(),2);
    const before=await box.innerText();
    assert.match(before,i?/长椅|bench/:/她自己说完|spoke for herself/);
    assert.doesNotMatch(before,i?/调座位|changing seats/i:/领读|leading the reading/i);
    await visible("[data-door-action=ask]").click();
    assert.equal(await visible("blockquote").count(),0);
    assert.match(await box.innerText(),i?/需要我|need me/i:/原谅|forgiven/i);
    await visible("[data-door-action=next]").click();
    assert.equal(await box.getAttribute("data-checked-reads"),"2");
    assert.match(await visible("blockquote").innerText(),i?/一眼|came out/:/还在生你|still angry/);
    await visible("[data-door-action=restart]").click();
    assert.equal(await box.getAttribute("data-checked-reads"),null);
    assert.equal(await box.innerText(),before);
    if(i)await page.keyboard.press("Escape");
    else await visible("[data-door-return]").click();
    assert.equal(await visible("[data-door-open]").count(),2);
  }
  const speaker=box.locator("#who-said");
  await speaker.locator("summary").click();
  const roles=["guess","other","reported","withdrawn"];
  const days=["19","20","26","27"];
  for(const i of [0,1,2,3,1,3]){
    const select=speaker.locator('[data-voice-step="'+i+'"]');
    await select.click();
    await page.waitForFunction(role=>document.getElementById("who-said").dataset.verified===role,roles[i]);
    assert.equal(await select.getAttribute("aria-pressed"),"true");
    assert.equal(await speaker.locator("[data-voice-source]:visible").count(),1);
    assert.equal(await speaker.locator("[data-voice-source]:visible").getAttribute("data-at"),"2025-09-"+days[i]);
    assert.equal(await speaker.getAttribute("data-private-update"),i===3?"true":null);
    assert.equal(await speaker.getAttribute("data-retired"),i===3?"true":null);
    assert.equal(await speaker.locator("[data-voice-stop]").isVisible(),false);
  }
  await page.keyboard.press("Escape");
  await page.waitForFunction(()=>!document.getElementById("who-said").open&&
    !document.getElementById("who-said").dataset.verified);
  assert.equal(await visible("blockquote").count(),0);
}

export async function checkYear(page,{extended=false}={}){
  const item=q=>page.locator(q);
  const reply=item("[data-year-reply]"),outcome=item("[data-year-outcome]");
  const initial=await reply.textContent(),original=await outcome.textContent();
  const seen=new Set([initial]);
  for(const k of [0,1,2]){
    const button=item('[data-today="'+k+'"]');
    await button.click();
    assert.equal(await button.getAttribute("aria-pressed"),"true");
    assert.equal(await item("[data-year-save]").isVisible(),k===2);
    seen.add(await reply.textContent());
  }
  await item("[data-year-save]").click();
  seen.add(await reply.textContent());
  assert.equal(seen.size,5);
  assert.match(await outcome.textContent(),/1 .*3 /);
  await item("[data-year-reset]").click();
  assert.equal(await reply.textContent(),initial);
  assert.equal(await outcome.textContent(),original);
  assert.equal(await item(".turns-extra").isVisible(),false);
  if(!extended)return;
  await checkReplay(page);
  await checkSchool(page);
  await item("[data-outcome]").click();
  assert.match(await item("[data-inspected]").innerText(),/0 /);
  const proof=item("#outcome");
  await item("[data-outcome]").click();
  assert.match(await item("[data-later]").textContent(),/糖|sweet/);
  assert.match(await item("[data-inspected]").textContent(),/待发|draft/);
  await item("[data-outcome]").click();
  assert.match(await item("[data-later]").textContent(),/九月|September/);
  assert.match(await item("[data-inspected]").textContent(),/拦下|stopped/);
  assert.match(await item("[data-check-info]").textContent(),/ 1 .* 2 /);
  assert(!(await proof.innerText()).includes("什么滋味"));
  assert(!(await proof.innerText()).includes("How did it feel to get it"));
  await item("[data-outcome]").click();
  assert.equal(await item("[data-later]").textContent(),"");
  assert.equal(await proof.getAttribute("data-check-step"),"0");
  const count=item("[data-archive-count]"),note=item("[data-archive-text]");
  assert.match(await count.textContent(),/ 0 /);
  await item("[data-archive-show]").click();
  const quote=await note.textContent();
  assert(quote.length>5);
  assert.match(await count.textContent(),/ 1 /);
  await item("[data-archive-remove]").click();
  assert.match(await count.textContent(),/ 0 /);
  assert.equal(await note.textContent(),"");
  assert(!(await item("[data-archive]").innerText()).includes(quote));
  await item("[data-archive-reset]").click();
  assert(await item("[data-archive-show]").isVisible());
  const toggle=item("[data-river] button"),result=item("[data-photo-reply]");
  const first=await item("[data-photo-state]").innerText();
  assert.equal(await result.isVisible(),false);
  await toggle.click();
  assert(await result.isVisible());
  assert((await result.textContent()).length>5);
  assert.notEqual(await item("[data-photo-state]").innerText(),first);
  await toggle.click();
  assert.equal(await result.isVisible(),false);
  assert.equal(await result.textContent(),"");
  assert.equal(await item("[data-photo-state]").innerText(),first);
  const notes=item("details.year-code");
  assert(await notes.count()>=3);
  for(const block of await notes.all()){
    const summary=block.locator("summary").first();
    const start=await block.evaluate(el=>el.open);
    await summary.click();
    assert.equal(await block.evaluate(el=>el.open),!start);
    await summary.click();
  }
}

export async function checkScenarios(page){
  await checkYear(page);
  const scenes=["counseling","listening","coaching","growth"];
  for(const key of scenes){
    const tab=page.locator('[data-scene="'+key+'"]');
    const pane=page.locator("#case-"+key);
    await tab.click();
    assert.equal(await tab.getAttribute("aria-pressed"),"true");
    assert.equal(await page.locator("[data-pane]:visible").count(),1);
    const original=await pane.locator("li blockquote").allTextContents();
    const reply=pane.locator(".sample-reply");
    const firstReply=await reply.textContent();
    const remove=pane.locator("[data-withdraw]");
    assert.equal(original.length,2);
    await remove.click();
    assert.equal(await remove.getAttribute("aria-pressed"),"true");
    assert.equal(await pane.locator("li blockquote").first().textContent(),original[0]);
    assert(!(await pane.innerText()).includes(original[1]));
    assert.notEqual(await reply.textContent(),firstReply);
    assert.match(await pane.locator(".reason").textContent(),/失效|expired/);
    await remove.click();
    assert.deepEqual(await pane.locator("li blockquote").allTextContents(),original);
    assert.equal(await reply.textContent(),firstReply);
  }
  await page.locator("[data-scene]").first().click();
  for(const key of [1,2,3,0]){
    await page.locator("[data-next-stage]").click();
    assert.equal(await page.locator('.stage-tabs [aria-pressed=true]').getAttribute('data-stage'),String(key));
    assert.equal(await page.locator(".stage-text>div:visible").getAttribute("id"),"step-"+key);
    assert.equal(await page.locator("[data-field-count]").textContent(),await page.locator("#step-"+key).getAttribute("data-count"));
  }
}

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
      await checkScenarios(page);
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
