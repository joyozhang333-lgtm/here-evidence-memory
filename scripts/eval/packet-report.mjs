// Combine only aggregate reproducible runs. No questions, messages or IDs.
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {strict as assert} from "node:assert";

const folder=process.argv[2];
if(!folder)throw Error("Pass the directory holding all 16 reports");
const summary={
  sdk:"0.6.1",encoder:["o200k_base","0.12.0"],limit:5,maxBytes:1000000,
  fixture:"Same pinned LongMemEval-S cleaned English and overlapping Chinese translation as verification.json",
  protocol:"https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.1/docs/longmemeval.md#whole-quote-budgets",
  note:"Deliberately admits all available leads for a context stress test. No generation or factual verification. Token costs include empty packets, the memory instruction, dates and full quotes, excluding host instructions, questions and answers.",
  metrics:{
    sourceAll:"All required conversations found among five leads before review, denominator supported.",
    sourceAllTurns:"At least one labeled user turn in every required session among five leads, denominator fullyLabeled.",
    all:"All required conversations in the final packet, denominator supported.",
    allTurns:"One labeled user turn in every required session in the final packet, denominator fullyLabeled.",
    turn:"At least one labeled user turn in the packet, denominator labeled.",
    unsupportedEmpty:"Questions without a supported answer that receive no packet. Lower counts mean more leads to review.",
    skippedTop:"Supported queries that receive a packet without their first lead."
  },
  plans:"Default is 512 bytes and three quotes. Labeled includes usage labels. History uses compact dates and marks every entry as past. Keep requires the leading quote. First limits the number of quotes. Adaptive is an optional 384-token policy. E5 replays cached similarities for up to 16 local candidates.",
  runs:[]
};
for(const split of ["dev","holdout"])for(const language of ["en","zh"]){
  const expected=split==="dev"?(language==="en"?[105,7,92]:[99,7,88]):language==="en"?[365,23,295]:[342,22,277];
  for(const mode of ["lex","e5"])for(const n of [1,2]){
    const report=JSON.parse(readFileSync(join(folder,[language,mode,n,split].join("-")+".json")));
    assert.deepEqual([report.language,report.split,report.turnsPerSession,report.method],
        [language,split,n,mode==="lex"?"lexical":"e5-cached-16"]);
    assert.deepEqual(report.encoder,summary.encoder);
    assert.deepEqual([report.supported,report.unsupported,report.fullyLabeled],expected);
    assert(report.sourceAll<=report.supported&&report.sourceAllTurns<=report.fullyLabeled);
    for(const [key,row] of Object.entries(report.plans)){
      const budget=/^(?:history|labeled)(?:Keep)?(\d+)$/u.exec(key);
      if(budget)assert(row.tokens.max<=Number(budget[1]));
      if(key.includes("Keep")||key==="adaptive")assert.equal(row.skippedTop,0);
      if(key==="adaptive")assert(row.tokens.max<=384);
      assert(row.all<=report.sourceAll&&row.allTurns<=report.sourceAllTurns&&row.allTurns<=row.all);
      assert(row.turn<=report.sourceTurn&&row.unsupportedEmpty<=report.unsupported);
    }
    summary.runs.push(report);
  }
}
console.log(JSON.stringify(summary));
