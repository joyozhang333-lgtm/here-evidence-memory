// The static build and the browser both run this small fictional account.
// Only the owner UI receives words. No answer model and no network request.
export function practice(createAgentMemory,lang){
  const zh=lang==="zh";
  const first=zh?"周三晚上留给我练琴。":"Keep Wednesday evenings free for my violin practice.";
  const middle=zh?"从下周起，周三我要陪妈妈去做康复，练琴先停一阵。":
    "Starting next week, I’ll take Mum to rehab on Wednesdays and pause my violin practice for a while.";
  const topic="wednesday-violin";
  const memory=createAgentMemory({clock:()=>Date.UTC(2026,11,1)});
  const apps=["planner","journal","companion"].map(product=>memory.forProduct({
    tenantId:"fiction",userId:"musician",space:"shared",product
  }));
  const names=zh?["日程助手","日记","陪伴助手"]:["Planner","Journal","Companion"];
  const label=p=>names[["planner","journal","companion"].indexOf(p)];
  const fmt=new Intl.DateTimeFormat(zh?"zh-CN":"en-US",{month:"short",day:"numeric",timeZone:"UTC"});
  const mark=row=>fmt.format(new Date(row.at))+"　"+label(row.product);
  for(const app of apps)app.grant();
  for(const [i,text] of [first,middle,first].entries()){
    const at=[Date.UTC(2026,0,7),Date.UTC(2026,4,20),Date.UTC(2026,10,4)][i];
    const input={text,at,factKey:topic,sessionId:"practice-"+i,turnId:"turn-"+i};
    if(apps[i].remember(input)!=="ok")throw new Error("Missing fictional source");
  }
  const [reader,journal]=apps;
  let chat=reader.conversation(()=>true);
  const initial=chat.originals(topic);
  const endpoints=initial.read();
  if(!endpoints||endpoints.length!==2)throw new Error("Originals unavailable");
  let removed=false;
  function select(which){
    if(which==="both"){
      const view=chat.originals(topic);
      const rows=view.read();
      if(!rows)throw new Error("No current view");
      return rows;
    }
    if(which==="off"&&!removed){
      // Keep the pre-withdrawal view and assert that it can no longer display.
      const prior=chat.originals(topic);
      journal.revoke();removed=true;
      if(prior.read()!==null)throw new Error("Stale view");
    }
    // Looking for intervening changes is a different operation. This example
    // has only three short, single-sentence records on one confirmed topic.
    const receipt=reader.trace(zh?"我练琴的安排有哪些变化？":"How did my violin practice change?",
      {topic,limit:3,maxReads:3});
    if(!reader.isCurrent(receipt))throw new Error("Expired history");
    return receipt.evidence.map(({product,at,text})=>({product,at,text}));
  }
  return {select,mark,close(){chat.close();}};
}

export function mountOriginals(createAgentMemory,lang){
  const root=document.querySelector("#originals");
  const field=root.querySelector("fieldset");
  const result=root.querySelector("[data-original-list]");
  const note=root.querySelector("[data-original-note]");
  const reset=root.querySelector("[data-original-reset]");
  const hint=root.querySelector("[data-original-hint]");
  const labels=["both","all","off"];
  let example=practice(createAgentMemory,lang);
  function resetExample(){example.close();example=practice(createAgentMemory,lang);}
  function show(which){
    const rows=example.select(which);
    result.replaceChildren(...rows.map(row=>{
      const li=document.createElement("li");
      const at=document.createElement("small");
      at.textContent=example.mark(row);
      const words=document.createElement("p");
      words.textContent=row.text;
      li.append(at,words);return li;
    }));
    note.textContent=note.dataset[which];
    reset.hidden=which!=="off";
    for(const radio of field.querySelectorAll("input")){
      radio.checked=radio.value===which;
      radio.disabled=which==="off"&&radio.value!=="off";
    }
    if(hint)hint.hidden=which==="off";
  }
  field.addEventListener("change",()=>{
    const next=field.querySelector("input:checked")?.value;
    if(labels.includes(next))show(next);
  });
  reset.addEventListener("click",()=>{
    resetExample();
    show("both");
    field.querySelector("input").focus();
  });
  show("both");
  field.hidden=false;
  field.disabled=false;
}
