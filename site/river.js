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
    for(const button of products)button.addEventListener("click",()=>paint(button.dataset.visitAs,true));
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
