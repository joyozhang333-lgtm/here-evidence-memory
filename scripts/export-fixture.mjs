// Synthetic exports for the browser and the optional import adapter tests.
import {deflateRawSync} from "node:zlib";
export function conversation(id,text,date,other={}){
  return {
    current_node:"v",conversation_id:id,mapping:{
      u:{id:"u",parent:null,message:{id:"u",author:{role:"user"},create_time:date,content:{content_type:"text",parts:[text]}}},
      v:{id:"v",parent:"u",message:{id:"v",author:{role:"assistant"},create_time:date+2,content:{content_type:"text",parts:["assistant body"]}}},
      abandoned:{id:"abandoned",parent:"u",message:{id:"a",author:{role:"user"},create_time:date+1,content:{content_type:"text",parts:["detached edit"]}}}
    },...other
  };
}
export const part=(i,rows)=>({name:"conversations-"+i+".json",data:JSON.stringify(rows)});
export function fixture(){
  const item=conversation("ferry","渡轮 · Dinner",1619827200);
  return [part(2,[item,conversation("train","火车票 · Train",1622505600)]),
    part(1,[item,conversation("late","最后的车票 · Last train",1625097600),conversation("hidden","hidden turn",1630034567,{private:true})])];
}
function checksum(data){
  let v=0xffffffff;
  for(const b of data){
    v^=b;
    for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0);
  }
  return (v^0xffffffff)>>>0;
}
export function archive(parts,comment=""){
  const local=[],central=[];
  let offset=0;
  for(const p of parts){
    const name=Buffer.from(p.name),file=Buffer.from(p.data);
    const method=p.method??8;
    const body=method===8?deflateRawSync(file):file;
    const crc=checksum(file);
    const flags=p.flags??(0x800|(p.descriptor?8:0));
    const header=Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(20,4);header.writeUInt16LE(flags,6);header.writeUInt16LE(method,8);
    header.writeUInt16LE(name.length,26);
    const info=Buffer.alloc(12);
    info.writeUInt32LE(p.crc??crc,0);
    info.writeUInt32LE(body.length,4);
    info.writeUInt32LE(p.reportSize??file.length,8);
    const desc=p.descriptor?Buffer.concat([p.descriptor===16?Buffer.from([80,75,7,8]):Buffer.alloc(0),info]):Buffer.alloc(0);
    if(!p.descriptor)info.copy(header,14);
    local.push(header,name,body,desc);
    const dir=Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50);dir.writeUInt16LE(0x314,4);
    header.copy(dir,6,4,30);
    info.copy(dir,16);
    dir.writeUInt32LE(p.mode??0x81a40000,38);
    dir.writeUInt32LE(offset,42);
    central.push(dir,name);
    offset+=header.length+name.length+body.length+desc.length;
  }
  const end=Buffer.alloc(22),entries=Buffer.concat(central),extra=Buffer.from(comment);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(parts.length,8);end.writeUInt16LE(parts.length,10);
  end.writeUInt32LE(entries.length,12);end.writeUInt32LE(offset,16);end.writeUInt16LE(extra.length,20);
  return Buffer.concat([...local,entries,end,extra]);
}
