// Fictional, isolated examples. No account, network, stored browser data,
// generative model, notifications or booking. Every quotation rendered after
// an action comes from a fresh SDK view or the user's present choice.
export function solo(createAgentMemory,replyReader,language,variant="self"){
  const t=(z,en)=>language==="zh"?z:en;
  let now=Date.UTC(2026,11,11,9);
  const clock=()=>now;
  const memory=createAgentMemory({clock});
  const scope={tenantId:"fiction",userId:"singer",space:"personal"};
  const products=["journal","companion","assistant"];
  const identity=i=>({...scope,product:products[i]});
  const app=i=>memory.forProduct(identity(i));
  for(let i=0;i<3;i++)app(i).grant();
  const sayings=[
    t("我一直觉得自己不可能唱歌给人听，所以没答应去合唱团。","I didn’t join the choir. I couldn’t imagine singing in front of anyone."),
    variant==="self"?
      t("上周我进合唱团了。人多反倒很安心。独唱还是算了。","I joined the choir last week. It feels safe singing with so many people. I’d still pass on a solo."):
      t("室友参加合唱团，第一次就被挑去独唱。","My roommate joined a choir and got picked for a solo on the first day.")
  ];
  const when=[Date.UTC(2026,2,12),Date.UTC(2026,9,17),Date.UTC(2026,11,11,9,5)];
  const place=i=>Object.freeze({...identity(i),sessionId:"choir",turnId:"first",at:when[i]});
  const write=(i,text)=>{
    const {sessionId,turnId,at}=place(i);
    if(app(i).remember({sessionId,turnId,at,text})!=="ok")throw Error("Missing example message");
  };
  write(0,sayings[0]);write(1,sayings[1]);
  // The demo host records the author's Reply action. Only the two addresses
  // are in this map. Both chats remain separate, with no new topic or fact.
  const edge={parent:place(0),reply:place(1)};
  let version=1,session=1,stage="start",handle,view,thought;
  const connect=(i,which)=>{
    handle?.close();
    const id=++session;
    handle=replyReader({memory,identity:identity(i),products,clock,version:()=>version,
      signedIn:()=>id===session,
      resolve:(_,position)=>version===1&&[edge.parent,edge.reply].some(item=>
        item.product===position.product&&item.sessionId===position.sessionId&&
        item.turnId===position.turnId&&item.at===position.at)?edge:null});
    view=handle.inspect(place(which));
  };
  connect(2,0);
  function read(){
    if(stage==="pause"||stage==="closed")return null;
    const records=view.read();
    if(!records||records.length!==1)throw Error("Unavailable view");
    return {...records[0],stage,variant,thought};
  }
  function action(step){
    if(stage==="start"&&step==="expand"){
      if(!view.open(0)||view.read()[0].relation!=="response")throw Error("Missing reply");
      stage="open";
    }else if(stage==="open"&&step==="withdraw"){
      const previous=view;
      app(1).revoke();version++;
      if(previous.read()!==null)throw Error("The reply is still live");
      connect(2,0);
      if(view.open(0))throw Error("The source is still shared");
      stage="withdrawn";
    }else if((stage==="open"||stage==="withdrawn")&&step==="pause"){
      // Stop before reading history or storing a memory on this turn.
      stage="pause";session++;handle.close();
    }else if((stage==="open"||stage==="withdrawn")&&["once","unsure"].includes(step)){
      thought=step==="once"?
        t("这一次，我想试试独唱开头那一句。","This time I’d like to try singing the first line on my own."):
        t("我还没想好要不要独唱，想先和大家排一次。","I haven’t decided about the solo. I’d like to rehearse with everyone first.");
      // This is a new live choice after the withdrawal, never a backfill.
      now=when[2];
      write(2,thought);
      // Simulate a new login in the journal. Open the message the person
      // just chose. The prior view is unusable after switching products.
      const previous=view;
      connect(0,2);
      if(previous.read()!==null)throw Error("Old login not retired");
      stage=step;
    }else throw Error("Invalid demo choice");
    return read();
  }
  return {read,action,close(){stage="closed";session++;handle.close();}};
}

