import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createAgentMemory} from "here-evidence-memory/agent";
import {measurements,linear,checkLeads} from "../examples/support/features.mjs";
for(const language of ["en","zh"])test("published support experiment is opt-in, local and revocation-aware "+language,()=>{
  const params=JSON.parse(readFileSync(new URL("../examples/support/weights-"+language+".json",import.meta.url)));
  assert.equal(params.language,language);
  assert.equal(params.weights.length,8);
  const {light,cautious,strict}=params.thresholds;
  assert(light<=cautious&&cautious<=strict);
  assert(Number.isFinite(linear(measurements("",[]),params)));
  const owner={tenantId:"test",userId:"user",product:"journal"};
  const app=createAgentMemory().forProduct(owner);app.grant();
  const q=language==="zh"?"修表铺的工作台":"workbench in the repair shop";
  const source=language==="zh"?"我把修表铺的工作台搬回家了。":"The workbench in the repair shop came home with me.";
  assert.equal(checkLeads(app,q,app.findSessions(q),params),"ask");
  app.remember({sessionId:"demo",turnId:"one",text:source});
  const lead=app.findSessions(q);
  const features=measurements(q,[source]);
  assert.equal(features.length,8);
  assert(features.every(x=>Number.isFinite(x)&&x>=0&&x<=1));
  for(const mode of ["light","cautious","strict"])
    assert.equal(checkLeads(app,q,lead,params,mode),linear(features,params)>=params.thresholds[mode]?"review":"ask");
  assert.throws(()=>checkLeads(app,q,lead,params,"missing"),/Unknown/);
  assert.throws(()=>linear(features,{...params,bias:Infinity}),/Invalid/);
  app.revoke();
  assert.equal(checkLeads(app,q,lead,params),"stale");
});
