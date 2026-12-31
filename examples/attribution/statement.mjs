// Owner-only UI example. Use a dedicated, live SDK conversation, a host-bound
// topic and the person's question. Never let a chat model call this interface.
// One person's description of someone else's words stays a reported statement.
const freeze=Object.freeze;
const unavailable=freeze({state:"unavailable",read:()=>null});
const labels=freeze(["action","guess","other","different","unsure","withdrawn","reported"]);

export function checkStatement({conversation,topic,question,ttlMs=120000}){
  if(typeof conversation?.originals!=="function"||typeof topic!=="string"||!topic.trim()||
     typeof question!=="string"||!question.trim()||question.length>512||
     !Number.isSafeInteger(ttlMs)||ttlMs<1||ttlMs>300000)
    throw new TypeError("Check conversation, selected topic, question and review window");

  const deadline=performance.now()+ttlMs;
  let original,used=false,closed=false,checking=false;
  function close(){closed=true;original=undefined}
  function invalid(){close();return unavailable}
  try{
    original=conversation.originals(topic,{which:"latest",maxReads:2,maxChars:2400});
    if(original.action!=="show")close();
  }catch{close()}

  // Live receipt checks include the signed-in session, grants and writes.
  // Fail permanently when interrupted, even during a host callback.
  function current(){
    if(closed||checking||performance.now()>=deadline){close();return null}
    checking=true;
    try{
      const rows=original.read();
      if(!closed&&rows?.length===1&&performance.now()<deadline)return rows[0];
    }catch{}
    finally{checking=false}
    close();return null;
  }
  function inspect(){
    if(used)return null;
    const source=current();
    return source&&!used?freeze({question,source}):null;
  }

  async function classify(askOwner){
    if(used||checking||closed||typeof askOwner!=="function")return unavailable;
    used=true;
    try{
      const source=current();
      if(!source)return invalid();
      // A fresh set of choices bound to this exact view. The trusted
      // callback returns the selected object, never a string from the client.
      const choices=freeze(Object.fromEntries(labels.map(label=>[label,freeze({label})])));
      const answer=await askOwner(freeze({question,source,choices}));
      if(!Object.values(choices).includes(answer)||!current())return invalid();
      return freeze({state:"reviewed",read(){
        const quote=current();
        if(!quote)return null;
        if(answer!==choices.reported)return freeze({basis:answer.label,report:null});
        // No yes/no field and no attributed conclusion. Show the whole
        // dated original as the narrator's report, only to its owner.
        return freeze({basis:"reported",report:freeze({
          question,at:quote.at,product:quote.product,text:quote.text
        })});
      }});
    }catch{return invalid()}
  }
  return freeze({inspect,classify,close});
}
