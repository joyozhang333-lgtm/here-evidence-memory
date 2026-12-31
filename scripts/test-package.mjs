import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { exercise, testBrowser } from "./test-browser.mjs";

const root = process.cwd();
const temporary = mkdtempSync(join(root, ".package-test-"));
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
try {
  execFileSync(npm, ["run", "build"], { cwd: root, stdio: "inherit" });
  const packed = JSON.parse(execFileSync(npm, ["pack", "--json", "--ignore-scripts", "--pack-destination", temporary], { cwd: root, encoding: "utf8" }))[0];
  assert.deepEqual(packed.files.map(file => file.path).sort(), [
    "LICENSE", "README.md", "package.json", "dist/index.js", "dist/index.cjs", "dist/index.d.ts",
    "SECURITY.md", "README.zh-CN.md", "docs/agent.md", "docs/continuity.md", "docs/originals.md", "docs/quotes.md", "docs/local-finder.md", "docs/compact-zh.md", "docs/growth.md", "docs/sqlite.md", "docs/import.md", "docs/cost.md", "docs/benchmark.md", "docs/longmemeval.md", "docs/source-comparison.md", "docs/evidence.zh-CN.md",
    "adapters/directory.mjs", "adapters/sqlite.mjs", "adapters/sqlite.d.mts", "dist/agent.cjs", "dist/agent.js",
    "dist/agent.d.ts", "dist/agent.d.cts", "dist/packing.d.ts", "dist/packing.d.cts", "dist/finder.d.ts", "dist/finder.d.cts", "dist/rank.d.ts", "dist/rank.d.cts",
    "dist/retrieval.d.ts", "dist/retrieval.d.cts", "dist/backfill.d.ts", "dist/backfill.d.cts", "dist/trail.d.ts", "dist/trail.d.cts", "dist/screen.d.ts", "dist/screen.d.cts", "dist/packet.d.ts", "dist/packet.d.cts", "dist/history.d.ts", "dist/history.d.cts", "dist/trace.d.ts", "dist/trace.d.cts",
    "dist/index.d.cts", "dist/here-evidence-memory.iife.js",
  ].sort());
  const consumer = join(temporary, "consumer");
  mkdirSync(consumer);
  writeFileSync(join(consumer, "package.json"), JSON.stringify({ name: "synthetic-memory-consumer", private: true, type: "module" }));
  execFileSync(npm, ["install", join(temporary, packed.filename), "--ignore-scripts", "--no-audit", "--no-fund", "--package-lock=false", "--offline"], { cwd: consumer, stdio: "inherit" });
  for(const readme of ["README.md","README.zh-CN.md"]){
    const markdown=readFileSync(join(consumer,"node_modules/here-evidence-memory",readme),"utf8");
    const examples=[...markdown.matchAll(/\x60{3}js\n([\s\S]+?)\x60{3}/gu)].map(m=>m[1]);
    assert.equal(examples.length,2,"review README examples");
    execFileSync(process.execPath,["--input-type=module","-e",examples.join("\n")+
      '\nif(!quote || tutor.isCurrent(result) || packet.evidence.length!==2 || !packet.text) throw Error("Broken README example")'],
      {cwd:consumer,stdio:"pipe"});
  }
  const example = `
import { retrieveEvidence, verifyEvidence, formatEvidenceContext, isSourceEligible, EVIDENCE_MEMORY_VERSION } from 'here-evidence-memory';
const source = { id: 'synthetic-message', ownerId: 'synthetic-owner', sessionId: 'synthetic-session', role: 'user', text: '今天我想谈工作边界。', observedAt: '2026-01-01T00:00:00.000Z' };
const options = { ownerId: source.ownerId, query: '工作边界', now: '2026-02-01T00:00:00.000Z' };
const result = retrieveEvidence([source], options);
if (EVIDENCE_MEMORY_VERSION !== '0.7.0-rc.4' || result.evidence.length !== 1 || !isSourceEligible(source, options) || !verifyEvidence(result.evidence[0], source, options) || !formatEvidenceContext(result).includes(source.id)) throw new Error('Packed ESM consumer failed');
`;
  execFileSync(process.execPath, ["--input-type=module", "-e", example], { cwd: consumer, stdio: "inherit" });
  const run = `const exercise = ${exercise.toString()}; exercise(HEM);`;
  execFileSync(process.execPath, ["--input-type=module", "-e", `import * as HEM from 'here-evidence-memory'; ${run}`], { cwd: consumer, stdio: "inherit" });
  execFileSync(process.execPath, ["--input-type=commonjs", "-e", `const HEM = require('here-evidence-memory'); ${run}`], { cwd: consumer, stdio: "inherit" });
  const exerciseAgent = `
let time=Date.UTC(2026,0,1);
if (timeFocus("起初怎么想的？")!=="first" || timeFocus("What is my latest decision?")!=="latest")
  throw Error("Packed time hint failed");
const memory=createAgentMemory({clock:()=>time,store:typeof store==="undefined"?createMemoryStore({topicIndex:true}):store});
const owner = {tenantId:'example', userId:'member', product:'planner'};
const planner = memory.forProduct(owner);
const tutor = memory.forProduct({...owner, product:'tutor'});
planner.grant(); tutor.grant();
planner.remember({sessionId:'s',turnId:'t',text:'I brought the watercolor notebook.'});
if (tutor.recall('watercolor').evidence[0]?.product !== 'planner') throw Error("Agent bundle failed");
const exact=tutor.findQuotes("Which notebook?",{containing:["notebook","watercolor"]});
if (exact.evidence[0]?.turnId!=="t"||typeof tutor.reviewAdjacent!=="function")throw Error("Packed quote search failed");
const sources=tutor.findSessions('watercolor');
if (tutor.nextOriginal(sources,0,{signedIn:()=>true,nextUserTurn:()=>null}).state!=="refine")
  throw Error("Packed next original accepted an unknown sequence");
memory.confirmTopic(owner,sources,[0],'art');
const originals=tutor.conversation(()=>true).originals('art',{maxReads:8});
if(originals.read()?.[0]?.text!=='I brought the watercolor notebook.') throw Error("Packed original viewer failed");
const brief=tutor.brief('watercolor',{topics:['art']});
if (tutor.isCurrent(sources)||brief.threads.length!==1||!tutor.context(brief,'zh').includes('watercolor')) throw Error("Packed memory timeline failed");
const finder=tutor.localFinder({products:["planner"],dimensions:2,encode:({texts})=>texts.map(()=>[1,0]),isActive:()=>true});
finder.close();
const erased=memory.forgetTopic(owner,'art',brief.revision);
if (!erased||tutor.context(brief)!==''||tutor.trace('watercolor',{topic:'art'}).next!=='abstain')throw Error("Packed topic erasure failed");
// The erased-through timestamp includes its own millisecond. Do not rely on wall-clock speed.
planner.remember({sessionId:'same-ms',turnId:'test',text:'I decided to take a lesson.',factKey:'edge'});
if(tutor.trace('lesson',{topic:'edge'}).reason!=='erased')throw Error("Packed erasure boundary failed");
time+=1;
planner.remember({sessionId:'next',turnId:'decision',text:'I decided to join the class.',factKey:'class'});
const plan=tutor.trace('class',{topic:'class',questionKind:'decision'});
const event=tutor.trace('class',{topic:'class',questionKind:'outcome'});
if(plan.next!=='use-latest'||event.next!=='check-now'||event.evidence[0]?.text!==plan.evidence[0]?.text)throw Error("Packed evidence check failed");
const signedIn=()=>true,topic="night";
const picks=["我想睡前读十分钟书。","后来换了夜班，我想先停一阵。"].map((text,i)=>{
  const address={sessionId:"night",turnId:String(i),at:++time};
  (i?tutor:planner).remember({...address,text});
  return {...address,product:i?"tutor":"planner"};
}).map(address=>({receipt:tutor.revisit(address,{signedIn}),index:0}));
memory.confirmConnection(owner,picks,{topic,signedIn});
const view=tutor.conversation(signedIn).originals(topic,{which:"all",maxReads:2});
if(view.read()?.length!==2||view.readCount!==2)throw Error("Packed cross-product connection failed");
const question=tutor.trace("以前睡前想读书，后来呢？",{topic,maxReads:2});
const both=tutor.packet(question,{requireAll:true,language:"zh",format:"history"});
if(both.evidence.length!==2||tutor.cite(both,[1]).reason!=="incomplete"||
    tutor.cite(both,[1,2]).reason!=="resolved"||
    tutor.packet(question,{requireAll:true,maxQuotes:1}).reason!=="budget")
  throw Error("Packed citation coverage failed");
`;
  for (const [type, setup] of [
    ["module", "import {createAgentMemory,createMemoryStore,timeFocus} from 'here-evidence-memory/agent';"],
    ["commonjs", "const {createAgentMemory,createMemoryStore,timeFocus}=require('here-evidence-memory/agent');"],
  ]) execFileSync(process.execPath, ["--input-type="+type, "-e", setup+exerciseAgent], {cwd:consumer,stdio:"inherit"});
  if (Number(process.versions.node.split('.')[0]) >= 22 && process.getBuiltinModule?.("node:sqlite")) {
    execFileSync(process.execPath, ["--input-type=module","-e", `
import {openSQLiteStore} from 'here-evidence-memory/sqlite';
import {createAgentMemory,createMemoryStore,timeFocus} from 'here-evidence-memory/agent';
import {randomBytes} from 'node:crypto';
const store=openSQLiteStore({filename:':memory:',layout:'compact',key:randomBytes(32)});
${exerciseAgent}
const otherClient=createAgentMemory({store,clock:()=>time+5}).forProduct({...owner,product:"tutor"});
const restored=otherClient.trace("class",{topic:"class"});
if (restored.next!=="use-latest"||restored.evidence[0]?.turnId!=="decision")
  throw Error("Packed SQLite persistence failed");
const localParams={products:["planner"],dimensions:2,encode:({texts})=>texts.map(()=>[0,1]),isActive:()=>true,
  snapshot:{encoderId:"package-test/v1",maxBytes:4096}};
const first=otherClient.localFinder(localParams);
if((await first.prepare({maxReads:8})).state!=="ok"||first.save().state!=="ok")throw Error("Packed snapshot save failed");
first.close();
const next=otherClient.localFinder(localParams);
if(!(await next.prepare({maxReads:0})).restored)throw Error("Packed snapshot restore failed");
const located=await next.find("Which lesson?",{maxReads:2});
if(!located.evidence.length||!otherClient.isCurrent(located))throw Error("Packed local lookup failed");
next.close();
if(otherClient.isCurrent(located))throw Error("Packed lookup survived close");
store.close();
`],{cwd:consumer,stdio:"inherit"});
  }
  // Exercise the published entry point as a new ESM consumer.
  execFileSync(process.execPath, ["--input-type=module","-e",`
import {createAgentMemory} from "here-evidence-memory/agent";
const app=createAgentMemory({clock:()=>200}).forProduct({tenantId:"a",userId:"b",product:"c"});
app.grant();
["My old postcard from Lisbon.","I found it."].forEach((text,i)=>{
  app.remember({sessionId:"d",turnId:"m"+i,at:i+1,text});
});
const leads=app.findQuotes("Where was the postcard from?",{containing:["postcard","Lisbon"]});
const proof=await app.reviewAdjacent(leads,0,({candidates})=>candidates.map(v=>v.index),{
  maxReads:2,isAdjacent:({product,sessionId,before,after})=>product==="c"&&sessionId==="d"&&
    before.turnId==="m0"&&before.at===1&&after.turnId==="m1"&&after.at===2
});
const packet=app.packet(proof,{format:"history"});
if(!app.isCurrent(packet)||app.cite(packet,[1,2]).reason!=="resolved")throw Error("Packed adjacent pair failed");
`],{cwd:consumer,stdio:"inherit"});
  const dist = join(consumer, "node_modules/here-evidence-memory/dist");
  mkdirSync(join(consumer, "vendor"));
  copyFileSync(join(dist, "index.cjs"), join(consumer, "vendor/evidence-memory.cjs"));
  execFileSync(process.execPath, ["--input-type=commonjs", "-e", `const HEM = require('./vendor/evidence-memory.cjs'); ${run}`], { cwd: consumer, stdio: "inherit" });
  writeFileSync(join(consumer, "consumer.ts"), `
import { retrieveEvidence, verifyEvidence, formatEvidenceContext, isSourceEligible, type MemorySource, type MemoryEvidence, type MemoryCoverage, type RetrievalOptions } from 'here-evidence-memory';
const source: MemorySource = { id: 'typed-source', ownerId: 'typed-owner', sessionId: 'typed-session', role: 'user', text: 'A synthetic statement.', observedAt: '2026-01-01T00:00:00.000Z' };
const options: RetrievalOptions = { ownerId: source.ownerId, query: 'synthetic', now: '2026-02-01T00:00:00.000Z' };
const result = retrieveEvidence([source], options);
const evidence: MemoryEvidence | undefined = result.evidence[0];
const coverage: MemoryCoverage = result.coverage;
const verified: boolean = evidence ? verifyEvidence(evidence, source, options) : false;
const eligible: boolean = isSourceEligible(source, options);
isSourceEligible(source, { ownerId: source.ownerId, query: 'synthetic', now: options.now });
const context: string = formatEvidenceContext(result);
void [coverage, verified, eligible, context];
`);
  execFileSync(process.execPath, [resolve(root, "node_modules/typescript/lib/tsc.js"), "--noEmit", "--strict", "--module", "NodeNext", "--moduleResolution", "NodeNext", "--target", "ES2022", "consumer.ts"], { cwd: consumer, stdio: "inherit" });
  const typedBody = `
import {createAgentMemory, createMemoryStore, timeFocus, type TimeFocus, type AgentRecord, type MemoryStore} from 'here-evidence-memory/agent';
const mem=createAgentMemory({store:createMemoryStore({topicIndex:true,endpointIndex:true})});
const handle=mem.forProduct({tenantId:"team",userId:"u",product:"test"});
const local=handle.localFinder({products:["test"],dimensions:4,encode:({texts})=>texts.map(()=>[1,0,0,0]),isActive:()=>true});
async function checkFinder() {
  const result=await local.prepare({maxReads:2});
  if(result.state==="ok")return (await local.find("Where?",{maxReads:2})).evidence;
}
local.close();
const streaming=handle.localFinder({products:["test"],dimensions:512,bits:2,similarity:"streaming",
  encode:({texts})=>texts.map(()=>new Float32Array(512).fill(1)),isActive:()=>true});
async function inspectNext(){
  const hits=await streaming.find("Where?",{maxReads:4,turnsPerSession:2});
  return handle.nextOriginal(hits,0,{signedIn:()=>true,maxGapMs:5000,nextUserTurn:seed=>seed.turnId==="a"?{...seed,turnId:"b",at:seed.at+1}:null});
}
streaming.close();
const response: readonly AgentRecord[] = handle.recall("an earlier detail").evidence;
const live=handle.conversation(()=>true);
const markers=live.compare({topics:["goal","choice"],maxChars:500,maxReads:2}).read();
if(markers){
  const {mark}=markers;
  const checked=live.guard({topics:["goal","choice"],from:mark,maxAgeMs:86400000,maxReads:2});
  if(checked.isCurrent())void checked.readCount;
  const changed=live.compare({topics:["goal","choice"],from:mark,maxReads:4}).read();
  if(changed)void changed.entries[0]?.previous?.text;
}
const reviewLinks=async()=>{
  const hits=await streaming.find("Where?",{maxReads:8,limit:5,diversify:true,preferSpeaker:true});
  return live.reconnect(hits,{maxTopics:2,maxReads:12}).read()?.[0]?.latest.text;
};
const pause=()=>mem.setRecallMode({tenantId:"team",userId:"u"},"on-request",handle.status().revision);
const now=live.receive("just listen",{listenOnly:true});
const turn=live.receive("an earlier detail",{trace:{maxReads:64},packet:{language:"en"}});
if(turn.isCurrent())void turn.packet?.text;
live.close();
const when:TimeFocus=timeFocus("What did I choose initially?");
const history=handle.trace("an earlier detail");
const recalled=handle.findSessions("an earlier detail",{turnsPerSession:2});
const inspect=()=>handle.reviewNext(recalled,0,({candidates})=>candidates.map(v=>v.index),{maxReads:2});
const buildNext=()=>handle.indexHistory({followUps:true});
const literal=handle.findQuotes("an earlier detail",{containing:["paper","red"],order:"earliest"});
const follow=()=>handle.reviewAdjacent(literal,0,()=>[],{
  isAdjacent:({product,sessionId,before,after})=>product==="demo"&&sessionId==="test"&&before.at<after.at&&
    before.turnId==="first"&&after.turnId==="second"
});
const note=handle.context(history);
const proof=handle.trace("a detail",{maxReads:64});
const recent=handle.packet(proof,{maxTokens:128,countTokens:text=>text.length,requireFirst:true,requireAll:true,format:"history"});
const displayed=handle.cite(recent,[1]);
if(displayed.reason==="resolved")void displayed.evidence[0].use;
const plan=handle.previewImport([],{format:"auto"});
const restore=()=>handle.commitImport(plan,[0]);
const page=()=>handle.importPages(async cursor=>({data:[],next:null}),{authorize:()=>true,revision:1});
const screen=handle.screen(recalled,{required:[["piano","钢琴"]],sameTurn:true});
const trail=handle.trail("keys",{maxReads:20});
void [proof,recent,restore,page,screen,trail];
const brief=handle.brief("an earlier detail",{topics:["topic"]});
const thread=brief.threads[0]?.next;
const semantic=handle.findSessionsAsync("an earlier detail",async ({passages})=>passages.map(()=>0.5),{batchSize:8,rerankLimit:16,maxReads:96});
const decision=handle.review(recalled,({candidates})=>candidates.map(c=>c.index));
const scopedOwner={tenantId:"team",userId:"u"};
const link=()=>mem.confirmTopic(scopedOwner,recalled,[0],"topic");
const signedIn=()=>true;
const pick=(turnId:string)=>({receipt:handle.revisit({product:"test",sessionId:"s",turnId,at:5},{signedIn}),index:0});
const connect=()=>mem.confirmConnection(scopedOwner,[pick("a"),pick("b")],{topic:"topic",signedIn});
const view=()=>handle.conversation(signedIn).originals("topic",{which:"all",maxReads:8}).read();
const zh=()=>handle.localFinder({products:["test"],dimensions:512,bits:2,similarity:"adaptive",encode:()=>[],isActive:signedIn});
void [connect,view,zh];
const forget=()=>mem.forgetTopic(scopedOwner,"topic",brief.revision);
void [response,history,recalled,note,thread,semantic,decision,link,forget,handle.context(brief,"zh")];
const boundary: HEM.MemoryBoundaryOptions = { ownerId: 'local-synthetic', memoryEnabled: true };
const sessions: HEM.LocalSession[] = [{ id: 'session', createdAt: '2026-01-01', timeline: [{ id: 'entry', type: 'bubble', role: 'user', text: 'Synthetic work boundaries.' }] }];
const adapted: HEM.SessionAdapterResult = HEM.adaptSessions(sessions, boundary);
const source: HEM.AdaptedMemorySource = adapted.sources[0];
const ref: HEM.SessionSourceRef = adapted.sourceRefs[source.id];
const diagnostic: HEM.SessionAdapterDiagnostic | undefined = adapted.diagnostics[0];
const options: HEM.RetrievalOptions = { ...boundary, query: 'work boundaries' };
const result = HEM.retrieveEvidence(adapted.sources, options);
const evidence: HEM.MemoryEvidence = result.evidence[0];
const coverage: HEM.MemoryCoverage = result.coverage;
const precision: HEM.ObservedAtPrecision = source.observedAtPrecision;
const verified: boolean = HEM.verifyEvidence(evidence, source, options);
const eligible: boolean = HEM.isSourceEligible(source, boundary);
const context: string = HEM.formatEvidenceContext(result);
const claimOptions: HEM.ClaimVerificationOptions = { ...boundary, currentTurnSourceIds: [], fullHistoryLoaded: true };
const claimCorpus: HEM.ClaimVerificationCorpus = HEM.collectClaimVerificationCorpus(adapted.sources, claimOptions);
const id: string = HEM.createSessionSourceId(boundary.ownerId, ref.sessionId, ref.entryId);
type CustomEntry = { key: string; value: string };
type CustomSession = { key: string; messages: CustomEntry[] };
const mapping: HEM.SessionMapping<CustomSession, CustomEntry> = { sessionId: s => s.key, entries: s => s.messages, entryId: e => e.key, text: e => e.value, isUserEntry: () => true, sessionDate: () => '2026-01-01' };
const adapterOptions: HEM.SessionAdapterOptions<CustomSession, CustomEntry> = { ...boundary, mapping };
HEM.adaptSessions([{ key: 'custom', messages: [{ key: 'entry', value: 'Original text.' }] }], adapterOptions);
void [diagnostic, coverage, precision, verified, eligible, context, claimCorpus, id];
`;
  writeFileSync(join(consumer, "adapter.ts"), `import * as HEM from 'here-evidence-memory';\n${typedBody}`);
  writeFileSync(join(consumer, "adapter.cts"), `import HEM = require('here-evidence-memory');\n${typedBody}`);
  writeFileSync(join(consumer,"sqlite.mts"), `
import {openSQLiteStore} from 'here-evidence-memory/sqlite';
import {createAgentMemory, type MemoryStore} from 'here-evidence-memory/agent';
const store:MemoryStore=openSQLiteStore({filename:':memory:',key:new Uint8Array(32),layout:"compact",liveTopics:["choice"]});
createAgentMemory({store});
`);
  const tsc = resolve(root, "node_modules/typescript/lib/tsc.js");
  execFileSync(process.execPath, [tsc, "--noEmit", "--strict", "--module", "NodeNext", "--moduleResolution", "NodeNext", "--target", "ES2022", "adapter.ts", "adapter.cts", "sqlite.mts"], { cwd: consumer, stdio: "inherit" });
  execFileSync(process.execPath, [tsc, "--noEmit", "--strict", "--module", "ESNext", "--moduleResolution", "Bundler", "--target", "ES2022", "adapter.ts"], { cwd: consumer, stdio: "inherit" });
  const manifest = JSON.parse(readFileSync(join(consumer, "node_modules/here-evidence-memory/package.json"), "utf8"));
  assert.equal(Object.keys(manifest.dependencies || {}).length, 0);
  assert.equal(Object.keys(manifest.optionalDependencies || {}).length, 0);
  assert.equal(Object.keys(manifest.peerDependencies || {}).length, 0);
  await testBrowser(dist);
  console.log(`Package verified: ${packed.filename}; ${packed.files.length} allowlisted files; ${packed.size} bytes; ESM, CJS, renamed vendor CJS, both TS formats, bundler types and real Chromium ESM/IIFE passed.`);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
