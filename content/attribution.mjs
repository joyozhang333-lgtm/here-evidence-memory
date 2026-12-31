import {readFileSync} from "node:fs";

const file=name=>JSON.parse(readFileSync(new URL("../examples/attribution/"+name+".json",import.meta.url)));
const [first]=file("cases");
const observed=file("results");
if(observed.proof.separable!==0||observed.person.separable!==1||observed.order.length!==8)
  throw Error("Review the evidence comparison");

// Alternative fictional continuation. Source roles were reviewed by a person.
// Days 1, 2, 3 and 4 use four specific variations of the first Chinese family.
export function whoSaid({t,e,github}){
  const rows=t([
    ["妈妈猜的",first[4],"她在试着理解那只伸过来的手。","“你希望那次牵手，意味着什么？”"],
    ["爸爸说的",first[5],"爸爸说得很肯定。女儿还没开口。","“听到他这么说，你心里有什么变化？”"],
    ["女儿说的",first[2],"现在可以引用她当时的回答。","“她亲口告诉你的那一刻，你最想跟她说什么？”"],
    ["她改口了",first[8],"昨天那句「已经原谅」，今天不能再替她回答。","“她说自己也记不清了。你听见这句话时，心里是什么滋味？”"]
  ],[
    ["Mum guessed","I thought, if she let me hold her hand, she must have forgiven me by then.",
      "Her mother is trying to understand a gesture.","“What did you hope it meant when she reached out?”"],
    ["Dad said","Her father said, “She let you take her hand. Of course she’d forgiven you.”",
      "Her father sounds certain. We haven’t heard from her yet.","“What was it like to hear him say that?”"],
    ["She told me","Last night she told me, “Mum, when I reached out that day to talk about my seat, I’d already forgiven you.”",
      "Mum has recorded her daughter’s answer in her journal.","“When she told you herself, what did you want to say to her?”"],
    ["She took it back","She first said she had forgiven me by then. Today she asked me to set that aside. She couldn’t really remember.",
      "Her earlier answer can no longer speak for her.","“She says she can’t quite remember. What was it like to hear that?”"]
  ]);
  const days=["19","20","26","27"];
  const labels=["guess","other","reported","withdrawn"];
  const title=t("“她原谅我了。”这是谁说的？","“She forgave me.” Who said so?");
  return `<details class="year-code speaker" id="who-said" data-speaker>
    <summary>${title}</summary>
    <div class="voice-panel">
      <div class="voice-heading">
        <div class="turns-label">${t("另一种结局 · 虚构日记","Another possible ending · Fictional journal")}</div>
        <h3 data-voice-question>${t("关于那次牵手，<span>女儿自己怎么说？</span>","What did she say about taking my hand?")}</h3>
        <p>${t("谈完座位，妈妈写了四篇日记。","Go back to the day they spoke about her seat. Imagine her mother wrote these four entries.")}</p>
      </div>
      <div class="voice-rail" role="group" aria-label="${t("选择日记日期","Choose an entry")}" hidden>
        <div class="voice-line" aria-hidden="true"><i></i></div>
        ${rows.map(([label],i)=>`<button type="button" data-voice-step="${i}" aria-pressed="${!i}"><time datetime="2025-09-${days[i]}">${t("9 月 "+days[i]+" 日","Sep "+days[i])}</time><i aria-hidden="true"></i><span>${label}</span></button>`).join("")}
      </div>
      <div class="voice-stage" aria-live="polite" aria-atomic="true">
        ${rows.map(([,entry,meaning,line],i)=>`<div class="voice-frame" data-basis="${labels[i]}" hidden>
          <div class="voice-original"><small>${t("妈妈的日记","Mum’s journal")} · 2025-09-${days[i]}</small>
            <blockquote data-voice-source data-at="2025-09-${days[i]}">${e(entry)}</blockquote>
          </div>
          <div class="voice-impact">
            <small data-voice-status></small>
            <h4>${meaning}</h4>
            <p><span>${t("回应示例","Example reply")}</span> ${line}</p>
          </div>
        </div>`).join("")}
      </div>
      <p class="voice-unavailable" data-voice-stop hidden>${t("记录已经变化，请重新打开核对。","The record changed. Reopen it to review the source.")}</p>
      <div class="voice-why">
        <p>${t("每句话的出处由人确认。最后一篇只在本次对话里核对，忆序停下旧答复，不将这次更正存入长期记忆。","A person identified the speakers. The last entry stops the pending reply in this conversation without saving the correction to long-term memory.")}</p>
        <a href="${github}/tree/codex/initial-release/examples/attribution">${t("查看 12 个故事的 96 种写法","See 96 variations on 12 stories")} ↗</a>
      </div>
      <noscript>${t("母亲的猜想、父亲的看法和女儿的回答分开记录。女儿后来改口，先前的答案也要跟着停用。","Mum’s guess, Dad’s view and the daughter’s reply have different sources. When she withdraws her answer the earlier one is set aside.")}</noscript>
    </div>
  </details>`;
}
