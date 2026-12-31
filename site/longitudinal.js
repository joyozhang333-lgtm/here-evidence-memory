// Identical synthetic fixture at build time, in the browser, and in the
// contract tests. No login cookies, external calls or real histories.
const person={tenantId:"demo",userId:"visitor",space:"practice"};
const at=mmdd=>Date.parse("2025-"+mmdd+"T12:00:00Z");
const dated=(day,product,turnId,factKey,text)=>({product,sessionId:"day-"+day,turnId,at:at(day),factKey,text});
const topics=["goal","choice"];
export const plot={
  zh:{
    months:["1 月 4 日","1 月 6 日","4 月 17 日","10 月 12 日"],
    apps:{journal:"日记",coach:"教练",review:"年度回顾"},
    words:[
      "妈问周五能不能替她接弟弟。我顺口就说了「好」。挂了电话，才想起那天我有课。",
      "下次她再问，我一定要说一次「不」。",
      "上回我明明想去，也硬说了「不」。下次先给自己十分钟，想想我愿不愿意。",
      "我先挂了电话，查了课表。那天停课，我也挺想他的。十分钟后，我回了个「好」。"
    ],
    focus:["顺口就说了「好」","一定要说一次「不」","先给自己十分钟","十分钟后，我回了个「好」"],
    stages:["答应","立下目标","修改目标","再次答应"],
    other:"姐姐说，她这周没去接弟弟。",
    question:"我又答应了。这一年白练了吗？",
    initial:"四月你提到，明明想去，也逼自己说了「不」。今天，从妈妈开口到你说「好」，中间发生了什么？",
    options:[
      ["我等了十分钟。","可那十分钟，我满脑子都是她会不会生气。","那十分钟里，你一直在想妈妈的感受。你自己的那份心情，有机会冒出来吗？"],
      ["我这次立刻答应了。","弟弟说有个秘密要当面告诉我。我一路上都在猜。","你好像很期待听到那个秘密。后来怎么样了？"],
      ["我不想再计时了。","现在连等够十分钟都成了一场考试。","连给自己一点时间也有了及格线。你想把这条约定改成什么样？"]
    ],
    revision:"以后我们复盘时，先问我「那是你愿意做的吗？」",
    next:"那一刻，去接弟弟是你自己愿意做的吗？",
    quiet:"爸给我留的最后一条语音只有六个字。过桥，慢点，路滑。",
    trigger:"又下雪了。刚才过桥，路很滑。",
    now:"好在你已经过桥了。现在到家了吗？",
    report:"十月那次是我去接的。他刚出校门，就塞给我一颗糖。",
    correction:"我把两次记反了。分糖是九月。十月临时加了课，我没去，是舅舅接的。",
    ask:"上次说好去接弟弟，后来真的去了吗？"
  },
  en:{
    months:["Jan 4","Jan 6","Apr 17","Oct 12"],
    apps:{journal:"Journal",coach:"Coach",review:"Year in review"},
    words:[
      "Mum asked if I could pick my brother up on Friday. I said yes before I thought. Then I remembered I had class.",
      "Next time she asks me, I want to say no at least once.",
      "I made myself say no when I actually wanted to go. Next time I’ll take ten minutes and ask myself what I want.",
      "I hung up and checked my timetable. Class was cancelled. I missed him, too. Ten minutes later, I said yes."
    ],
    focus:["yes before I thought","say no at least once","take ten minutes","Ten minutes later, I said yes"],
    stages:["A quick yes","A new goal","A different goal","Another yes"],
    other:"My sister said she didn’t pick him up this week.",
    question:"I said yes again. Did I waste a year?",
    initial:"In April you said you’d pushed yourself to say no when you wanted to go. What happened today between Mum asking and you saying yes?",
    options:[
      ["I waited ten minutes.","I spent every minute wondering if she’d be angry.","You spent that time thinking about how Mum might feel. Did you get a moment to notice what you wanted?"],
      ["I said yes right away.","My brother had a secret to tell me in person. I was guessing the whole way.","It sounds like you were looking forward to hearing his secret. What happened next?"],
      ["I’m done with the timer.","Even waiting ten minutes feels like another test I have to pass.","Even taking time for yourself has a pass mark now. How would you like to change our agreement?"]
    ],
    revision:"When we check in, start by asking me whether I wanted to do it.",
    next:"At the time, did you want to pick him up?",
    quiet:"Dad’s last voice note was so short. “Slow down on the bridge. It’s slippery.”",
    trigger:"It’s snowing again. The bridge was slippery today.",
    now:"I’m glad you made it across. Are you home now?",
    report:"I picked him up in October. He slipped a sweet into my hand at the school gate.",
    correction:"I mixed up the two days. The sweet was in September. I had an extra class in October. I didn’t go. My uncle picked him up.",
    ask:"Did I actually pick him up after I said yes?"
  }
};
function check(state){if(!state)throw new Error("Review the source fixture")}
function save(apps,{product,...entry}){check(apps[product].remember(entry)==="ok")}
export function walkYear({createAgentMemory,createMemoryStore},lang){
  const c=plot[lang],words=c.words;
  const store=createMemoryStore({endpointIndex:true});
  const build=day=>createAgentMemory({store,clock:()=>at(day)});
  const handles=memory=>Object.fromEntries(Object.keys(c.apps).map(product=>[product,memory.forProduct({...person,product})]));
  const start=handles(build("01-07"));
  for(const app of Object.values(start))app.grant();
  save(start,dated("01-04","journal","8","choice",words[0]));
  save(start,dated("01-06","coach","5","goal",words[1]));
  const first=start.review.conversation(()=>true);
  const initial=first.compare({topics,maxReads:2}).read();
  check(initial&&!initial.changed);
  const jan=JSON.parse(JSON.stringify(initial.mark));
  first.close();
  const apps=handles(build("12-11"));
  save(apps,dated("04-17","coach","13","goal",words[2]));
  save(apps,dated("10-12","journal","2","choice",words[3]));
  save(apps,dated("11-22","journal","6","sibling",c.other));
  for(let i=0;i<4995;i++){
    const app=i%2?apps.coach:apps.journal;
    const entry={sessionId:"walk-"+Math.floor(i/8),turnId:String(i),at:at("01-08")+i*4800000,
      text:lang==="zh"?"散步经过第 "+(i%83+1)+" 号路口。":"Walked past crossing "+(i%83+1)+"."};
    check(app.remember(entry)==="ok");
  }
  const chat=apps.review.conversation(()=>true);
  const guard=from=>chat.guard({topics,from,maxAgeMs:365*86400000,maxReads:2});
  const startCheck=guard(jan);
  check(startCheck.action==="recheck"&&!startCheck.isCurrent());
  const lookup=chat.compare({topics,from:jan,maxReads:4});
  const history=lookup.read();
  check(history?.changed&&lookup.readCount===4);
  const [goal,choice]=history.entries;
  const rows=[choice.previous,goal.previous,goal.latest,choice.latest];
  check(rows.every((r,i)=>r.text===words[i]));
  const from=history.mark;
  const present=index=>{
    const [line,detail,response]=c.options[index];
    const turn=chat.receive(line+detail,{listenOnly:true});
    check(turn.action==="listen"&&turn.isCurrent()&&!turn.packet);
    return {line,detail,response};
  };
  function revise(){
    const previous=guard(from);
    check(previous.isCurrent());
    save(apps,dated("12-11","review","9","goal",c.revision));
    check(!previous.isCurrent());
    const decision=guard(from);
    check(decision.action==="recheck"&&!decision.isCurrent());
    const updated=chat.compare({topics,from,maxReads:3});
    const change=updated.read();
    check(change?.changed&&change.entries[0].previous.text===words[2]&&!change.entries[1].previous);
    return {latest:change.entries[0].latest,checkReads:decision.readCount,reads:updated.readCount};
  }
  function proof(){
    const agreed=guard(from);
    check(agreed.isCurrent());
    const missing=chat.guard({topics:["october-pickup"],from,maxAgeMs:365*86400000,maxReads:2});
    // A different subject cannot borrow the approval for “choice”.
    check(missing.action==="unavailable"&&!missing.isCurrent());
    const evidence=chat.originals("october-pickup",{maxReads:1});
    check(evidence.action==="empty"&&evidence.readCount===0);
    return {found:0,reads:evidence.readCount};
  }
  return {rows,reads:lookup.readCount,checkReads:startCheck.readCount,present,revise,proof,
    outcome:()=>outcomeReview(apps,lang),close:chat.close};
}

