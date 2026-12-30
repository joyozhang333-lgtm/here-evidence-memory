// Offline reproduction on *only* the pinned fictional examples. Do not
// point this program at a user archive. No personal model or per-user fit.
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {openEncoder} from "../compact-search/encoder.mjs";

const hash=data=>createHash("sha256").update(data).digest("hex");
function read(path,digest){
  const bytes=readFileSync(new URL(path,import.meta.url));
  assert.equal(hash(bytes),digest);
  return JSON.parse(bytes);
}
function rows(){
  const first=read("../which-story/cases.json","af178bfa4f29f5b3d6f480a4868086310c58960c925da4b551fbab2a80d7796e");
  const next=read("../next-original/vignettes.json","64051b4906ad61789658242f32c5198965b7e40ecc0c7d5b976f4701014ab028");
  const reply=read("../replies/cases.json","9ff0e2ed6d9dafa0698c977ecac0af8c5a13dc68c8d418ff26fe5b4118049152");
  const cases=[
    first.map(([p,c,o,q,,s])=>[p,c,o,q,s]),
    next.map(([p,,c,o,q,s])=>[p,c,o,q,s]),
    // Omit two entire stories whose updates failed the admission check in
    // the original study. The held-out evaluation counts all failures.
    reply.filter((_,i)=>i!==16&&i!==18).map(row=>row.slice(0,5))
  ];
  assert.deepEqual(cases.map(r=>r.length),[24,24,22]);
  return cases;
}

// Separate from the daily activities in the evaluation backgrounds.
function filler(){
  const begin="中午路过金店 买完文具 去医院复诊 从表演厅回来 跟同事去食堂 回家拿快递 上班走到车库 吃早茶的时候 听完讲座 坐上公交 办好手续 下了飞机 和孩子们一起玩 路过体育馆 到村里出差 上完课 散步时 换乘地铁 收拾行李 看完电影".split(" ");
  const action="回了两个电话 给读书会的人发了通知 在公园里坐了会儿 接到一封邮件 把购物袋放进车里 去买了点零食 顺手拍了张照片 听了一首歌 买了枝鲜花 见到了同学 遇到一位熟人 在餐厅吃了面 给姐姐发了一条消息 注意到一辆白色的大巴 去商店买了一盒蛋糕 找了个安静的咖啡馆 去买了一双袜子 看了两本书 送了邻居几样东西 取了两本书".split(" ");
  const end="还不算太晚 正好赶上饭点 当时有点热 太阳快落山了 外面人很多 树上有很多鸟 那一带挺热闹 气温不高 有人在门口等我 一路都挺顺".split(" ");
  const result=begin.flatMap(a=>action.map(b=>{
    const j=parseInt(hash(a+"/"+b).slice(0,8),16)%end.length;
    return a+"，我"+b+"。"+end[j]+"。";
  }));
  assert.equal(new Set(result).size,400);
  return result;
}
const width=512;
function dot(a,b){
  let sum=0;
  for(let k=0;k<width;k++)sum+=a[k]*b[k];
  return sum;
}
async function inputs(encode){
  const vectors=new Map();
  const stories=rows(),background=filler();
  for(const s of [...stories.flat(2),...background]){
    if(vectors.has(s))continue;
    // The pinned plain BGE encoder uses identical query and passage paths.
    const [v]=await encode({kind:"passage",texts:[s]});
    assert.equal(v.length,width);
    assert(Math.abs(dot(v,v)-1)<1e-5);
    vectors.set(s,v);
  }
  const noise=background.map(s=>vectors.get(s));
  return stories.map(group=>group.flatMap(tuple=>{
    const [p,c,o,q,r]=tuple.map(x=>vectors.get(x));
    const mean=Float64Array.from(q,(x,j)=>(x+r[j])/2);
    const near=noise.map(v=>({v,score:dot(mean,v)})).sort((a,b)=>b.score-a.score).slice(0,4);
    const alternatives=[o,o,o,q,r,...near.map(a=>a.v)];
    return [p,c].flatMap(gold=>alternatives.map(negative=>{
      const diff=Float64Array.from(gold,(x,j)=>x-negative[j]);
      return {diff,margin:dot(mean,diff)};
    }));
  }));
}

// Pairwise logistic loss on the difference between two fixed vectors.
// The only trainable quantity is a single shift applied to the question.
export function fit(pairs){
  const w=new Float64Array(width),g=w.slice();
  const scale=0.08,step=0.38,l2=0.5;
  for(let i=0;i<80;i++){
    g.fill(0);
    for(const {diff,margin} of pairs){
      const weight=1/(1+Math.exp((margin+dot(w,diff))/scale));
      for(let j=0;j<width;j++)g[j]+=weight*diff[j];
    }
    for(let j=0;j<width;j++)w[j]=(1-step*l2)*w[j]+step*g[j]/(scale*pairs.length);
  }
  const peak=Math.max(...w.map(Math.abs));
  assert(Number.isFinite(peak)&&peak>0);
  return Int8Array.from(w,x=>Math.round(x*127/peak));
}
export async function calibrate(encode){
  const groups=await inputs(encode);
  const examples=groups.flat();
  return {weights:fit(examples),examples:examples.length,
    omitted:groups.map((_,i)=>fit(groups.filter((_,j)=>i!==j).flat()))};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [directory,file]=process.argv.slice(2);
  if(!directory||!file)throw Error("Expected local BGE directory and new output file");
  const model=openEncoder({directory,model:"bge-zh",python:process.env.PYTHON??"python3"});
  try{
    const {weights,examples,omitted}=await calibrate(model.encode);
    const result={model:model.encoderId,examples,digest:hash(weights),bytes:weights.length,
      weights:[...weights],omitted:omitted.map(w=>[...w])};
    writeFileSync(file,JSON.stringify(result)+"\n",{flag:"wx"});
    console.log(examples,"comparisons",result.bytes,"int8 weights",result.digest);
  }finally{model.close();}
}
