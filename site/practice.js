// An app that knows which lesson the user means can ask about the same topic after sign-in.
// The host owns both the topic and the two grants. All examples use fictional account data.
export const practice=[
  {at:"2026-03-12",app:"lessons",sessionId:"march",turnId:"4",
    zh:"我平时晚上八点练琴。",en:"I usually practice piano at 8 pm."},
  {at:"2026-09-18",app:"lessons",sessionId:"september",turnId:"2",
    zh:"我把练琴时间改到早上七点了。",en:"I moved piano practice to 7 am."}
];
export const practiceCopy={
  zh:{stamps:["3 月 12 日","9 月 18 日"],from:"钢琴教练",to:"日程助手",today:"今天",
      question:"明天练琴，还是老时间？",
      yes:"你上周改到了早上七点。明天也按七点来吗？",
      no:"你平时几点练琴？",source:"查看原话",query:"练琴时间"},
  en:{stamps:["Mar 12","Sep 18"],from:"Piano tutor",to:"Calendar agent",today:"Today",
      question:"Piano tomorrow at the usual time?",
      yes:"You moved it to 7 am last week. Same time tomorrow?",
      no:"What time do you usually practice?",source:"View source",query:"piano practice time"}
};

export function openPractice(createAgentMemory,lang,connected){
  const topic="piano-practice";
  const memory=createAgentMemory({clock:()=>Date.parse("2026-09-25")});
  const session=product=>memory.forProduct({tenantId:"demo",userId:"pianist",space:"home",product});
  const tutor=session("lessons");
  const calendar=session("calendar");
  tutor.grant();
  if(connected)calendar.grant();
  for(const entry of practice){
    const saved=tutor.remember({sessionId:entry.sessionId,turnId:entry.turnId,
      at:Date.parse(entry.at),factKey:topic,text:entry[lang]});
    if(saved!=="ok")throw Error("Practice demo could not load its sources");
  }
  const trace=calendar.trace(practiceCopy[lang].query,{topic,maxChars:800});
  const sources=calendar.isCurrent(trace)?trace.evidence:[];
  // These are hand-written examples of how an agent might reply. No model runs on the page.
  const latest=sources.at(-1);
  const updated=["use-latest","check-now"].includes(trace.next)&&sources.length===2&&
    latest.sessionId===practice[1].sessionId&&latest.text===practice[1][lang];
  return {sources,updated,next:trace.next,reply:practiceCopy[lang][updated?"yes":"no"]};
}
