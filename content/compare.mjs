import {sourceComparison} from "./source-comparison.mjs";
export {comparePage};
function comparePage({t,lang,github,go,link,alternatives,mast,shell,more,e}){
  const title=t("Agent 记忆系统对比","Compare agent memory systems");
  const summary=t("AI 助手需要原话、事实，还是关系图谱？从一次变动的求职计划，看忆序、Mem0、Zep 和 Letta 的区别。附 LangGraph、Hindsight、Supermemory 选型资料与开源检索实测。","Compare Timeply, Mem0 and LangGraph on the same user messages at 128 tokens. Explore Zep, Letta, Hindsight and Supermemory for other needs.");
  const study=sourceComparison({t,lang,go,link,github});
  const header=mast(t("Agent 记忆系统对比","Long-term agent memory · Timeply, Mem0, Zep, Letta and LangGraph"),t("用户改了主意，AI 该记住什么？","A user changed their mind. What should an agent remember?"),
    t("四月，用户说「帮我改简历，我想换工作」。七月，用户说「跟主管谈过了，我决定留下」。八月又到了提醒日，助手还要催着改简历吗？","In April a user asks for help updating a résumé. In July they say, “I spoke to my manager and decided to stay.” Should an August reminder still ask about the résumé?"),"");
  const choices=[
    [t("忆序 Timeply","Timeply"),
     t("核对两次决定的原话","Read both statements"),
     t("应用把两次约定关联到同一个求职计划。忆序取回四月和七月的原话与日期，助手可以先问「上次你决定留下，改简历的提醒还要保留吗？」","Link both decisions to one job search. With two dated quotes the agent can ask, “Last time you decided to stay. Should I keep the résumé reminder?”"),
     t("当用户问「我什么时候说的？」，产品可以打开当时的对话。若用户撤回了来源，发送前复核就能拦下旧草稿。","Someone asking “When did I say that?” can open the original turn. A final receipt check lets your app discard a draft after consent changes.")],
    ["Mem0",t("从对话提取事实","Extract facts"),
     t("可从两次对话中分别提取求职意向与留任决定，供后续搜索。关闭推断也可以保存原文。","Extract both an intention to look for work and a decision to stay for later search. Inference can also be turned off to store raw text."),
     t("适合要自动提炼偏好、按语义搜索相关事实的产品。","Useful for automatic extraction and semantic search over personal facts.")],
    ["Zep / Graphiti",t("追踪人和事的关系","Track changing relationships"),
     t("把人、任职单位和时间放在一起，保留支持关系变化的原始材料。想换工作这句话本身还不能证明雇主变了。","Model the person, employer and time, with source episodes for changes. A wish to change jobs on its own does not establish a new employer."),
     t("适合经常需要回答“在某个时间点，谁和谁是什么关系”的应用。","Useful for questions about relationships at a particular point in time.")],
    ["Letta",t("维护一份共享资料","Manage shared files"),
     t("让几个 Agent 维护同一份工作计划，把七月的决定写进计划文件。","Several agents can maintain a shared work plan and record the July decision in that file."),
     t("适合 Agent 之间长期协作，尤其是要一起读写和修改文件的场景。","Useful for long-running collaboration when agents need to edit the same files.")]
  ];
  const decision=`<section id="choices"><nav class="directory" aria-label="${t("选择对比方式","Compare by")}">${link("#same-history",t("直接看原话检索实测 ↓","See the retrieval test ↓"))}${link("#tradeoffs",t("什么时候选忆序 ↓","When to choose Timeply ↓"))}</nav><div class="pick-table">
    ${choices.map(([name,title,behavior,why],i)=>`<article><div><h2>${name}</h2><span>${title}</span></div><div><p>${behavior}</p><p>${why}</p>${link(i===0?go("how-it-works/"):"#"+name.toLowerCase().split(" ")[0],i===0?t("看实现方式","How it works"):t("看产品资料","Source notes"),"inline")}</div></article>`).join("")}</div>
    <p class="note">${t("上面是根据公开文档设想的用法。各产品能力有所重叠。下方另有三套开源实现的同题实测。","These examples are based on published documentation. Below we test three open implementations on the same messages.")}</p></section>`;
  const tradeoffs=`<section class="flat" id="tradeoffs"><h2>${t("什么时候选忆序？","When should I choose Timeply?")}</h2><div class="argument">
    <h3>${t("用户需要核对 AI 的依据","When you need an audit trail")}</h3>
    <p>${t("在自己的服务里把用户原话、时间和授权放在一起。助手要用到一句话时，可以查到产品、会话、轮次，甚至原文中的起止位置。","Keep words, time and permissions together on your server. Each quote can point to a product, session, turn and exact character range.")}</p>
    <h3>${t("用户的决定会变，授权也会变","When people can change their minds")}</h3>
    <p>${t("偏好、情绪和最终决定需要分开看。接入方还能在回复发出前再核对一次。如果用户已撤回同意，就丢弃这次回答。","Distinguish a preference, a feeling and a final decision. Check again before delivery. If the person has withdrawn consent, discard the draft.")}</p>
    <h3>${t("长对话要控制时间和 token 成本","Long histories need a retrieval budget")}</h3>
    <p>${t("本地索引负责找原文。maxReads 控制读几条，maxTokens 控制送给模型的那一小段。用户自己看出处时，可以省去模型调用。","Search an index in your service. Use maxReads to cap source reads and maxTokens for the text passed to the model. Opening a source directly can skip the model call.")}</p>
    ${link(go("#stories"),t("用四个案例试一试 →","Try four cases →"),"inline")}
    ${link(go("benchmarks/"),t("看我们测过什么 →","What we tested →"),"inline")}</div></section>`;
  const list=alternatives.map(item=>{
    const c=item[lang], slug=item.name.toLowerCase().split(" ")[0];
    return `<article id="${slug}" class="chapter product"><div class="intro"><h2>${e(item.name)}</h2><p>${e(c.focus)}</p></div><div><p>${e(c.example)}</p><p class="outcome">${e(c.choice)}</p>
      <div class="sources">${item.links.map(x=>link(x.url,x.title+" ↗")).join("")}</div></div></article>`;
  }).join("");
  const nav=`<nav class="directory" aria-label="${t("产品资料","Product references")}">${alternatives.map(x=>link("#"+x.name.toLowerCase().split(" ")[0],x.name)).join("")}</nav>`;
  shell("compare/",title,summary,header+`<div class="wrap">${decision}${tradeoffs}${study}${nav}${list}
    <p class="note">${t("忆序项目整理，2026 年 12 月 30 日核对。没列出的能力请以相应项目的最新文档为准。","Compiled by the Timeply project on 30 December 2026. Check the project documentation for other capabilities.")}</p>${more(go)}</div>`,
    {type:"CollectionPage",fields:{citation:alternatives.flatMap(r=>r.links.map(x=>x.url))}});
}
