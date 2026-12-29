// Only the four fictional preview payloads. No user input goes to Python.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync} from "node:fs";
import {createAgentMemory,createMemoryStore} from "../dist/agent.js";
import {tonight} from "../site/tonight.js";
const lines=[];
for(const lang of ["zh","en"])for(const step of ["journal","read"]){
  const story=tonight(opts=>createAgentMemory({...opts,store:createMemoryStore({topicIndex:true})}),lang);
  const rows=story.act(step).rows;
  const text=story.preview(1024,()=>1).text;
  const quotes=text.split("\n").slice(1).map(line=>JSON.parse(line)[2]);
  assert.deepEqual(quotes,rows.map(row=>row.text).reverse());
  lines.push(text);
  story.endSession();
}
assert.equal(new Set(lines).size,4);
const costs=JSON.parse(execFileSync(process.env.PYTHON??"python3",["-c",`
import json,sys,tiktoken
if tiktoken.__version__!="0.12.0": raise ValueError("Use tiktoken 0.12.0")
enc=tiktoken.get_encoding("o200k_base")
print(json.dumps([len(enc.encode_ordinary(x)) for x in json.load(sys.stdin)]))
`],{input:JSON.stringify(lines),encoding:"utf8"}));
const file="content/night-input.json";
const payload=JSON.stringify(lines.map((t,i)=>[t,costs[i]]),null,2)+"\n";
if(process.argv.includes("--write"))writeFileSync(file,payload);
else assert.equal(readFileSync(file,"utf8"),payload);
console.log("o200k_base, zh and en, writing then reading:",costs);
