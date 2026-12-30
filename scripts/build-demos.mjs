// Keep both language demos usable from file://. They share the landing page,
// engine and worker code with the website. Only resource loading differs.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {extname,resolve} from "node:path";
import {build} from "esbuild";

const host="https://joyozhang333-lgtm.github.io/here-evidence-memory/";
const entries=["nav","controls","story","journal"];
const web=file=>readFileSync("site/"+file,"utf8");
const mime={".svg":"image/svg+xml",".webp":"image/webp"};

function inline(file){
  const name=file.replace(/^\.\.?\//u,"");
  assert.match(name,/^(?:brand\/)?[\w-]+\.(svg|webp)$/u);
  return "data:"+mime[extname(name)]+";base64,"+readFileSync("site/"+name).toString("base64");
}

async function bundle(modules,worker){
  const result=await build({
    stdin:{
      contents:modules.map(name=>'import "./'+name+'.js";').join("\n"),
      resolveDir:resolve("site"),sourcefile:"demo-entry.js"
    },
    // The SDK's sideEffects allowlist does not cover browser entrypoints.
    ignoreAnnotations:true,write:false,metafile:true,bundle:true,minify:true,
    target:"es2022",platform:"browser",format:"iife",charset:"utf8",legalComments:"none",
    plugins:[{name:"standalone",setup(b){
      b.onResolve({filter:/^\.\/agent\.js$/},()=>({path:resolve("dist/agent.js")}));
      b.onLoad({filter:/[\\/]create-worker\.js$/},()=>{
        assert(worker?.includes("onmessage"));
        // One URL per document. The browser releases it when the document unloads.
        return {contents:`
          const url=URL.createObjectURL(new Blob([${JSON.stringify(worker)}],{type:"text/javascript"}));
          export function createSearchWorker(){return new Worker(url)}
        `};
      });
    }}]
  });
  assert.equal(result.outputFiles.length,1);
  for(const value of Object.values(result.metafile.outputs))assert.equal(value.imports.length,0);
  return result.outputFiles[0].text;
}

export async function buildDemos(put){
  const worker=await bundle(["story-worker"]);
  const js=await bundle(entries,worker);
  // Use the existing image for the selected records instead of embedding it twice.
  const start='document.documentElement.style.setProperty("--offline-axis","url("+document.querySelector(".strip img").src+")");\n';
  const body=start+js.replace(/<\/script/giu,"<\\/script").replaceAll("\r\n","\n");
  const digest=createHash("sha256").update(body).digest("base64");
  const policy="default-src 'none'; script-src 'sha256-"+digest+"'; worker-src blob:; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
  const styles=web("timeply.css")+"\n"+web("instrument.css").replaceAll("url(brand/axis.webp)","var(--offline-axis)");
  const license=readFileSync("LICENSE","utf8");
  for(const lang of ["zh","en"]){
    const zh=lang==="zh",url=host+(zh?"zh/":"");
    const markup=web((zh?"zh/":"")+"index.html");
    const scripts=[...markup.matchAll(/<script type="module" src="(?:\.\.?\/)?([\w-]+)\.js"><\/script>/gu)].map(v=>v[1]);
    assert.deepEqual(scripts,entries);
    const title=zh?"忆序 Timeply · 离线体验":"Timeply · Offline demo";
    const bar=zh?"离线体验 · 在这台设备上运行。打开官网与文档需要联网。":
      "Offline demo · This example runs here. Website and documentation links require internet access.";
    const head=`<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="${policy}">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <meta name="referrer" content="no-referrer">
  <title>${title}</title>
  <link rel="canonical" href="${url}">
  <link rel="icon" href="${inline("mark.svg")}">
  <style>
${styles}
.local-info{color:var(--secondary,#515762);font-size:13px;text-align:center;margin:16px auto;width:min(90%,880px);line-height:1.6}
  </style>
</head>`;
    const page=markup.replace(/<head>[\s\S]*?<\/head>/u,()=>head)
      .replace(/<img\b[^>]*>/gu,tag=>tag.replace(/src="([^"]+)"/gu,(_,source)=>'src="'+inline(source)+'"'))
      .replace(/<a\b[^>]*>/gu,tag=>tag.replace(/href="([^"]+)"/gu,(_,to)=>{
        if(to.startsWith("#"))return 'href="'+to+'"';
        const dest=new URL(to,url);
        assert.equal(dest.protocol,"https:");
        return 'href="'+(dest.href===url?"#top":dest.href)+'"';
      }))
      .replace(/<a [^>]* data-standalone>[^<]+<\/a>/u,()=>`<a href="${url}">${zh?"打开官网 ↗":"Open website ↗"}</a>`)
      .replace("</header>",()=>`</header><aside class="local-info">${bar}</aside>`)
      .replace("</body>",()=>"\n<!--\n"+license+"\n-->\n<script>"+body+"</script>\n</body>");
    assert(!page.includes("<script type=")&&!page.includes("data-standalone"));
    assert(!/<(?:script|img|source)\b[^>]*\bsrc="(?!data:)/iu.test(page));
    assert(!page.includes("url(brand/"));
    assert(Buffer.byteLength(page)<750000);
    put("downloads/timeply-"+lang+".html",page);
  }
}
