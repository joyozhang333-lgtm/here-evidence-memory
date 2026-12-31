import {checkStatement} from "./statement.js";
import {createMemoryStore,createAgentMemory} from "./agent.js";
import {photoReview,photos} from "./linked-story.js";
const lang=document.documentElement.lang==="zh-Hans"?"zh":"en";
const t=(zh,en)=>lang==="zh"?zh:en;
const panel=document.querySelector("[data-river]");
const story=photoReview({createMemoryStore,createAgentMemory},lang);
const local=q=>panel.querySelector(q);
const toggle=local("button"),copy=photos[lang];
const before=toggle.textContent;
function paint(data){
  const on=!!data.pair;
  toggle.setAttribute("aria-pressed",String(on));
  panel.classList.toggle("linked",on);
  toggle.textContent=on?t("解除关联，再查一次","Unlink and search again"):before;
  local("[data-photo-state]").textContent=on?copy.joined:copy.first;
  local("[data-photo-reply]").hidden=!on;
  local("[data-photo-reply]").textContent=on?copy.response:"";
  local("[data-photo-count]").textContent=t(
    "重新登录后，本次查询读取 "+data.reads+" 条原文。"+(on?" 已找回本人两句。":""),
    "After sign-in, this search used "+data.reads+" source reads."+(on?" Both original quotes found.":""));
}
paint(story.inspect());
toggle.disabled=false;
toggle.addEventListener("click",()=>paint(toggle.getAttribute("aria-pressed")==="true"?story.detach():story.connect()));

