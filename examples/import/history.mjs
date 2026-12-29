#!/usr/bin/env node
// Trusted local operator example. Never expose this process as a public upload route.
import {readFileSync,statSync} from "node:fs";
import {createHash} from "node:crypto";
import {createAgentMemory} from "here-evidence-memory/agent";
import {openSQLiteStore} from "here-evidence-memory/sqlite";
const [action,format,input,approval,...extra]=process.argv.slice(2);
const env=process.env;
const hex=env.MEMORY_KEY_HEX;
function run(){
  if(!hex||!/^[0-9a-f]{64}$/iu.test(hex)||!env.MEMORY_DB||!env.MEMORY_TENANT||!env.MEMORY_ACCOUNT||
      !env.MEMORY_PRODUCT||!env.MEMORY_SPACE)throw Error();
  if(!["preview","apply"].includes(action)||!format||!input||extra.length||
      (action==="preview"?approval!==undefined:!approval))throw Error();
  // This example intentionally cannot grant permission, even in preview mode.
  if(!statSync(env.MEMORY_DB).isFile()||!statSync(input).isFile())throw Error();
  const store=openSQLiteStore({filename:env.MEMORY_DB,key:Buffer.from(hex,"hex")});
  try{
    const memory=createAgentMemory({store});
    const owner={tenantId:env.MEMORY_TENANT,userId:env.MEMORY_ACCOUNT,space:env.MEMORY_SPACE,product:env.MEMORY_PRODUCT};
    const writer=memory.forProduct(owner);
    if(!writer.status().enabled)return {state:"disabled"};
    const bytes=readFileSync(input);
    const source=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
    const report=writer.previewImport(source,{format});
    if(report.state!=="ready")return report;
    // Detect a changed file, target, eligibility or revision. This is a review
    // checksum, not a login, signature, secret or proof of consent.
    const checksum=createHash("sha256").update(JSON.stringify(["import-v1",owner,format,report]))
      .update(bytes).digest("hex");
    if(action==="preview")return {...report,checksum};
    if(approval!==checksum)return {state:"preview-changed"};
    return writer.commitImport(report);
  }finally{store.close();}
}
try{
  const result=run();
  console.log(JSON.stringify(result));
  if(!["ok","ready"].includes(result.state))process.exitCode=2;
}catch{
  console.error("Import unavailable. Check the approved account, database, format and input. No raw messages were logged.");
  process.exitCode=1;
}
