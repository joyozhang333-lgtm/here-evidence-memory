import {buildSync} from "esbuild";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
const compiled=buildSync({
  entryPoints:["content/inspector.js"],bundle:true,write:false,target:"es2022",
  format:"iife",platform:"browser",minify:true,charset:"utf8",metafile:true,legalComments:"none"
});
const script=compiled.outputFiles[0].text.trim();
if(/<\/script/iu.test(script)||Object.values(compiled.metafile.outputs).some(o=>o.imports.length))
  throw new Error("The offline inspector must remain self-contained");
const hash=body=>"'sha256-"+createHash("sha256").update(body).digest("base64")+"'";
const css=readFileSync("content/inspector.css","utf8").trim().replaceAll(/\r\n/gu,"\n");
const symbol=readFileSync("site/brand/symbol.svg","utf8").trim().replace(/^<svg/u,'<svg aria-hidden="true"');
const policy="default-src 'none'; base-uri 'none'; object-src 'none'; connect-src 'none'; form-action 'none'; img-src 'none'; font-src 'none'; style-src "+hash(css)+"; script-src "+hash(script);
export function inspector(lang){
  const t=(cn,en)=>lang==="zh"?cn:en;
  return `<!doctype html>
<html lang="${t("zh-Hans","en")}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="no-referrer">
<title>${t("知今 MeetAnew · 本地导入预览","MeetAnew · Local import preview")}</title>
<style>${css}</style>
</head>
<body>
<main>
<h1>${symbol}${t("在本机试一次","Try an import on this device")}</h1>
<p>${t("先用虚构样例，或从自己的导出文件里选几句。文件不上传，不连接账号。刷新后清空。","Try a fictional example or pick a few lines from an export. No upload or account connection. Reload to clear.")}</p>
<div class="actions">
<button type="button" id="sample" class="solid">${t("用示例试试","Try sample data")}</button>
<label id="file">${t("选择导出文件","Choose files")}<input aria-label="${t("选择 ZIP、JSON 或 JSONL 文件","Choose ZIP, JSON or JSONL files")}" type="file" id="history" multiple accept=".zip,.json,.jsonl,.ndjson,application/zip,application/json" autocomplete="off"></label>
<button id="clear" type="button">${t("清空","Clear")}</button>
</div>
<small>${t("每次只选自己同一次导出的文件。支持一个 ZIP、一组编号对话文件，或一份 JSON / JSONL。对话文件解压后合计最多 32 MiB。","Use one export from one account. Choose a ZIP, numbered conversation files together or one JSON / JSONL. Up to 32 MiB of uncompressed conversation data.")}</small>
<noscript>${t("请允许本地脚本运行。","Local JavaScript must be enabled.")}</noscript>
<div role="status" aria-atomic="true">
  <p id="status"></p>
  <p id="skip" hidden>${t("已跳过","Skipped")}　<span id="skips"></span></p>
  <p id="note"></p>
</div>
<section id="ready" hidden>
  <details id="narrow">
    <summary>${t("按关键词或日期挑选","Filter by words or date")}</summary>
    <div class="filters">
      <label>${t("原话里有","Contains")}<input id="phrase" type="search" maxlength="240" autocomplete="off" spellcheck="false" autocorrect="off" placeholder="${t("例如，火车","e.g. train")}"></label>
      <div class="dates">
        <label>${t("从这一天起","From")} · UTC<input id="start" type="date" autocomplete="off"></label>
        <label>${t("到这一天止","Through")} · UTC<input id="end" type="date" autocomplete="off"></label>
      </div>
      <p id="matching" role="status" aria-atomic="true"></p>
      <div class="actions"><button id="add" type="button"></button>
        <button id="unfilter" type="button">${t("取消筛选","Reset filter")}</button>
      </div>
    </div>
  </details>
  <div id="choices" hidden>
    <button id="review" type="button"></button>
    <button id="undo" type="button">${t("全部取消选择","Deselect all")}</button>
    <small id="outside" role="status"></small>
  </div>
  <div id="rows"></div>
  <div class="toolbar">
    <div id="pager">
      <button type="button" id="prior" aria-label="${t("上一页","Previous page")}">←</button>
      <span id="slice" aria-live="polite"></span>
      <button type="button" id="next" aria-label="${t("下一页","Next page")}">→</button>
    </div>
    <button type="button" class="solid" id="apply" disabled></button>
  </div>
</section>
<section id="find" hidden>
  <label for="q">${t("输入一句你想找回的话","Search the selected messages")}</label>
  <div class="search">
  <input id="q" type="search" autocomplete="off" autocorrect="off" maxlength="240" spellcheck="false" placeholder="${t("例如，外婆的火车票","e.g. Grandma’s train tickets")}">
  <button id="look" class="solid">${t("查找","Search")}</button></div>
  <div id="results" aria-live="polite"></div>
</section>
</main>
<script>${script}</script>
</body></html>`;
}
