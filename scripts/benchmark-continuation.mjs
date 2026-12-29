/** Cost of following one known lead to the next retained turn after reopening.
 * Node 22.13+, no model or network. Optional --extended includes 100,000 rows.
 * --tokens requires a local tiktoken install with o200k_base already cached.
 */
import {mkdtempSync,rmSync,statSync} from "node:fs";
import {tmpdir,cpus} from "node:os";
import {join} from "node:path";
import {randomBytes} from "node:crypto";
import {spawnSync} from "node:child_process";
import assert from "node:assert/strict";
import {openSQLiteStore} from "here-evidence-memory/sqlite";
import {createAgentMemory} from "here-evidence-memory/agent";
import {DatabaseSync} from "node:sqlite";

const root=mkdtempSync(join(tmpdir(),"meetanew-next-"));
const totals=process.argv.includes("--extended")?[1000,5000,100000]:[1000,5000];
const repetitions=process.argv.includes("--repeat")?3:1;
const countTokens=process.argv.includes("--tokens");
const now=Date.UTC(2026,10,1);
const question="给姐姐买了什么生日礼物？",seed="我想给姐姐买一件生日礼物。",next="挑好了，是一把红伞。";
const filler=["沿湖慢走，风很轻。","图书馆门口有两只小猫。","晨跑以后去附近喝豆浆。","下次试试走西边的小路。","周六要去学画画。"];
const round=x=>+x.toFixed(3);
const timed=async run=>{const t=performance.now();const result=await run();return {ms:performance.now()-t,result};};
const distribution=times=>{
  const ms=times.map(round).sort((a,b)=>a-b);
  return {samples:ms.length,p50:ms[Math.ceil(ms.length*.5)-1],p95:ms[Math.ceil(ms.length*.95)-1]};
};
function sizes(filename){
  const db=new DatabaseSync(filename,{readOnly:true});
  try {
    const {bytes}=db.prepare("SELECT COALESCE(sum(length(sealed)),0) AS bytes FROM hem_lexical").get();
    return {file:statSync(filename).size,sealed:bytes};
  }finally{db.close();}
}
function tokens(text){
  if(!countTokens)return;
  const p=spawnSync(process.env.TOKEN_PYTHON||"python3",["-B","-c",
    'import sys,json,tiktoken; e=tiktoken.get_encoding("o200k_base");print(json.dumps([tiktoken.__version__,e.name,len(e.encode_ordinary(sys.stdin.read()))]))'],
    {input:text,encoding:"utf8"});
  if(p.status!==0)throw Error("Install tiktoken and cache o200k_base");
  const [version,encoding,count]=JSON.parse(p.stdout);
  return {version,encoding,count};
}
async function experiment(total,perChat,roundNumber){
  const filename=join(root,String(total)+"-"+perChat+"-"+roundNumber),key=randomBytes(32);
  let store,reader,writer;
  function open(){
    store=openSQLiteStore({filename,key,layout:"compact"});
    const service=createAgentMemory({store,clock:()=>now});
    const app=product=>service.forProduct({tenantId:"sample",userId:"owner",product});
    writer=app("writer");reader=app("reader");
  }
  const lookup=()=>reader.findSessions(question,{maxReads:64,limit:1,products:["writer"]});
  // Known fixture only. A real reviewer must decide if the evidence
  // supports the statement being made. Selecting a gift is not buying one.
  const judge=({candidates})=>candidates[0].text===seed&&candidates[1].text===next?[0,1]:[];
  const inspect=hit=>reader.reviewNext(hit,0,judge,{maxReads:2});
  const build=async followUps=>{
    const measured=await timed(()=>writer.indexHistory({followUps}));
    assert.equal(measured.result,total);
    store.close();
    const bytes=sizes(filename);
    open();
    return {...bytes,buildMs:round(measured.ms)};
  };
  open();
  try{
    writer.grant();reader.grant();
    const rows=Array.from({length:total},(_,i)=>({
      sessionId:"s"+Math.floor(i/perChat),turnId:"msg"+i,role:"user",at:now-60000*(total-i),
      text:i===0?seed:i===1?next:filler[i%filler.length]+" 第"+(i+1)+"次。"
    }));
    const added=writer.commitImport(writer.previewImport(rows));
    assert.equal(added.inserted,total);
    store.close();
    const base=sizes(filename);
    open();
    const lexical=await build(false);
    const original=lookup();
    assert.equal(original.evidence[0]?.text,seed);
    const limited=await inspect(original);
    assert.equal(limited.state,"refine");
    const scan=await timed(()=>reader.reviewNext(original,0,judge,{maxReads:total}));
    assert.equal(scan.result.readCount,total);
    assert.equal(scan.result.reason,"selected");
    const indexed=await build(true);
    const find=[],follow=[],end=[];
    let firstMs,packet,firstReads=0;
    for(let i=0;i<102;i++){
      const start=performance.now();
      const hit=lookup();
      const found=performance.now();
      if(hit.state==="refine"){
        // Do not expand the search silently if a bucket collision consumed the budget.
        return {total,perChat,roundNumber,base,lexical,indexed,refine:true};
      }
      const pair=await inspect(hit);
      const checked=performance.now();
      packet=reader.packet(pair,{format:"history",language:"zh",requireFirst:true});
      const live=reader.isCurrent(packet);
      const finish=performance.now();
      assert.equal(pair.readCount,2);
      assert(live);
      assert.deepEqual(packet.evidence.map(v=>v.text),[seed,next]);
      if(i===0){firstMs=finish-start;firstReads=hit.readCount;}
      else{find.push(found-start);follow.push(checked-found);end.push(finish-start);}
    }
    return {total,perChat,roundNumber,base,lexical,indexed,refine:false,
      firstReads,additionalReads:2,scanOnlyMs:round(scan.ms),firstAfterOpenMs:round(firstMs),
      search:distribution(find),reviewNext:distribution(follow),throughPacket:distribution(end),
      packetBytes:packet.bytes,tokens:tokens(packet.text)};
  }finally{store.close();}
}
try{
  const runs=[];
  for(let i=1;i<=repetitions;i++)for(const n of totals)for(const k of [25,n])runs.push(await experiment(n,k,i));
  console.log(JSON.stringify({sdk:"0.6.1",synthetic:true,unit:"ms",environment:{node:process.versions.node,
    cpu:cpus()[0]?.model,sqlite:process.versions.sqlite},runs},null,2));
}finally{rmSync(root,{force:true,recursive:true});}
