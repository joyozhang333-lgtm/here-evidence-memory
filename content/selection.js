// The preview has one ephemeral namespace and only the selected source
// records. No network, model, identity provider, or external side effects.
export const localOwner=Object.freeze({tenantId:"example",userId:"preview"});
export const storyLimit=8;
const totalChars=2400;
const topic="local-selection";
export function localSelection({memory,source,ordered,isActive}){
  // Keep only source addresses for these user-selected rows. An export may
  // omit turns or mix topics. No proof of adjacency is available here.
  const groups=new Map();
  const addresses=ordered.map(({product,sessionId,turnId,at})=>{
    let group=groups.get(sessionId);
    if(!group){
      group={index:groups.size+1,list:[],positions:new Map()};
      groups.set(sessionId,group);
    }
    const key=Object.freeze({product,sessionId,turnId,at});
    group.positions.set(turnId,group.list.length);
    group.list.push(key);
    return key;
  });
  const count=addresses.length;
  const eligible=count>=2&&count<=storyLimit;
  const tied=addresses.some((row,i)=>i>0&&row.at<=addresses[i-1].at);
  const tooLong=ordered.reduce((n,row)=>n+row.text.length,0)>totalChars;
  const guard={signedIn:isActive};
  let approval,access;
  function position(row){
    const group=groups.get(row.sessionId);
    return group?.index;
  }
  function related(row){
    if(!isActive())return [];
    const group=groups.get(row.sessionId);
    if(!group)return [];
    const i=group.positions.get(row.turnId),match=group.list[i];
    if(!match||match.at!==row.at||row.product!==match.product)return [];
    const before=group.list[i-1],later=group.list[i+1];
    // Never break a tie by filename, message ID, or selection order.
    if(before?.at===row.at||later?.at===row.at)return [];
    return [before?.at===group.list[i-2]?.at?null:before,
      later?.at===group.list[i+2]?.at?null:later].filter(Boolean);
  }
  function review(){
    if(!eligible||tied||tooLong||!isActive()||access)return null;
    const receipts=addresses.map(item=>source.revisit(item,guard));
    if(!receipts.every(r=>r.state==="ok"&&r.evidence.length===1&&source.isCurrent(r)))return null;
    approval=receipts.map(receipt=>({receipt,index:0}));
    return receipts.map(r=>r.evidence[0]);
  }
  function revoke(){
    approval=undefined;
    if(!access)return;
    const {receiver,chat,view}=access;
    access=undefined;
    receiver.revoke();
    try{
      // Verify both the old view and a new attempt on the disabled handle.
      if(view&&(view.read()!==null||chat.originals(topic,{which:"all",maxReads:storyLimit}).read()!==null)){
        throw Error("Access did not end");
      }
    }finally{ chat.close(); }
  }
  function share(){
    if(!approval||access||!isActive())return null;
    const picks=approval;
    approval=undefined;
    memory.confirmConnection(localOwner,picks,{topic,signedIn:isActive});
    const receiver=memory.forProduct({...localOwner,product:"second"});
    receiver.grant();
    const chat=receiver.conversation(isActive);
    access={receiver,chat};
    const view=chat.originals(topic,{which:"all",maxReads:storyLimit,maxChars:totalChars});
    access.view=view;
    const rows=view.read();
    if(!rows||rows.length!==addresses.length||!rows.every((row,i)=>
      row.at===addresses[i].at&&row.product===addresses[i].product&&row.text===picks[i].receipt.evidence[0].text)){
      revoke();return null;
    }
    return rows.map((row,i)=>({...row,sourceNumber:position(addresses[i])}));
  }
  return {count,position,eligible,tied,tooLong,related,review,share,revoke};
}
