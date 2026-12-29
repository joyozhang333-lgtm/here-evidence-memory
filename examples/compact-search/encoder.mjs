import {openWorker} from "../process.mjs";

// For a trusted local process with the pinned files. No downloads and no
// network calls. One request at a time. Close the worker on logout.
export function openEncoder({directory,python="python3",timeoutMs=120000,model="e5"}){
  if(!directory)throw Error("Provide the local encoder directory");
  if(model!=="e5"&&model!=="bge-zh")throw Error("Unknown local encoder");
  const zh=model==="bge-zh",width=zh?512:384;
  const encoderId=zh?"bge-small-zh-v1.5/75c43b0/onnx_q8/trunc256/cls/plain/v1":
    "multilingual-e5-small/761b726/onnx_q8/trunc256/mean/v1";
  const {close,request}=openWorker({
    python,script:new URL("../local-search/score.py",import.meta.url),args:[directory,"--vectors",...(zh?["--bge-zh"]:[])],timeoutMs
  });
  async function encode(batch){
    const data=await request(batch);
    return data.map(row=>{
      if(typeof row!=="string"||row.length!==Math.ceil(width*4/3)*4)throw Error("Invalid vector");
      const bytes=Buffer.from(row,"base64");
      try{
        if(bytes.length!==width*4)throw Error("Invalid vector");
        const vector=new Float32Array(width);
        for(let i=0;i<width;i++)vector[i]=bytes.readFloatLE(4*i);
        return vector;
      }finally{bytes.fill(0);}
    });
  }
  return Object.freeze({encode,close,dimensions:width,encoderId});
}
