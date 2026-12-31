// Rebuild the two selected fictional timelines from the pinned replay.
// No translated public background rows are ever included in these examples.
import {readFileSync} from "node:fs";
import {returnVisit} from "./return-visit.mjs";
import {fixture,digest} from "../examples/replies/fixture.mjs";
const data=name=>readFileSync(new URL("../examples/personal-search/"+name,import.meta.url));
const run=JSON.parse(data("observed.json"));
const profile=JSON.parse(data("cost.json"));
if(profile.files["observed.json"]!==digest(data("observed.json")))throw Error("Recheck the dated quote costs");
const examples=JSON.parse(data("cases.json"));
const {x,positions}=fixture();
const chosen=run.results.find(r=>r.name==="similar"&&r.background==="repeated").illustrations;
if(digest(data("cases.json"))!==run.files["cases.json"])throw Error("Refresh the fictional histories");
for(const [i,list] of positions.entries())for(const [j,id] of list.entries())x[id].text=examples[i][j];

const english={
  1219:"For the first birthday after the divorce, I want to send him white bellflowers as usual.",
  646:"I cried as I sorted the photos. I put them in a drawer until I felt ready.",
  4906:"I slept on it and left the contract unsigned. I’ll help out on weekends for a month first.",
  4373:"At the morning meeting I asked for the seat on the right. I just said it was easier to hear.",
  586:"Starting next month, keep it in my personal folder until I ask to see it.",
  4797:"For now, just record whether I had breakfast. Please stop asking about the number.",
  3866:"Halfway through the delivery address, I switched it to my office. A client asked who sent the flowers that afternoon. I said I did.",
  3392:"I sent him the white bellflowers as usual for our wedding anniversary. I left the card blank.",
  3078:"She handed out instructions from a medicine box. I raised my hand to read “twice a day” and asked her to finish.",
  1355:"This year, when we visit my partner’s grave, I promised my daughter I’d read her the letter I never sent.",
  2531:"Last year at the grave I read my daughter the whole letter my partner had left. She cried when I finished.",
  4943:"It sounded unfamiliar to me. Next time, ask how I feel and wait for my words.",
  3448:"On the way she said she was a little scared. I handed her the envelope. She put it in her desk drawer at home. We agreed neither of us would ask when to open it."
};
function sculpture(isLetter){
  const lines=Array.from({length:36},(_,i)=>{
    const s=(.26+i*.02).toFixed(2);
    const transform=isLetter?`translate(${.58*i} ${-.62*i}) rotate(${(i-18)*.26})`:`rotate(${(i-18)*.66}) scale(${s} ${(.46+i*.015).toFixed(3)})`;
    return `<use href="#${isLetter?"paper-fold":"flower-fold"}" transform="${transform}"/>`;
  }).join("");
  const mark=isLetter?`<defs><path id="paper-fold" d="M-101 -37 L25 -72 L87 11 L-39 48Z M-101 -37 L-6 -12 L25 -72"/></defs>
    <g transform="translate(5 13)">${lines}</g>`:
    `<defs><path id="flower-fold" d="M0 0C-10-10-49-41-25-67Q-7-79 0-91Q9-79 25-67C49-41 10-10 0 0Z"/></defs>
    ${[0,72,144,216,288].map(deg=>`<g transform="rotate(${deg})">${lines}</g>`).join("")}
    <circle fill="currentColor" r="3"/>`;
  return `<svg class="proof-mark" aria-hidden="true" width="292" height="186" viewBox="-144 -96 288 192" fill="none" stroke="currentColor" stroke-width=".69">
    <path d="M-144 0H144M0-96V96" opacity=".34" stroke-dasharray="2 4"/>
    <path d="M-125-70h12m-6-6v12M113 70h12m-6-6v12M-125 70h12m-6-6v12M113-70h12m-6-6v12" opacity=".62"/>
    <g class="proof-shape">${mark}</g></svg>`;
}
export function crosscheck({t,e,github}){
  const controls=t(["白桔梗","两封信"],["Bellflowers","Two letters"]);
  const product=t({companion:"倾诉",planner:"个人助手",notebook:"日记"},{companion:"Companion",planner:"Assistant",notebook:"Journal"});
  const via=t({both:"两次都找到",question:"原问题",detail:"补充后找到"},{both:"Both searches",question:"First search",detail:"After the hint"});
  const text=id=>{
    if(!english[id])throw Error("Review the translated example first");
    return e(t(x[id].text,english[id]));
  };
  function one(trace,i){
    const story=trace.question>>1,letter=story===11;
    const [a,b,c]=positions[story],src=examples[story];
    if(![2,11].includes(story))throw Error("Unreviewed example");
    const size=profile.tokens.cases.find(c=>c.question===trace.question);
    const title=letter?t("今年，信读完了吗？","Did they read it this year?"):t("生日那束花，寄给了谁？","Who got the birthday flowers?");
    const query=t(src[3+trace.question%2],letter?"Did I read my daughter the unsent letter at the grave this year, as we’d agreed?":"On his first birthday after we split, did I do what I used to do?");
    const labels=letter?t(["只看原问题","女儿哭了","书桌抽屉"],["Question only","She cried","Desk drawer"]):
      t(["只看原问题","空白卡片","客户问起花"],["Question only","Blank card","A client asked"]);
    const result=letter?t("读完的是去年的那封。","That was last year’s letter."):t("那是纪念日的花。","That was the anniversary.");
    const reason=letter?t("去年读完的是爱人留下的长信。今年约好要读的，是自己没寄出去的那封。","Last year’s letter came from the parent who died. This year’s was one the surviving parent had never sent."):
      t("说到生日，她说的是「想送」。这两句话还不能告诉我们，后来花寄去了哪里。","For the birthday she said she wanted to send flowers. The bouquet he got was for a different occasion.");
    const hold=t("生日那束花寄去了哪里，先留空。","We still don’t know who got the birthday flowers.");
    const reply=letter?t("你们后来约好，谁都不问什么时候拆。今天想聊这封信，还是你们一起走的那段路？","You agreed neither of you would ask when to open it. Would you like to talk about the letter, or the walk together?"):
      t("那天，你把花寄给了自己。现在想起那天下午，你最先想到的是什么？","That day you sent the flowers to yourself. What comes to mind first when you remember that afternoon?");
    function panel(mode,j){
      const {positions:ids,reads,via:v}=trace[mode];
      const target=j===1?c:j===2?b:a;
      if(!ids.includes(target)||ids[0]!==a)throw Error("Recheck displayed leads");
      const turn=id=>`<div class="proof-quote"><small>${product[x[id].product]} · ${t("候选 "+(ids.indexOf(id)+1),"Result "+(ids.indexOf(id)+1))}</small><blockquote>“${text(id)}”</blockquote></div>`;
      const questionOnly=letter?t("今年的约定、去年的结果和一句关于信封的话都找到了。哪两句说的是同一封？","There’s a promise, last year’s outcome and a reference to an envelope. Which two belong together?"):
        t("原话停在「想」。花有没有送出去，还少一句。","She said she wanted to. Did she send them? We still need another source.");
      const asked=letter?t("放进抽屉的，是今年那封吗？","Was this the letter from this year?"):t("改地址那次，是他生日吗？","Was the address change for his birthday?");
      const info=t(["原问题",src[8],src[7]],["Question only",letter?"I remember her crying.":"I think the card was blank.",letter?"I think it had something to do with her desk.":"I remember a client asking about it."]);
      return `<div class="proof-panel" data-replay-view="${j}"${j===1?"":" hidden"}>
        <div class="proof-heading"><span>${j?t("补充线索 · ","Hint · ")+e(labels[j]):e(info[0])}</span><span>${t("读 "+reads+" 次",reads+" reads")}</span></div>
        <div class="proof-rail">${turn(a)}${j?turn(target):""}</div>
        ${j===2?`<div class="proof-decision" data-replay-decision>
          <p>${asked}</p><button type="button" data-verdict="confirmed">${t("是同一次","Same occasion")}</button>
          <button type="button" data-verdict="unknown">${t("还记不清","I’m unsure")}</button></div>
          <div data-replay-answer="confirmed" hidden><small>${t("本人确认后 · 回应示例","After confirmation · Example reply")}</small><p>${reply}</p>
            <small class="proof-cost">${t("这两句带日期的原话共 "+size.selected+" 个 token。五句全用需 "+size.displayed+" 个。","The two dated Chinese quotes use "+size.selected+" tokens. All five use "+size.displayed+".")}</small>
            <button type="button" data-visit-go>${t("看下一次登录","See the next visit")} →</button></div>
          <div data-replay-answer="unknown" hidden><small>${t("暂不关联","Kept separate")}</small><p>${t("先不把这两句连起来。","Let’s keep the two quotes separate. ")}${letter?t("今年那封信读了没有，先留空。","It’s still unclear whether this year’s letter was read."):hold}</p></div>
          <button hidden type="button" data-verdict="undo">${t("重新核对","Check again")} ↺</button>`:
          `<div class="proof-outcome"><h3>${j?result:t("只看原问题","From the question alone")}</h3><p>${j?reason:questionOnly}</p>
            <button type="button" data-next-clue>${t("试试「"+labels[2]+"」","Try “"+labels[2]+"”")} →</button></div>`}
        <details class="proof-list"><summary>${t("查看全部 5 条候选原话","Inspect all five results")}</summary>
          <p><b>${t("原问题","Question")}</b>　${e(query)}${j?`<br><b>${t("补充线索","Hint")}</b>　${e(info[j])}`:""}</p>
          <ol>${ids.map((id,k)=>`<li><small>${product[x[id].product]} · ${new Date(x[id].at).toISOString().slice(0,10)} · ${via[v[k]]}</small>${text(id)}</li>`).join("")}</ol>
          ${j===2?`<p>${t("用 o200k_base 计算带编号和日期的中文原话。未计入提示词和模型回答。","Token counts use o200k_base on numbered, dated Chinese quotes, excluding prompts and replies.")}</p>`:""}
          <p>${t("日期为发言日。排序显示查找顺序，无法证明两句话属于同一件事。","Dates mark when a message was written. A ranking cannot establish that two records describe the same event.")}</p>
        </details>
      </div>`;
    }
    return `<div class="proof-story" data-replay-story="${i}"${i?" hidden":""}>
      <div class="proof-start" data-first-intro>
        ${sculpture(letter)}
        <h2>${title}</h2><p>“${letter?query:t("分开后他第一次过生日，我还像以前那样给他送花了吗？",query)}”</p>
        <div class="proof-choices" role="group" aria-label="${t("换一条线索","Choose a detail")}">
          ${labels.map((s,n)=>`<button type="button" aria-pressed="${n===1}" data-clue="${n}">${e(s)}</button>`).join("")}
        </div>
      </div>
      <div class="proof-sheet" data-first-sheet>${["original","mistaken","detail"].map(panel).join("")}</div>
      ${returnVisit({t,e,github,trace,letter,a,b,text,origin:id=>product[x[id].product]+" · "+new Date(x[id].at).toISOString().slice(0,10)})}
    </div>`;
  }
  return `<section class="proof-stage" id="crosscheck" data-replay aria-label="${t("换线索，查原话","Review similar memories")}"><div class="wrap">
    <div class="proof-bar"><div class="turns-label">${t("相似经历 · 5,000 条记录","Similar events · 5,000 records")}</div>
    <div class="proof-switch" role="group" aria-label="${t("切换案例","Choose a story")}">
      ${controls.map((title,i)=>`<button type="button" data-story-button="${i}" aria-pressed="${i===0}">${title}</button>`).join("")}
    </div></div>
    ${chosen.map(one).join("")}
    <div class="proof-note" data-first-note>${t("虚构对话的实测回放。先查 5 条，可保留前两条再换线索核对，合计至多读 12 次。选项只在本页生效，回应由作者编写。","Replay of a real search on fictional Chinese conversations, translated here. Start with five reads. Keep two leads and add a clue for up to twelve reads total. Selections stay on this page. Replies are scripted.")}
      <a href="${github}/tree/codex/initial-release/examples/personal-search">${t("复现实验","Reproduce")} ↗</a></div>
    <details class="year-code school-how"><summary>${t("只同意日记把两句话放在一起，换成个人助手还能看吗？","I saved the pair in my journal. Can my assistant see it?")}</summary><div>
      <p>${t("选择「只留给日记」后，个人助手无法通过这条关联打开原话。即使两款产品登录同一账号，也要由本人另选共享范围。原聊天有单独的访问权限，解除关联不会删除它。","With Journal only, your assistant cannot reopen these messages through the link. Sharing a login does not extend your choice to other apps. Original conversations have their own access settings and remain after unlinking.")} <a href="#return-visit">${t("换个应用试试","Try switching apps")} →</a></p>
    </div></details>
    <div class="proof-sr" aria-live="polite"></div>
  </div></section>`;
}
