import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

const source=path=>new URL("../examples/continuity/"+path,import.meta.url);
const read=path=>JSON.parse(readFileSync(source(path),"utf8"));
const observed=read("observed.json"),scale=read("scale.json"),reader=read("review.json");

test("published trials identify their inputs and give the same numbers as the downloadable data",()=>{
  assert.equal(observed.version,scale.version);
  for(const [name,data] of [["continuity",observed],["continuity-scale",scale]]){
    assert.deepEqual(read("../../site/benchmarks/"+name+".json"),data);
    for(const [file,expected] of Object.entries(data.files)){
      // Keep old results readable if a later release changes the runtime.
      if(file.startsWith("../../")&&read("../../package.json").version!==data.version)continue;
      assert.equal(createHash("sha256").update(readFileSync(source(file))).digest("hex"),expected,file);
    }
  }
});

test("unlabeled and confirmed-link retrieval have separate denominators, losses and unsupported controls",()=>{
  assert.equal(observed.results.length,6);
  assert.equal(observed.assisted.length,12);
  let supported=0,unsupported=0,complete=0;
  for(const row of observed.results){
    assert.equal(row.provided,5000);
    assert.equal(row.pairQuestions,row.stories*2);
    supported+=row.pairQuestions;
    unsupported+=row.combined.unanswerable;
    complete+=row.combined.complete;
    for(const mode of ["base","diverse","speaker","combined"]){
      const m=row[mode];
      assert.equal(m.complete,row.base.complete+m.gained-m.lost);
      assert.equal(m.complete,m.cue+m.paraphrase);
      assert(m.complete<=m.any&&m.any<=row.pairQuestions);
      assert(m.maxReads<=12);
      assert(m.unanswerableWithLeads<=m.unanswerable);
    }
    const arms=observed.assisted.filter(r=>r.background===row.background&&r.description===row.description);
    assert.deepEqual(arms.map(r=>r.dense),[false,true]);
    for(const r of arms){
      assert.equal(r.pairQuestions,row.pairQuestions);
      assert.equal(r.noAnswer,row.combined.unanswerable);
      assert(r.first<=r.any&&r.any<=r.either&&r.either<=row.pairQuestions);
      assert(r.seeds<=r.either&&r.readMax<=12);
      assert(r.unrelated<=r.anyOther&&r.unsupportedWithCandidates<=r.noAnswer);
    }
  }
  assert.deepEqual(reader.groups,{both:complete,incomplete:supported-complete,unsupported});
  for(const {passed} of Object.values(reader.checks)){
    for(const [label,n] of Object.entries(passed))assert(n<=reader.groups[label]);
  }
});

test("scale measurements have real run counts, medians and bounded reads on the recorded task",()=>{
  for(const {observations,medians,contract:c,lang,records} of scale.rows){
    assert.equal(observations.length,scale.trials);
    for(const [k,m] of Object.entries(medians)){
      const sorted=observations.map(o=>o[k]).sort((a,b)=>a-b);
      assert(sorted.every(v=>Number.isFinite(v)&&v>0));
      assert.equal(m,(sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2);
    }
    assert.deepEqual([c.lang,c.records,c.apps,c.topics],[lang,records,3,2]);
    assert.deepEqual([c.guardReads,c.compareReads,c.linkedReads,c.ownerReads,c.automaticReads],[1,4,3,1,0]);
    assert(c.correctedDraftStopped&&c.oldPromptStopped&&c.otherAccountBlocked&&c.logoutAndReopen&&c.revokedViewBlocked);
    assert.equal(c.unknownOutcome,"empty");
    assert.equal(c.repeatInserted,0);
  }
});
