// Read only named aggregate fields, never individual histories, model output,
// local paths or question IDs. See docs/longmemeval.md.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
const folder=process.argv[2];
if(!folder)throw Error("Pass a scratch directory with rerank/ and support/ summaries");
const get=key=>JSON.parse(readFileSync(join(folder,key+".json"),"utf8"));
const counts=(input,keys)=>Object.fromEntries(keys.split(" ").map(k=>{
  assert(Number.isSafeInteger(input[k])&&input[k]>=0,k);
  return [k,input[k]];
}));
const size="supported unsupported labeled passages passageBytes sourcesScored bytesScored largestBatch bound";
const labels="top1 any5 all5 turn5 noLead empty";
function merge(language,split,expected){
  const control=get("rerank/"+language+"-"+split);
  const support=get("support/"+language+"-"+split);
  const n=counts(control,size);
  assert.equal(control.language,language);
  assert.equal(control.split,split);
  assert.deepEqual([n.supported,n.unsupported,n.labeled],expected);
  assert.deepEqual([support.language,support.mode,support.supported,support.unsupported,support.removed],
    [language,split,n.supported,n.unsupported,n.supported]);
  assert(n.largestBatch<=n.bound&&n.bound===16);
  assert(n.sourcesScored<=n.bound*(n.supported+n.unsupported)&&n.sourcesScored<=n.passages);
  assert(n.bytesScored<=n.passageBytes);
  function grade(src,method){
    const result=counts(src.rankings[method],labels);
    assert(result.top1<=result.any5&&result.all5<=result.any5&&result.any5<=n.supported);
    assert(result.noLead<=n.unsupported&&result.turn5<=n.labeled);
    if(method!=="local"){
      const pair=counts(src.paired[method],"gains losses");
      assert.equal(result.all5-control.rankings.local.all5,pair.gains-pair.losses);
      return {...result,...pair};
    }
    return result;
  }
  const retrieval={};
  for(const k of ["local","bounded","full"])retrieval[k]=grade(control,k);
  const screening={};
  for(const k of ["search","details","light","lightWithDetails","cautious","cautiousWithDetails","strict","strictWithDetails"]){
    const result=counts(support.methods[k],"all5 any5 noLead removedEmpty lostAll supportedEmpty");
    assert(result.all5<=result.any5&&result.any5<=n.supported);
    assert.equal(result.all5+result.lostAll,retrieval.local.all5);
    assert(result.supportedEmpty<=n.supported&&result.noLead<=n.unsupported&&result.removedEmpty<=n.supported);
    screening[k]=result;
  }
  for(const key of ["all5","any5","noLead"])assert.equal(screening.search[key],retrieval.local[key]);
  const cpu={};
  for(const name of split==="holdout"?["cpu","grouped"]:["dev-grouped"]){
    const run=get("rerank/"+language+"-"+name);
    assert.deepEqual(counts(run,size),n);
    assert.deepEqual([run.language,run.split],[language,split]);
    for(const key of ["local","bounded","full"])assert.deepEqual(grade(run,key),retrieval[key]);
    const {first,p50,p95}=run.runtimeMs;
    assert.equal(run.runtimeMs.n,n.supported+n.unsupported);
    assert([first,p50,p95].every(v=>Number.isFinite(v)&&v>0)&&p50<=p95);
    const grouped=name.endsWith("grouped");
    assert.equal(run.byLength??false,grouped);
    cpu[grouped?"grouped":"single"]={...grade(run,"localModel"),runtimeMs:{first,p50,p95,n:run.runtimeMs.n}};
  }
  return {...n,retrieval,cpu,screening};
}
const result={sdk:"0.6.0",fixture:"LongMemEval-S cleaned, overlapping English and Chinese translation",
  metric:"All labeled sessions in the first five, user turns only. No answer generation.",
  encoder:"multilingual-e5-small quantized CPU, 2 intra-op threads, 256 tokens",
  en:{dev:merge("en","dev",[105,7,98]),holdout:merge("en","holdout",[365,23,321])},
  zh:{dev:merge("zh","dev",[99,7,93]),holdout:merge("zh","holdout",[342,22,301])}};
console.log(JSON.stringify(result,null,2));
