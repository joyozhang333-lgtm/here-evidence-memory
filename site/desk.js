// A separate, fictional account. Never read the inspector, files, form
// values, localStorage or any external API from this demonstration.
export function deskSample(createAgentMemory,lang){
  const zh=lang==="zh";
  const t=(a,b)=>zh?a:b;
  const first=t("我报名了木工课，想给女儿做张书桌。","I signed up for woodwork. I want to make my daughter a desk.");
  const after=t("那天我在门口站了一会儿，还是没进去。","I stood outside the door for a while that day. I never went in.");
  const today=t("后来我又去了。那张书桌是我和女儿一起做的。","I went back. My daughter and I built the desk together.");
  const question=t("我报名的木工课，后来去上了吗？","Did I go to the woodwork class I signed up for?");
  const terms=zh?["木工课","报名","书桌"]:["woodwork","signed up","desk"];
  const fillers=zh?["木工课换教室了。","周一有人来问木工课的报名时间。","书桌上的灯修好了。","读书会已经开始报名了。"]:
    ["Woodwork moved to a new room.","My neighbor signed up for woodwork.","The desk lamp works again.","I signed up for the book club."];
  const at=Date.UTC(2024,3,10,12,7);
  const memory=createAgentMemory({clock:()=>Date.UTC(2026,4,1)});
  const products=["journal","companion","planner"];
  const apps=products.map(product=>memory.forProduct({tenantId:"sample",userId:"parent",space:"demo",product}));
  for(const app of apps)app.grant();
  const pages=apps.map(()=>[]);
  for(let i=0;i<5000;i++){
    pages[Math.floor(i/20)%3].push({sessionId:"s"+Math.floor(i/20),turnId:"m"+i,role:"user",
      at:at+i*60000,text:i===0?first:i===1?after:fillers[i%4]});
  }
  for(const [index,rows] of pages.entries()){
    const app=apps[index];
    if(app.commitImport(app.previewImport(rows)).inserted!==rows.length)throw Error("Check synthetic import");
  }
  const reader=apps[2];
  const chat=reader.conversation(()=>true);
  let generation=0;
  return async function view(mode){
    const ticket=++generation;
    if(mode==="today"){
      const current=chat.receive(today);
      if(current.action!=="listen"||current.packet||!current.isCurrent())throw Error("Expected a live report");
      return {
        status:t("这一次，先听本人说。没有调取旧话。","A new account of what happened. No history was requested."),
        quotes:[[t("今天 · 你","Today · You"),today]],
        reply:t("原来这张桌子是你们一起做的。哪一处是她的主意？","You made it together. Which part was her idea?")
      };
    }
    const containing=terms.slice(0,mode==="wide"?2:3);
    // Browser scan only. The separate SQLite benchmark measures indexed reads.
    const leads=reader.findQuotes(question,{containing,maxReads:5000,limit:5});
    if(leads.state!=="ok"||!reader.isCurrent(leads))throw Error("Expected a current search");
    const count=leads.evidence.length+leads.omittedForBudget;
    if(mode==="wide"){
      if(count!==1250)throw Error("Check comparison set");
      return {
        status:t("「木工课」和「报名」同时出现了 1,250 次。","1,250 messages include both “woodwork” and “signed up”."),
        quotes:[[t("其中一条 · 说的是别人","One match · about someone else"),leads.evidence[0].text]],
        reply:t("有几次你聊的是别人来问报名。你还记得，自己当时想做什么吗？",
          "Some messages are about other people. Do you remember what you wanted to make?")
      };
    }
    if(count!==1||leads.evidence[0].text!==first)throw Error("Check the single match");
    const turns=[[t("4 月 10 日 · 20:07 · 日记","10 Apr · 20:07 · Journal"),first]];
    // Both versions contain exactly the same imported words. Only the source
    // order changes. The private turn's content is never in this application.
    const sequence=new Map([["m0",1],["m1",mode==="gap"?3:2]]);
    const review=await reader.reviewAdjacent(leads,0,({candidates})=>
      candidates[0].text===first&&candidates[1].text===after?[0,1]:[],{
        maxReads:pages[0].length,
        isAdjacent:({product,sessionId,before,after:next})=>ticket===generation&&product==="journal"&&
          sessionId==="s0"&&before.at===at&&next.at===at+60000&&sequence.get(next.turnId)===sequence.get(before.turnId)+1
      });
    if(ticket!==generation)return;
    if(mode==="gap"){
      if(review.reason!=="insufficient"||review.evidence.length)throw Error("Unconfirmed link");
      return {
        status:t("中间有一句没导入，两条记录不能连起来读。","One turn was left out. The two saved messages can’t be linked."),
        quotes:turns,
        reply:t("我找到了你说报名的那句。后来去没去，我还不清楚。","I found where you signed up. I still don’t know whether you went.")
      };
    }
    const packet=reader.packet(review,{language:lang,format:"history",maxBytes:320});
    const checked=reader.cite(packet,[1,2]);
    if(checked.reason!=="resolved"||!reader.isCurrent(checked)||checked.evidence[1].text!==after)throw Error("Check both quotes");
    turns.push([t("同一天 · 20:08 · 下一句","Same day · 20:08 · Next message"),checked.evidence[1].text]);
    return {
      status:t("加上「书桌」，只找到一条。下一句没再提木工课。",
        "Add “desk” and one message matches. The next one never mentions woodwork."),
      quotes:turns,
      reply:t("你说那天在门口站了一会儿，没进去。说的是这次木工课吗？",
        "You said you stood at the door but didn’t go in. Was that the woodwork class?")
    };
  };
}

export function mountDesk(createAgentMemory,lang){
  const root=document.querySelector("#desk");
  const control=root.querySelector("fieldset");
  let run,job=0;
  async function change(){
    const id=++job;
    try{
      if(!run)run=deskSample(createAgentMemory,lang);
      const result=await run(control.querySelector("input:checked").value);
      if(!result||job!==id)return;
      const list=root.querySelector("ol");
      const nodes=result.quotes.map(([date,text])=>{
        const item=document.createElement("li"),at=document.createElement("small"),body=document.createElement("p");
        at.textContent=date;body.textContent=text;item.append(at,body);return item;
      });
      list.replaceChildren(...nodes);
      root.querySelector("[data-desk-status]").textContent=result.status;
      root.querySelector("[data-desk-reply]").textContent=result.reply;
    }catch{
      if(id!==job)return;
      root.querySelector("[data-desk-panel]").hidden=true;
      control.hidden=true;
      root.querySelector("[data-desk-error]").hidden=false;
    }
  }
  control.addEventListener("change",change);
  control.hidden=false;
  control.disabled=false;
}
