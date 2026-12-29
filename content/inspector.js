// Bundled into a standalone offline file by scripts/inspector.mjs.
// No network access, persistence, cross-window messaging or model.
import {createAgentMemory} from "../src/agent.ts";

const zh=document.documentElement.lang==="zh-Hans";
const t=(cn,en)=>zh?cn:en;
const $=id=>document.getElementById(id);
const list=$("rows"),note=$("note"),upload=$("history"),status=$("status");
const picked=new Set(), size=4;
const labels={messages:t("通用对话","Messages"),chatgpt:"ChatGPT",claude:"Claude","claude-code":"Claude Code",codex:"Codex"};
const day=timestamp=>new Date(timestamp).toISOString().slice(0,10);
let version=0,app,report,entries=[],page=0;
function reset(){
  ++version;
  entries=[];app=report=undefined;page=0;
  picked.clear();
  upload.value="";list.replaceChildren();
  $("results").replaceChildren();
  $("q").value="";
  $("ready").hidden=$("find").hidden=$("skip").hidden=true;
  status.textContent=t("尚未载入对话。","No conversations loaded.");
  $("skips").textContent="";
  note.textContent="";
}
function selected(){
  const count=picked.size;
  $("apply").disabled=!count;
  $("apply").textContent=t("在本机试用这 "+count+" 条","Try "+count+" locally");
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
  const n=entries.length;
  $("prior").disabled=page===0;
  $("next").disabled=page+size>=n;
  $("slice").textContent=(page+1)+"–"+Math.min(page+size,n)+" / "+n;
  list.replaceChildren();
  entries.slice(page,page+size).forEach((row,i)=>{
    const index=page+i;
    const label=document.createElement("label"),box=document.createElement("input");
    box.type="checkbox";box.autocomplete="off";box.checked=picked.has(index);
    box.addEventListener("change",()=>{box.checked?picked.add(index):picked.delete(index);selected();});
    label.append(box,quote(row));
    list.append(label);
  });
  selected();
}
function preview(source){
  // A fresh, unconnected sandbox identity. No account token or storage handle exists.
  app=createAgentMemory().forProduct({tenantId:"offline",userId:"preview",product:"sandbox"});
  app.grant();
  report=app.previewImport(source,{format:"auto"});
  entries=app.inspectImport(report);
  const {eligible,examined,skipped,format,sessions}=report;
  status.textContent=t(labels[format]+" · 检查了 "+examined+" 条，"+sessions+" 段对话中可选 "+eligible+" 条。",
    labels[format]+" · "+examined+" checked. "+eligible+" eligible across "+sessions+" conversations.");
  $("skips").textContent=[
    [skipped.nonUser,t("非本人发言","other roles")],[skipped.restricted,t("受限或不是纯文本","restricted or not text")],
    [skipped.invalid,t("缺少有效信息","invalid")],[skipped.duplicate,t("重复","duplicates")],
    [skipped.conflict,t("冲突","conflicts")],[skipped.erased,t("已清除","removed")]
  ].filter(([n])=>n).map(([n,why])=>n+" "+why).join(" · ");
  $("skip").hidden=!$("skips").textContent;
  if(!eligible){
    note.textContent=t("没有可选择的用户原话。请核对原文件的发言人、日期、附件和格式。","No eligible messages. Check the speaker, dates, attachments and format.");
    return;
  }
  draw();
  $("ready").hidden=false;
  note.textContent=t("只勾选你想试的原话，日期按 UTC 显示。","Select the words you want to try. Dates use UTC.");
}
$("sample").addEventListener("click",()=>{
  reset();
  const row=(id,date,text,more)=>({sessionId:"s"+id,id,at:"2025-"+date+"T13:00:00Z",text,role:"user",...more});
  preview([
    row("1","03-13",t("我想带外婆再坐一次渡轮。","I want to take Grandma on the ferry again.")),
    row("2","03-13","A generated reply",{role:"assistant"}),
    row("3","04-02","A private message",{private:true}),
    row("4","06-08",t("外婆说她现在容易晕船，我们改坐火车了。","Grandma gets seasick now. We switched to the train.")),
    row("5","10-17",t("外婆还留着那两张火车票。","Grandma still has those two train tickets."))
  ]);
});
upload.addEventListener("change",async()=>{
  const file=upload.files?.[0];
  if(!file)return;
  reset();
  const job=version;
  if(file.size>16*1024*1024){
    note.textContent=t("此预览限 16 MiB。更大的文件请使用本地命令行工具。","This preview accepts up to 16 MiB. Use the local CLI for larger files.");
    return;
  }
  status.textContent=t("正在本机读取…","Reading locally…");
  try{
    const data=await file.arrayBuffer();
    if(job!==version)return;
    preview(new TextDecoder("utf-8",{fatal:true}).decode(data));
  }catch{
    if(job!==version)return;
    reset();
    note.textContent=t("没能识别。请解压后单独选择一种支持的 UTF-8 JSON 或 JSONL 文件。","Could not read this export. Unzip it first and choose a supported UTF-8 JSON or JSONL file in one format.");
  }
});
$("prior").addEventListener("click",()=>{page=Math.max(0,page-size);draw();});
$("next").addEventListener("click",()=>{if(page+size<entries.length)page+=size;draw();});
$("clear").addEventListener("click",()=>{
  reset();status.textContent=t("已清空当前试用。原文件未改动。","Preview cleared. The original file is unchanged.");
});
$("apply").addEventListener("click",()=>{
  if(!app||!report||!picked.size)return;
  const result=app.commitImport(report,[...picked]);
  if(result.state!=="ok"){reset();return;}
  report=undefined;entries=[];picked.clear();
  list.replaceChildren();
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
  if(!receipt.evidence.length){
    results.textContent=t("没找到可显示的相关原话。","No matching text to show.");
  }
  for(const row of receipt.evidence)results.append(quote(row));
}
$("look").addEventListener("click",find);
$("q").addEventListener("keydown",event=>{if(event.key==="Enter"&&!event.isComposing)find();});
$("q").addEventListener("input",()=>$("results").replaceChildren());
window.addEventListener("pagehide",reset);
window.addEventListener("pageshow",event=>{if(event.persisted)reset();});
reset();
