// Offline maintenance only. Do not start the encoder on each end-user request.
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {openEncoder} from "../compact-search/encoder.mjs";
import {calibrate} from "./direction.mjs";

const [directory,output]=process.argv.slice(2);
if(!directory||!output)throw Error("Expected the pinned model directory and a new output path");
const encoder=openEncoder({directory,model:"bge-zh",python:process.env.PYTHON??"python3"});
try{
  const vector=await calibrate(encoder);
  const bytes=Buffer.alloc(2048);
  vector.forEach((x,i)=>bytes.writeFloatLE(x,i*4));
  console.log("SHA-256",createHash("sha256").update(bytes).digest("hex"));
  const source="// Generated from the 72 fictional stories by precompute.mjs.\n"+
    "export function fixedDirection(){\n  return new Float32Array([\n"+
    Array.from({length:64},(_,i)=>"    "+Array.from(vector.slice(i*8,i*8+8)).join(",")).join(",\n")+
    "\n  ]);\n}\n";
  writeFileSync(output,source,{flag:"wx"});
}finally{encoder.close()}
