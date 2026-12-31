import {whoSaid} from "./attribution.mjs";
import {readFileSync} from "node:fs";

const load=file=>JSON.parse(readFileSync(new URL("../examples/saved-search/"+file+".json",import.meta.url)));
const [seats,reading]=load("neighbors")[0];
const session=load("session");
const found=s=>session.literal.find(r=>r.fragment===s).ids.join(",");
const broad=session.trials.filter(r=>r.kind==="ambiguous");
if(found("班主任")!=="120,121"||found("调座位")!=="120"||found("领读")!=="121"||
   found("已经原谅了")||session.build.pairs!==142||broad.length!==12||
   !broad.every(r=>r.ids.slice(0,2).includes(r.id)&&r.ids.slice(0,2).includes(r.id+1)))
  throw Error("Check the school replay against its saved search results");

// Two rooms, two paths. Each line starts at the same point on its own floor.
// The second path ends on the near side of the door.
function doors(){
  const room=(n,x,y)=>{
    const end=n===0?81:136;
    const orbit=Array.from({length:16},(_,j)=>{
      const u=j*1.32;
      return `<path d="M${85-u} ${37+u*.42}l69 -29v125l-69 29z" opacity="${(.25-j*.013).toFixed(3)}"/>`;
    }).join("");
    return `<g class="door-room door-room-${n}" transform="translate(${x} ${y})">
      <path d="M0 171 140 112 228 149 87 209Z" fill="url(#school-ground)"/>
      <g fill="none" stroke="currentColor" stroke-width=".8">
        <path d="M0 171 140 112 228 149 87 209ZM154 133 85 162M119 148l-35 -15" opacity=".48"/>
        <path d="M0 46 140 -13M85 17V177M154 -3v151M10 207l200 -84" opacity=".46" stroke-dasharray="2 4"/>
        ${orbit}
        <path d="M85 162V37l69 -29v125" stroke-width="1.6"/>
        <path d="M85 37 132 56v125l-47 -19Z" fill="url(#school-glass)" stroke-opacity=".72"/>
        <circle cx="124" cy="125" r="1.8" fill="currentColor"/>
        <path d="M188 165 104 130" stroke-width="1.7" opacity=".66"/>
        <circle cx="104" cy="130" r="5.2" stroke-width="2.4" fill="var(--paper)"/>
        <g class="door-track"><path d="M163 175 L${end} ${175+(end-163)*.42}" stroke-width="2.8" pathLength="100"/>
          <circle cx="${end}" cy="${175+(end-163)*.42}" r="9" fill="currentColor" fill-opacity=".12"/>
          <circle cx="${end}" cy="${175+(end-163)*.42}" r="4" fill="currentColor"/></g>
      </g></g>`;
  };
  return `<svg class="school-plan" viewBox="-4 -22 494 242" aria-hidden="true" fill="none">
   <defs><linearGradient id="school-glass" x1="0" y1="0" x2=".93" y2=".8"><stop stop-color="currentColor" stop-opacity=".06"/><stop offset=".8" stop-color="currentColor" stop-opacity=".32"/><stop offset="1" stop-color="currentColor" stop-opacity=".10"/></linearGradient>
    <linearGradient id="school-ground" x1="0" y1="0" x2=".23" y2="1"><stop stop-color="currentColor" stop-opacity=".14"/><stop offset="1" stop-color="currentColor" stop-opacity=".02"/></linearGradient></defs>
    ${room(0,0,0)}${room(1,252,0)}
  </svg>`;
}

