import {createAgentMemory} from "../dist/agent.js";
import {deskSample} from "../site/desk.js";

// Pre-render the complete two-source view for readers without JavaScript.
const defaults={};
for(const lang of ["zh","en"])defaults[lang]=await deskSample(createAgentMemory,lang)("pair");

const sketch=`<svg class="desk-sketch" viewBox="0 0 266 131" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
  <path stroke-width=".65" opacity=".45" d="M8 105h36m-10 2h29m-43 2h19m48-17h29m44 28h62m-52 2h24m13-15h50m-28 2h16"/>
  <path fill="var(--paper)" d="M48 56v48l5 1 3-2 1-46m33-13 1 47 5 1 3-2-1-45m83 21 1 52 5 1 4-2 1-52m32-13 1 53 5 1 4-2-1-54"/>
  <path stroke-width=".8" d="m52 55 1 50m41-59 2 46m90-26 1 53m43-65v52m-38-32 32-12M57 77l33-11M55 95l35-12m9-20 125 11M57 67l124 12m15 23 28-9m-32 14 32-10"/>
  <path d="m48 50 137 12 46-18v16l-46 18L48 66Z" fill="var(--wash)"/>
  <path stroke-width=".8" d="M185 61v17m5-16v12l36-14V49M53 53v11l125 11v-11L54 52M99 57v11m3-11v12m47-8v11m3-11v11m-83-13 9 1m42 3 9 1m33 2 8 1"/>
  <path d="m41 46 49-16 151 11-52 21L41 50Z" fill="var(--paper)"/>
  <path d="m41 46 148 12 52-21v4l-52 21v-4M41 46l48-19 152 10" fill="var(--paper)"/>
  <path stroke-width=".66" opacity=".8" d="m48 45 141 11 44-18M65 39l145 11M83 33l144 10M59 42l27 2c18 0 36 2 43 4m35-6 31 3m-52-10 40 2m-53 11 41 4m-92-5 19 2m31-12 12 1m50 18 16-6"/>
  <path d="M80 41v-2l6-2 14 1v2l-6 2z" fill="var(--paper)"/>
  <path d="M89 37 78 17l18-8m-5 29L81 18l15-7m-1-2q1-7 7-5l6 4m-13 2 5 6 11-8-4-4" fill="var(--paper)"/>
  <path d="m102 3 6-1q7 3 10 13l-14 7q-6-9-3-16z" fill="var(--wash)"/>
  <path d="M104 22q5-7 14-7m-12-9q4 3 6 8M84 24l5 10m-1-18 6-3" stroke-width=".9"/>
  <path d="m140 47 20-7 10 2 14-1 10 4-19 8-13-4-12 1Z" fill="var(--paper)"/>
  <path d="m150 50 19-8m-10 3 4-1m-9 3 7-1m10 0 6 1m-7 0 4 1" stroke-width=".7"/>
  <path d="m199 41-2-10 10 1-1 10-7-1Z" fill="var(--wash)"/>
  <path d="m200 30-3-10m6 11 5-9m-6 5v-9m0 17v5m2-4v4" stroke-width="1.2"/>
</svg>`;

export function deskSection({lang,t,go,section,link,e}){
  const sample=defaults[lang];
  const tabs=[
    ["wide",t("两个词","2 clues")],["pair",t("加上书桌","+ desk")],
    ["gap",t("缺一句","A gap")],["today",t("今天补充","Today")]
  ];
  const field=`<fieldset class="choices" hidden disabled><legend>${t("选择这段对话的情形","Choose a version of the conversation")}</legend>
    ${tabs.map(([k,label])=>`<label><input type="radio" name="desk" value="${k}" ${k==="pair"?"checked":""}><span>${label}</span></label>`).join("")}
  </fieldset>`;
  return section("desk",t("导入之后 · 一张书桌","After the import · A desk"),
    t("“我报名的木工课，后来去上了吗？”","“Did I go to the woodwork class I signed up for?”"),
    t("三款应用里有 5,000 条旧话。搜“木工课”和“报名”，也会翻到别人来问报名时间的事。再想起当时要做一张书桌，就找到了自己的那句。",
      "There are 5,000 messages from three apps. Lots of them mention signing up for woodwork. One more detail, the desk you wanted to make, narrows it to a single entry."),
    `<div class="original-sample desk-story">
      ${field}
      <div data-desk-panel aria-live="polite" aria-atomic="true">
        <p data-desk-status>${e(sample.status)}</p>
        <ol>${sample.quotes.map(([at,text])=>`<li><small>${e(at)}</small><p>${e(text)}</p></li>`).join("")}</ol>
        <div class="desk-answer"><small>${t("助手可以这样回应","An illustrative reply")}</small><p data-desk-reply>${e(sample.reply)}</p></div>
      </div>
      <p data-desk-error hidden>${t("示例没有运行成功，刷新页面可重试。","This example couldn’t run. Reload to try again.")}</p>
      <small>${t("虚构案例。检索在浏览器内运行，回复预先写好。不会读取上面选择的文件。","Fictional archive, local SDK search and written replies. This example never reads your selected file.")}</small>
    </div>
    <details><summary>${t("导入聊天记录时漏了一句，还能把前后两句连起来吗？","Can two messages look consecutive when an import skips a line?")}</summary>
      <p>${t("客户可以用原系统的消息顺序核对。两句话之间如果隔着一条没有授权的发言，就不能说它们是前后两句。知今只核对编号和时间，不需要那条发言的内容。单靠导出后重新排的行号做不到这一点。",
        "The source app checks message IDs and times against the original order. It can do this without sharing the missing text. If a private message intervened, the two saved messages are no longer a verified pair. Row numbers assigned after filtering can’t establish that order.")}</p>
      <p>${t("今天，用户说后来去了，书桌是和女儿一起做的。那句“没进去”，说的是当时那一天。",
        "Today the parent says they went back and built the desk with their daughter. The earlier message described just one day.")}</p>
    </details>`,
    sketch+link(go("benchmarks/#clues"),t("看 5 万条旧话的实测 →","See the 50,000-message test →"),"inline"));
}
