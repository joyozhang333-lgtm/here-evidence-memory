// Fictional, explicitly linked memories. The example responses are written
// copy. Only the dated evidence and its validity come from the running SDK.
export const encounters=[
  {id:"counseling",app:"session",turns:[8,3],dates:["2026-02-11","2026-04-08"],
   zh:{label:"心理咨询",source:"会谈",headline:"把谈话的节奏交还给来访者。",
     lines:["我一停下来，就怕你以为我已经说完了。","下次我沉默的时候，先等一等，别急着问我为什么。"],
     today:"我……不知道怎么说。",
     reply:"好，我们就在这里停一会儿。你不用急着把它说清楚。",
     fallback:"我在。你希望我陪你等一会儿，还是一起找找从哪儿说起？",
     detail:"保留来访者亲口说出的沟通偏好。下一次停顿时，助手可以留出安静的时间。",
     question:"沉默的时候，希望怎么回应？"},
   en:{label:"Counseling",source:"Session",headline:"Let the client set the pace.",
     lines:["When I go quiet, I worry you’ll think I’m done speaking.","When I go quiet, give me a moment before asking why."],
     today:"I… don’t know how to say this.",
     reply:"Let’s stay here for a moment. You don’t have to find the words right away.",
     fallback:"I’m here. Would you like some time, or help finding a place to start?",
     detail:"A client can say how to handle a pause. The next session can begin with that preference in mind.",
     question:"What would help when I go quiet?"}},
  {id:"listening",app:"listener",turns:[5,2],dates:["2026-03-03","2026-05-15"],
   zh:{label:"倾诉陪伴",source:"陪伴",headline:"记住怎么听，私事可以不留。",
     lines:["我聊工作时，喜欢你帮我想一句怎么回。","以后我说「让我讲完」，先听就好，等我问了再出主意。"],
     today:"他把我的名字从方案上删了。让我讲完。",
     reply:"我在听。你接着说。",
     fallback:"嗯，你说。我会等你讲完。",
     detail:"两条沟通偏好可以长期保留。今天发生的事只用于这次对话，不写入长期记忆。",
     question:"我聊工作时说让我讲完，该怎么回应？"},
   en:{label:"Listening",source:"Companion",headline:"Remember how to listen. Leave the details here.",
     lines:["When I vent about work, I like help drafting a reply.","When I say “let me finish,” just listen until I ask for advice."],
     today:"He took my name off the proposal. Let me finish.",
     reply:"I’m listening. Go on.",
     fallback:"Okay. Take your time. I’ll let you finish.",
     detail:"Keep the two communication preferences. What happened at work stays in this conversation and never enters long-term memory.",
     question:"How should you respond when I say let me finish?"}},
  {id:"coaching",app:"coach",turns:[4,9],dates:["2026-05-06","2026-05-20"],
   zh:{label:"AI 教练",source:"教练",headline:"目标变了，复盘的问题也该变。",
     lines:["每周五帮我数数，这周有没有投够十份简历。","我想先弄清哪份工作适合我，周五改问我和哪个在职的人聊过。"],
     today:"又到周五了，我一份简历也没投。",
     reply:"你上次说，先弄清哪份工作适合你。这周有机会跟做那份工作的人聊聊吗？",
     fallback:"上次你给自己定了十份。这个目标，现在还值得继续吗？",
     detail:"沿着同一个求职目标回看两次约定。教练能问到新的行动，也能解释为什么换了问题。",
     question:"周五怎么复盘求职目标？"},
   en:{label:"Coaching",source:"Coach",headline:"When the goal changes, change the check-in.",
     lines:["On Fridays, check if I sent ten job applications this week.","I want to find the right fit, so on Fridays ask who I spoke to in the role."],
     today:"It’s Friday. I didn’t send a single application.",
     reply:"You wanted to find out which job would suit you. Did you get a chance to talk to anyone in the role this week?",
     fallback:"Last time you were aiming for ten. Does that goal still feel right?",
     detail:"Follow two agreements about one job search. The coach can ask about the new action and explain the change.",
     question:"How should we review the job search on Fridays?"}},
  {id:"growth",app:"journal",turns:[7,1],dates:["2026-01-09","2026-10-18"],
   zh:{label:"心灵成长",source:"日记",headline:"把两次经历并排，意义留给本人。",
     lines:["妈妈一开口，我总是先答应，挂了电话才后悔。","这次我跟妈妈说，给我一天时间，明晚再答复你。"],
     today:"快一年了，我好像一点都没变。",
     reply:"一月你写过，电话里总是先答应。十月那次，你给自己留了一天。你怎么看那一天？",
     fallback:"你在一月写过接到妈妈电话时的感受。最近再遇到这样的事，会怎么样？",
     detail:"保留当时的原话和后来的行动。用户能从具体的一天回看自己，决定这对自己意味着什么。",
     question:"和妈妈通电话时，我是怎么答复她的？"},
   en:{label:"Personal growth",source:"Journal",headline:"Put two moments side by side. Let the person decide.",
     lines:["When Mom asks, I say yes on the phone and regret it as soon as I hang up.","This time I asked Mom to give me a day to answer."],
     today:"It’s been almost a year. I feel like nothing has changed.",
     reply:"In January you wrote about saying yes on the spot. In October you gave yourself a day. What did that day mean to you?",
     fallback:"In January you wrote about those calls with your mom. How have they felt lately?",
     detail:"A journal can show an earlier reflection next to a later action. The author gets to say what the difference means.",
     question:"How did I answer when Mom called?"}}
];

export function replayEncounter(createMemory,item,lang,withdraw=false){
  const c=item[lang];
  const memory=createMemory({clock:()=>Date.UTC(2026,11,5)});
  const reader=memory.forProduct({tenantId:"example",space:"personal",product:item.app,userId:"demo"});
  reader.grant();
  const rows=c.lines.map((text,i)=>({text,factKey:item.id,sessionId:item.dates[i],turnId:String(item.turns[i]),at:Date.parse(item.dates[i])}));
  for(const row of rows)if(reader.remember(row)!=="ok")throw Error("Story could not be loaded");
  const read=()=>reader.trace(c.question,{topic:item.id,limit:2});
  const before=read();
  if(!reader.isCurrent(before)||before.evidence.length!==2)throw Error("Expected two messages");
  if(withdraw)reader.forget(rows[1].sessionId,rows[1].turnId);
  const result=withdraw?read():before;
  const current=reader.isCurrent(before);
  if(current===withdraw || !reader.isCurrent(result)||result.evidence.length!==(withdraw?1:2))throw Error("Stale example");
  for(const [i,row] of result.evidence.entries()){
    const origin=rows[i];
    if(origin.sessionId!==row.sessionId||origin.turnId!==row.turnId||row.product!==item.app||
       row.at!==origin.at||origin.text.slice(row.start,row.end)!==row.text)throw Error("Check the date and citation");
  }
  return {rows:result.evidence,current};
}
