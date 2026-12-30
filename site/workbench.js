// Fictional and intentionally untagged. No factKey, no model, no personal data.
export const memories=[
  {product:"journal",sessionId:"february",turnId:"17",at:"2026-02-17T11:09:00Z",
    zh:"爸爸走了以后，我总觉得，只要这家修表铺还开着，他就还在。",
    en:"After Dad died, keeping the repair shop open made it feel like he was still here."},
  {product:"companion",sessionId:"june",turnId:"4",at:"2026-06-04T12:36:00Z",
    zh:"修表铺的钥匙还在我这儿。合同到期我不续租了，爸爸的工作台我想搬回家。",
    en:"I still have the keys to the repair shop. I won’t renew the lease. I want to bring Dad’s workbench home."},
  {product:"journal",sessionId:"october",turnId:"12",at:"2026-10-12T13:12:00Z",
    zh:"工作台搬回家了。周六，我和女儿一起修好了第一只闹钟。",
    en:"Dad’s workbench is home now. My daughter and I fixed our first alarm clock on it on Saturday."}
];
export const story={
  zh:{
    user:"今天，我把店里的钥匙交了。",
    reply:{
      none:"什么店？你愿意讲讲吗？",
      first:"那家修表铺一直让你觉得爸爸还在。交了钥匙，你一定很难过吧。",
      all:"我想起你和女儿在爸爸那张工作台上修好的第一只闹钟。今天把钥匙交出去，心里是什么滋味？",
      recent:"我记得你后来把爸爸的工作台搬回家了。今天交了钥匙，感觉怎么样？",
      limited:"我只知道你之前打算把工作台搬回家。后来怎么样了？",
      clarify:"你说的是哪一把钥匙？"
    },
    names:{journal:"日记",companion:"陪伴助手",listener:"倾诉助手"},
    dates:["2 月 17 日","6 月 4 日","10 月 12 日"],
    follow:[
      ["其实，我松了一口气。","松了一口气。你想接着说说那一刻吗？"],
      ["我以为准备好了，还是哭了。","交钥匙的时候，眼泪还是下来了。我在，慢慢说。"],
      ["今天不想聊爸爸。","好。今天就聊你想聊的。"],
      ["我说的是另一家店。","原来是另一家。我把两家店弄混了。你想从哪儿讲起？"]
    ],
    collision:"我手里还有一把分店的钥匙，也得交给房东。",
    phrases:["修表铺","工作台"]
  },
  en:{
    user:"I handed back the keys today.",
    reply:{
      none:"What were the keys for?",
      first:"The shop made you feel close to your dad. You must be heartbroken.",
      all:"I remember the first alarm clock you and your daughter fixed at your dad’s workbench. How did it feel to hand back the keys today?",
      recent:"I remember you brought your dad’s workbench home. How did it feel to return the keys?",
      limited:"You wanted to take the workbench home. How did that go?",
      clarify:"Which keys did you hand back?"
    },
    names:{journal:"Journal",companion:"Companion",listener:"Listening app"},
    dates:["Feb 17","Jun 4","Oct 12"],
    follow:[
      ["I actually felt relieved.","Relieved. What feels a little lighter now?"],
      ["I thought I was ready. I cried.","You cried when you handed them back. Take your time. I’m here."],
      ["I’d rather not talk about Dad today.","Of course. We can leave it there."],
      ["I meant a different shop.","I mixed up two shops. What happened with this one?"]
    ],
    collision:"I also have the keys to a second store for the landlord.",
    phrases:["repair shop","workbench"]
  }
};
const places=[["美术馆","gallery"],["林荫路","avenue"],["咖啡馆","café"],["海滨公园","seafront"],["植物园","botanical garden"],["游泳馆","pool"],["小剧场","theater"]];
const things=[["向日葵","sunflowers"],["玉兰花","magnolias"],["合唱团","the choir"],["骑行路线","cycle routes"],["露营","camping"],["篮球联赛","basketball"],["航班","flights"],["陶艺","pottery"]];
export const day=Date.UTC(2026,11,12);
export function storyRows(lang,total=3){
  const rows=[];
  for(let n=0;n<total;n++){
    const i=n===0?0:n===Math.floor(total/2)?1:n===total-1?2:-1;
    if(i>=0){
      const m=memories[i];
      rows.push({product:m.product,role:"user",sessionId:m.sessionId,turnId:m.turnId,text:m[lang],at:Date.parse(m.at)});
    }else{
      const place=places[n%places.length],thing=things[(n>>2)%things.length];
      const text=lang==="zh"?"第"+n+"次记事。今天在"+place[0]+"和朋友聊了"+thing[0]+"。":
        "Note "+n+". I met a friend at the "+place[1]+" and we talked about "+thing[1]+".";
      const a=n<Math.floor(total/2)?0:1;
      const start=Date.parse(memories[a].at),end=Date.parse(memories[a+1].at);
      const first=a?Math.floor(total/2):0,last=a?total-1:Math.floor(total/2);
      rows.push({role:"user",product:n%2===0?"journal":"companion",sessionId:"session-"+Math.floor(n/20),turnId:"m"+n,
        text,at:start+Math.floor((end-start)*(n-first)/(last-first))});
    }
  }
  return rows;
}
export function explainRecall(reader,lang){
  const copy=story[lang];
  const match=reader.trail(copy.user);
  const evidence=reader.isCurrent(match)?match.evidence:[];
  const rows=memories.map(m=>evidence.find(v=>v.sessionId===m.sessionId&&v.turnId===m.turnId&&v.text===m[lang]));
  const mode=match.reason==="ask-which"?"clarify":rows.every(Boolean)?"all":rows[1]&&rows[2]?"recent":rows[1]?"limited":"none";
  return {reply:copy.reply[mode],mode,match,rows};
}
export function runStory(createAgentMemory,lang,options={}){
  return openStory(createAgentMemory,lang,options).read();
}

