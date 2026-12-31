import {encounters} from "../site/encounters.js";
import {createAgentMemory} from "../dist/agent.js";
import {readMoment} from "../site/periods.js";

export const references={
  counseling:["https://pubmed.ncbi.nlm.nih.gov/30091140/","Swift et al., 2018"],
  listening:["https://pubmed.ncbi.nlm.nih.gov/35841883/","Collins, 2022"],
  coaching:["https://coachingfederation.org/wp-content/uploads/2025/09/icf-cs-core-comptencies-comparison-2025.pdf","ICF Core Competencies, 2025"],
  growth:["https://pubmed.ncbi.nlm.nih.gov/18453464/","McLean et al., 2007"]
};

export function applicationsGuide({lang,t,routes,mast,section,link,shell,e,more}){
  for(const item of encounters.slice(2)){
    const coach=item.id==="coaching";
    const path="use-cases/"+item.id+"/";
    const {go,prefix}=routes(path);
    const c=item[lang];
    const [paper,citation]=references[item.id];
    const title=coach?t("AI 教练的长期记忆","Long-term memory for AI coaching"):t("心灵成长与日记的长期记忆","Long-term memory for reflection and journaling");
    const question=coach?t("目标改了，周五还要催交简历吗？","The goal changed. What should Friday’s check-in ask?"):
      t("「我好像一点都没变。」","“I feel like nothing has changed.”");
    const lead=coach?t("AI 教练要记住上次的约定，也要知道用户何时换了目标。把两次原话和日期一起带回，复盘就能从最新的选择开始。","A coach needs to know when the client revised a commitment. Bring back both agreements and their dates to begin with the goal the person chose most recently."):
      t("成长日记可以把相隔几个月的两次经历放在一起。引用本人当时的文字，再请本人说说今天怎么看。","A journal can put two entries written months apart side by side. Offer the author their own words and let them say what they mean today.");
    const example=readMoment(createAgentMemory,item,lang,"both");
    const code=`const history = reader.trace("${e(c.question)}", {
  topic: "${item.id}",
  limit: 2,
  maxReads: 8
});
if (reader.isCurrent(history)) {
  // ${t("把获准显示的原话交给本人核对","Let the owner check each permitted quote")}
  for (const row of history.evidence) {
    showQuote(row.text, row.sessionId, row.turnId);
  }
}`;
    const labels=coach?t(["最初的目标","目标调整后","今天不复盘"],["First goal","Revised goal","Skip today"]):
      t(["只看一月","两次经历","今天不回顾"],["January only","Both moments","Stay here"]);
    const preview=`<section class="period" data-period="${item.id}" aria-labelledby="period-name">
      <div class="period-controls"><h2 id="period-name">${t("同一句话，三种记忆范围","One message, three views")}</h2>
        <div role="group" aria-label="${t("选择记忆范围","History scope")}" hidden>${["first","both","skip"].map((step,i)=>`<button type="button" data-moment="${step}" aria-pressed="${i===1}">${e(labels[i])}</button>`).join("")}</div>
      </div>
      <div class="period-view">
        <div class="period-lines">${example.rows.map(r=>`<div><small>${r.sessionId}　${e(c.source)}　${t("第 "+r.turnId+" 轮","Turn "+r.turnId)}</small><blockquote>${e(r.text)}</blockquote></div>`).join("")}<span hidden>${t("这次只看眼前的消息。旧记录没有删除。","Only today’s message is in use. Older entries are still saved.")}</span></div>
        <div aria-live="polite"><small>${t("今天","Today")}</small><p>${e(c.today)}</p>
          <small><img src="${prefix}brand/symbol.svg" height="18" width="18" alt="">${t("示例回应","Illustrative reply")}</small><p data-response>${e(example.response)}</p></div>
      </div>
      <p class="period-note">${t("虚构情境。应用按本人确认的同一主题关联记录。查询在浏览器完成，回应是事先写好的示例。","Fictional cases. The app groups entries under a confirmed topic. Lookups run in the browser. Replies are written examples.")}</p>
    </section>`;
    const decisions=coach?[
      [t("先对齐复盘标准","Confirm the measure of success"),
       t("5 月 6 日，成功意味着每周投十份简历。5 月 20 日，用户把它改成和在职的人聊一次。时间顺序决定下一次应该先核对哪条约定。","On May 6 the target was ten applications a week. On May 20 the user chose conversations with people in the role. Dates show which agreement to check first.")],
      [t("把打算和行动分开","Separate a plan from an action"),
       t("「我准备找设计师聊聊」只说明一个打算。直到本人说「昨晚和两位设计师聊过」，才有依据继续问那两次谈话。","“I’m planning to talk to a designer” is an intention. Wait for a report like “I spoke to two designers” before asking about those conversations.")],
      [t("允许今天暂停","Make room for a pause"),
       t("如果用户说「今天先不复盘」，产品可以跳过本次读取。是否更改下周的提醒，要另外确认。","If the person asks to skip the review, leave prior goals out of this exchange. Ask separately before changing next week’s reminder.")]
    ]:[
      [t("把「总是」放回那一天","Give “always” a date"),
       t("一月那句「总是先答应」是作者那天的感受。展示时保留日期和出处，让作者随时打开日记原文。","The January line is how the author saw things then. Show the date and let the person reopen the entry.")],
      [t("只连接本人确认的两件事","Connect moments the author relates"),
       t("两篇日记都提到妈妈，还不能说明它们在讲同一件事。用户选择「放在一起回看」后，应用再把两段发言关联到同一个主题。","Two entries mentioning Mom may be about different things. Offer a “review together” action and link them only when the author agrees.")],
      [t("给今天的解释留位置","Invite a reading from today"),
       t("「给我一天时间」可能是新尝试，也可能只是那天太忙。可以问问那一天发生了什么，把变化的含义交给本人。","Asking for a day might be a new choice, or the person might simply have been busy. Invite their interpretation of that moment.")]
    ];
    const sectionOne=section("practice",t("产品设计","Product design"),coach?t("下一次，问哪个目标？","Which goal comes next?"):t("怎样回看，才不会给人贴标签？","How can a journal avoid labels?"),
      coach?t("每次复盘前，先看看本人最后认可了什么。","Start with the last agreement the client confirmed."):t("给出能核对的片段，邀请本人解释。","Offer a verifiable moment and invite interpretation."),
      `<div class="argument">${decisions.map(([h,p])=>`<h3>${h}</h3><p>${p}</p>`).join("")}</div>`);
    const sectionTwo=section("implementation",t("技术接入","Implementation"),t("读取获准引用的两次原话","Read the two approved messages"),
      t("这段 TypeScript 片段假设应用已核验身份和权限，两次写入都带有经用户确认的同一个 factKey。showQuote 由应用提供。","This TypeScript fragment assumes an authenticated reader with permission and two writes sharing a user-confirmed factKey. Your app supplies showQuote."),
      `<div class="terminal sample"><div class="block-title">TypeScript</div><pre><code>${e(code)}</code></pre></div>
      <p>${t("如果要生成回答，在显示之前再核验登录、当前消息和读取结果。撤回时丢弃未发出的回复。用户选择暂停时，跳过对历史的查询和对当次私密内容的写入。","For a generated reply, recheck the login, current turn and receipt before display. Drop any draft that loses authorization. On a private turn skip retrieval and keep the new details out of memory.")}</p>
      <div class="sources">${link(go("guide/#trace"),t("调用示例 →","SDK example →"))}${link(go("guide/#listen"),t("只聊今天 →","Skip memory →"))}</div>`);
    const ref=section("basis",t("设计参考","Design reference"),coach?t("持续确认目标","Revisit the agreement"):t("叙事与自我理解","Narrative and identity"),
      coach?t("ICF 的教练能力框架涉及共同确立目标、复核成功标准和跨会谈倾听。","The ICF framework covers agreements, measures of success and listening across sessions."):t("McLean 等人的理论模型讨论了自传式故事和自我理解如何相互影响。","McLean and colleagues describe how autobiographical stories and self-understanding can shape one another."),
      `<p>${coach?t("我们把这项原则落实在时间线里，允许教练和用户一起检查目标的最新版本。","Our design lets coach and client read the latest agreement together."):t("忆序保留原话的出处。作者可以用今天的眼光重看、补充或撤回。","Timeply keeps a link to the original words. The author can revisit, add to or withdraw them.")} ${t("这些设计参考不构成临床效果证明。","These sources do not establish clinical effects.")}</p>
       <div class="sources">${link(paper,citation+" ↗")}${link(go("research/#practice"),t("阅读更多研究 →","More research →"))}</div>`);
    shell(path,title,lead,mast(title,question,lead,"")+`<div class="wrap">${preview}${sectionOne}${sectionTwo}${ref}${more(go)}</div>`,
      {type:"TechArticle",fields:{citation:[paper],audience:{"@type":"Audience",audienceType:t("AI 产品开发者","AI product developers")}}});
  }
}
