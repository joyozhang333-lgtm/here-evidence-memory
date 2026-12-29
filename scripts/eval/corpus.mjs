import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";

const pinned={
  en:"d6f21ea9d60a0d56f34a05b609c79c88a451d2ae03597821ea3d5a9678c3a442",
  zh:"94bfa0a214aa86ca901e364b8e67c327e833914a197a1012a2e1cee186b14af3"
};
export async function identify(file) {
  const hash=createHash("sha256");
  for await(const buf of createReadStream(file))hash.update(buf);
  const digest=hash.digest("hex");
  for(const [language,sha] of Object.entries(pinned))if(sha===digest)return language;
  throw Error("Unexpected dataset revision");
}
export function dev(id){return createHash("sha256").update("hem/"+id).digest().readUInt32BE()%5===0;}
// Iterate one question at a time on small machines. English uses indentation and Chinese is compact.
export async function* questions(file,lang){
  let row="";
  const delimiter=lang==="en"?"\n    },\n    {":'}, {"question_id": ';
  for await(const chunk of createReadStream(file,{encoding:"utf8"})){
    row+=chunk;
    let at;
    while((at=row.indexOf(delimiter))!==-1){
      yield JSON.parse(row.slice(0,at).replace(/^\[\s*/,"")+"}");
      row=(lang==="en"?"{":'{"question_id": ')+row.slice(at+delimiter.length);
    }
  }
  yield JSON.parse(row.replace(/\]\s*$/,""));
}
export function when(s){
  const ms=Date.parse(s.replace(/\s+\(.+?\)\s+/,"T").replaceAll("/","-")+":00Z");
  if(!Number.isFinite(ms))throw Error("Invalid timestamp");
  return ms;
}
