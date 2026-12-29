import {decode,lab,compare} from "./engine.mjs";
import {labShape,products} from "./shared.mjs";

const by=id=>document.getElementById(id);
const show=(id,visible)=>{by(id).hidden=!visible;};
const put=(id,value)=>{by(id).textContent=value;};
const press=(id,v)=>by(id).setAttribute("aria-pressed",String(v));
function node(name,nameClass="",value){
  const tag=document.createElement(name);
  if(nameClass)tag.className=nameClass;
  if(value!==undefined)tag.textContent=value;
  return tag;
}
function focus(id){
  by(id).focus({preventScroll:true});
  const target=by("scene");
  if(matchMedia("(max-width:820px)").matches||target.getBoundingClientRect().top<0){
    target.scrollIntoView({block:"start"});
  }
}
const labels=["日记","陪伴","个人助手"];
const topics=["聊爸爸","人多的场合","花店续租","看望外婆","睡前提醒","旧书箱","学做鱼丸","鲸鱼讲座","开车听什么",
  "家庭账单","求职简历","项目复盘","一个人吃饭","和弟弟道歉","坐电梯","小猫的相册","客厅挂画",
  "飞机座位","调动申请","过生日","排练室","怎么称呼我","加班后想倾诉","夜校手语课"];
const unknown=["潜水证","双胞胎的礼物","摩托车轮胎","望远镜","柠檬树","马拉松名次","跨年","太阳能板","台风求助","冰雕","搬家公司","兑换机票"];
const options=(title,words,start)=>{
  const group=node("optgroup");group.label=title;
  for(const [n,word] of words.entries())group.append(new Option(word,start+n));
  by("story").append(group);
};
by("story").append(new Option("自己输入一句","-1"));
options("后来怎么样了",topics,0);
options("没提过的细节",unknown,24);
by("story").value="4";
let data,all,sdk,result,selected,semantic=true,alternate=true,custom="",counter=0,mode="choose";
const story=()=>Number(by("story").value);
const questionIndex=()=>story()<0?null:story()<24?2*story()+Number(alternate):story()+24;
function screen(name){
  mode=name;
  for(const id of ["check","choose","new"])show(id,id===name);
}
function cleanup(){
  for(const key of ["hits","references","question","reason","packet","quoted","meter","meter2","now","live","cost","empty","verdict"])put(key,"");
  selected=result=undefined;
}
function abandon(){
  ++counter;
  sdk?.revoke();
  sdk=undefined;
  by("words").value=custom="";
  cleanup();
  show("work",false);
  by("revoke").disabled=true;
  if(by("help").open)by("help").close();
}
function fail(){
  abandon();show("loading",true);show("paused",false);
  put("load-text","没能打开这组示例。请用新版浏览器重新打开完整的文件。");
}
function source(n){
  const item=all[n],date=new Date(item.at).toISOString().slice(0,10);
  const body=node("span"),meta=node("small"),stamp=node("time","",date);
  stamp.dateTime=date;
  meta.append(stamp,node("span","",labels[products.indexOf(item.product)]),node("span","","第 "+(n+1)+" 条"));
  body.append(meta,node("span","line",item.text));
  return body;
}
async function find(){
  if(!sdk)return;
  const current=++counter;
  sdk.cancel();
  cleanup();screen("choose");
  const i=questionIndex(),free=i===null;
  const question=free?custom:data.questions[i];
  const useSemantic=semantic&&!free;
  show("versions",!free&&i<48);
  show("type",free);
  by("semantic").disabled=free;
  press("literal",!alternate);
  press("rephrase",alternate);
  press("semantic",useSemantic);
  press("text",!useSemantic);
  by("none").disabled=true;
  by("scene").setAttribute("aria-busy","true");
  show("hint",false);show("empty",false);
  put("question",question||"想查哪句话？");
  if(!free&&question.includes("，")){
    const pivot=question.lastIndexOf("，")+1;
    if(pivot>7&&question.length-pivot>=6)by("question").replaceChildren(
      document.createTextNode(question.slice(0,pivot)),node("wbr"),node("span","question-end",question.slice(pivot)));
  }
  if(!question){
    put("cost","新问题只查文字。请别输入私人内容。");
    put("empty","输入几个词，再点“查一查”。用例中没有真实聊天。");
    show("empty",true);
    by("scene").setAttribute("aria-busy","false");
    return;
  }
  const reply=await sdk.search(question,useSemantic);
  if(current!==counter||!sdk||!reply)return;
  result=reply;
  by("scene").setAttribute("aria-busy","false");
  const okay=reply.current();
  by("none").disabled=!okay;
  const count=reply.candidates.length;
  put("live","当前问题，"+question+"。找到 "+count+" 条候选。");
  const timing=reply.ms<.1?"不到 0.1":reply.ms.toFixed(1);
  put("meter","读了 "+reply.reads.toLocaleString("en-US")+" 条原文　·　"+timing+" 毫秒");
  put("cost",!okay?"没有可用的查阅结果。":useSemantic?"已比较 5,000 个预先算好的向量。耗时不含编码。":"扫描内存里的文字。没有使用压缩向量。");
  if(!count){
    put("empty",!okay?"这次没有查阅记录。试试另一个历史问题。":"用这种说法没找到匹配的原话。可以换一种说法。");
    show("empty",true);
    return;
  }
  for(const [j,n] of reply.candidates.entries()){
    const li=node("li"),b=node("button","hit");
    b.type="button";
    const arrow=node("span","","→");arrow.setAttribute("aria-hidden","true");
    b.append(node("span","index",String(j+1).padStart(2,"0")),source(n),arrow);
    b.addEventListener("click",()=>{if(result===reply)choose(j,true).catch(fail);});
    li.append(b);
    by("hits").append(li);
  }
  show("hint",true);
}
function explain(kind,target,slot){
  const position=target>=0?"后来那句排在第 "+(target+1)+" 条。":"这次的候选里没有后来的那句。";
  const copy={
    early:["这是当初的说法。","它能告诉你当时怎么想。"+position],
    later:["找到了后来那一句。","读到新的进展，也要留意这是哪一天。之后有没有变化，还要听今天的说法。"],
    other:["这说的是另一个人。","两个人提到了相似的事。"+position],
    unrelated:["这两件事还连不起来。","这条原话没有给出题目问的进展。"+position],
    none:[target<0?"这次，后续没有被找到。":"还有一句可以看看。",position+"即使找到了，也只能说明那次的记录。"],
    unknown:["这件事没有足够的依据。","题目问的细节没有写在故事里。"+(slot===null?"留空就好。":"选中的句子可能有相同的词。引用它也回答不了这个问题。")],
    free:[slot===null?"这次不引用。":"这是你选的原话。","新问题没有预先标注的答案。请自己核对说话人、时间和这句话能说明什么。"]
  };
  const [title,body]=copy[kind];
  put("verdict",title);
  put("reason",body);
}
async function choose(slot,move){
  if(!result?.current())return;
  const reading=result;
  const cap=Number(by("limit").value);
  const chosen=await sdk.pick(reading,slot,cap);
  if(!chosen?.current()||result!==reading)return;
  const idx=questionIndex();
  const {kind,references,target}=compare(idx,reading.candidates,slot);
  explain(kind,target,slot);
  selected=slot;
  const hasQuote=slot!==null;
  show("limit-row",hasQuote);
  show("quoted",chosen.reason==="ready");
  show("payload",chosen.reason==="ready");
  if(chosen.reason!=="ready"||move)by("payload").open=false;
  put("quoted",chosen.reason==="ready"?all[reading.candidates[slot]].text:"");
  put("packet",chosen.packet??"");
  put("packet-label",!hasQuote?"没有选用原话":kind==="later"||kind==="free"?"给助手的草稿":"如果照选中的这句发出");
  put("meter2",chosen.reason==="budget"?"预算装不下完整原话，草稿留空。0 个记忆 token。":
    chosen.tokens+" 个记忆 token。仅在本机预览，没有发送。");
  put("references","");
  show("chart-label",!!references.length);show("today",!!references.length);
  for(const [j,n] of references.entries()){
    const mark=reading.candidates[slot]===n;
    const li=node("li","entry"+(mark?" chosen":""));
    const roles=["当初","后来","他人"];
    const line=source(n);
    if(mark)line.querySelector("small").append(node("span","","已选"));
    li.append(node("span","who",roles[j]),line);
    by("references").append(li);
  }
  screen("check");
  put("live",by("verdict").textContent+by("meter2").textContent);
  if(move)focus("verdict");
}
async function start(){
  const current=++counter;
  show("paused",false);show("loading",true);
  put("load-text","正在本机打开 5,000 条虚构发言…");
  if(!data){
    data=await decode(by("fixed").textContent.trim());
    all=labShape(data.raw);
  }
  if(current!==counter)return;
  sdk=lab(data);
  if(!await sdk.prepare()||current!==counter)return;
  by("revoke").disabled=false;
  show("loading",false);show("work",true);
  await find();
}
function bind(id,event,handler){
  by(id).addEventListener(event,ev=>{
    try{Promise.resolve(handler(ev)).catch(fail);}catch{fail();}
  });
}
bind("about","click",()=>by("help").showModal());
bind("close","click",()=>by("help").close());
bind("revoke","click",()=>{abandon();show("paused",true);by("paused-title").focus();});
bind("restart","click",()=>{
  by("story").value="4";by("limit").value="64";semantic=alternate=true;
  return start();
});
bind("none","click",()=>choose(null,true));
bind("story","change",()=>{
  by("words").value=custom="";
  const task=find();
  if(story()===-1)by("words").focus();
  return task;
});
bind("type","submit",ev=>{
  ev.preventDefault();
  custom=by("words").value.trim();
  return find();
});
bind("words","input",()=>{
  if(story()!==-1||!sdk)return;
  custom="";
  return find();
});
for(const [k,v] of [["semantic",true],["text",false]])bind(k,"click",()=>{semantic=v;return find();});
for(const [k,v] of [["literal",false],["rephrase",true]])bind(k,"click",()=>{alternate=v;return find();});
bind("limit","change",()=>mode==="check"?choose(selected,false):undefined);
bind("back","click",()=>{
  if(!result?.current())return;
  selected=undefined;put("packet","");put("quoted","");put("references","");
  screen("choose");
  focus("choose-title");
});
bind("today","click",()=>{
  if(mode!=="check"||!result?.current())return;
  const now=data.today[story()];
  sdk.listen(now);
  if(result.current())throw Error("Pending choice survived a new turn");
  ++counter;
  cleanup();
  put("question","如果今天又变了呢？");
  put("now",now);
  put("meter","这次没有引用旧话。");
  put("cost","0 条历史原文　·　0 个记忆 token");
  screen("new");focus("now");
});
bind("again","click",async()=>{await find();if(result?.current())focus("choose-title");});
window.addEventListener("pagehide",()=>{abandon();show("paused",true);});
start().catch(fail);
