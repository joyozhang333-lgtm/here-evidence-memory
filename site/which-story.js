// A replay of ranked choices, followed by real original reads in the SDK.
// Ranking was measured in SQLite. Only three fictional sources are loaded
// locally, in the selected language, to demonstrate the second step.
export function replayChoice(createAgentMemory,sample) {
  const memory=createAgentMemory({clock:()=>Date.UTC(2026,11,10)});
  const [early,later,other]=sample.rows;
  if(early.factKey!==later.factKey||early.factKey===other.factKey||
    new Set(sample.rows.map(x=>x.product)).size!==3)throw Error("Invalid fictional story");
  const apps=sample.rows.map(({product,...turn})=>{
    const app=memory.forProduct({tenantId:"example",userId:"illustration",product});
    app.grant();
    if(app.remember(turn)!=="ok")throw Error("Could not load illustration");
    return app;
  });
  let active=true,finished=false,old;
  const chat=apps[2].conversation(()=>active);
  // Keys are owned by this in-browser fictional fixture. A real app keeps
  // them server-side, tied to a still-current receipt and verified login.
  const available=()=>active&&!finished;
  function select(rank){
    if(!available()||(rank!==0&&rank!==1))throw Error("Unavailable choice");
    const selected=rank===0?other:early;
    const result=chat.originals(selected.factKey,{maxReads:3});
    const quotes=result.read();
    if(!quotes||quotes.length!==(rank===0?1:2))throw Error("Missing source");
    if(old&&old.read()!==null)throw Error("Old selection survived");
    old=result;
    return quotes[quotes.length-1];
  }
  function finish(action){
    if(!available()||!old||old.read()?.length!==2)throw Error("Select a current story");
    let result;
    if(action==="revoke"){
      apps[1].revoke();
      if(old.read()!==null)throw Error("Expired view still available");
      const remaining=chat.originals(early.factKey,{maxReads:3}).read();
      if(remaining?.length!==1||remaining[0].text!==early.text)throw Error("Unexpected source");
      result=remaining[0];
    }else if(action==="now"){
      const today=chat.receive(sample.now,{listenOnly:true});
      if(!today.isCurrent()||today.packet||old.read()!==null)throw Error("Old view survived");
      result={text:sample.now};
    }else throw Error("Invalid choice");
    finished=true;
    return result;
  }
  return {select,finish,close(){active=false;chat.close();}};
}