// A separate optional branch. The fictional owner identifies both reports
// as her own accounts of the same October event. No model decides truth.
export function outcomeReview(apps,lang){
  const c=plot[lang],topics=["october-pickup"];
  const initial=apps.review.conversation(()=>true);
  let mark,pending;
  function report(){
    check(!mark);
    save(apps,dated("12-08","journal","late-report",topics[0],c.report));
    const first=initial.compare({topics,maxReads:1});
    const verified=first.read();
    check(first.readCount===1&&verified?.entries[0].latest.text===c.report);
    mark=JSON.parse(JSON.stringify(verified.mark));
    pending=initial.guard({topics,from:mark,maxReads:1,maxAgeMs:86400000});
    check(pending.isCurrent());
    return {text:verified.entries[0].latest.text,reads:first.readCount};
  }
  function correct(){
    check(pending?.isCurrent());
    save(apps,dated("12-10","coach","date-correction",topics[0],c.correction));
    check(!pending.isCurrent());
    initial.close();
    const next=apps.review.conversation(()=>true);
    try{
      const stale=next.guard({topics,from:mark,maxReads:1,maxAgeMs:86400000});
      check(stale.action==="recheck"&&stale.readCount===1&&!stale.isCurrent());
      const lookup=next.compare({topics,from:mark,maxReads:2});
      const result=lookup.read();
      check(result?.changed&&result.entries[0].previous.text===c.report&&lookup.readCount===2);
      check(result.entries[0].latest.text===c.correction);
      return {text:result.entries[0].latest.text,stopped:true,guardReads:stale.readCount,reads:lookup.readCount};
    }finally{next.close()}
  }
  return {report,correct,close:initial.close};
}

