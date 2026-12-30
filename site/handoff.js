// Isolated scenarios with fixed fictional credentials. A real app supplies the
// verified identity server-side. No phone number, account or storage is used.
export const preference={
  zh:{text:"以后给我建议前，先问问我想不想听。",query:"给我建议前，该先做什么？"},
  en:{text:"Please ask if I want advice before giving it.",query:"What should happen before giving advice?"}
};
export function handoff(createAgentMemory,lang,mode){
  if(!["two","all","other","revoke"].includes(mode))throw Error("Unknown account example");
  const {text,query}=preference[lang];
  const memory=createAgentMemory({clock:()=>Date.UTC(2026,9,1)});
  const app=(product,userId="A")=>memory.forProduct({tenantId:"sample",userId,product,space:"personal"});
  const writer=app("guichu"),reader=app("chaoshi"),last=app("shengsheng",mode==="other"?"B":"A");
  writer.grant();
  reader.grant();
  if(mode!=="two")last.grant();
  if(writer.remember({sessionId:"march",turnId:"10",text,at:Date.UTC(2026,2,1)})!=="ok")throw Error("Fixture rejected");
  const before=reader.recall(query);
  if(!reader.isCurrent(before)||before.evidence[0]?.text!==text)throw Error("Fixture unavailable");
  if(mode==="revoke")writer.revoke();
  const statuses=[writer,reader,last].map(product=>{
    const result=product.recall(query);
    return product.isCurrent(result)&&result.evidence.some(r=>r.product==="guichu"&&r.sessionId==="march"&&r.turnId==="10"&&r.text===text);
  });
  return {statuses,receiptValid:reader.isCurrent(before)};
}
