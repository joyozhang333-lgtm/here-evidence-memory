// Optional local example for a trusted person selecting their own export.
// Does not extract files, fetch URLs, persist anything or authorize an account.
// No user-controlled filenames, JSON fragments or parser exceptions in errors.
const MB=1024*1024;
export const limits=Object.freeze({bytes:32*MB,parts:64,archive:0xffffffff,directory:8*MB,entries:65534});
class PreviewError extends Error{
  constructor(code){super(code);this.name="PreviewError";this.code=code;}
}
const stop=code=>{throw new PreviewError(code);};
const requireValue=(ok,code="archive")=>{if(!ok)stop(code);};
const utf8=bytes=>new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes);
const names=/^conversations(?:([-_.]?)([0-9]{1,6}))?\.json$/iu;
// One snapshot only. No inference that two files with similar names have
// the same owner. The host must establish that *before* opening files.
function select(parts){
  requireValue(parts.length,"missing");
  requireValue(parts.length<=limits.parts,"limit");
  const first=parts[0];
  let sum=0,packed=0;
  for(const p of parts){
    sum+=p.size;packed+=p.compressed??p.size;
    requireValue(sum<=limits.bytes&&packed<=limits.bytes+MB,"limit");
    const match=names.exec(p.name);
    requireValue(match&&p.folder===first.folder,"parts");
    p.number=match[2]===undefined?-1:Number(match[2]);
    p.series=match[1];
  }
  if(parts.length===1)return parts;
  parts.sort((a,b)=>a.number-b.number);
  requireValue(parts[0].number===0||parts[0].number===1,"parts");
  for(let i=0;i<parts.length;i++){
    requireValue(parts[i].series===first.series&&parts[i].number===parts[0].number+i,"parts");
  }
  return parts;
}
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const word=(v,i)=>v.getUint16(i,true);
const dword=(v,i)=>v.getUint32(i,true);
async function slice(file,offset,length,check){
  check();
  requireValue(offset>=0&&length>=0&&offset+length<=file.size);
  const bytes=new Uint8Array(await file.slice(offset,offset+length).arrayBuffer());
  check();requireValue(bytes.length===length);
  return bytes;
}
// Read the ZIP32 central directory. A normal archive without a comment
// needs only the last 22 bytes to locate it. Skip media and account files.
async function directory(file,check){
  requireValue(file.size<=limits.archive,"limit");
  let tail=await slice(file,file.size-22,22,check);
  if(dword(view(tail),0)!==0x06054b50||word(view(tail),20)!==0){
    const length=Math.min(file.size,65535+22);
    tail=await slice(file,file.size-length,length,check);
    const v=view(tail),matches=[];
    for(let i=0;i<=length-22;i++)
      if(dword(v,i)===0x06054b50&&word(v,i+20)===length-i-22)matches.push(i);
    requireValue(matches.length===1);tail=tail.subarray(matches[0]);
  }
  const end=view(tail),count=word(end,10),size=dword(end,12),at=dword(end,16);
  requireValue(word(end,4)===0&&word(end,6)===0&&word(end,8)===count);
  requireValue(count<=limits.entries&&size<=limits.directory,"limit");
  requireValue(at+size===file.size-tail.length&&size>=46*count);
  const raw=await slice(file,at,size,check),v=view(raw),parts=[],locations=[];
  let p=0;
  for(let i=0;i<count;i++){
    requireValue(p+46<=size&&dword(v,p)===0x02014b50&&word(v,p+34)===0);
    const n=word(v,p+28),next=p+46+n+word(v,p+30)+word(v,p+32);
    const offset=dword(v,p+42);
    requireValue(n>0&&next<=size&&offset+30<at);
    locations.push(offset);
    const rawName=raw.subarray(p+46,p+46+n);
    const path=utf8(rawName);
    requireValue(!/[\u0000-\u001f\u007f\\]/u.test(path));
    const split=path.lastIndexOf("/"),folder=path.slice(0,split+1),name=path.slice(split+1);
    if(names.test(name)){
      requireValue(!folder||(!/^(?:\/|[a-z]:)/iu.test(folder)&&
        !folder.slice(0,-1).split("/").some(x=>!x||x==="."||x==="..")));
      const flags=word(v,p+8),method=word(v,p+10),kind=(dword(v,p+38)>>>28);
      // UTF-8, descriptor and DEFLATE tuning bits only. No links or directories.
      requireValue((flags&~0x080e)===0&&(method===0||method===8));
      requireValue((kind===0||kind===8)&&!(dword(v,p+38)&16));
      parts.push({offset,folder,name,rawName,flags,method,crc:dword(v,p+16),
        compressed:dword(v,p+20),size:dword(v,p+24)});
      requireValue(parts.length<=limits.parts,"limit");
    }
    p=next;
  }
  requireValue(p===size);
  const selected=select(parts);
  locations.sort((a,b)=>a-b);locations.push(at);
  for(let i=1;i<locations.length;i++)requireValue(locations[i]-locations[i-1]>=30);
  for(const part of selected)part.end=locations[locations.indexOf(part.offset)+1];
  return selected;
}
// The standard ZIP checksum detects broken downloads, not ownership.
const table=Uint32Array.from({length:256},(_,i)=>{
  let n=i;
  for(let k=0;k<8;k++)n=(n>>>1)^((n&1)?0xedb88320:0);
  return n;
});
function checksum(a){
  let n=0xffffffff;
  for(const b of a)n=(n>>>8)^table[(n^b)&255];
  return (n^0xffffffff)>>>0;
}
async function inflate(file,start,p,check){
  let stream;
  try{stream=new DecompressionStream("deflate-raw");}catch{stop("unzip");}
  // Never hand an entire compressed input to the decoder at once.
  const bytes=new Uint8Array(p.size);
  let sent=0,used=0;
  const source=new ReadableStream({
    async pull(controller){
      const n=Math.min(4096,p.compressed-sent);
      if(!n){controller.close();return;}
      const chunk=await slice(file,start+sent,n,check);
      sent+=n;controller.enqueue(chunk);
    }
  });
  const reader=source.pipeThrough(stream).getReader();
  try{
    for(;;){
      const {done,value}=await reader.read();check();
      if(done)break;
      requireValue(value.byteLength<=bytes.length-used);
      bytes.set(value,used);used+=value.byteLength;
    }
    requireValue(used===bytes.length&&sent===p.compressed);
    return bytes;
  }finally{await reader.cancel().catch(()=>{});}
}
async function entry(file,p,check){
  const h=view(await slice(file,p.offset,30,check));
  requireValue(dword(h,0)===0x04034b50&&word(h,6)===p.flags&&word(h,8)===p.method);
  const n=word(h,26),start=p.offset+30+n+word(h,28),end=start+p.compressed;
  requireValue(n===p.rawName.length&&end<=p.end);
  const localName=await slice(file,p.offset+30,n,check);
  requireValue(localName.every((b,i)=>b===p.rawName[i]));
  const descriptor=Boolean(p.flags&8);
  const expected=[p.crc,p.compressed,p.size];
  for(const [i,want] of expected.entries()){
    const val=dword(h,14+i*4);
    requireValue(val===want||descriptor&&val===0);
  }
  if(descriptor){
    const length=p.end-end;
    requireValue(length===12||length===16);
    const d=view(await slice(file,end,length,check));
    if(length===16)requireValue(dword(d,0)===0x08074b50);
    for(const [i,want] of expected.entries())requireValue(dword(d,length-12+i*4)===want);
  }else requireValue(end===p.end);
  if(p.method===0)requireValue(p.size===p.compressed);
  const data=p.method===0?await slice(file,start,p.size,check):await inflate(file,start,p,check);
  requireValue(checksum(data)===p.crc);
  return data;
}
function decode(bytes,budget){
  // Bound parser work on very dense or deeply nested inputs as well as bytes.
  const text=utf8(bytes).replace(/^\uFEFF/u,"");
  let quoted=false,depth=0;
  for(let i=0;i<text.length;i++){
    const c=text.charCodeAt(i);
    if(quoted&&c===92){i++;continue;}
    if(c===34){quoted=!quoted;continue;}
    if(quoted)continue;
    if(c===123||c===91)depth++;
    if(c===125||c===93)depth--;
    if(c===123||c===91||c===44||c===58)budget.fields++;
    if(depth>128||budget.fields>1_800_000)stop("limit");
  }
  return text;
}
function collect(text,bag,rows=JSON.parse(text)){
  requireValue(Array.isArray(rows),"format");
  for(const row of rows){
    const kind=row?.mapping&&row?.current_node?"chatgpt":Array.isArray(row?.chat_messages)?"claude":null;
    requireValue(kind&&(!bag.kind||bag.kind===kind),"format");
    bag.kind=kind;
    const id=kind==="claude"?row.uuid:row.conversation_id??row.id;
    requireValue(typeof id==="string"&&id&&id.trim()===id&&id.length<=256,"format");
    if(kind==="chatgpt"&&row.id!=null&&row.conversation_id!=null)requireValue(row.id===row.conversation_id,"conflict");
    const seen=bag.sessions.get(id);
    if(seen!==undefined){
      // Never combine two snapshots that selected different edit branches.
      requireValue(JSON.stringify(seen)===JSON.stringify(row),"conflict");
      bag.duplicates++;
      continue;
    }
    bag.sessions.set(id,row);requireValue(bag.sessions.size<=50000,"limit");
  }
}
// Bind one preview to an existing product grant. The host's authorization
// callback must also cover the current owner, export and login session.
export async function previewArchive(reader,files,{authorize,signal}={}){
  let revision;
  function active(){
    if(signal?.aborted||typeof authorize!=="function"||authorize()!==true)stop("expired");
  }
  function check(){
    active();
    const status=reader.status();
    revision??=status.revision;
    if(!status.enabled||revision!==status.revision)stop("expired");
  }
  try{
    check();
    requireValue(files?.length>=1&&files.length<=limits.parts,"limit");
    const input=Array.from(files);
    const file=input[0],zipped=input.some(f=>/\.zip$/iu.test(f.name));
    const single=!zipped&&input.length===1;
    let parts;
    if(zipped){
      requireValue(input.length===1,"parts");
      parts=await directory(file,check);
    }else if(single){
      requireValue(file.size<=limits.bytes,"limit");
      parts=[{file,size:file.size}];
    }else parts=select(input.map(f=>({file:f,name:f.name,folder:"",size:f.size})));
    const bag={fields:0,sessions:new Map(),kind:undefined,duplicates:0};
    let source;
    for(const p of parts){
      check();
      // Check the live host session in each I/O chunk. Recheck the
      // database revision at file boundaries and before and after preview.
      const data=zipped?await entry(file,p,active):await slice(p.file,0,p.size,active);
      check();
      const text=decode(data,bag);
      if(single)source=text;
      else collect(text,bag);
    }
    if(single&&names.test(file.name)){
      let root;
      try{root=JSON.parse(source);}catch{/* Single JSONL uses the SDK's normal parser. */}
      if(Array.isArray(root)&&root.some(x=>x?.mapping!==undefined||x?.chat_messages!==undefined)){
        collect(source,bag,root);
      }
    }
    if(!single||bag.sessions.size){
      requireValue(bag.sessions.size>0,"format");
      source=Array.from(bag.sessions.values());
    }
    check();
    const report=reader.previewImport(source,{format:"auto"});
    check();
    requireValue(report.state==="ready"&&report.revision===revision,"expired");
    return Object.freeze({report,parts:parts.length,zipped,duplicates:bag.duplicates});
  }catch(err){
    if(err instanceof PreviewError)throw err;
    stop("format");
  }
}
