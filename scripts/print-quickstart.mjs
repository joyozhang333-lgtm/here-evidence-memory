// Optional editorial export. Run from the repository root on a workstation
// with Chromium and Chinese fonts installed. Release PDFs are pinned assets.
import {chromium} from "playwright";
import {mkdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
import {documentFor} from "../content/quickstart.mjs";

const out=process.argv[2];
if(!out)throw Error("Supply a new folder for the HTML and PDF proofs");
mkdirSync(out);
const browser=await chromium.launch();
try {
  for(const lang of ["zh","en"]){
    const file=join(out,"timeply-"+lang),body=documentFor(lang);
    assert(!/NaN|undefined|\u0000|\[object Object\]/.test(body));
    const page=await browser.newPage({offline:true,locale:lang==="zh"?"zh-CN":"en-US"});
    await page.emulateMedia({media:"print"});
    await page.setContent(body,{waitUntil:"load"});
    const stats=await page.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all(Array.from(document.images,i=>i.decode()));
      return Array.from(document.querySelectorAll("section"),el=>{
        const main=el.querySelector("main").getBoundingClientRect();
        const foot=el.querySelector("footer").getBoundingClientRect();
        return {
          space:Math.floor(foot.top-main.bottom),
          spill:Math.ceil(foot.bottom-el.getBoundingClientRect().bottom+39),
          extra:Math.max(...Array.from(el.querySelectorAll("*"),node=>node.scrollWidth-node.clientWidth))
        };
      });
    });
    console.log(lang,stats.map(s=>s.space+"/"+s.spill+"/"+s.extra).join(" "));
    assert.equal(stats.length,8);
    assert(stats.every(s=>s.space>=14&&s.spill<=1&&s.extra<2),"Review page fit and typography");
    writeFileSync(file+".html",body,{flag:"wx"});
    await page.pdf({path:file+".pdf",format:"A4",preferCSSPageSize:true,printBackground:true,tagged:true,outline:true});
    await page.close();
  }
} finally {await browser.close()}
