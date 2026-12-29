// Deliberately fictional. One in-memory space per try. No form inputs,
// network requests, model, scheduled notifications or shared browser state.
export function tonight(createAgentMemory,lang){
  const zh=lang==="zh";
  const t=(a,b)=>zh?a:b;
  const account={tenantId:"example",userId:"reader",space:"fiction"};
  const apps=["journal","companion","planner"];
  const labels=t(["日记","陪伴助手","日程助手"],["Journal","Companion","Planner"]);
  const memory=createAgentMemory({clock:()=>Date.UTC(2026,10,19,13,30)});
  const app=n=>memory.forProduct({...account,product:apps[n]});
  const [journal,companion,planner]=apps.map((_,i)=>app(i));
  for(const source of [journal,companion,planner])source.grant();
  const dates=[[0,12],[2,24],[6,9],[10,19]];
  const source=(i,n)=>({product:apps[n],sessionId:"evening-"+i,turnId:"first",
    at:Date.UTC(2026,...dates[i],13,20)});
  const addresses=[source(0,0),source(1,0),source(2,1),source(3,2)];
  const words=[
    t("我想让你每天睡前提醒我写三件好事。","Remind me every night to write down three good things."),
    t("每天睡前，提醒我读十分钟书吧。","Remind me to read for ten minutes every night."),
    t("最近下夜班太晚，先把这个习惯停一阵。","I get home so late after my shift. Let’s put this habit on hold for a while.")
  ];
  const once=t("只在今晚提醒我一次，明天不用。","Just remind me once tonight. No reminder tomorrow.");
  const alone=t("今晚我想自己来，不用提醒。","I’ll do it on my own tonight. No need to remind me.");
  const tasks=t(["写三件好事","读十分钟书"],["write down three good things","read for ten minutes"]);
  const save=(i,text)=>{
    const {product,...row}=addresses[i];
    if(app(apps.indexOf(product)).remember({...row,text})!=="ok")throw Error("Check the fictional source");
  };
  words.forEach((text,i)=>save(i,text));
  const date=new Intl.DateTimeFormat(t("zh-Hans","en-US"),{month:"short",day:"numeric",timeZone:"UTC"});
  const mark=r=>date.format(r.at)+"　"+labels[apps.indexOf(r.product)];
  let generation=0;
  function login(n){
    const id=++generation;
    const signedIn=()=>id===generation;
    const reader=app(n);
    const chat=reader.conversation(signedIn);
    const pick=i=>{
      const receipt=reader.revisit(addresses[i],{signedIn});
      if(receipt.evidence.length!==1||!reader.isCurrent(receipt))throw Error("Check selected original");
      return {receipt,index:0};
    };
    return {signedIn,chat,pick,reader};
  }
  let member=login(1),phase="choose",selected,view;
  const topic="evening-demo"; // Only one fictional thread, no inferred subject.
  const confirm=(a,b)=>{
    const picks=[member.pick(a),member.pick(b)];
    memory.confirmConnection(account,picks,{topic,signedIn:member.signedIn});
  };
  const endSession=()=>{generation++;member.chat.close();};
  const current=()=>{
    if(!member.signedIn())throw Error("Expired");
    if(phase==="choose")return {phase,rows:[0,1,2].map(i=>member.pick(i).receipt.evidence[0])};
    if(phase==="unsure")return {phase,rows:[]};
    const rows=view?.read();
    if(!rows)throw Error("No longer available");
    return {phase,rows,task:tasks[selected]};
  };
  function act(which){
    if(!member.signedIn())throw Error("Expired");
    if(phase==="choose"&&["journal","read","unsure"].includes(which)){
      selected=which==="journal"?0:which==="read"?1:undefined;
      if(selected!==undefined)confirm(selected,2);
      endSession();
      member=login(2);
      view=member.chat.originals(topic,{which:"all",maxReads:2});
      phase=selected===undefined?"unsure":"today";
      if(phase==="unsure"&&view.action!=="empty")throw Error("Unexpected connection");
    }else if(phase==="today"&&(which==="once"||which==="alone")){
      // Both options are explicit, topic-bound UI replies, never an
      // interpretation of free text. Present preference takes precedence.
      const text=which==="once"?once:alone;
      const turn=member.chat.receive(text,{listenOnly:true});
      if(turn.packet||!turn.isCurrent()||view.read()!==null)throw Error("Unexpected context");
      save(3,text);
      confirm(selected,3);
      endSession();
      member=login(0);
      view=member.chat.originals(topic,{which:"all"});
      phase=which;
    }else if(["today","once","alone"].includes(phase)&&which==="withdraw"){
      companion.revoke();
      if(view.read()!==null)throw Error("Outdated view");
      view=member.chat.originals(topic,{which:"all"});
      phase="withdrawn";
    }else throw Error("Unexpected story action");
    return current();
  }
  // Explicit, locally simulated transfer. Opening a direct view by itself
  // never calls this function. Quote text does not leave the browser.
  function preview(limit,countTokens){
    if(phase!=="today"||!member.signedIn()||view.read()?.length!==2)return null;
    const {reader}=member;
    const request=reader.trace(t("睡前提醒，之前说了什么？","What did I say about a bedtime reminder?"),{topic,maxReads:2});
    const packet=reader.packet(request,{language:lang,format:"history",requireAll:true,maxTokens:limit,countTokens});
    if(!member.signedIn()||!reader.isCurrent(packet)||request.readCount!==2)return null;
    if(packet.reason==="budget")return {text:"",tokens:0,required:true};
    if(packet.reason!=="ready"||reader.cite(packet,[1,2]).reason!=="resolved"||
        reader.cite(packet,[1]).reason!=="incomplete")return null;
    return {text:packet.text,tokens:packet.tokens,required:false};
  }
  return {current,act,mark,preview,endSession};
}

