// Build a single offline HTML file. Its only data come from prepare.mjs.
import {buildSync} from "esbuild";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {decode} from "./engine.mjs";
import {labShape} from "./shared.mjs";
import {rows,stories,unknown} from "../which-story/fixture.mjs";
const file=s=>new URL(s,import.meta.url);
const read=name=>readFileSync(file(name),"utf8");
const html="../../site/downloads/meetanew-5000.html";
const [action,asset]=process.argv.slice(2);
if(action!=="--check"&&action!=="--write")throw Error("Use --check or --write [local fixture.gz]");
const data=asset?readFileSync(asset).toString("base64"):read(html)
  .match(/<script id="fixed" type="application\/octet-stream">([A-Za-z0-9+/=]+)<\/script>/u)?.[1];
assert(data);
const fixture=await decode(data);
assert.deepEqual(labShape(fixture.raw),rows.map(({factKey,...r})=>r));
assert.deepEqual(fixture.questions,stories.flatMap(s=>[s[3],s[5]]).concat(unknown));
assert.deepEqual(fixture.today,stories.map(s=>s[6]));
const hash=(s,format="hex")=>createHash("sha256").update(s).digest(format);
assert.equal(hash(Buffer.from(data,"base64")),"8d307c50d8e1b7d403d471a58c7ee2d83b8f352fb9fe248115f5471f1c21b52c",
  "Only the reviewed fictional artifact is allowed here. Evaluate a fresh build before replacing the pin.");
const result=buildSync({
  entryPoints:[fileURLToPath(file("browser.mjs"))],bundle:true,write:false,target:"es2022",format:"iife",
  platform:"browser",minify:true,charset:"utf8",metafile:true,legalComments:"none"
});
assert(!Object.values(result.metafile.outputs).some(x=>x.imports.length));
const code=result.outputFiles[0].text.trim();
assert(!/<\/script/iu.test(code));
const style=read("lab.css").replaceAll(/\r\n/g,"\n").trim();
const mark=read("../../site/brand/symbol.svg").replace('<svg ','<svg aria-hidden="true" ').trim();
const parts={
  fixed:data,code,mark,style,
  policy:"default-src 'none'; base-uri 'none'; object-src 'none'; connect-src 'none'; form-action 'none'; img-src 'none'; font-src 'none'; "+
    "style-src 'sha256-"+hash(style,"base64")+"'; script-src 'sha256-"+hash(code,"base64")+"'"
};
const content=read("template.html").replaceAll(/\r\n/g,"\n").replaceAll(/@@([a-z]+)@@/gu,(_,key)=>{
  assert(parts[key]);return parts[key];
});
if(action==="--check")assert(read(html)===content,"The self-contained demo is out of date");
else{
  mkdirSync(file("../../site/downloads/"),{recursive:true});
  writeFileSync(file(html),content);
}
console.log(Buffer.byteLength(content),hash(content));
