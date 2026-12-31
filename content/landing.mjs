import {annual} from "./longitudinal.mjs";
import {highlights,encountersPanel,instrument,permissions,selection,start} from "./field.mjs";
import {workbench} from "./workbench.mjs";
import {cards,replay} from "../site/moments.js";
import {createAgentMemory} from "../dist/agent.js";
export {landing};
function landing(options){
  const {t,lang,go,prefix,link,shell,github,e}=options;
  const demo=cards[lang];
  const snapshot=replay(createAgentMemory,lang,3);
  if(snapshot.evidence.length!==3 || snapshot.next!=="check-now") throw Error("Revisit conversation example");
  const title=t("给 AI 助手加上长期记忆","Long-term memory for AI agents");
  const description=t("忆序 Timeply 是开源的 AI Agent 长期记忆系统。为心理咨询、倾诉陪伴、AI 教练和心灵成长产品保留原话与出处，追踪用户的改变，发送前复核授权。支持历史对话导入、加密 SQLite 和跨应用共享。","Timeply is an open-source memory system for AI agents. Retrieve a person’s words after a new login, cite past conversations and follow changes across apps they approve.");
  const source=o=>`${demo.apps[o.product]}　${new Date(o.at).toISOString().slice(0,10).replaceAll("-",".")}　${t("第 "+o.turnId+" 轮","Turn "+o.turnId)}`;
  const {hero,bridge}=workbench({lang,t,go,prefix,link,github,e});
  // Run each question at the same point in time. Even a statement made today
  // can only substantiate what the speaker actually said.
  const checks=[
    [t("我做了什么决定？","What did I decide?"),"use-latest",
     t("9 月 18 日，你决定下个月去读书会讲十分钟。","On September 18, you decided to give a ten-minute talk the following month.")],
    [t("后来我真的去讲了吗？","Did I give the talk?"),"check-now",
     t("你九月说决定去讲十分钟。后来有没有去，我还不知道。","You decided to go. These three entries don’t say whether you went.")],
    [t("我现在还怕大家提问吗？","Am I still nervous about questions?"),"check-now",
     t("你六月提过，怕的是讲完后突然有人提问。现在是什么感受，还得听你自己说。","In June you mentioned the surprise questions afterwards. Only you can say how that feels now.")]
  ].map(([question,expected,example],index)=>{
    const r=replay(createAgentMemory,lang,2,undefined,question);
    if(r.next!==expected||r.evidence.length!==3)throw Error("Check interpretation: "+question);
    return `<details name="readings" data-reading="${r.next}"${index===1?" open":""}><summary>${e(question)}</summary><p>${e(example)}</p></details>`;
  }).join("");
  const next=`<section class="journal-sheet" id="timeline"><div class="journal-columns">
    <div class="story-intro">
      <h2>${t("九月决定去讲，十月去了吗？","She decided to give a talk. Did she actually go?")}</h2>
      <p>${t("她决定去讲十分钟。只看这三次谈话，助手能回答哪些问题？","A promise in September tells us her plan. Check the three messages to see what happened next, and what is still unknown.")}</p>
      <div class="reading">${checks}</div>
      <small>${t("回复是示例。点开问题，看看原话能说明什么。","Replies are illustrative. Open a question to see what the sources support.")}</small>
    </div>
    <div class="entries">
      <ol>${snapshot.evidence.map(o=>`<li><small>${source(o)}</small><p>${e(o.text)}</p></li>`).join("")}</ol>
      <form id="try-memory" autocomplete="off" hidden>
        <label for="fourth">${t("给读书会补一条今天的记录","Add today’s entry to the book club history")}</label>
        <div class="trial-row"><textarea id="fourth" maxlength="180" rows="2" required spellcheck="false">${t("我去讲了，开头有点紧张，后来聊得挺开心。","I gave the talk and enjoyed it after a nervous start.")}</textarea><button type="submit">${t("试一下","Try it")}</button></div>
        <p class="caption">${t("请用虚构内容。输入的句子只留在本页，刷新即清空。","Runs in this page and clears on reload. Use fictional details.")}</p>
        <div id="trial-result" aria-live="polite" hidden><strong id="trial-title"></strong><blockquote id="trial-quote"></blockquote><span id="trial-from" class="byline"></span><details id="trial-full" hidden><summary>${t("看完整原话","Read the full entry")}</summary><p></p></details><p id="trial-note"></p><button type="reset">${t("清空并重试","Clear and retry")}</button></div>
      </form>
    </div>
  </div></section>`;
  const more=`<details class="deeper wrap" id="try-it"><summary>${t("动手写一条后续，看看下一次能查到什么","Try another story. Did she give the talk, or just decide to go?")}</summary>${next}</details>`;
  shell("",title,description,[
    hero,highlights(options),bridge,more,
    instrument(options),annual(options),encountersPanel(options),
    permissions(options),selection(options),start(options)
  ].join(""));
}
