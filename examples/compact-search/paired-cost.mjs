// Exact history-only input cost on 24 *known* pairs. This measures packing,
// not search, speaker attribution, a model's answer or the total chat bill.
import {execFileSync} from "node:child_process";
import {strict as assert} from "node:assert";
import {writeFileSync} from "node:fs";
import {randomBytes} from "node:crypto";
import {openSQLiteStore} from "here-evidence-memory/sqlite";
import {createAgentMemory} from "here-evidence-memory/agent";
import {person,names,rows,stories,positions,ref,clock,keyFor} from "../which-story/fixture.mjs";
const [out]=process.argv.slice(2);
if(!out)throw Error("Expected a new aggregate output file");
const store=openSQLiteStore({filename:":memory:",key:randomBytes(32),layout:"compact"});
try{
  const memory=createAgentMemory({store,clock});
  const apps=names.map(product=>memory.forProduct({...person,product}));
  for(const app of apps)app.grant();
  for(const {product,...turn} of rows)assert.equal(apps[names.indexOf(product)].remember(turn),"ok");
  const reader=apps[1],prefs={language:"zh",format:"history",requireAll:true};
  const inputs=[];
  for(const [i,story] of stories.entries())for(const q of [story[3],story[5]]){
    const trace=reader.trace(q,{topic:keyFor(i),maxReads:2});
    assert.equal(trace.readCount,2);
    const message=reader.packet(trace,prefs);
    if(message.reason==="ready"){
      assert.deepEqual(message.evidence.map(ref),positions(i).slice(0,2).reverse().map(j=>ref(rows[j])));
      assert.equal(reader.cite(message,[1]).reason,"incomplete");
      assert.equal(reader.cite(message,[1,2]).reason,"resolved");
    }else assert.equal(message.text,"");
    const latest=reader.packet(trace,{...prefs,requireAll:false,maxQuotes:1});
    inputs.push({i,trace,message,latest});
  }
  // Simulate a separate, explicit "view the originals" tap on known stories.
  // No automatic retry, no changed speaker policy and no model call.
  const signedView=reader.conversation(()=>true);
  let withheld=0,reopened=0;
  for(const {trace,message,i} of inputs){
    if(message.reason==="ready")continue;
    assert.equal(trace.reason,"ambiguous");
    assert.equal(message.reason,"insufficient");
    withheld++;
    const view=signedView.originals(keyFor(i),{which:"all",maxReads:2});
    assert.equal(view.readCount,2);
    assert.equal(view.action,"show");
    assert.deepEqual(view.read(),positions(i).slice(0,2).map(j=>{
      const {product,at,text}=rows[j];return {product,at,text};
    }));
    reopened++;
  }
  signedView.close();
  const samples=[...new Set(inputs.flatMap(r=>[r.message.text,r.latest.text]).filter(Boolean))];
  const costs=JSON.parse(execFileSync(process.env.PYTHON??"python3",["-c",`
import sys,json,tiktoken
if tiktoken.__version__!="0.12.0": raise ValueError("Use tiktoken 0.12.0")
enc=tiktoken.get_encoding("o200k_base")
print(json.dumps([len(enc.encode_ordinary(s)) for s in json.load(sys.stdin)]))
`],{input:JSON.stringify(samples),encoding:"utf8"}));
  const lookup=new Map(samples.map((s,i)=>[s,costs[i]]));
  const count=s=>s?lookup.get(s):0;
  const summary=key=>{
    const sorted=inputs.map(r=>count(r[key].text)).filter(n=>n>0).sort((a,b)=>a-b);
    const pct=p=>sorted[Math.ceil(p*sorted.length)-1];
    return {sent:sorted.length,min:sorted[0],p50:pct(.5),p95:pct(.95),max:sorted.at(-1)};
  };
  const budgets=[32,48,56,60,62,64,72,80,96,128].map(maxTokens=>{
    const result={maxTokens,both:0,one:0,noRoom:0,withheld:0};
    for(const {trace,message} of inputs){
      let calls=0;
      const cap=reader.packet(trace,{...prefs,maxTokens,countTokens:s=>{calls++;return count(s);}});
      assert(calls<=1);
      if(cap.reason==="ready"){
        assert(cap.tokens<=maxTokens);
        assert.equal(cap.tokens,count(message.text));
        assert.equal(cap.text,message.text);
        if(cap.evidence.length===2)result.both++;
        else result.one++;
      }else{
        assert.equal(cap.text,"");
        if(cap.reason==="budget")result.noRoom++;
        else result.withheld++;
      }
    }
    assert.equal(result.one,0);
    assert.equal(result.both+result.noRoom+result.withheld,48);
    return result;
  });
  const example=inputs[8];
  assert.equal(example.i,4);
  const nightShift={one:count(example.latest.text),both:count(example.message.text)};
  assert.deepEqual(nightShift,{one:39,both:62});
  const result={scope:"24 known Chinese story pairs, two prompts per pair, fixed trusted topic, history-only input",
    vocabulary:"o200k_base",tiktoken:"0.12.0",messages:5000,queries:48,sourceReadsEach:2,
    latest:summary("latest"),complete:summary("message"),nightShift,budgets,
    explicitOriginals:{withheld,reopened,modelTokens:0}};
  writeFileSync(out,JSON.stringify(result,null,2)+"\n",{flag:"wx"});
  console.log(JSON.stringify(result));
}finally{store.close();}
