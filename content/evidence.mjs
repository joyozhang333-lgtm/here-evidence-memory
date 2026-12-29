export function evidencePage({t,go,link,shell,mast,section,github}){
  const title=t("AI 记得过去，怎样看待今天的你？","How should an agent use what you said months ago?");
  const summary=t("“我当时不想见人”和“我是一个不爱见人的人”，差了多远？知今把原话、时间和出处一起保存。关于现在的判断，要听你今天怎么说。","There’s a distance between “I didn’t want company that day” and “I’m someone who dislikes company.” MeetAnew keeps the quote, date and source together. What’s true today is still yours to say.");
  const paper=(url,name)=>link(url,name+" ↗");
  const row=(heading,body,sources)=>`<article><h3>${heading}</h3><p>${body}</p><div class="sources">${sources}</div></article>`;
  const bibliography=(...rows)=>`<div class="studies">${rows.join("")}</div>`;
  const about=section("change",t("心理学","Psychology"),t("同一个人，也会有很不一样的日子","A person can have very different days"),
    t("二月的原话是“只要这家修表铺还开着，他就还在”。这句话没有说，以后关了店就一定会难过。","In February, keeping the repair shop open made Dad feel close. That tells us little about how handing back the keys felt ten months later."),
    bibliography(
      row(t("一时的状态，能代表性格吗？","Does one moment establish a trait?"),
        t("Fleeson 的三项日常追踪研究发现，同一个人在两三周里的表现可能有很大的变化，整体倾向仍可相对稳定。知今据此把感受和自我描述留在它发生的那天。","In three experience-sampling studies, Fleeson found substantial variation within people over two to three weeks, alongside stable tendencies. Our design keeps feelings and self-descriptions attached to the day they were reported."),
        paper("https://pubmed.ncbi.nlm.nih.gov/11414368/","Fleeson, 2001")),
      row(t("过往的了解有什么用？","What is the past good for?"),
        t("Bleidorn 等人汇总了人格的纵向研究，讨论了稳定与变化如何并存。我们的选择是保留变化的来路。上次的谈话可以帮助手问得具体一点，用户这次的纠正必须能改变回答。","Bleidorn and colleagues reviewed longitudinal evidence of both stability and change. We keep earlier statements so an agent can ask a more specific question. A correction today has to change what it says."),
        paper("https://pubmed.ncbi.nlm.nih.gov/35834197/","Bleidorn et al., 2022")),
      row(t("说想去，后来就去了吗？","Did the plan happen?"),
        t("Sheeran 和 Webb 梳理了意图与行为之间的差距。“工作台我想搬回家”只说明六月的打算。十月的原话“工作台搬回家了”才是本人对结果的描述。","Sheeran and Webb review the gap between intentions and actions. Wanting to take a workbench home is a plan. Only the October message reports that the move happened."),
        paper("https://doi.org/10.1111/spc3.12265","Sheeran & Webb, 2016"))
    ),link(go("#today"),t("试试今天的四种回答 →","Try four replies today →"),"inline"));
  const evidence=section("retrieval",t("AI 研究","AI research"),t("聊天记录还在，AI 就能找到吗？","Can an agent use everything it keeps?"),
    t("我们分开测三件事。能否找回出处，后来的更新有没有生效，缺少依据时会不会停下。","We separate finding a source, honoring a later update and stopping when support is missing."),
    bibliography(
      row(t("长上下文也会漏读","Long prompts can hide important facts"),
        t("Liu 等人在两类任务中改变信息的位置，发现一些模型更容易漏掉中间的内容。这是我们先按问题查找、再挑原话的理由之一。新模型和具体产品仍需单独测试。","Liu and colleagues varied the position of information in two tasks. Some models struggled with passages in the middle. That informed our choice to retrieve before sending short quotes. Test your own model and workload."),
        paper("https://arxiv.org/abs/2307.03172","Lost in the Middle")),
      row(t("时间和纠正要单独考","Test time and corrections separately"),
        t("LoCoMo 用跨会话对话考察长期理解。LongMemEval 把知识更新、时间推理、拒绝无依据问题等能力分开评估。我们用 LongMemEval 复测来源检索。另用虚构的选择题，检查模型有没有答对。","LoCoMo studies understanding across sessions. LongMemEval evaluates updates, time reasoning, abstention and other abilities separately. We use LongMemEval to check retrieval. A separate fictional test checks model choices and citations."),
        paper("https://arxiv.org/abs/2402.17753","LoCoMo")+paper("https://arxiv.org/abs/2410.10813","LongMemEval")),
      row(t("相关的原话也可能答非所问","A related quote may still miss the answer"),
        t("在 23 道缺少依据的英文留出题上，基础检索每次都给出了相关线索。接入方还要判断这些话能否支持所问的事实。审核时只能选原话编号，也可以一条都不选。","Basic retrieval returned leads for all 23 unsupported English holdout questions. The host still needs to check whether each lead supports an answer. A reviewer selects source positions and can reject all of them."),
        link(go("benchmarks/#answer-check"),t("看模型答错了什么 →","See the local answer test →"))+paper(github+"/blob/v0.6.4/src/agent.ts","review()"))
    ));
  const models=section("products",t("产品研究","Product references"),t("我们借鉴了什么？","What shaped our design?"),
    t("以下是公开资料能看到的做法，以及我们据此作出的取舍。各家的内部算法、性能和数据接口需要分别验证。","These are observations from public materials and our own choices. They don’t establish how any product works internally or how it scores."),
    bibliography(
      row("Meta Muse",t("Muse 把主要交流放在一段持续的对话里，另有编辑和删除记忆的入口。我们把入口放在每句原话旁边，让用户能回到那天，核对来源。","Muse centers the experience on a continuing conversation, with controls to edit and delete memories. Our example puts a source link beside each quote so a person can revisit that day."),
        paper("https://muse.ai/blog/how-we-designed-muse",t("交互设计","Interaction design"))+paper("https://www.meta.com/help/superintelligence/2225571704857152/",t("信息管理","Information controls"))),
      row("Manus",t("Manus 的工程文章谈到稳定的提示前缀和外部文件。我们把长期记录留在应用端，把这次需要的完整引文放在提示末端。模型服务的缓存收益要另测。","Manus describes keeping prompt prefixes stable and using files for context. Our recommendation is to store the archive in the app and put selected quotes after the stable instructions. Measure cache effects separately."),
        paper("https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus",t("工程文章","Engineering notes"))),
      row("Codex",t("Codex 会从符合条件的旧对话里生成本地记忆，也提供导入和核对步骤。我们保留逐条预览，并在写入时重查原来的授权。","Codex can build local memories from eligible chats and provides a reviewed import flow. We keep a line-by-line preview and revalidate the original permissions at commit."),
        paper("https://learn.chatgpt.com/docs/customization/memories",t("记忆","Memories"))+paper("https://learn.chatgpt.com/docs/import",t("导入","Import"))),
      row("Claude Code",t("Claude Code 先读简短的记忆入口，细节按需打开。知今发给模型的是少量完整原话，应用保留编号到原消息的对应关系。","Claude Code starts with a short memory index and reads individual notes on demand. Our packet contains a few whole quotes. The host keeps the mapping to their original messages."),
        paper("https://code.claude.com/docs/en/memory",t("记忆文档","Memory docs"))),
      row("Today",t("Today.ai 把日常经历、关系和持续的目标放在一起。我们关心一个目标如何变成行动，或者被本人搁下。这里的 Today 指 today.ai。","Today.ai connects daily life, relationships and recurring goals. We follow what happened to a plan, including when someone decided to set it aside. This reference is to today.ai."),
        paper("https://today.ai/","Today.ai"))
    ),link(go("compare/"),t("对比六种记忆方案 →","Compare six memory systems →"),"inline"));
  const note=t("这些研究帮助我们提出设计问题。论文作者与所列产品没有为知今背书。这里的例子是虚构的，不能用来评估心理治疗效果或诊断任何人。","The research informs design decisions. The authors and products do not endorse MeetAnew. Fictional examples cannot establish therapeutic outcomes or diagnose a person.");
  shell("research/",title,summary,mast(t("设计依据","Research notes"),title,summary)+`<div class="wrap"><nav class="jump">${link("#change",t("人怎样变化","Change"))}${link("#retrieval",t("AI 怎样读","Retrieval"))}${link("#products",t("参考产品","Products"))}</nav>${about}${evidence}${models}<p class="study-note">${note}</p></div>`);
}
