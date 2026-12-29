// Standalone, non-persistent preview. No account token, network or model.
import {createAgentMemory,createMemoryStore} from "../src/agent.ts";
import {localOwner,localSelection,storyLimit} from "./selection.js";
import {previewArchive} from "../examples/import/archive.mjs";

const zh=document.documentElement.lang==="zh-Hans";
const t=(cn,en)=>zh?cn:en;
const $=id=>document.getElementById(id);
const list=$("rows"),note=$("note"),upload=$("history"),status=$("status");
const picked=new Set(), size=4;
const labels={messages:t("通用对话","Messages"),chatgpt:"ChatGPT",claude:"Claude","claude-code":"Claude Code",codex:"Codex"};
const day=timestamp=>new Date(timestamp).toISOString().slice(0,10);
let version=0,memory,app,report,selection,entries=[],dates=[],matching=[],visible=[],page=0,review=false;
function clearFilter(){
  for(const key of ["phrase","start","end"])$(key).value="";
}
function reset(){
  ++version;
  $("startHere").hidden=false;
  $("clear").hidden=true;
  try{selection?.revoke();}catch{ /* Drop this whole sandbox. */ }
  memory=selection=undefined;
  $("story").replaceChildren();
  $("together").hidden=$("switch").hidden=true;
  for(const id of ["guide","stage","switchNote"])$(id).textContent="";
  entries=[];dates=[];visible=[];matching=[];app=report=undefined;page=0;
  picked.clear();review=false;
  upload.value="";list.replaceChildren();
  $("results").replaceChildren();
  $("q").value="";
  clearFilter();
  $("narrow").open=false;
  $("ready").hidden=$("find").hidden=$("skip").hidden=$("choices").hidden=true;
  status.textContent="";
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
function quote(row,number){
  const p=document.createElement("span");
  const date=document.createElement("time");
  const stamp=new Date(row.at).toISOString();
  date.dateTime=stamp;
  date.textContent=(!number?day(row.at):stamp.slice(0,19).replace("T"," "))+
    " UTC"+(number?t("　对话 "+number," · Chat "+number):"");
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
  $("startHere").hidden=true;
  $("clear").hidden=false;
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
async function load(files,example){
  reset();
  $("clear").hidden=false;
  const job=version;
  status.textContent=t("正在本机读取…","Reading locally…");
  try{
    const workspace=createAgentMemory({store:createMemoryStore({topicIndex:true})});
    const sandbox=workspace.forProduct({...localOwner,product:"sandbox"});
    sandbox.grant();
    const plan=await previewArchive(sandbox,files,{authorize:()=>job===version});
    if(job!==version)return;
    memory=workspace;app=sandbox;show(plan);
    if(example==="meeting")note.textContent=t("我答应了主持，后来呢？勾选前三句，留意第四句说的是谁。","I promised to host. What happened? Select the first three lines. Whose story is the fourth?");
  }catch(err){
    if(job!==version)return;
    reset();
    $("clear").hidden=false;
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
$("meeting").addEventListener("click",()=>{
  const row=(sessionId,turnId,date,text)=>({sessionId,turnId,role:"user",at:Date.parse("2025-"+date+"Z"),text});
  const data=[
    row("oct","1","10-08T09:00:00",t("我答应帮工作室主持今年的年会。","I agreed to host our studio’s end-of-year party.")),
    row("dec","1","12-17T17:40:00",t("工作室的年会昨天开完了。","The studio party was yesterday.")),
    row("dec","2","12-17T17:41:30",t("临时停电，我拿着手电在门口领人进场，整晚没上台。","The power went out. I guided people in with a flashlight and never got on stage.")),
    row("other","1","12-18T07:00:00",t("小杜后来上台主持了工作室的年会。","Du ended up hosting the studio party."))
  ];
  load([new File([JSON.stringify(data)],"example.json")],"meeting");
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
  const indices=[...picked].sort((a,b)=>a-b);
  const result=app.commitImport(report,indices);
  if(result.state!=="ok"){reset();return;}
  const job=version;
  selection=localSelection({memory,source:app,ordered:indices.map(i=>entries[i]),isActive:()=>job===version});
  report=undefined;entries=[];dates=[];matching=[];visible=[];picked.clear();
  clearFilter();list.replaceChildren();
  $("skip").hidden=$("ready").hidden=true;
  $("find").hidden=false;
  status.textContent=t("已选 "+result.inserted+" 条，只在本页可见，刷新就清空。",
    result.inserted+" loaded only in this page’s memory.");
  note.textContent=t("每段对话最多显示两条匹配的原话。","Up to two matches per chat.");
  $("switch").hidden=selection.count<2;
  const locked=!selection.eligible||selection.tied||selection.tooLong;
  $("checkGroup").hidden=locked;
  $("switchNote").textContent=!selection.eligible?t("要模拟共享，重新打开文件，选 2 到 "+storyLimit+" 句。","To try sharing, reopen the file and pick 2 to "+storyLimit+" lines."):
    selection.tied?t("有几句时间相同，先不替你排先后。请重新选择。","Some timestamps tie. Choose a different group to see the order."):
    selection.tooLong?t("这几句加起来太长，无法完整展示。请重新选择较短的原话。","These lines are too long for a complete view. Pick shorter ones."):
    t("核对已选的 "+selection.count+" 句。确认说的是同一件事后，在本页模拟共享。","Review all "+selection.count+" selected lines. If they belong together, try sharing inside this page.");
  $("q").focus({preventScroll:true});
  $("find").scrollIntoView({block:"nearest"});
});
function find(){
  const query=$("q").value.trim();
  const results=$("results");
  results.replaceChildren();
  if(!app||!query)return;
  const receipt=app.findSessions(query,{maxChars:2400,limit:5,turnsPerSession:2});
  if(!app.isCurrent(receipt))return;
  if(!receipt.evidence.length)results.textContent=t("没找到可显示的相关原话。","No matching text to show.");
  const job=version;
  for(const row of receipt.evidence){
    const line=quote(row,selection.position(row));
    results.append(line);
    const around=selection.related(row).filter(n=>!receipt.evidence.some(h=>h.sessionId===n.sessionId&&h.turnId===n.turnId));
    if(!around.length)continue;
    const details=document.createElement("details"),summary=document.createElement("summary"),box=document.createElement("div");
    details.className="related";
    summary.textContent=t("看看这句话的前后文","Other selections from this chat");
    details.append(summary,box);line.append(details);
    details.addEventListener("toggle",()=>{
      box.replaceChildren();
      const live=()=>job===version&&line.isConnected&&app?.isCurrent(receipt)===true;
      if(!details.open||!live())return;
      const guide=document.createElement("small");
      guide.textContent=t("只显示同一次对话里你勾选的内容，中间可能有省略。","Selected context only. Messages may be missing.");
      box.append(guide);
      for(const address of around){
        const found=app.revisit(address,{signedIn:live});
        if(found.state==="ok"&&found.evidence.length===1&&app.isCurrent(found)){
          const neighbor=quote(found.evidence[0],selection.position(row));
          neighbor.querySelector("time").prepend(address.at<row.at?t("此前 · ","Earlier · "):t("后来 · ","Later · "));
          box.append(neighbor);
        }
      }
      if(!box.querySelector("time"))guide.textContent=t("没有可完整显示的原话。","No complete quotes available.");
      // Keep the expanded quote visible in the 480px preview. Move only
      // this document, never the parent page, and keep the summary in view.
      const rect=details.getBoundingClientRect(),height=document.documentElement.clientHeight;
      if(rect.bottom+20>height)window.scrollBy(0,Math.max(0,Math.min(rect.top-16,rect.bottom+20-height)));
    });
  }
}
function stage(title,guide,rows=[]){
  $("story").replaceChildren(...rows.map(row=>quote(row,row.sourceNumber??selection.position(row))));
  $("find").hidden=true;
  $("together").hidden=false;
  $("guide").textContent=guide;
  $("stage").textContent=title;
  $("stage").focus();
  $("together").scrollIntoView({block:"nearest"});
}
function stop(){
  reset();
  note.textContent=t("无法核实完整顺序或权限。本次试用已清空。","Order or access could not be verified. This preview has been cleared.");
}
$("checkGroup").addEventListener("click",()=>{
  if(!selection||$("find").hidden)return;
  try{
    const view=selection.review();
    if(!view)return stop();
    $("q").value="";
    $("results").replaceChildren();
    $("cancel").hidden=$("agree").hidden=false;
    $("revokeStory").hidden=true;
    note.textContent="";
    stage(t("这几句说的是同一件事吗？","Do these lines belong together?"),
      t("核对时间，看看说的是谁。确认后，第二个助手只在本页读这几句。","Check the dates and who each line is about. A second assistant will see only these lines, inside this page."),view);
  }catch{stop();}
});
$("agree").addEventListener("click",()=>{
  if($("together").hidden||$("agree").hidden)return;
  try{
    const quotes=selection.share();
    if(!quotes)return stop();
    $("revokeStory").hidden=false;
    $("agree").hidden=$("cancel").hidden=true;
    stage(t("另一个助手能看见的原话","What the second assistant can see"),
      t("本页模拟同一账号登录。以前说过的事，今天是否还算数，由你决定。","Same local test account. Only you can say which of these earlier words still hold today."),quotes);
  }catch{stop();}
});
$("revokeStory").addEventListener("click",()=>{
  if($("together").hidden||$("revokeStory").hidden)return;
  try{
    selection.revoke();
    $("revokeStory").hidden=true;
    $("cancel").hidden=false;
    stage(t("共享已收回","Access revoked"),
      t("第二个助手已经读不到这几句。原来挑选的内容仍可在本页查找。","The second assistant has lost access. Your original selections are still searchable here."));
  }catch{stop();}
});
$("cancel").addEventListener("click",()=>{
  if($("together").hidden||$("cancel").hidden)return;
  try{selection.revoke();}catch{return stop();}
  $("story").replaceChildren();
  $("together").hidden=true;
  $("find").hidden=false;
  $("q").focus();
});
$("look").addEventListener("click",find);
$("q").addEventListener("keydown",event=>{if(event.key==="Enter"&&!event.isComposing)find();});
$("q").addEventListener("input",()=>$("results").replaceChildren());
window.addEventListener("pagehide",reset);
window.addEventListener("pageshow",event=>{if(event.persisted)reset();});
reset();