export function mountSolo(createAgentMemory,replyReader,language,root){
  const t=(z,en)=>language==="zh"?z:en;
  const panel=root.querySelector("[data-recital]");
  let story=solo(createAgentMemory,replyReader,language);
  const words=t(["日记","陪伴应用","个人助手"],["Journal","Companion","Personal assistant"]);
  const label=r=>new Intl.DateTimeFormat(t("zh-Hans","en"),{month:"short",day:"numeric",timeZone:"UTC"}).format(r.at)+
    " · "+words[["journal","companion","assistant"].indexOf(r.product)];
  function render(snapshot,takeFocus=false){
    const stage=snapshot?.stage??"pause";
    const own=snapshot?.variant==="self";
    const el=(parent,name,text,cls)=>{
      const obj=document.createElement(name);
      if(text)obj.textContent=text;
      if(cls)obj.className=cls;
      parent.append(obj);return obj;
    };
    const doc=document.createDocumentFragment();
    const heading=el(doc,"h3",stage==="pause"?t("好，先到这里。","Okay. Let’s leave it here."):
      stage==="once"||stage==="unsure"?t("再打开日记，你读到这句。","Back in the journal, here’s what you said."):
      t("“指挥问我，周日愿不愿意独唱第一句。”","“The conductor asked me to sing the first line solo on Sunday.”"));
    heading.tabIndex=-1;
    function buttons(list,sub=false){
      const row=el(doc,"div","",sub?"recital-actions quiet":"recital-actions");
      for(const [name,title] of list){
        const btn=el(row,"button",title);
        btn.type="button";btn.dataset.recitalAction=name;
      }
    }
    const again=["reset",t("重新试一次","Start over")];
    function show(row,second=false){
      const li=el(doc,"div","",second?"recital-source reply":"recital-source");
      el(li,"small",label(row)+(second?t(" · 回复三月那句"," · Reply to March"):""));
      el(li,"p",row.text);
    }
    if(!snapshot){
      el(doc,"p",t("这一轮没有查阅旧话，也没有写入新记忆。","No history was opened and no new memory was saved for this turn."),"recital-note");
      buttons([again],true);
    }else if(stage==="once"||stage==="unsure"){
      show(snapshot.original);
      el(doc,"p",stage==="once"?
        t("你说的是想试这一次。周日到底唱了没有，下回还想不想唱，都留给你来说。","You wanted to try this time. Only you can say how Sunday went, or whether there’ll be a next time."):
        t("能确定的只有你想先排一次。要不要独唱，还没定。","You wanted a rehearsal first. Whether you’ll sing alone is still open."),"recital-answer");
      buttons([again],true);
    }else{
      show(snapshot.original);
      if(stage==="start"){
        buttons([["expand",t("看我十月回了什么","Open my October reply")]]);
        buttons([["different",t("如果十月提到的是室友呢？","What if I replied about my roommate?")]],true);
      }else{
        if(snapshot.other)show(snapshot.other,true);
        const text=stage==="withdrawn"?
          t("十月那条已撤回。光看三月这句，猜不到你今天想怎么选。","October’s reply is no longer shared. March alone can’t tell us how you feel today."):
          own?t("上回你说，跟大家一起唱很安心，一个人唱就算了。这次呢，你想试试吗？","You said singing together felt safe. How do you feel about taking that first line yourself this time?"):
            t("十月被选中的是你室友。轮到你收到邀请，你想怎么回？","It was your roommate who got the solo in October. What would you like to say to this invitation?");
        el(doc,"p",text,"recital-answer");
        buttons([["once",t("我想试这一次","I’ll try this once")],["unsure",t("先排一次再说","Rehearse first")],["pause",t("今天先不聊","Let’s stop here")]]);
        buttons([...(stage==="open"?[["withdraw",t("撤回十月那句","Revoke the October reply")],
          [own?"different":"self",own?t("如果说的是室友呢？","What if it was my roommate?"):t("换成我自己的经历","Try my own story")]]:[]),again],true);
      }
    }
    panel.replaceChildren(doc);panel.dataset.stage=stage;
    if(takeFocus){
      heading.focus({preventScroll:true});
      const rect=panel.getBoundingClientRect();
      if(rect.top<0||rect.bottom>window.innerHeight)panel.scrollIntoView({block:"start"});
    }
  }
  function restart(variant){
    story.close();
    story=solo(createAgentMemory,replyReader,language,variant);
  }
  panel.addEventListener("click",event=>{
    const button=event.target.closest("[data-recital-action]");
    if(!button||!panel.contains(button))return;
    const k=button.dataset.recitalAction;
    try{
      if(["different","self","reset"].includes(k)){
        restart(k==="different"?"other":"self");
        render(k==="reset"?story.read():story.action("expand"),true);
      }else render(story.action(k),true);
    }catch{
      story.close();panel.replaceChildren();
      root.querySelector("[data-solo-error]").hidden=false;
    }
  });
  addEventListener("pagehide",()=>{story.close();panel.replaceChildren();});
  addEventListener("pageshow",e=>{if(e.persisted){restart("self");render(story.read());}});
  render(story.read());
}
