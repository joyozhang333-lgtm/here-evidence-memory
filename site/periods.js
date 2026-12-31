// An opt-out skips the lookup entirely. "First" is an as-of query over
// the same two approved turns. The host supplies the confirmed topic.
export function readMoment(createMemory,item,lang,mode){
  if(!["first","both","skip"].includes(mode))throw Error("Unknown scope");
  const c=item[lang];
  const memory=createMemory({clock:()=>Date.UTC(2026,11,5)});
  const reader=memory.forProduct({tenantId:"example",space:"personal",product:item.app,userId:"demo"});
  reader.grant();
  for(const [i,text] of c.lines.entries()){
    const input={sessionId:item.dates[i],turnId:String(item.turns[i]),at:Date.parse(item.dates[i]),text,factKey:item.id};
    if(reader.remember(input)!=="ok")throw Error("Sample is unavailable");
  }
  if(mode==="skip")return {rows:[],response:lang==="zh"?"好，今天先不回顾。你现在最想说什么？":"Okay, let’s stay with today. What would you like to say?"};
  const options={topic:item.id,limit:2,maxReads:8};
  if(mode==="first")options.asOf=Date.parse(item.dates[0])+1;
  const result=reader.trace(c.question,options);
  if(!reader.isCurrent(result)||result.evidence.length!==(mode==="both"?2:1)||
     !result.evidence.every((row,i)=>row.text===c.lines[i]&&row.sessionId===item.dates[i]&&row.turnId===String(item.turns[i])))throw Error("Review time window");
  return {rows:result.evidence,response:mode==="both"?c.reply:c.fallback};
}
