// Standalone, non-persistent preview. No account token, network or model.
import {createAgentMemory} from "../src/agent.ts";
import {previewArchive} from "../examples/import/archive.mjs";

const zh=document.documentElement.lang==="zh-Hans";
const t=(cn,en)=>zh?cn:en;
const $=id=>document.getElementById(id);
const list=$("rows"),note=$("note"),upload=$("history"),status=$("status");
const picked=new Set(), size=4;
const labels={messages:t("通用对话","Messages"),chatgpt:"ChatGPT",claude:"Claude","claude-code":"Claude Code",codex:"Codex"};
const day=timestamp=>new Date(timestamp).toISOString().slice(0,10);
let version=0,app,report,entries=[],dates=[],matching=[],visible=[],page=0,review=false;
function clearFilter(){
  for(const key of ["phrase","start","end"])$(key).value="";
}
function reset(){
  ++version;
  entries=[];dates=[];visible=[];matching=[];app=report=undefined;page=0;
  picked.clear();review=false;
  upload.value="";list.replaceChildren();
  $("results").replaceChildren();
  $("q").value="";
  clearFilter();
  $("narrow").open=false;
  $("ready").hidden=$("find").hidden=$("skip").hidden=$("choices").hidden=true;
  status.textContent=t("尚未载入对话。","No conversations loaded.");
  for(const id of ["skips","note","matching","add","review","outside","slice","apply"])$(id).textContent="";
}
function selected(){
  const count=picked.size;
  $("apply").disabled=!count;
  $("apply").textContent=count?t("在本机试用这 "+count+" 条","Try "+count+" locally"):t("先选择原话","Select a message");
  $("choices").hidden=!count;
  $("review").textContent=review?t("返回挑选","Back to selection"):t("只看已选 "+count+" 条","Review "+count+" selected");
  $("narrow").hidden=review;
  let marked=0;
  for(const i of matching)if(picked.has(i))marked++;
  const outside=count-marked;
  $("outside").textContent=outside&&!review?t("另有 "+outside+" 条已选原话不在筛选范围内。",outside+" selected outside this filter."):"";
  $("add").disabled=!matching.length||marked===matching.length;
  $("add").textContent=t("选中匹配的 "+matching.length+" 条","Select all "+matching.length+" matches");
}
function quote(row){
  const p=document.createElement("span");
  const date=document.createElement("time");
  date.dateTime=day(row.at);
  date.textContent=day(row.at)+" UTC";
  const text=document.createElement("span");
  text.textContent=row.text;
  text.className="excerpt";
  p.append(date,text);
  return p;
}
function draw(){
  if(!picked.size)review=false;
  visible=review?[...picked].sort((a,b)=>a-b):matching;
  const n=visible.length;
  if(page>=n)page=n?Math.floor((n-1)/size)*size:0;
  $("pager").hidden=n<=size;
  $("prior").disabled=page===0;
  $("next").disabled=page+size>=n;
  $("slice").textContent=n?(page+1)+"–"+Math.min(page+size,n)+" / "+n:"0 / 0";
  list.replaceChildren();
  visible.slice(page,page+size).forEach(index=>{
    const label=document.createElement("label"),box=document.createElement("input");
    box.type="checkbox";box.autocomplete="off";box.checked=picked.has(index);
    box.addEventListener("change",()=>{
      if(box.checked)picked.add(index);else picked.delete(index);
      if(review)draw();else selected();
    });
    label.append(box,quote(entries[index]));
    list.append(label);
  });
  selected();
}
function filter(){
  const start=$("start").value,end=$("end").value;
  const term=$("phrase").value.trim().toLowerCase();
  const invalid=Boolean(start&&end&&start>end)||$("start").validity.badInput||$("end").validity.badInput;
  page=0;review=false;matching=[];
  if(!invalid)for(let i=0;i<entries.length;i++){
    if(start&&dates[i]<start||end&&dates[i]>end)continue;
    if(!term||entries[i].text.toLowerCase().includes(term))matching.push(i);
  }
  $("matching").textContent=invalid?t("请检查起止日期。","Check the date range."):
    t("匹配 "+matching.length+" 条。更改条件会保留已选内容。",matching.length+" matched. Filters keep existing selections.");
  draw();
}
function show(plan){
  report=plan.report;
  entries=app.inspectImport(report);
  dates=entries.map(row=>day(row.at));
  const {eligible,examined,skipped,format,sessions}=report;
  const source=labels[format]+(plan.zipped?" ZIP":"")+(plan.parts>1?t(" · "+plan.parts+" 份文件"," · "+plan.parts+" files"):"");
  status.textContent=t(source+" · 检查 "+examined+" 条，可选 "+eligible+" 条",
    source+" · "+examined+" checked. "+eligible+" eligible across "+sessions+" conversations.");
  $("skips").textContent=[
    [plan.duplicates,t("整段重复","duplicate conversations")],
    [skipped.nonUser,t("非本人发言","other roles")],[skipped.restricted,t("受限或不是纯文本","restricted or not text")],
    [skipped.invalid,t("缺少有效信息","invalid")],[skipped.duplicate,t("发言重复","duplicate turns")],
    [skipped.conflict,t("冲突","conflicts")],[skipped.erased,t("已清除","removed")]
  ].filter(([n])=>n).map(([n,why])=>n+" "+why).join(" · ");
  $("skip").hidden=!$("skips").textContent;
  if(!eligible){
    note.textContent=t("没有可选择的用户原话。请核对原文件的发言人、日期、附件和格式。","No eligible messages. Check the speaker, dates, attachments and format.");
    return;
  }
  filter();
  $("ready").hidden=false;
  note.textContent=t("从 "+sessions+" 段对话中选择。日期按 UTC 显示。","Select only the words you want to try. Dates use UTC.");
}
const messages={
  parts:t("请选择同一份导出的连续编号文件。请勿混选不同目录、压缩包或普通文件。","Choose consecutive parts from one export. Do not mix folders, ZIPs or other files."),
  missing:t("没有找到 conversations.json 或它的编号文件。请检查导出内容。","No conversations.json or numbered parts found. Check the export."),
  limit:t("超出本地预览范围。对话数据合计最多 32 MiB、64 份文件。较大的记录请分批核对。","Preview limit reached. Use up to 32 MiB of conversation data and 64 parts. Review larger exports in batches."),
  conflict:t("同一段对话出现了不同版本。没有合并。请单独核对原文件。","Two versions of the same conversation. Nothing was merged. Review the files separately."),
  archive:t("压缩包不完整或不受支持。请核对来源，解压后选择对话 JSON。","Incomplete or unsupported ZIP. Check the source. Unzip locally and choose the conversation JSON."),
  unzip:t("此浏览器不能直接打开压缩包。请解压后选择对话 JSON。","This browser needs uncompressed data. Unzip locally and choose the conversation JSON."),
  format:t("无法识别。请检查导出格式，或解压后选择支持的 UTF-8 JSON 或 JSONL 文件。","Unable to read this export. Unzip if needed and select supported UTF-8 JSON or JSONL.")
};
async function load(files){
  reset();
  const job=version;
  status.textContent=t("正在本机读取…","Reading locally…");
  try{
    const sandbox=createAgentMemory().forProduct({tenantId:"example",userId:"preview",product:"sandbox"});
    sandbox.grant();
    const plan=await previewArchive(sandbox,files,{authorize:()=>job===version});
    if(job!==version)return;
    app=sandbox;show(plan);
  }catch(err){
    if(job!==version)return;
    reset();
    note.textContent=Object.hasOwn(messages,err?.code)?messages[err.code]:messages.format;
  }
}
$("sample").addEventListener("click",()=>{
  // Two numbered files go through the exact same path as a selected export.
  const conversation=(id,rows)=>({id,current_node:rows.at(-1).id,
    mapping:Object.fromEntries(rows.map((r,i)=>[r.id,{id:r.id,parent:rows[i-1]?.id??null,message:r}]))});
  const row=(id,date,text,more)=>({id,create_time:Date.parse("2025-"+date+"T13:00:00Z")/1000,
    author:{role:"user"},content:{content_type:"text",parts:[text]},...more});
  const first=conversation("a",[
    row("1","03-13",t("我想带外婆再坐一次渡轮。","I want to take Grandma on the ferry again.")),
    row("2","03-13","A generated reply",{author:{role:"assistant"}}),
    row("3","04-02","A private message",{private:true})]);
  const second=conversation("b",[row("4","06-08",t("外婆说她现在容易晕船，我们改坐火车了。","Grandma gets seasick now. We switched to the train."))]);
  const last=conversation("c",[row("5","10-17",t("外婆还留着那两张火车票。","Grandma still has those two train tickets."))]);
  load([[first],[second,last]].map((rows,i)=>new File([JSON.stringify(rows)],"conversations-"+i+".json")));
});
upload.addEventListener("change",()=>{
  const files=Array.from(upload.files??[]);
  if(files.length)load(files);
});
for(const key of ["phrase","start","end"])$(key).addEventListener("input",filter);
$("unfilter").addEventListener("click",()=>{clearFilter();filter();});
$("add").addEventListener("click",()=>{
  if(!app||!report)return;
  filter();
  for(const i of matching)picked.add(i);
  draw();
});
$("undo").addEventListener("click",()=>{picked.clear();page=0;draw();});
$("review").addEventListener("click",()=>{review=!review;page=0;draw();});
$("prior").addEventListener("click",()=>{page=Math.max(0,page-size);draw();});
$("next").addEventListener("click",()=>{if(page+size<visible.length)page+=size;draw();});
$("clear").addEventListener("click",()=>{
  reset();status.textContent=t("已清空当前试用。原文件未改动。","Preview cleared. The original file is unchanged.");
});
$("apply").addEventListener("click",()=>{
  if(!app||!report||!picked.size)return;
  const result=app.commitImport(report,[...picked]);
  if(result.state!=="ok"){reset();return;}
  report=undefined;entries=[];dates=[];matching=[];visible=[];picked.clear();
  clearFilter();list.replaceChildren();
  $("skip").hidden=$("ready").hidden=true;
  $("find").hidden=false;
  status.textContent=t("已选 "+result.inserted+" 条，只存在这个页面的内存中。",
    result.inserted+" loaded only in this page’s memory.");
  note.textContent=t("找回的是原话，核对内容后再使用。","Check the retrieved text before relying on it.");
  $("q").focus();
});
function find(){
  const query=$("q").value.trim();
  const results=$("results");
  results.replaceChildren();
  if(!app||!query)return;
  const receipt=app.findSessions(query,{maxChars:2400,limit:3});
  if(!app.isCurrent(receipt))return;
  if(!receipt.evidence.length)results.textContent=t("没找到可显示的相关原话。","No matching text to show.");
  for(const row of receipt.evidence)results.append(quote(row));
}
$("look").addEventListener("click",find);
$("q").addEventListener("keydown",event=>{if(event.key==="Enter"&&!event.isComposing)find();});
$("q").addEventListener("input",()=>$("results").replaceChildren());
window.addEventListener("pagehide",reset);
window.addEventListener("pageshow",event=>{if(event.persisted)reset();});
reset();
