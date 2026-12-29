import {openWorker} from "../process.mjs";

// For a trusted local process with the pinned files. No downloads and no
// network calls. One request at a time. Close the worker on logout.
export function openEncoder({directory,python="python3",timeoutMs=120000}){
  if(!directory)throw Error("Provide the local multilingual E5 small directory");
  const {close,request}=openWorker({
    python,script:new URL("../local-search/score.py",import.meta.url),args:[directory,"--vectors"],timeoutMs
  });
  async function encode(batch){
    const data=await request(batch);
    return data.map(row=>{
      if(typeof row!=="string"||row.length!==2048)throw Error("Invalid vector");
      const bytes=Buffer.from(row,"base64");
      try{
        if(bytes.length!==1536)throw Error("Invalid vector");
        const vector=new Float32Array(384);
        for(let i=0;i<384;i++)vector[i]=bytes.readFloatLE(4*i);
        return vector;
      }finally{bytes.fill(0);}
    });
  }
  return Object.freeze({encode,close});
}
