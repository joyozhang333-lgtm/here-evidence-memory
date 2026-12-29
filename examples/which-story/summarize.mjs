// Drop local timings, file sizes and randomized posting counts before comparison.
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { stories, positions, unknown } from "./fixture.mjs";
const src=JSON.parse(readFileSync(process.argv[2],"utf8"));
assert.equal(src.version,"0.6.4");
assert.deepEqual(src.trials.map(t=>t.n),[1000,5000]);
const output={version:src.version,inputsSha256:src.inputManifest,runnerSha256:src.runner,stories:stories.length,
  trials:src.trials.map(t=>{
    assert.equal(t.indexed,t.n);
    assert.equal(t.lines.length,3*stories.length);
    assert.equal(t.missing.length,unknown.length);
    assert.equal(t.cancelled,stories.length);
    const results={};
    // The literal lookup deliberately has a separate raw read budget. Report
    // it in the full run, not as a deterministic comparison between builds.
    for(const kind of ["cue","paraphrase","all"]){
      const {medianMs,medianScanned,medianSourceReads,medianOpenMsForHits,maxExtraReadsForHits,...counts}=t.scores[kind];
      results[kind]=counts;
    }
    for (const [i,story] of stories.entries()) {
      for (const [j,kind] of ["cue","paraphrase"].entries()){
        const line=t.lines[3*i+j], [a,b,c]=positions(i);
        assert.equal(line.q,story[j?5:3]);
        assert.equal(line.kind,kind);
        assert.equal(line.state,"ok");
        assert.equal(line.laterIncluded,line.ids.includes(b));
        assert.equal(line.bothIncluded,line.ids.includes(a)&&line.ids.includes(b));
        assert.equal(line.decoyFirst,line.ids[0]===c);
        assert.equal(line.automatic.both,line.relevantFirst);
        assert.equal(line.chosen.both,line.anyIncluded);
        assert.equal(line.chosen.both&&line.chosen.reads>8,false);
      }
    }
    const samples=[19,4,8,3].map(k=>{
      const cue=t.lines.find(x=>x.case===k&&x.kind==="cue");
      const [early,later,other]=positions(k-1);
      assert.deepEqual(cue.ids.slice(0,2),[other,early]);
      assert.equal(cue.ids.indexOf(later),k===19?3:-1);
      // Preserve the search order. The second step is a different lookup.
      return {case:k,ranks:cue.ids,afterSelection:[early,later]};
    });
    return {n:t.n,indexed:t.indexed,results,samples,
      missingQuestions:t.missing.length,unanswerableWithCandidates:t.unanswerableWithCandidates,
      supplementsWithHistory:t.supplementsWithHistory,explicitListenOrPrivateWithHistory:t.explicitListenOrPrivateWithHistory,
      cancelled:t.cancelled,boundaries:t.boundaries};
  })
};
process.stdout.write(JSON.stringify(output,null,2)+"\n");