// Each run owns a real store. A new search, a single deletion and product
// revocation use that same store, including when the history lives in a worker.
export function openStory(createAgentMemory,lang,{shared=true,collision=false,total=3,removed=[]}={}){
  let now=day;
  const mem=createAgentMemory({clock:()=>now});
  const owner={tenantId:"demo",userId:"sample",space:"personal"};
  const app=product=>mem.forProduct({...owner,product});
  const journal=app("journal"),companion=app("companion"),reader=app("listener");
  const rows=storyRows(lang,total);
  reader.grant();
  for(const [product,output] of [["journal",journal],["companion",companion]]){
    output.grant();
    const preview=output.previewImport(rows.filter(r=>r.product===product));
    const done=output.commitImport(preview);
    if(done.state!=="ok"||done.inserted!==preview.examined)throw Error("Demo history must be admissible");
  }
  const gone=new Set(removed);
  const remove=i=>{
    const {product,sessionId,turnId}=memories[i];
    app(product).forget(sessionId,turnId);
    gone.add(i);
  };
  let extra=1;
  const addKey=()=>{
    // An extra message is a new turn today. A backdated import would be blocked by an earlier deletion.
    now+=1;
    const inserted=companion.remember({text:story[lang].collision,sessionId:"another-shop",turnId:String(++extra),at:now});
    if(inserted!=="ok")throw Error("Unable to load second key");
  };
  for(const i of gone)remove(i);
  if(collision)addKey();
  if(!shared)journal.revoke();
  function read(){
    return {...explainRecall(reader,lang),state:{total,shared,collision,removed:[...gone]}};
  }
  function edit(action){
    const before=read();
    const forget=/^forget-([012])$/.exec(action);
    if(forget&&!before.rows[Number(forget[1])])throw Error("Source is unavailable");
    if(action==="collision"){
      if(collision||gone.has(1))throw Error("Second key is unavailable");
      addKey();
      collision=true;
    }else if(action==="drop-key"){
      if(!collision)throw Error("No second key to remove");
      companion.forget("another-shop",String(extra));
      collision=false;
    }else if(action==="revoke"){
      // Both keys belong to the companion. Journal access cannot disambiguate them.
      journal.revoke();
      shared=false;
    }else if(forget){
      remove(Number(forget[1]));
    }else throw Error("Unknown fixture edit");
    if(reader.isCurrent(before.match))throw Error("A previous search is still usable after the edit");
    const after=read();
    if(after.rows.some((row,i)=>row&&(gone.has(i)||(!shared&&row.product==="journal"))))throw Error("Unapproved result");
    return after;
  }
  return {read,edit};
}

// A second, deliberately small demo of a live correction interrupting
// a reply. No inference, server requests, persistent store or page globals.
export function followToday(createAgentMemory,createMemoryStore,lang,index){
  const store=createMemoryStore();
  const list=store.list;
  let reads=0;
  store.list=(...args)=>{
    const rows=list.apply(store,args);
    reads+=rows.length;
    return rows;
  };
  const memory=createAgentMemory({store,clock:()=>day});
  const app=memory.forProduct({tenantId:"local",userId:"demo",product:"listener"});
  app.grant();
  const row=memories[2];
  app.remember({sessionId:row.sessionId,turnId:row.turnId,text:row[lang],at:Date.parse(row.at)});
  const chat=app.conversation(()=>true);
  const before=chat.receive(lang==="zh"?"那只闹钟呢？":"What about the alarm clock?");
  if(!before.isCurrent()||!before.packet?.text)throw Error("Missing earlier source");
  reads=0;
  const current=chat.receive(story[lang].follow[index][0]);
  const stopped=!before.isCurrent();
  if(!current.isCurrent()||current.packet||!stopped||reads)throw Error("Unexpected continuation");
  chat.close();
  return {action:current.action,reads,stopped};
}