function setupReplay(root){
  const find=(el,sel)=>el.querySelector(sel);
  const many=(el,sel)=>Array.from(el.querySelectorAll(sel));
  const stories=many(root,"[data-replay-story]");
  const tabs=many(root,"[data-story-button]");
  const announce=s=>{find(root,".proof-sr").textContent=s};
  function responses(panel,decision){
    const ask=find(panel,"[data-replay-decision]");
    if(!ask)return;
    ask.hidden=!!decision;
    for(const box of many(panel,"[data-replay-answer]"))
      box.hidden=box.dataset.replayAnswer!==decision;
    find(panel,"[data-verdict=undo]").hidden=!decision;
  }
  const nextMode=story=>!find(story,"[data-visit-sheet]").hidden;
  const visits=new Map();
  function resetMode(story){
    for(const node of many(story,"[data-first-intro],[data-first-sheet]"))node.hidden=false;
    for(const node of many(story,"[data-visit-intro],[data-visit-sheet]"))node.hidden=true;
    story.removeAttribute("data-connection");
    find(root,"[data-first-note]").hidden=false;
    find(root,".turns-label").textContent=originalTitle;
  }
  const originalTitle=find(root,".turns-label").textContent;
  function choose(story,n){
    resetMode(story);
    const options=many(story,"[data-clue]");
    for(const btn of options)btn.setAttribute("aria-pressed",String(Number(btn.dataset.clue)===n));
    const views=many(story,"[data-replay-view]");
    for(const [i,view] of views.entries()){
      view.hidden=i!==n;
      find(view,"details").open=false;
      responses(view,"");
    }
    const focus=find(views[n],".proof-outcome h3,[data-replay-decision] p");
    announce(find(story,"h2").textContent+" "+focus.textContent);
    return views[n];
  }
  function selectStory(i,later){
    tabs.forEach((btn,j)=>{
      btn.setAttribute("aria-pressed",String(i===j));
      stories[j].hidden=j!==i;
    });
    const panel=choose(stories[i],later?2:1);
    if(later){
      responses(panel,"confirmed");
      visits.get(stories[i])();
    }
  }
  tabs.forEach((tab,i)=>tab.addEventListener("click",()=>{
    selectStory(i,stories.some(s=>!s.hidden&&nextMode(s)));
  }));
  stories.forEach(story=>{
    visits.set(story,setupVisit(story));
    for(const btn of many(story,"[data-clue]"))
      btn.addEventListener("click",()=>choose(story,Number(btn.dataset.clue)));
    for(const next of many(story,"[data-next-clue]")){
      next.addEventListener("click",()=>{
        const opened=choose(story,2);
        find(opened,"[data-verdict=confirmed]").focus({preventScroll:true});
      });
    }
    for(const btn of many(story,"[data-verdict]")){
      btn.addEventListener("click",()=>{
        const panel=btn.closest("[data-replay-view]");
        const decision=btn.dataset.verdict==="undo"?"":btn.dataset.verdict;
        responses(panel,decision);
        const reply=find(panel,decision?"[data-replay-answer]:not([hidden]) p":"[data-replay-decision] p");
        announce(reply.textContent);
        find(panel,decision==="confirmed"?"[data-visit-go]":decision?"[data-verdict=undo]":"[data-verdict=confirmed]").focus({preventScroll:true});
      });
    }
  });
  function setupVisit(story){
    const get=q=>find(story,q);
    const options=get("[data-visit-options]"),login=get("[data-visit-login]");
    const intro=get("[data-visit-intro]"),sheet=get("[data-visit-sheet]");
    const heading=get("[data-visit-count]"),go=get("[data-visit-go]");
    const products=many(story,"[data-visit-as]");
    let choice,removed,app;
    function focus(node,area=sheet){
      node.focus({preventScroll:true});
      const rect=area.getBoundingClientRect();
      if(rect.top<64||rect.top>innerHeight*.64||rect.bottom<64)
        area.scrollIntoView({block:"start"});
    }
    function ask(){
      choice=null;
      removed=false;
      options.hidden=false;
      login.hidden=true;
      story.dataset.connection="waiting";
      focus(find(options,"h3"),intro.getBoundingClientRect().width>0&&innerWidth<880?intro:sheet);
    }
    function enter(){
      for(const node of many(story,"[data-first-intro],[data-first-sheet]"))node.hidden=true;
      find(root,"[data-first-note]").hidden=true;
      find(root,".turns-label").textContent=t("下一次登录 · 同一账号","Next sign-in · Same account");
      intro.hidden=false;
      sheet.hidden=false;
      ask();
    }
    function back(){
      resetMode(story);
      focus(go,get("[data-first-sheet]"));
    }
    function paint(product,keepFocus=false){
      if(!choice)return;
      app=product;
      const n=removed?0:Number(choice.dataset[app]);
      const has=n===2;
      story.dataset.connection=has?"linked":"apart";
      for(const b of products)b.setAttribute("aria-pressed",String(b.dataset.visitAs===app));
      const label=get("[data-visit-label]");
      label.textContent=removed?t("已解除关联","Link removed"):
        t("上次选择 · ","Saved choice · ")+choice.firstChild.textContent;
      heading.textContent=t(has?"找回当时的两句原话":"这次没有调取原话",has?"Two originals reopened":"No originals opened");
      get("[data-visit-quotes]").hidden=!has;
      get("[data-visit-alone]").hidden=has;
      get("[data-visit-reason]").textContent=removed?
        t("日记和个人助手都已断开这条关联。两句原话仍在各自的对话里。","The link is gone in both apps. Each message remains in its original conversation."):
        choice.dataset.visitChoice==="0"?
        t("上次只一起看过。再登录时，没有保存的关联。","The quotes were viewed together once. No link was saved."):
        t("只授权了日记。个人助手不能通过这条关联读取旧对话。","Only Journal was selected. Assistant can’t use this link to reopen the quotes.");
      get("[data-visit-remove]").hidden=removed||choice.dataset.visitChoice==="0";
      announce(label.textContent+" "+products.find(b=>b.dataset.visitAs===app).textContent+" "+heading.textContent);
      if(!keepFocus)focus(heading);
    }
    go.addEventListener("click",enter);
    get("[data-visit-back]").addEventListener("click",back);
    get("[data-visit-reset]").addEventListener("click",ask);
    for(const button of many(story,"[data-visit-choice]")){
      button.addEventListener("click",()=>{
        choice=button;
        options.hidden=true;login.hidden=false;
        paint(button.dataset.visitChoice==="1"?"journal":"assistant");
      });
    }
    for(const button of products)button.addEventListener("click",()=>{
      // WebKit can move focus to the page after a pointer click. Keep Escape
      // and the following Tab inside the active story without moving the page.
      button.focus({preventScroll:true});
      paint(button.dataset.visitAs,true);
    });
    get("[data-visit-remove]").addEventListener("click",()=>{removed=true;paint(app)});
    story.addEventListener("keydown",event=>{
      if(event.key==="Escape"&&nextMode(story)){event.preventDefault();back()}
    });
    return enter;
  }
  // A shared link opens the fictional choice screen. No choice is made.
  function openExample(){
    if(location.hash==="#crosscheck"){
      selectStory(0,false);
      return;
    }
    if(!["#return-visit","#return-letter"].includes(location.hash))return;
    selectStory(location.hash==="#return-letter"?1:0,true);
    root.scrollIntoView({block:"start"});
  }
  openExample();
  window.addEventListener("hashchange",openExample);
}
document.querySelectorAll("[data-replay]").forEach(setupReplay);

