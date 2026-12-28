// Rebuild the public report from anonymous counters only. Never copy score caches or text.
import {readFileSync} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
const directory=process.argv[2];
const load=file=>JSON.parse(readFileSync(join(directory,file+".json"),"utf8"));
const report={
  version:"0.5.0",method:"https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.5.0/docs/longmemeval.md",
  english:load("en-holdout"),translated:load("zh-holdout"),
  englishQuestions:load("zh-passages-en"),chineseQuestions:load("en-passages-zh"),
  life:load("life-enriched"),
  development:{english:load("en-dev"),translated:load("zh-dev"),
    englishQuestions:load("zh-passages-en-dev"),chineseQuestions:load("en-passages-zh-dev")},
  storage:{node:"24.14.0",indexed:load("final-fast"),scanned:load("final-scan")}
};
for(const [input,source,language,size] of [
  [report.english,"en","en",388],[report.translated,"zh","zh",364],
  [report.englishQuestions,"zh","en",364],[report.chineseQuestions,"en","zh",364],
  [report.development.englishQuestions,"zh","en",106],[report.development.chineseQuestions,"en","zh",106],
  [report.development.english,"en","en",112],[report.development.translated,"zh","zh",106]
]){
  assert.deepEqual([input.corpus,input.language,input.questions,input.split],[source,language,size,size<200?"dev":"holdout"]);
  assert.equal(input.answerable+input.abstention,input.questions);
  for(const r of Object.values(input.systems)){
    assert.equal(r.queries,input.answerable);
    assert(r.turn5<=r.withUserLabels&&r.withUserLabels<=r.queries);
    assert(r.all5<=r.any5&&r.top1<=r.any5&&r.any5<=r.queries);
    assert(r.abstentionEmpty<=input.abstention);
  }
  for(const [k,r] of Object.entries(input.pairedAll5)){
    assert.equal(r.bothHit+r.bothMiss+r.gain+r.loss,input.answerable);
    assert.equal(r.gain-r.loss,input.systems[k].all5-input.systems.previous.all5);
  }
}
for(const x of [report.storage.indexed,report.storage.scanned]){
  assert.deepEqual([x.isolation,x.erasure,x.iterations],["ok","ok",7]);
  assert.deepEqual(x.results.map(r=>r.turns),[1000,5000,20000,100000]);
  for(const row of x.results)assert.equal(row.medianMs,[...row.warmMs].sort((a,b)=>a-b)[3]);
}
assert.equal(report.storage.indexed.topicIndex,true);
assert.equal(report.storage.scanned.topicIndex,false);
for(const obj of [report.english,report.translated,report.englishQuestions,report.chineseQuestions,report.life,report.development,report.storage]){
  JSON.stringify(obj,(key,value)=>{
    assert(/^[\w-]*$/.test(key));
    if(typeof value==="string")assert(["en","zh","dev","holdout","ok","24.14.0"].includes(value));
    return value;
  });
}
console.log(JSON.stringify(report,null,2));