// Simulate successive logins against one volatile store. SQLite restart
// behavior is exercised in the downloadable Node example and automated tests.
export function archiveDemo({createAgentMemory,createMemoryStore},lang){
  const owner={...person,space:"private-notes"};
  const store=createMemoryStore({endpointIndex:true});
  const login=()=>createAgentMemory({store,clock:()=>at("12-30")});
  const open=(memory,product)=>memory.forProduct({...owner,product});
  const first=login(),journal=open(first,"notes"),reader=open(first,"companion");
  journal.grant();reader.grant();
  save({notes:journal},dated("03-11","notes","1","voice-note",plot[lang].quiet));
  first.setRecallMode(owner,"on-request",journal.status().revision);
  const session=login(),second=open(session,"companion");
  const chat=second.conversation(()=>true);
  let view;
  function listen(){
    const hit=second.trace(plot[lang].trigger,{topic:"voice-note",maxReads:1});
    check(hit.state==="private"&&hit.readCount===0&&hit.evidence.length===0);
    return hit.readCount;
  }
  function show(){
    view=chat.originals("voice-note",{maxReads:1});
    const rows=view.read();
    check(rows?.length===1&&rows[0].text===plot[lang].quiet);
    return {text:rows[0].text,reads:view.readCount};
  }
  function revoke(){
    journal.revoke();
    if(view)check(view.read()===null);
    const missing=chat.originals("voice-note",{maxReads:1});
    check(missing.action==="empty");
    return missing.readCount;
  }
  return {listen,show,revoke,close:chat.close};
}