export function school({t,e,github}){
  const dates=session.selected.map(r=>r.dates);
  const history=t([seats.slice(0,2),reading.slice(0,2)],[
    ["Last time my daughter talked to her teacher about changing seats, I walked in and spoke for her. Afterwards she said, “Mum, next time wait outside.”",
     "We went back to talk about her seat. I waited in the hall. The door opened and she held out her hand. We went in together. She told the teacher where she wanted to sit."],
    ["My daughter wanted to stop leading the class reading. On the way to school, she kept asking me to come in with her.",
     "At the office she let go of my hand. “Sit here, Mum.” I waited on the bench in the hall until she’d finished talking about the reading."]
  ]);
  const clues=t(["调座位","领读"],["Changing seats","Leading the reading"]);
  const arcs=t([
    ["进去了。这一次，她自己说完了。","她伸手的时候，心里是不是已经原谅我了？","你记得她伸出了手。只凭这个动作，我不知道她有没有原谅你。你们后来聊起过那一刻吗？",
     "我昨晚问她了。她说，妈，那会儿我还在生你的气。我就是不敢一个人进去。","她当时还在生气，也想让你陪她。听她说完，再想起牵手的那一刻，你想到什么？"],
    ["这一次，你等在外面。","她在门口松开我的手，是不需要我了吗？","路上她想让你陪她进去。到了门口，她让你坐下。她有没有说过，希望你在那儿做什么？",
     "今天女儿跟我说，我出来的时候一眼就看见你了。妈，我就想你坐在那儿。","她说，出来时想一眼就看见你。你坐在长椅上等她的那几分钟，是怎么过的？"]
  ],[
    ["You went in. This time she spoke for herself.","Had she forgiven me when she held out her hand?","You remember her reaching for you. I can’t tell from that gesture whether she’d forgiven you. Have you talked about that moment since?",
     "I asked her last night. “Mum, I was still angry. I just didn’t want to go in alone.”","She was still angry, and she wanted you beside her. What’s it like to remember that hand now?"],
    ["This time you waited outside.","Did letting go mean she didn’t need me anymore?","On the way there she asked you to come in. At the door she asked you to sit down. Has she said what she wanted from you then?",
     "She told me today, “I saw you the moment I came out. Mum, I wanted you right there.”","She wanted to see you as soon as she came out. What was it like to sit on that bench and wait?"]
  ]);
  const source=t(["日记","教练对话"],["Journal","Coaching"]);
  const dateText=ds=>ds.join("  →  ");
  const button=(action,text)=>`<button type="button" data-door-action="${action}">${e(text)}<span aria-hidden="true">→</span></button>`;
  const list=`<div data-door-list>
    <div class="door-top"><span>${t("查找「班主任」","Search for “teacher”")}</span><span data-door-match>${t("匹配 2 段","2 matches")}</span></div>
    <h3 tabindex="-1">${t("还记得是为了什么事吗？","Do you remember what it was about?")}</h3>
    <div class="door-pills" role="group" aria-label="${t("补一个细节","Add a detail")}">
      ${[t("记不清","I’m not sure"),...clues].map((clue,i)=>`<button type="button" data-door-clue="${i-1}" aria-pressed="${i===0}">${clue}</button>`).join("")}
    </div>
    <div class="door-results">
    ${dates.map((ds,i)=>`<button type="button" data-door-open="${i}"><small>${source.join(" → ")}</small><strong>${dateText(ds)}</strong><span aria-hidden="true">↗</span></button>`).join("")}
    </div>
    <p class="door-foot">${t("点开日期，对照当时的两句原话。","Choose a date range to read the two original messages.")}</p>
  </div>`;
  const scenes=history.map((rows,i)=>{
    const [fact,question,ask,later,reply]=arcs[i];
    const date=i===0?"2025-09-26":"2026-03-11";
    return `<div data-door-episode="${i}" hidden>
      <div class="door-top"><button type="button" data-door-return>← ${t("回到两次谈话","Both visits")}</button><span>${clues[i]}</span></div>
      <div data-door-state="0">
        <h3 tabindex="-1">${fact}</h3>
        <div class="proof-rail">${rows.map((row,j)=>`<div class="proof-quote"><small>${source[j]} · ${dates[i][j]}</small><blockquote data-at="${dates[i][j]}">${e(row)}</blockquote></div>`).join("")}</div>
        ${button("ask",t(i?"她不需要我了吗？":"她原谅我了吗？",i?"Did she still need me?":"Had she forgiven me?"))}
      </div>
      <div data-door-state="1" hidden>
        <h3 tabindex="-1">“${question}”</h3>
        <small>${t("回应示例","Example reply")}</small><p>${ask}</p>
        ${button("next",t("一周后，她又提起这件事","One week later"))}
      </div>
      <div data-door-state="2" hidden>
        <h3 tabindex="-1">${t("一周后，她听到了女儿的回答。","A week later, her daughter told her.")}</h3>
        <small>${source[0]} · ${date}</small>
        <blockquote data-door-new data-at="${date}">${e(later)}</blockquote>
        <small>${t("回应示例","Example reply")}</small><p>${reply}</p>
        <div class="door-follow">
          ${button("restart",t("重看这一次","Read it again"))}
          ${i===0?`<a href="#who-said" data-to-speaker>${t("试试另一种结局","Try another ending")} <span aria-hidden="true">↓</span></a>`:""}
        </div>
      </div>
    </div>`;
  }).join("");
  return `<section id="school-door" class="school wrap" data-school>
    <div class="door-layout">
      <div class="door-intro">
        <div class="turns-label">${t("亲子关系 · 两次家校谈话","Parenting · Two visits to school")}</div>
        <h2>${t("那次，我跟进去了吗？","Did I go in with her?")}</h2>
        <p>${t("“女儿去找班主任，我在走廊等。后来呢？”","“My daughter went to see her teacher. I sat in the hall. What happened next?”")}</p>
        ${doors()}
        <div class="door-months" aria-hidden="true"><span>${t("2025 年 9 月","Sep 2025")}</span><span>${t("2026 年 3 月","Mar 2026")}</span></div>
        <div class="door-key"><span>${t("女儿","Daughter")}</span><span>${t("妈妈","Mother")}</span></div>
      </div>
      <div class="door-view" hidden>${list}${scenes}<div class="proof-sr" aria-live="polite" data-door-announce></div></div>
    </div>
    <details class="year-code school-how"><summary>${t("为什么不直接回答「进去了」？","Why not just say yes?")}</summary><div>
      <p>${t("隔了半年，同样是去见班主任。一次，女儿伸出手，两人一起进了门。另一次，她松开手，请妈妈在外面等。只挑最像的一段，两种答案都有原话作证。","Six months apart, both visits involved the same teacher. Once the daughter reached out, once she let go. A quote from either day could make the wrong answer sound convincing.")}</p>
      <p>${t("我们用 142 组获准一起回看的虚构记录，测试一个本地搜索示例。问法含糊的 12 个问题，前两个候选都覆盖了两种可能。候选先显示日期和来源，选定后才展示原话。","We tested a local search example on 142 fictional pairs approved for review. For 12 ambiguous questions, both possible events appeared in the first two suggestions. Each choice shows dates and sources before it reveals any quotes.")}</p>
      <p>${t("这里回放「班主任」「调座位」「领读」三个原话片段的实测匹配。进入一段经历后，浏览器内的忆序 SDK 会核对原话，并在一周后的补充出现时检查旧记录。后续对话为创作示例。","The three filters replay measured phrase matches on the Chinese texts. After your choice the SDK checks the selected quotes in your browser and compares them with the later update. The follow-up is fictional.")} <a href="${github}/tree/codex/initial-release/examples/saved-search">${t("查看方法和代码","Methods and code")} ↗</a></p>
    </div></details>
    ${whoSaid({t,e,github})}
    <p class="door-disclosure">${t("虚构故事 · 检索实测回放 · 回应由作者编写","Fictional story · Recorded search results · Handwritten replies")}</p>
    <noscript><p>${t("九月，女儿伸出手，两人一起进了办公室。次年三月，女儿请妈妈等在走廊。两次都要把当时的约定与后来的行动放在一起看。","In September they walked in together. In March her daughter asked her to wait in the hall.")}</p></noscript>
  </section>`;
}
