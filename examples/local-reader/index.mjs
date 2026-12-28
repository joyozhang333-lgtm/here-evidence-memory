import {openWorker} from "../process.mjs";

export function openLocalReviewer({directory,python="python3",threshold=0,timeoutMs=120000}){
  if (!directory || !Number.isFinite(threshold))throw Error("Provide a local model directory and a finite threshold");
  const {close,request}=openWorker({python,script:new URL("reader.py",import.meta.url),
    args:[directory,String(threshold)],timeoutMs});
  return {close,review:request};
}
