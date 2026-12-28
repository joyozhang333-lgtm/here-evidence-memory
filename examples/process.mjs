import {spawn} from "node:child_process";
import {createInterface} from "node:readline";
import {fileURLToPath} from "node:url";

// One request in flight. Reject failures without leaking sent text or error payloads.
export function openWorker({python,script,args,timeoutMs}) {
  if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>2147483647)throw new RangeError("Invalid timeout");
  const child=spawn(python,[fileURLToPath(script),...args],
    {stdio:["pipe","pipe","ignore"]});
  const lines=createInterface({input:child.stdout,crlfDelay:Infinity});
  let pending,closed=false;
  const close=()=>{
    if(closed)return;
    closed=true;
    if(pending){clearTimeout(pending.timer);pending.reject(Error("Local worker unavailable"));pending=null;}
    lines.close();
    child.stdin.end();
    child.kill();
  };
  child.on("error",close).on("exit",close);
  child.stdin.on("error",close);
  lines.on("line",line=>{
    if(!pending)return close();
    try{
      const selected=JSON.parse(line);
      if(!Array.isArray(selected))return close();
      clearTimeout(pending.timer);
      pending.resolve(selected);
      pending=null;
    }catch{close();}
  });
  return {close,request:request=>new Promise((resolve,reject)=>{
    if(closed||pending)return reject(Error("Local worker unavailable"));
    pending={resolve,reject,timer:setTimeout(close,timeoutMs)};
    child.stdin.write(JSON.stringify(request)+"\n");
  })};
}
