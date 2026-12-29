// Optional comparison on PUBLIC WEBSITE COPY only. The same sections and
// relevance checks as check-discovery.mjs. Keep all windows in their original
// section. A matching term outside the ranked window can still count.
import {openEncoder} from "../../examples/compact-search/encoder.mjs";

export async function compare({directory,zh,corpus,items}){
  const encoder=openEncoder({directory,python:process.env.PYTHON??"python3"});
  try{
    const windows=[];
    const limit=zh?180:96;
    for(const [section,d] of corpus.entries()){
      const units=zh?[...d.text]:d.text.split(" ");
      for(let from=0;from<units.length;from+=Math.floor(limit/2)){
        windows.push({section,text:units.slice(from,from+limit).join(zh?"":" ")});
        if(from+limit>=units.length)break;
      }
    }
    for(let i=0;i<windows.length;i+=16){
      const entries=windows.slice(i,i+16);
      const vectors=await encoder.encode({kind:"passage",texts:entries.map(v=>v.text)});
      entries.forEach((row,j)=>{row.vector=vectors[j];});
    }
    const top={"lexical":0,"dense":0,"fused":0};
    for(const {question,order,eligible} of items){
      const [q]=await encoder.encode({kind:"query",texts:[question]});
      const score=corpus.map(()=>-Infinity);
      for(const {section,vector} of windows){
        let dot=0;
        for(let i=0;i<q.length;i++)dot+=q[i]*vector[i];
        score[section]=Math.max(dot,score[section]);
      }
      const dense=score.map((_,i)=>i).sort((a,b)=>score[b]-score[a]);
      const combined=corpus.map(()=>0);
      for(const method of [dense,order])method.slice(0,12).forEach((k,i)=>combined[k]+=1/(11+i));
      const fused=combined.map((_,i)=>i).filter(k=>combined[k]>0).sort((a,b)=>combined[b]-combined[a]);
      const first=[];
      for(const [name,result] of Object.entries({lexical:order,dense,fused})){
        const hit=result.slice(0,3).find(i=>eligible(corpus[i]));
        if(hit!==undefined)top[name]++;
        first.push(hit===undefined?"–":corpus[hit].url||"/");
      }
      console.log("Ranks",question,first.join(" | "));
    }
    return {lang:zh?"zh":"en",sections:corpus.length,windows:windows.length,n:items.length,top};
  }finally{encoder.close();}
}
