// Fictional speaker histories. No production records. IDs never enter search text.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
export const stories=JSON.parse(readFileSync(new URL("./cases.json",import.meta.url),"utf8"));
export const keyFor=(n)=>createHash("sha256").update("test-topic/"+n).digest("hex").slice(0,20);
export const names=["notebook","companion","planner"];
export const person={tenantId:"illustration",space:"personal",userId:"demo"};
export const strata=["cue","paraphrase"];
export const clock=()=>Date.UTC(2026,11,10);
const start=Date.UTC(2025,0,1);
const daily=[
  "去菜市场","下夜班","上完夜校的课","去养老院做志愿者","项目复盘","和同事开会","和孩子在一起","排练散场","帮朋友搬家","帮邻居看店",
  "同事过生日","带外婆做检查","带孩子听完讲座","跟爸爸吃饭","在花店买花","散步到海边","陪妈妈买菜","开车到公司","和弟弟打球","整理旧照片",
  "找实习生谈完","看完画展","在活动中心练鼓","从医院出来","接到师傅电话","去图书馆还书","和朋友去车站","下楼取快递","加班回家","和姐姐聊完",
  "算完这个月的账","参观水族馆","周末一个人吃饭","下电梯","在客厅看电视","给小猫喂完饭","去隔壁串门","整理邮箱","上台发言","去上班"
];
const tasks=[
 "在门口等了一会儿","出门带了把伞","帮人拍了张照片","下楼买了一瓶水","给小满回了条短信","在公交站等了很久","帮别人看了一下简历","吃了碗鱼丸面","想起钥匙放在办公室","发现座位上有把伞",
 "看见有人在做手语翻译","翻了翻相册","在走廊碰到了老师","回家取了本小说","去处理了账单","听见有人在弹琴","看到一条新的搬家消息","换了一本笔记本","决定走路回去","整理了一下抽屉",
 "顺便买了张生日卡","把今天的照片打印了","看了看调动通知","等同事写完材料","跟朋友说了几句","给弟弟拍了段视频","到窗边坐了一会儿","回了工作消息","去借了一个书箱","看见墙上画的鲸鱼",
 "找了本旅游杂志","留了一张便条","到前台问了一声","跟同事聊了一会儿","去了操场看跑步","替朋友买了一张票","顺路去换了个灯泡","看到关于合租的消息","收到了班里的合影","听了一期播客"
];
const endings=["外面正好在下雨","天已经黑了","那天风有点大","后来出了太阳","回家的路上车很少","路边的店刚开门","路上人很多","那天的天气不错"];
function noise(i) {
  const j=(3571*i+919)%12800;
  return daily[j%40]+"以后，我"+tasks[Math.floor(j/40)%40]+"。"+endings[Math.floor(j/1600)]+"。";
}
export const positions=i=>[6+10*i,496+10*i,746+10*i];
assert.equal(stories.length,24);
const specific=new Map();
for(const [i,data] of stories.entries()){
 const [early,change,other,query,phrase,paraphrase,now]=data;
 assert.equal(data.length,7);
 assert(query.includes(phrase),query+" missing "+phrase);
 // The person selects a literal fragment of the question, not necessarily
 // a verbatim substring of the original message.
 assert(early&&change&&other&&phrase&&paraphrase&&now);
 for(const [role,j] of positions(i).entries()){
   assert(!specific.has(j));
   specific.set(j,{text:data[role],topic:keyFor(role===2?i+100:i)});
 }
}
export const rows=Array.from({length:5000},(_,n)=>{
 const visit=Math.floor(n/10), custom=specific.get(n);
 return Object.freeze({
   product:names[visit%3],
   sessionId:"s"+Math.floor(visit/3),
   turnId:"m"+(n%10),
   at:start+visit*86400000+(n%10)*60000,
   text:custom?.text??noise(n),
   ...(custom?{factKey:custom.topic}:{})
 });
});
export const ref=e=>[e.product,e.sessionId,e.turnId].join("/");
assert.equal(new Set(rows.map(r=>r.text)).size,rows.length);
assert.equal(new Set(rows.map(ref)).size,rows.length);
export const numbers=new Map(rows.map((e,i)=>[ref(e),i]));
export const unknown=[
 "我的潜水证是在哪个岛考的？","我给双胞胎买了什么礼物？","我那辆旧摩托车换了几次轮胎？","我的天文望远镜买的什么牌子？",
 "家里种的柠檬树去年结了几个果子？","我在马拉松赛里排了第几？","去年跨年我在海上吃了什么？","屋顶的太阳能板花了多少钱？",
 "台风那次我给谁打了求助电话？","我有没有学过冰雕？","帮我搬家的公司叫什么名字？","那张机票是用多少积分换的？"
];
