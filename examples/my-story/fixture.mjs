// Data for a retrieval test only. No logged-in users or private messages.
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {rows} from "../which-story/fixture.mjs";
export const digest=s=>createHash("sha256").update(s).digest("hex");
export const hashOf=name=>digest(readFileSync(new URL(name,import.meta.url)));
assert.equal(hashOf("PROTOCOL.md"),"1198735ae020a83aa8db132cb0704c6f53d02544685d54c6ee9f2edb20532d60");
assert.equal(hashOf("cases.json"),"4efd43e7d2f9ab7c521b01d1fb799ebef5652b3e012aff6a7322cd4f92d7e25e");
export const stories=JSON.parse(readFileSync(new URL("cases.json",import.meta.url),"utf8"));
export const prompts=stories.flatMap(row=>row.slice(4));
assert(stories.length===36&&stories.every(row=>row.length===8));
assert.equal(new Set(stories.flat()).size,288);

function shuffle(list,seed){
  return list.map(v=>[digest(seed+"/"+v),v]).sort(([a],[b])=>a<b?-1:a>b?1:0).map(x=>x[1]);
}
const chosen=new Set(),specific=new Map();
for(const [i,r] of rows.entries())if(r.factKey)chosen.add(Math.floor(i/10));
const visits=shuffle(Array.from({length:500},(_,i)=>i),"visit");
function take(accept){
  const s=visits.find(x=>!chosen.has(x)&&accept(x));
  assert(s!==undefined);
  chosen.add(s);
  return s;
}
export const positions=stories.map((story,i)=>{
  const p=take(s=>s<225);
  const c=take(s=>s>=245&&s%3!==p%3);
  const o=take(s=>s%3!==p%3&&s%3!==c%3);
  const d=take(()=>true);
  return [p,c,o,d].map((s,j)=>{
    const n=10*s+parseInt(digest("turn/"+i+"/"+s).slice(0,8),16)%10;
    specific.set(n,story[j]);
    return n;
  });
});
export const size=rows.length-specific.size;
assert.equal(size,4856);

function nearby(){
  // A first-person update is common even in the background. Each parent
  // topic has four additional activities, with unrelated circumstances.
  const actions=[
    "翻到钢琴考级的旧教材 看过少年宫的合影 试了店里的电钢琴 跟人打听调音的价格",
    "听到楼下在放广播 收到明天的会议邀请 改过工作日的闹钟 看了一遍新日程",
    "在站台迎接毕业生 找到火车上的耳机 重看了典礼录像 给同学拍了毕业照",
    "给办公室量了窗宽 去楼上喝了杯茶 看过隔壁装修的样子 在茶水间换了水",
    "路过上次吃饭的餐厅 订了假期的车票 听说泉州那家小店搬了 看了眼旅行团的食谱",
    "查过印刷的色号 翻过旧项目的版式 联络了做插图的朋友 写完一版设计说明",
    "帮人浇完屋顶花园 买了点番茄苗 称了一下收的西红柿 看了阳台种菜的视频",
    "在家开了一次例会 听部门同事讲起请假的事 收到下周三培训的通知 跟人讨论过通勤时间",
    "摸了摸那本书的封面 试了一次听书 在路上看了篇短文 给同事推荐了一部小说",
    "问到一张二手书桌 试着给旧家具刷漆 看过老家的相册 在阳台上修了把椅子",
    "试了一次跑团的线路 在海边走了几圈 换过手表的表带 听过教练讲配速",
    "抄了一份点心的配方 在菜市场转了一圈 问起菜摊的价格 学会了挑青菜",
    "陪人去了趟码头 看见老渡船靠岸 听奶奶说起那座桥 试过坐船上班",
    "在剧场当过观众 复习了几个手语动作 收到志愿队的通知 给演出布置过座位",
    "试着听了一段语音 翻过一遍聊天记录 改了待办的标题 打印了一份录音稿",
    "见到一位研究所的同事 对照了两份简历 去城北看过房子 听过一场招聘会",
    "找出一袋老底片 换了相机带 逛完摄影器材展 在学校冲过照片",
    "在书店读了两篇散文 给编辑带了盒点心 改了一遍短篇的开头 听作者讲了写作过程",
    "翻到上次徒步的地图 走到沙地边上 学着给队员做饭 在山下试了新鞋",
    "看到一张欧洲的地图 陪人换过登机牌 看过积分商城的礼品 提前问了春节的假期",
    "看人主持读书会 准备了几张提示卡 跟后排的同事聊过天 在会议室里练习过开场",
    "等过一条私信 翻了一遍昨晚的消息 试过关掉提示音 帮忙答复了一位顾客",
    "想起以前回家过年的路 帮爸妈收过菜 在院子里陪孩子玩过 给家里打过一次电话",
    "陪朋友讲完了那段往事 独自看了场催泪电影 在影院门口借过纸巾 试着念完一封旧信",
    "在生日会上分过蛋糕 帮朋友煮了一锅面 想起以前的生日愿望 问过聚会的日期",
    "听到视频通话铃声 在家人群里发过照片 用爸爸的手机拍了风景 想起上回没接到的电话",
    "收到一本小说样刊 找到老师当年的评语 看了书末的致谢 问过寄信的邮费",
    "在街角听人拉琴 帮楼下的孩子搬过谱架 问过隔音窗的价钱 听到了熟悉的旋律",
    "给同事织了一条围巾 看过街边的雪人 试了一件手织毛衣 整理过冬天的衣服",
    "跟孩子一起看天空 挑了一项亲子活动 带人参观了天文馆 帮外甥挑过鞋",
    "约了一次体检 在候诊室翻杂志 跟老朋友在门口碰了面 听到有人叫号",
    "听室友说起朋友间的争执 专心听完一段倾诉 陪人走了一段路 听了几位同事的建议",
    "路过一家老咖啡馆 问店员要了张菜单 看到门口换了招牌 在小店里待了会儿",
    "看人做了个陶罐 整理了一遍本月的账单 逛了附近的画材店 陪人去交了学杂费",
    "坐在河岸边看船 沿着上班的路走了一段 赶上了末班车 在河堤上看过落日",
    "去游泳馆看过训练 听了教练的赛后总结 收到一张全班合影 看见橱窗里的奖牌"
  ].flatMap(r=>r.split(" "));
  assert.equal(actions.length,144);
  const when="前些天 上个星期 前一阵子 年初 那天傍晚 放假的时候".split(" ");
  const then="那时我有点走神 比我想象中有意思 这件小事我还记得 正好有空 再想起来心里还有点暖 没跟家里人提起".split(" ");
  const set=actions.flatMap(a=>when.flatMap(b=>then.map(c=>b+"我"+a+"。"+c+"。")));
  assert.equal(new Set(set).size,5184);
  return shuffle(set,"nearby").slice(0,size);
}
export function fixture(background="routine"){
  const samples=background==="nearby"?nearby():background==="routine"?undefined:background;
  if(samples)assert(Array.isArray(samples)&&samples.length===size);
  let j=0;
  const x=rows.map(({factKey,text,...row},i)=>({
    ...row,text:specific.get(i)??(samples?samples[j++]:text)
  }));
  assert.equal(new Set(x.map(r=>r.text)).size,x.length);
  return x;
}