export function mountTonight(createAgentMemory,lang){
  const t=(a,b)=>lang==="zh"?a:b;
  const root=document.querySelector("#tonight");
  // Counts apply to exact, static payload strings only. If the page and
  // package disagree, never show a plausible number for a different quote.
  const counts=new Map(JSON.parse(root.dataset.measured));
  delete root.dataset.measured;
  const live=root.querySelector("[data-evening]");
  const message=root.querySelector("[data-evening-error]");
  const lead=root.querySelector("[data-ask]");
  const firstLead=lead.textContent;
  const initial=live.cloneNode(true);
  let session=tonight(createAgentMemory,lang);
  function el(tag,content,cls){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(content!==undefined)node.textContent=content;
    return node;
  }
  function button(key,label){
    const b=el("button",label,"night-action");
    b.type="button";b.dataset.step=key;return b;
  }
  function inputDetails(){
    const box=el("details",undefined,"night-preview");
    const tools=el("div",undefined,"preview-choices");
    const cap=t("记忆输入上限","Memory token limit");
    tools.setAttribute("role","group");
    tools.setAttribute("aria-label",cap);
    tools.append(el("span",t("上限","Limit")));
    const status=el("p");
    status.setAttribute("role","status");
    const payload=el("pre");
    const show=n=>{
      if(!live.contains(box)||!box.open)return;
      const result=session.preview(n,text=>counts.get(text));
      if(!result)throw Error("Expired input");
      status.textContent=result.required?
        t("0 token。放不下整组原话，这次两句都不发。","0 tokens. Both quotes won’t fit, so both stay out."):
        t("两句都在，合计 ","Both quotes fit in ")+result.tokens+t(" 个 token。"," tokens.");
      payload.textContent=result.text;
      payload.hidden=!result.text;
      for(const choice of tools.querySelectorAll("button"))
        choice.setAttribute("aria-pressed",String(Number(choice.dataset.budget)===n));
    };
    for(const n of [48,60,64]){
      const choice=el("button",String(n));
      choice.type="button";
      choice.dataset.budget=String(n);
      choice.setAttribute("aria-label",n+" tokens");
      choice.addEventListener("click",()=>{try{show(n);}catch{fail();}});
      tools.append(choice);
    }
    box.append(el("summary",t("如果请 AI 回顾，它能读到哪几句？","Which words could the AI read?")),
      tools,status,payload,
      el("small",t("本地模拟，未发送。按 o200k_base 预先计数，只算这段记忆。","Local preview. Nothing sent. Precomputed o200k_base counts cover memory only.")));
    box.addEventListener("toggle",()=>{
      if(!box.open){payload.textContent="";status.textContent="";return;}
      try{show(64);}catch{fail();}
    });
    return box;
  }
  function render(state){
    const {rows,phase,task}=state;
    live.dataset.stage=phase;
    if(phase==="choose"){
      live.replaceChildren(...initial.cloneNode(true).childNodes);
      live.querySelectorAll("button").forEach(b=>{b.disabled=false;});
      lead.textContent=firstLead;return;
    }
    const reset=button("reset",t("换个选择","Try another choice"));
    const heading=el("h2");
    heading.tabIndex=-1;
    lead.textContent=phase==="withdrawn"?
      t("你在另一个应用关掉了共享。这里会立即收起那段原话。","You switched off sharing in one app. Its message is no longer visible here."):
      phase==="once"||phase==="alone"?
        t("今天的决定也保留了下来。每句话都带着当时的日期和出处。","Your choice today is part of the history too. Each entry has a date and a source."):
        t("四个月后，你用同一账号打开日程助手。它还记得些什么？","Four months later, you sign into your planner with the same account. What can it remember?");
    live.replaceChildren(heading);
    if(phase==="unsure"){
      heading.textContent=t("那就先留个问号。","It can stay an open question.");
      live.append(el("p",t("换到日程助手，找不到你确认过的关联。两条旧提醒都不能替你回答今晚想怎么过。","In the planner, neither reminder is linked to the pause. The old requests can’t say what you want tonight.")),reset);
      return;
    }
    heading.textContent=phase==="today"?t("11 月，换到日程助手","November, in your planner"):
      phase==="withdrawn"?t("陪伴助手已停止共享","Sharing from Companion is off"):
      t("回到日记，看看三次原话","Back in your journal, all three entries are here");
    const list=el("ol",undefined,"night-sources");
    for(const row of rows){
      const li=el("li");
      li.append(el("small",session.mark(row)),el("span",row.text));
      list.append(li);
    }
    live.append(list);
    if(phase==="today"){
      const prompt=el("p",t("今晚"+task+"，要我提醒吗？","Would you like a reminder to "+task+" tonight?"),"night-question");
      live.append(prompt,button("once",t("只提醒今晚","Just tonight")),button("alone",t("我自己来","I’ll do it myself")));
    }else{
      live.append(el("p",phase==="withdrawn"?
        t("那次对话已经不可见。只凭剩下的记录，不能说你每天都想收到提醒。","That conversation is no longer available. The remaining messages don’t justify a daily reminder."):
        phase==="once"?t("提醒只限今晚。明晚，不用再提醒。","“Once tonight” means just that. The first request can’t restart daily reminders tomorrow."):
        t("今晚留给你自己。至于以后，等你再说。","Tonight is yours. Later can wait."),"night-outcome"));
    }
    const foot=el("div",undefined,"night-foot");
    if(phase!=="withdrawn")foot.append(button("withdraw",t("撤回陪伴助手的共享","Revoke Companion access")));
    foot.append(reset);live.append(foot);
    if(phase==="today")live.append(inputDetails());
  }
  function fail(){
    session.endSession();live.replaceChildren();lead.hidden=true;message.hidden=false;
  }
  try{
    render(session.current());
    live.addEventListener("click",event=>{
      const b=event.target.closest("[data-step]");
      if(!b||!live.contains(b))return;
      try{
        const key=b.dataset.step;
        if(key==="reset"){
          session.endSession();
          session=tonight(createAgentMemory,lang);
          render(session.current());
        }else render(session.act(key));
        const heading=live.querySelector("h2");
        heading?.focus({preventScroll:true});
        if(heading&&(heading.getBoundingClientRect().top<0||heading.getBoundingClientRect().bottom>innerHeight))
          heading.scrollIntoView({block:"start"});
      }catch{fail();}
    });
  }catch{fail();}
}
