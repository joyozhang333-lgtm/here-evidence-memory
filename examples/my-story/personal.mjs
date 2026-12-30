// Owner-facing example for here-evidence-memory 0.7.0-rc.3.
// One handle per verified login. No model tool or automatic classification.
// The shift is shared by all users of this exact public encoder. Reproduce
// with calibrate.mjs. It contains no data from an application or an account.
export const modelId="bge-small-zh-v1.5/75c43b0/onnx_q8/trunc256/cls/plain/v1";
const shift=new Int8Array([
  -9,-18,-2,25,-4,22,38,3,10,-5,-64,13,-122,38,-16,9,10,-13,-10,20,29,-12,-7,-14,
  69,-34,-4,51,-11,-11,38,21,-27,19,-23,59,-84,25,-9,27,-57,4,1,-20,43,-35,-16,-16,
  -18,-21,-26,-43,14,-6,-3,-32,2,-17,24,33,-68,-46,-81,61,-61,-3,-49,-8,13,-22,72,-15,
  9,-29,-43,-27,-19,13,30,-34,-61,60,28,42,15,19,72,80,20,-5,10,18,57,-23,-28,19,
  30,107,-2,-71,35,71,19,0,-8,52,-16,9,-55,-1,-6,-52,-41,-44,-33,-6,37,-26,-58,-87,
  22,-6,6,68,-57,55,-20,10,10,-3,3,4,55,-38,-2,-8,42,5,-67,56,-127,-16,80,-11,
  -34,-60,-2,-20,-52,7,-9,-36,10,-5,-37,10,-40,60,-60,-45,-24,38,-75,1,-19,-102,-87,68,
  -19,16,12,53,-12,-48,11,-79,0,-9,-39,-22,-3,-43,-56,-61,19,-39,21,-30,-81,-68,39,-31,
  48,-7,77,76,-25,43,22,-3,-13,10,-33,79,-68,20,-1,-36,15,2,86,64,18,57,31,-16,
  -14,-54,-43,10,-30,17,15,-40,27,-68,27,-45,-31,8,-10,-37,4,-92,-1,-9,-20,9,-30,-53,
  41,-17,-32,21,52,14,54,-42,-12,-50,-11,42,-43,-39,-35,10,2,81,23,75,-11,55,-76,-76,
  -43,-41,-24,-21,15,-44,89,29,-30,11,0,56,25,9,-29,49,21,-33,-10,-3,-15,59,13,21,
  19,64,30,54,-1,61,42,2,-36,11,101,-65,-20,-14,-25,3,-3,56,5,17,32,21,-1,37,
  -60,68,30,60,38,36,4,3,-2,10,-59,-94,-6,64,52,31,64,-37,14,2,35,-14,33,7,
  88,18,65,-45,60,6,-62,-46,23,-15,-31,18,60,0,34,-78,31,-72,22,-20,13,-30,41,4,
  28,-76,16,32,-21,-1,-22,40,16,-36,-31,51,-41,42,-20,46,0,-21,-81,28,20,-9,3,20,
  39,-6,-93,47,-59,31,40,17,-22,14,-39,4,-2,25,24,26,35,-34,-11,36,108,43,78,-3,
  -83,65,14,26,9,-27,40,9,56,56,20,22,30,-35,-18,28,-42,71,48,-30,55,-91,33,-13,
  6,-64,-55,82,-69,6,-7,-43,-26,-59,-87,79,-6,24,26,96,-71,-2,46,-39,5,24,-17,-45,
  -10,-30,-15,-43,-43,20,-16,12,43,86,55,-60,69,62,-22,25,7,35,-64,-26,31,-34,11,10,
  47,-21,-16,50,18,38,25,12,32,35,-10,-75,48,21,-15,-49,-18,-31,14,-27,-29,-25,-99,9,
  -60,14,-10,16,-3,62,-65,-18
]);
const scale=0.48/Math.hypot(...shift);

function adjust(row){
  if(!(row instanceof Float32Array||Array.isArray(row))||row.length!==512)
    throw Error("Bad encoder result");
  const query=new Float32Array(512);
  let sum=0;
  for(let j=0;j<512;j++){
    const value=row[j];
    if(!Number.isFinite(value))throw Error("Bad encoder result");
    query[j]=value;
    sum+=query[j]*query[j];
  }
  if(!(Number.isFinite(sum)&&sum>0))throw Error("Bad encoder result");
  const gain=1/Math.sqrt(sum);
  for(let j=0;j<512;j++)query[j]=query[j]*gain+shift[j]*scale;
  return query; // The SDK normalizes again before the compact scan.
}

export function personalArchive({reader,encoder,products,isActive,since,asOf,snapshotBytes}){
  if(encoder?.dimensions!==512||encoder.encoderId!==modelId||typeof encoder.encode!=="function")
    throw TypeError("Use the pinned local Chinese encoder");
  const encode=encoder.encode.bind(encoder);
  let mine=false,closed=false,busy=false,checking=false;
  let current,latest;
  const index=reader.localFinder({
    isActive,products,since,asOf,bits:2,similarity:"streaming",dimensions:512,batchSize:1,
    snapshot:snapshotBytes===undefined?undefined:{encoderId:modelId,maxBytes:snapshotBytes},
    async encode(batch){
      const personal=mine&&batch.kind==="query";
      const rows=await encode(batch);
      if(!personal)return rows;
      if(!Array.isArray(rows)||rows.length!==1)throw Error("Bad encoder result");
      return [adjust(rows[0])];
    }
  });

  function retire(){
    current=undefined;
    latest={};
    return latest;
  }
  function close(){
    if(closed)return;
    closed=true;
    retire();
    index.close();
  }
  function read(ticket){
    if(closed||busy||checking||latest!==ticket||!current)return null;
    const receipt=current;
    checking=true;
    try{
      if(!reader.isCurrent(receipt)||closed||latest!==ticket){
        if(current===receipt)retire();
        return null;
      }
      return Object.freeze(receipt.evidence.map(({text,product,sessionId,turnId,at})=>
        Object.freeze({text,product,sessionId,turnId,at})));
    }catch{
      close();return null;
    }finally{checking=false;}
  }
  const view=(ticket,state,reads=0)=>Object.freeze({state,reads,read:()=>read(ticket)});
  async function search(query,options={}){
    const ticket=retire();
    if(closed)return view(ticket,"stale");
    if(busy||checking)return view(ticket,"refine");
    busy=true;
    try{
      const {focus="all",maxReads=8,maxChars=2400}=options;
      if(!["all","mine"].includes(focus)||typeof query!=="string"||!query.trim()||
         !Number.isSafeInteger(maxReads)||maxReads<1||maxReads>8||
         !Number.isSafeInteger(maxChars)||maxChars<1)
        throw TypeError("Check the question, focus and read limits");
      if(closed||ticket!==latest)return view(ticket,"stale");
      mine=focus==="mine";
      const result=await index.find(query,{limit:maxReads,maxReads,maxChars});
      if(closed||ticket!==latest)return view(ticket,"stale",result.readCount);
      if(result.state==="ok")current=result;
      return view(ticket,result.state,result.readCount);
    }finally{busy=false;mine=false;}
  }
  async function prepare({maxReads}){
    retire();
    if(busy||checking||closed)throw Error("Archive unavailable");
    busy=true;
    try{return await index.prepare({maxReads});}
    finally{busy=false;}
  }
  // The host owns and closes the encoder. Only the existing, unmodified
  // passage index can be saved. Keep source identifiers inside the host.
  return Object.freeze({prepare,search,save:index.save,dropSaved:index.dropSaved,close});
}
