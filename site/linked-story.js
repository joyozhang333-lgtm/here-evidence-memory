// A miniature, inspectable example. This is a literal search over three
// synthetic turns. The larger semantic benchmark is measured separately.
export const photos={
  zh:{
    text:["周六的摄影课我先付了钱，想逼自己交朋友。","退费了。我还是出门拍照，周六在河边认识了一位观鸟的爷爷。","同事周六上了摄影课，交到两个新朋友。"],
    question:"我付钱的摄影课后来还上了吗？",
    clue:"摄影课",anchor:"先付了钱",later:"观鸟的爷爷",
    first:"搜「摄影课」能找到报名和同事的经历。她自己后来怎么样了？",
    joined:"她退了摄影课，却在河边认识了一个人。",
    response:"那次在河边，你和观鸟的爷爷是怎么认识的？"
  },
  en:{
    text:["I paid for Saturday’s photography class to make myself meet people.","I got a refund. I still took my camera out on Saturday and met an older man who was birdwatching by the river.","My colleague took the photography class on Saturday and made two friends."],
    question:"What happened with the photography class I paid for?",
    clue:"photography class",anchor:"I paid for",later:"birdwatching",
    first:"A search for “photography class” finds the booking and the colleague’s story. What happened to the person who booked it?",
    joined:"She got a refund. She also met someone, down by the river.",
    response:"How did you meet the birdwatcher by the river?"
  }
};
export function photoReview({createAgentMemory,createMemoryStore},lang){
  const data=photos[lang];
  const owner={tenantId:"synthetic",userId:"self",space:"photo"};
  const store=createMemoryStore({endpointIndex:true,topicIndex:true});
  const open=()=>createAgentMemory({store,clock:()=>Date.UTC(2025,4,1)});
  const memory=open();
  const product=p=>memory.forProduct({...owner,product:p});
  const diary=product("diary"),coach=product("coach");
  diary.grant();coach.grant();
  for(const i of [0,2,1]){
    const app=i===0?coach:diary;
    const entry={text:data.text[i],sessionId:"week"+i,turnId:"entry"+i,at:Date.parse("2025-"+["03-02","03-23","04-06"][i]+"T12:00:00Z")};
    if(app.remember(entry)!=="ok")throw Error("Unusable fixture");
  }
  function inspect(){
    const app=open().forProduct({...owner,product:"coach"});
    const chat=app.conversation(()=>true);
    try{
      const matches=app.findQuotes(data.question,{containing:[data.clue],order:"earliest",maxReads:3});
      if(matches.evidence.length!==2||matches.evidence.some((e,i)=>e.text!==data.text[i*2]))throw Error("Check the literal hits");
      const connected=chat.reconnect(matches,{maxReads:5});
      if(connected.action==="empty")return {reads:connected.readCount};
      const picked=connected.read();
      if(picked?.length!==1||picked[0].first.text!==data.text[0]||picked[0].latest.text!==data.text[1])
        throw Error("Check topic ownership");
      return {pair:[picked[0].first.text,picked[0].latest.text],reads:connected.readCount};
    }finally{chat.close()}
  }
  const source=phrase=>{
    const r=coach.findQuotes(data.question,{containing:[phrase],maxReads:3});
    if(r.evidence.length!==1)throw Error("A unique source is required");
    return {receipt:r,index:0};
  };
  function connect(){
    // This UI knows the two lines the owner picked for this fictional task.
    // No keyword, previous prompt or model assigns this link automatically.
    memory.confirmConnection(owner,[source(data.anchor),source(data.later)],{topic:"camera",signedIn:()=>true});
    return inspect();
  }
  function detach(){
    const chosen=source(data.later);
    memory.confirmTopic(owner,chosen.receipt,[0],null);
    return inspect();
  }
  return {inspect,connect,detach};
}
