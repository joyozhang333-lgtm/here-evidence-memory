import {sourceComparison} from "./source-comparison.mjs";
export {comparePage};
function comparePage({t,lang,github,go,link,alternatives,mast,shell,more,e}){
  const title=t("Agent 记忆系统对比","Compare agent memory systems");
  const summary=t("知今、Mem0、LangGraph 查同一批用户原话，128 个 token 能带回多少依据？附 Zep、Letta、Hindsight、Supermemory 的选型与资料。","Compare MeetAnew, Mem0 and LangGraph on the same user messages at 128 tokens. Explore Zep, Letta, Hindsight and Supermemory for other needs.");
  const study=sourceComparison({t,lang,go,link,github});
  const header=mast(t("产品对比","Comparison"),title,
    t("四月，用户说“我想换工作”。七月，他说“跟主管谈过了，我决定留下”。八月再见面，该把什么交给助手？","In April someone says “I want a new job.” In July they say “I spoke with my manager and decided to stay.” What should an agent see in August?"),"");
  const choices=[
    [t("知今 MeetAnew","MeetAnew"),
     t("读两次谈话的原文","Read both statements"),
     t("应用给两句话同一个话题编号。问“换工作”时，可以查到四月的想法和七月的决定、各自的日期与出处。","The app links the two statements with a topic key. A search for the new job can surface the April intention and July decision with dates and original wording."),
     t("适合要回到用户原话、自己管理授权的团队。需要应用负责账号、话题关联和持久化。","Choose this when you need direct quotes and app-controlled consent. You provide authentication, topic keys and storage.")],
    ["Mem0",t("提炼和更新事实","Extract facts"),
     t("可以从对话提取工作意向，结合已存记忆判断是否更新。关闭推断也可以保存原文。","Extract a job preference and reconcile it with prior memories. Inference can also be turned off to store raw text."),
     t("适合希望自动提炼大量对话信息的产品。需要自己评估提炼时会丢掉哪些细节。","Useful for automatic extraction. Evaluate which details may be lost in that process.")],
    ["Zep / Graphiti",t("追踪人和事的关系","Track changing relationships"),
     t("把人、任职单位和时间放在一起，保留支持关系变化的原始材料。想换工作这句话本身还不能证明雇主变了。","Model the person, employer and time, with source episodes for changes. A wish to change jobs on its own does not establish a new employer."),
     t("适合经常需要回答“在某个时间点，谁和谁是什么关系”的应用。","Useful for questions about relationships at a particular point in time.")],
    ["Letta",t("维护一份共享资料","Manage shared files"),
     t("让几个 Agent 维护同一份工作计划，把七月的决定写进计划文件。","Several agents can maintain a shared work plan and record the July decision in that file."),
     t("适合 Agent 之间长期协作，尤其是要一起读写和修改文件的场景。","Useful for long-running collaboration when agents need to edit the same files.")]
  ];
  const decision=`<section id="choices"><nav class="directory" aria-label="${t("选择对比方式","Compare by")}">${link("#same-history",t("直接看原话检索实测 ↓","See the retrieval test ↓"))}${link("#tradeoffs",t("什么时候选知今 ↓","When to choose MeetAnew ↓"))}</nav><div class="pick-table">
    ${choices.map(([name,title,behavior,why],i)=>`<article><div><h2>${name}</h2><span>${title}</span></div><div><p>${behavior}</p><p>${why}</p>${link(i===0?go("how-it-works/"):"#"+name.toLowerCase().split(" ")[0],i===0?t("看实现方式","How it works"):t("看产品资料","Source notes"),"inline")}</div></article>`).join("")}</div>
    <p class="note">${t("上面是根据公开文档设想的用法。下面用同一批原话，实测三套开源实现。","These examples are based on published documentation. Below we test three open implementations on the same messages.")}</p></section>`;
  const tradeoffs=`<section class="flat" id="tradeoffs"><h2>${t("什么时候选我们？","When would you choose this SDK?")}</h2><div class="argument">
    <h3>${t("希望每句话都能核对","When you need an audit trail")}</h3>
    <p>${t("在自己的服务里把用户原话、时间和授权放在一起。助手要用到一句话时，可以查到产品、会话、轮次，甚至原文中的起止位置。","Keep words, time and permissions together on your server. Each quote can point to a product, session, turn and exact character range.")}</p>
    <h3>${t("希望用户可以随时改变主意","When people can change their minds")}</h3>
    <p>${t("偏好、情绪和最终决定需要分开看。接入方还能在回复发出前再核对一次。如果用户已撤回同意，就丢弃这次回答。","Distinguish a preference, a feeling and a final decision. Check again before delivery. If the person has withdrawn consent, discard the draft.")}</p>
    <h3>${t("什么情况需要别的方案？","Where would you need another approach?")}</h3>
    <p>${t("如果需要自动搭建关系图谱、托管海量查询或让 Agent 在中断后恢复任务，就要结合专门的服务。知今支持按话题和日期建立本地索引。没有建索引时，查询可能要读遍获准的记录，接入前请用自己的数据压测。","Consider additional services for automated knowledge graphs, hosted high-volume traffic or resuming a workflow. The optional SQLite index supports topic and date lookups. An unindexed query may scan all permitted messages. Test on your own workload.")}</p>
    ${link(go("benchmarks/"),t("看我们测过什么 →","What we tested →"),"inline")}</div></section>`;
  const list=alternatives.map(item=>{
    const c=item[lang], slug=item.name.toLowerCase().split(" ")[0];
    return `<article id="${slug}" class="chapter product"><div class="intro"><h2>${e(item.name)}</h2><p>${e(c.focus)}</p></div><div><p>${e(c.example)}</p><p class="outcome">${e(c.choice)}</p>
      <div class="sources">${item.links.map(x=>link(x.url,x.title+" ↗")).join("")}</div></div></article>`;
  }).join("");
  const nav=`<nav class="directory" aria-label="${t("产品资料","Product references")}">${alternatives.map(x=>link("#"+x.name.toLowerCase().split(" ")[0],x.name)).join("")}</nav>`;
  shell("compare/",title,summary,header+`<div class="wrap">${decision}${study}${tradeoffs}${nav}${list}
    <p class="note">${t("知今项目整理，2026 年 12 月 28 日核对。没列出的能力请以相应项目的最新文档为准。","Compiled by the MeetAnew project on 28 December 2026. Check the project documentation for other capabilities.")}</p>${more(go)}</div>`,
    {type:"CollectionPage",fields:{citation:alternatives.flatMap(r=>r.links.map(x=>x.url))}});
}