// The date choices replay private search on fictional pairs. Only the
// selected episode is opened in this transient, browser-local SDK example.
function schoolReview(scene){
  const key="school-"+scene.dataset.doorEpisode;
  const owner={tenantId:"fictional",userId:"mother",space:"visits"};
  const store=createMemoryStore({topicIndex:true,endpointIndex:true});
  const start=()=>createAgentMemory({store,clock:()=>Date.UTC(2026,3,1)});
  const open=(memory,product)=>memory.forProduct({...owner,product});
  const memory=start();
  const apps=[open(memory,"journal"),open(memory,"coach")];
  for(const app of apps)app.grant();
  function save(quote,i){
    const status=apps[i%2].remember({sessionId:key+"-"+i,turnId:"turn",
      at:Date.parse(quote.dataset.at),text:quote.textContent,factKey:key});
    if(status!=="ok")throw Error("Recheck fictional school visit");
  }
  const quotes=Array.from(scene.querySelectorAll(".proof-quote blockquote"));
  quotes.forEach(save);
  const chat=open(start(),"coach").conversation(()=>true);
  const view=chat.originals(key,{which:"all",maxReads:2});
  const rows=view.read();
  if(rows?.length!==2||rows.some((r,i)=>r.text!==quotes[i].textContent||r.at!==Date.parse(quotes[i].dataset.at)))
    throw Error("Expected two dated sources");
  const topics=[key];
  const prior=chat.compare({topics,maxReads:1}).read();
  if(prior?.entries[0].latest.text!==rows[1].text)throw Error("Unexpected latest message");
  const from=prior.mark;
  const pending=chat.guard({topics,from,maxReads:1,maxAgeMs:366*86400000});
  if(!pending.isCurrent())throw Error("Expected a live reference");
  return {
    close:chat.close,
    advance(){
      const next=scene.querySelector("[data-door-new]");
      save(next,2);
      if(pending.isCurrent())throw Error("The previous view must expire");
      const review=chat.compare({topics,from,maxReads:2});
      const data=review.read();
      if(!data?.changed||data.entries[0].previous.text!==rows[1].text||
         data.entries[0].latest.text!==next.textContent||review.readCount!==2)
        throw Error("Review the update with its original context");
      return review.readCount;
    }
  };
}

function setupSchool(root){
  const one=(el,q)=>el.querySelector(q);
  const many=q=>Array.from(root.querySelectorAll(q));
  const list=one(root,"[data-door-list]"),scenes=many("[data-door-episode]");
  const options=many("[data-door-open]"),chips=many("[data-door-clue]");
  const announce=one(root,"[data-door-announce]");
  const info=one(root,"[data-door-match]");
  let review;
  function focus(node){
    node.focus({preventScroll:true});
    const area=one(root,".door-view").getBoundingClientRect();
    if(area.top<62||area.top>innerHeight*.53)one(root,".door-view").scrollIntoView({block:"start"});
  }
  one(root,".door-view").hidden=false;
  function filter(n){
    root.dataset.doorFocus=n;
    for(const chip of chips)chip.setAttribute("aria-pressed",String(chip.dataset.doorClue===n));
    for(const card of options)card.hidden=n!=="-1"&&n!==card.dataset.doorOpen;
    info.textContent=n==="-1"?t("匹配 2 段","2 matches"):t("匹配 1 段","1 match");
    announce.textContent=info.textContent;
  }
  function back(restoreFocus=true){
    review?.close();review=undefined;
    for(const scene of scenes)scene.hidden=true;
    list.hidden=false;
    delete root.dataset.checkedReads;
    filter("-1");
    if(restoreFocus)focus(one(list,"h3"));
  }
  function display(i,step){
    const scene=scenes[i];
    if(step===0){
      review?.close();
      review=schoolReview(scene);
      delete root.dataset.checkedReads;
    }
    if(step===2)root.dataset.checkedReads=String(review.advance());
    list.hidden=true;
    root.dataset.doorFocus=i;
    for(const s of scenes)s.hidden=s!==scene;
    for(const el of scene.querySelectorAll("[data-door-state]"))
      el.hidden=Number(el.dataset.doorState)!==step;
    focus(one(scene,"[data-door-state]:not([hidden]) h3"));
  }
  for(const chip of chips)chip.addEventListener("click",()=>{
    chip.focus({preventScroll:true});
    filter(chip.dataset.doorClue);
  });
  for(const item of options)item.addEventListener("click",()=>display(Number(item.dataset.doorOpen),0));
  for(const b of many("[data-door-return]"))b.addEventListener("click",()=>back());
  for(const b of many("[data-door-action]"))b.addEventListener("click",()=>{
    const i=Number(b.closest("[data-door-episode]").dataset.doorEpisode);
    display(i,{ask:1,next:2,restart:0}[b.dataset.doorAction]);
  });
  root.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&list.hidden&&!event.target.closest("[data-speaker]")){event.preventDefault();back()}
  });
  window.addEventListener("pagehide",()=>review?.close());
  window.addEventListener("pageshow",event=>{
    if(event.persisted&&list.hidden)back(false);
  });
}
document.querySelectorAll("[data-school]").forEach(setupSchool);

