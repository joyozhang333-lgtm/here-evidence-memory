// Fixed, fictional user turns. The same SDK computes build-time HTML and live interactions.
export const visits = [
  {at:"2026-03-12",product:"journal",sessionId:"march",turnId:"4",
    zh:"我一上台就紧张，这次读书会我不讲了。",
    en:"I get nervous on stage, so I’ll skip this book club talk."},
  {at:"2026-06-23",product:"companion",sessionId:"june",turnId:"7",
    zh:"我发现我怕的是讲完以后，大家突然提问。",
    en:"I realized it’s the unexpected questions afterwards that scare me."},
  {at:"2026-09-18",product:"journal",sessionId:"september",turnId:"2",
    zh:"我决定下个月在读书会讲十分钟。",
    en:"I decided to give a ten-minute talk at the book club next month."}
];
export const cards={
  zh:{apps:{journal:"日记",companion:"陪伴对话"},question:"读书会的分享"},
  en:{apps:{journal:"Journal",companion:"Companion"},question:"book club talk"}
};

export function replay(createAgentMemory,lang,index,custom,query=cards[lang].question){
  const today=Date.parse("2026-12-12");
  const now=index===3?today:Date.parse(visits[index].at);
  const memory=createAgentMemory({clock:()=>now});
  const identity={tenantId:"example",userId:"sample",space:"book-club"};
  const app=product=>memory.forProduct({...identity,product});
  const journal=app("journal"), companion=app("companion");
  journal.grant();companion.grant();
  const topic="book-club-talk";
  for(const turn of visits.slice(0,index+1)){
    const status=app(turn.product).remember({
      sessionId:turn.sessionId,turnId:turn.turnId,at:Date.parse(turn.at),
      factKey:topic,text:turn[lang]
    });
    if(status!=="ok")throw Error("Could not load synthetic record");
  }
  if(custom!==undefined){
    const added=companion.beginTurn().commit({
      sessionId:"today",turnId:"1",at:now,factKey:topic,text:custom
    });
    if(added!=="ok")return {skipped:true};
  }
  const reader=companion;
  const trace=reader.trace(query,{topic,maxChars:1400});
  if(!reader.isCurrent(trace))throw Error("Unexpected change in demo");
  return trace;
}
