/**
 * Read-only example for a signed-in person's explicit history browser.
 * Keep each returned object on the server, bound to one connection. Never use
 * a model to choose the person, to create a topic ID or to bypass approval.
 */
export function createHistoryPicker(reader, active, config={}) {
  if(typeof active!=="function")throw new TypeError("Supply a current-login check");
  const {limit=5,maxReads=256,endpointReads=8,maxChars=1200,products}=config;
  for(const n of [limit,maxReads,endpointReads,maxChars]){
    if(!Number.isSafeInteger(n)||n<=0)throw new RangeError("Positive budgets required");
  }
  if(limit>5)throw new RangeError("Show up to five leads");
  if(products!==undefined&&!Array.isArray(products))throw new TypeError("Expected authorized products");
  const allowed=products===undefined?undefined:Object.freeze([...products]);
  const display=({product,at,text})=>Object.freeze({product,at,text});
  let current=null,closed=false;
  function cancel(){
    const prior=current;
    current=null;
    prior?.chat?.close();
  }
  function close(){closed=true;cancel()}
  function verified(state){
    if(closed||current!==state)return false;
    try{
      if(active()!==true){close();return false;}
      return !closed&&current===state;
    }catch(e){close();throw e}
  }
  function search(question,options={}){
    cancel(); // Also retires the last choice for an empty or private request.
    if(!options||typeof options!=="object"||Array.isArray(options))return null;
    const {private:privateMode=false,listenOnly=false}=options;
    if(closed||privateMode!==false||listenOnly!==false||
       typeof question!=="string"||!question.trim())return null;
    const state={};
    current=state;
    if(!verified(state))return null;
    const result=reader.findSessions(question,{products:allowed,maxReads,limit,maxChars});
    if(!verified(state))return null;
    if(result.state!=="ok"){
      cancel();
      return result.state==="refine"?Object.freeze({action:"refine"}):null;
    }
    const valid=()=>{
      if(!verified(state))return false;
      try{
        // The final check also sees a withdrawal observed by the host
        // during the login check. Both callbacks must be read-only.
        if(!reader.isCurrent(result)||!verified(state)||!reader.isCurrent(result)||current!==state){
          if(current===state)cancel();
          return false;
        }
        return true;
      }catch(e){close();throw e}
    };
    if(!valid())return null;
    if(!result.evidence.length){cancel();return Object.freeze({action:"empty"})}
    const lines=Object.freeze(result.evidence.map(display));
    // All choices remain untrusted, even if the list contains one result.
    function choose(index){
      if(!valid())return null;
      state.chat?.close();
      const selected=state.selection={};
      if(!Number.isSafeInteger(index)||index<0||index>=lines.length)return null;
      const candidate=result.evidence[index];
      const chosen=()=>state.selection===selected&&valid()&&state.selection===selected;
      const chat=state.chat=reader.conversation(chosen);
      // Missing associations must never be filled in by matching a name.
      const view=candidate.factKey?chat.originals(candidate.factKey,{
        products:allowed,maxReads:endpointReads,maxChars
      }):null;
      if(!chosen())return null;
      if(view&&view.action!=="show"){
        return view.action==="refine"||view.action==="clarify"?Object.freeze({action:view.action}):null;
      }
      return Object.freeze({
        action:view?"linked":"single",
        read(){
          if(!chosen())return null;
          const endpoints=view?view.read():null;
          if((view&&!endpoints)||!chosen())return null;
          // The selected source might be an intermediate one. Do not lose it.
          return Object.freeze({selected:lines[index],endpoints});
        }
      });
    }
    return Object.freeze({action:"choose",read:()=>valid()?lines:null,choose});
  }
  return Object.freeze({search,cancel,close});
}