// Replay four fictional dates. No real login or history. Every role below
// was supplied by the story's author, never inferred by the ranking model.
function setupSpeaker(panel){
  const buttons=[...panel.querySelectorAll("[data-voice-step]")];
  const frames=[...panel.querySelectorAll("[data-basis]")];
  const sources=frames.map(frame=>frame.querySelector("[data-voice-source]"));
  const strip=panel.querySelector(".voice-rail");
  const question=panel.querySelector("[data-voice-question]").textContent;
  const warning=panel.querySelector("[data-voice-stop]");
  let selected=0,active;
  function retire(){
    active?.close();active=undefined;
    for(const frame of frames)frame.hidden=true;
    delete panel.dataset.verified;
    delete panel.dataset.retired;
    delete panel.dataset.privateUpdate;
  }
  async function show(n){
    retire();
    warning.hidden=true;
    selected=n;
    buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===n)));
    strip.style.setProperty("--progress",(n/3)*100+"%");
    const topic="seat-conversation";
    const store=createMemoryStore({topicIndex:true,endpointIndex:true});
    const memory=createAgentMemory({store,clock:()=>Date.UTC(2025,9,1)});
    const app=memory.forProduct({userId:"fictional",tenantId:"story",space:"one",product:"journal"});
    app.grant();
    const chat=app.conversation(()=>active===chat);
    active=chat;
    let previous;
    try{
      // Rebuild through the requested day only. Moving back never
      // deletes an update or rewrites history in a real account.
      for(let i=0;i<=n;i++){
        const source=sources[i];
        // The final follow-up stays in its source journal. Handle it as
        // private input on this connection, without importing or retrying it.
        if(i===3){
          if(!previous?.read()?.report)throw Error("Expected the earlier report");
          const prior=app.status().revision;
          const stop=chat.receive(source.textContent,{private:true});
          if(stop.action!=="pause"||stop.packet||!stop.isCurrent()||
             previous.read()!==null||app.status().revision!==prior)
            throw Error("A private correction must retire the earlier view without a write");
          panel.dataset.verified="withdrawn";
          panel.dataset.retired="true";
          panel.dataset.privateUpdate="true";
          frames[i].querySelector("[data-voice-status]").textContent=
            t("本次更正 · 旧答复已停用","Correction · Earlier reply set aside");
          frames[i].hidden=false;
          break;
        }
        const result=app.remember({sessionId:"day-"+i,turnId:"entry",factKey:topic,
          text:source.textContent,at:Date.parse(source.dataset.at)});
        if(result!=="ok")throw Error("Could not check the example");
        if(i!==n&&!(n===3&&i===2))continue;
        const view=checkStatement({conversation:chat,topic,question});
        if(view.inspect()?.source.text!==source.textContent)throw Error("Check the fictional source");
        const checked=await view.classify(({choices})=>choices[frames[i].dataset.basis]);
        if(active!==chat)return;
        const value=checked.read();
        if(!value||value.basis!==frames[i].dataset.basis||
           (i===2?value.report?.text!==source.textContent:value.report!==null))
          throw Error("Check the source role");
        if(i!==n){previous=checked;continue}
        panel.dataset.verified=value.basis;
        const status=value.report?t("妈妈转述了女儿的回答","As reported by her mother"):
          t("还没有女儿的回答","No answer from her yet");
        frames[i].querySelector("[data-voice-status]").textContent=status;
        frames[i].hidden=false;
      }
    }catch{
      if(active!==chat)return;
      retire();warning.hidden=false;
    }
  }
  function reveal(){
    panel.open=true;
    panel.scrollIntoView({block:"start"});
  }
  strip.hidden=false;
  for(const [i,b] of buttons.entries())b.addEventListener("click",()=>{
    b.focus({preventScroll:true});
    void show(i);
  });
  panel.addEventListener("toggle",()=>{
    if(panel.open)void show(selected);
    else {retire();selected=0}
  });
  panel.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&panel.open){
      event.preventDefault();panel.open=false;
      panel.querySelector("summary").focus({preventScroll:true});
    }
  });
  panel.closest("[data-school]").querySelector("[data-to-speaker]").addEventListener("click",()=>{
    reveal();panel.querySelector("summary").focus({preventScroll:true});
  });
  const deepLink=()=>{if(location.hash==="#"+panel.id)reveal()};
  window.addEventListener("hashchange",deepLink);
  window.addEventListener("pagehide",retire);
  window.addEventListener("pageshow",event=>{if(event.persisted&&panel.open)void show(selected)});
  if(panel.open)void show(0);
  deepLink();
}
document.querySelectorAll("[data-speaker]").forEach(setupSpeaker);