export function mountWhichStory(createAgentMemory,root) {
  const {samples,labels,lang}=JSON.parse(root.querySelector("#which-input").textContent);
  const t=(zh,en)=>lang==="zh"?zh:en;
  const envelope=root.ownerDocument?.querySelector('#letters [data-letter="changed"]');
  if(envelope)mountLetter(createAgentMemory,envelope,t);
  const $=id=>root.querySelector("#which-"+id);
  const buttons=[...root.querySelectorAll("[data-which]")];
  const tabs=[...root.querySelectorAll("[data-case]")];
  const [reset,now,revoke,instruction,note]=["reset","now","revoke","instruction","note"].map($);
  const hint=instruction.textContent;
  const mark=row=>new Date(row.at).toISOString().slice(0,10)+" · "+labels[row.product];
  let sample,example;
  function draw(index) {
    example?.close();
    sample=samples[index];
    example=replayChoice(createAgentMemory,sample);
    tabs.forEach((tab,i)=>{
      tab.setAttribute("aria-pressed",String(i===index));tab.disabled=false;
    });
    if(sample.splitAfter){
      $("question").replaceChildren(sample.question.slice(0,sample.splitAfter),
        document.createElement("br"),sample.question.slice(sample.splitAfter));
    }else $("question").textContent=sample.question;
    $("lead").textContent=sample.intro;
    buttons.forEach((button,i)=>{
      const source=sample.rows[i===0?2:0];
      button.querySelector("small").textContent=mark(source);
      button.querySelector("strong").textContent=source.text;
      button.setAttribute("aria-pressed","false");button.disabled=false;
    });
    instruction.textContent=hint;instruction.hidden=false;
    note.querySelector("blockquote").textContent="";
    note.querySelector(".which-meta").textContent="";
    note.querySelector(".which-context").textContent="";
    note.hidden=now.hidden=revoke.hidden=reset.hidden=true;
  }
  function reveal(label,words,meaning){
    instruction.hidden=true;
    note.querySelector(".which-meta").textContent=label;
    note.querySelector("blockquote").textContent=words;
    note.querySelector("blockquote").hidden=!words;
    note.querySelector(".which-context").textContent=meaning;
    note.hidden=false;reset.hidden=false;
  }
  function select(rank){
    const row=example.select(rank);
    buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(rank===i)));
    if(rank){
      reveal(t("同一件事的后续","What came next")+" · "+mark(row),row.text,sample.right+" "+sample.rankNote);
    } else {
      reveal(t("这句话说的是另一个人","This is someone else’s story"),"",sample.wrong);
    }
    now.hidden=revoke.hidden=!rank;
    (rank?now:note).scrollIntoView({block:"nearest"});
  }
  function finish(mode){
    const row=example.finish(mode);
    if(mode==="now")reveal(t("今天 · 你刚刚说","Today · Your new message"),row.text,sample.today);
    else reveal(t("撤回后 · 仍可见的原话","After withdrawal · Remaining words"),row.text,
      t("当时的计划还在。后续已经退出共享，旧的引用也已失效。","The earlier plan is still visible. The follow-up is no longer shared, and the previous reference has expired."));
    buttons.forEach(b=>b.disabled=true);
    now.hidden=revoke.hidden=true;
    note.focus({preventScroll:true});
    note.scrollIntoView({block:"nearest"});
  }
  function safely(fn){
    return ()=>{
      try{fn();}
      catch{
        example?.close();
        for(const b of [...buttons,now,revoke])b.disabled=true;
        now.hidden=revoke.hidden=true;
        reveal(t("这次没有可用的来源","Source unavailable"),"",t("请重新打开示例。","Please reload the example."));
      }
    };
  }
  reset.addEventListener("click",safely(()=>{draw(samples.indexOf(sample));buttons[0].focus({preventScroll:true});root.scrollIntoView({block:"start"});}));
  for(const [i,b] of tabs.entries())b.addEventListener("click",safely(()=>draw(i)));
  for(const [i,b] of buttons.entries())b.addEventListener("click",safely(()=>select(i)));
  note.tabIndex=-1;
  now.addEventListener("click",safely(()=>finish("now")));
  revoke.addEventListener("click",safely(()=>finish("revoke")));
  draw(0);
}

// This is a separate, unscored interaction on an explicitly selected quote.
// It demonstrates cancellation with the SDK. Ranking above is a recorded replay.
function mountLetter(createAgentMemory,root,t){
  const el=q=>root.querySelector(q);
  const past=el(".letter-opening"),present=el(".letter-today");
  const next=el(".letter-next"),back=el(".letter-back");
  const label=el(".letter-wording"),tag=el("summary small");
  const first=label.textContent,heading=tag.textContent;
  function choose(today){
    label.textContent=today?t("要从上次的事讲起吗？","Do we start with the old letter?"):first;
    tag.textContent=today?t("今天的信","Today’s letter"):heading;
    past.hidden=today;
    present.hidden=!today;
  }
  next.addEventListener("click",()=>{
    const memory=createAgentMemory({clock:()=>Date.UTC(2026,11,10)});
    const writer=memory.forProduct({tenantId:"fixture",userId:"reader",product:"companion"});
    writer.grant();
    const chat=writer.conversation(()=>true);
    try{
      const at=Date.parse(el(".letter-opening time").dateTime);
      const text=el(".letter-opening blockquote").textContent;
      const ok=writer.remember({sessionId:"past",turnId:"one",text,at,factKey:"letter"});
      if(ok!=="ok")throw Error();
      const old=chat.originals("letter",{maxReads:1});
      if(old.read()?.[0]?.text!==text)throw Error();
      const now=chat.receive(el(".letter-today blockquote").textContent,{listenOnly:true});
      if(!now.isCurrent()||now.action!=="listen"||now.packet||old.read()!==null)throw Error();
      choose(true);
      back.focus({preventScroll:true});
      root.scrollIntoView({block:"nearest"});
    }catch{
      next.disabled=true;
      next.textContent=t("示例暂时无法运行。","Example unavailable.");
    }finally{chat.close();}
  });
  back.addEventListener("click",()=>{choose(false);next.focus({preventScroll:true});root.scrollIntoView({block:"nearest"});});
  root.addEventListener("toggle",()=>{if(!root.open)choose(false);});
  next.hidden=false;
}
