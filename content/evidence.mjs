import {references} from "./practice.mjs";
export function evidencePage({t,go,link,shell,mast,section,github}){
  const title=t("AI 记得过去，怎样看待今天的你？","How should an agent use what you said months ago?");
  const summary=t("“我当时不想见人”和“我是一个不爱见人的人”，差了多远？忆序把原话、时间和出处一起保存。关于现在的判断，要听你今天怎么说。","There’s a distance between “I didn’t want company that day” and “I’m someone who dislikes company.” Timeply keeps the quote, date and source together. What’s true today is still yours to say.");
  const paper=(url,name)=>link(url,name+" ↗");
  const row=(heading,body,sources)=>`<article><h3>${heading}</h3><p>${body}</p><div class="sources">${sources}</div></article>`;
  const bibliography=(...rows)=>`<div class="studies">${rows.join("")}</div>`;
  const about=section("change",t("心理学","Psychology"),t("同一个人，也会有很不一样的日子","A person can have very different days"),
    t("二月的原话是“只要这家修表铺还开着，他就还在”。这句话没有说，以后关了店就一定会难过。","In February, keeping the repair shop open made Dad feel close. That tells us little about how handing back the keys felt ten months later."),
    bibliography(
      row(t("一时的状态，能代表性格吗？","Does one moment establish a trait?"),
        t("Fleeson 的三项日常追踪研究发现，同一个人在两三周里的表现可能有很大的变化，整体倾向仍可相对稳定。忆序据此把感受和自我描述留在它发生的那天。","In three experience-sampling studies, Fleeson found substantial variation within people over two to three weeks, alongside stable tendencies. Our design keeps feelings and self-descriptions attached to the day they were reported."),
        paper("https://pubmed.ncbi.nlm.nih.gov/11414368/","Fleeson, 2001")),
      row(t("过往的了解有什么用？","What is the past good for?"),
        t("Bleidorn 等人汇总了人格的纵向研究，讨论了稳定与变化如何并存。我们的选择是保留变化的来路。上次的谈话可以帮助手问得具体一点，用户这次的纠正必须能改变回答。","Bleidorn and colleagues reviewed longitudinal evidence of both stability and change. We keep earlier statements so an agent can ask a more specific question. A correction today has to change what it says."),
        paper("https://pubmed.ncbi.nlm.nih.gov/35834197/","Bleidorn et al., 2022")),
      row(t("说想去，后来就去了吗？","Did the plan happen?"),
        t("Sheeran 和 Webb 梳理了意图与行为之间的差距。“工作台我想搬回家”只说明六月的打算。十月的原话“工作台搬回家了”才是本人对结果的描述。","Sheeran and Webb review the gap between intentions and actions. Wanting to take a workbench home is a plan. Only the October message reports that the move happened."),
        paper("https://doi.org/10.1111/spc3.12265","Sheeran & Webb, 2016"))
    ),link(go("#today"),t("试试今天的四种回答 →","Try four replies today →"),"inline"));
  const applicationSources=Object.values(references).map(([source,name])=>paper(source,name));
  const practice=section("practice",t("产品设计","Application design"),t("为什么这四类产品尤其需要长期记忆？","Why these four kinds of applications?"),
    t("在一段长期关系里，人既希望被记得，也需要被允许改变。下面是我们从研究和专业实践中提取的设计思路。","People want both continuity and the freedom to change. These are our design choices, informed by research and professional practice."),
    bibliography(
      row(t("心理咨询，记得来访者怎样才愿意继续说","Counseling · Let the client set the pace"),
        t("Swift 等人汇总了 53 项心理治疗研究，发现照顾来访者偏好与较少中途退出相关。我们把「我停下来时，请给我一点时间」当作一句可调整的偏好。本人随时可以改口。","Swift and colleagues analyzed 53 psychotherapy studies. Accommodating clients’ preferences was associated with fewer dropouts. Our product decision is to make a request like “give me a moment when I go quiet” easy to retrieve and revise."),
        applicationSources[0]+link(go("use-cases/counseling/"),t("咨询案例 →","See the case →"))),
      row(t("倾诉陪伴，分清哪句话值得留下","Listening · Retain only what is useful"),
        t("Collins 讨论了倾听者如何通过语言让对方感到自己被听见。倾诉产品可以只记一句「先听我说完」，让这次的回应符合用户的意愿，事情的经过不用进入长期记忆。","Collins reviews how conversational responses can convey attention. A listening app can keep the instruction “let me finish” and leave the details of a difficult day out of long-term memory."),
        applicationSources[1]+link(go("use-cases/listening/"),t("倾诉案例 →","See the case →"))),
      row(t("AI 教练，按最新约定复盘","Coaching · Review the latest agreement"),
        t("ICF 在教练能力框架中强调与来访者共同确认目标、成功标准，并关注跨会谈的变化。我们的做法是保留两次约定的原话，让用户能检查教练为什么改了下次提问。","ICF’s coaching framework emphasizes agreeing on goals, revisiting measures of success and noticing changes over multiple sessions. Keeping both agreements lets people check why the next question changed."),
        applicationSources[2]+link(go("use-cases/coaching/"),t("教练案例 →","See the case →"))),
      row(t("心灵成长，把经历交还给写下它的人","Personal growth · Leave interpretation to the author"),
        t("McLean 等人提出，个人叙事和自我发展相互影响。我们让成长日记展示相隔几个月的两个时刻。用户可以说「我变了」，也可以说「那天的情况不同」。","McLean and colleagues describe how stories and identity can shape one another. A journal can bring two moments together and leave room for either “I’ve changed” or “That day was different.”"),
        applicationSources[3]+link(go("use-cases/growth/"),t("成长案例 →","See the case →")))
    ),link(go("#stories"),t("试用四个场景 →","Try the four stories →"),"inline"));
  const evidence=section("retrieval",t("AI 研究","AI research"),t("聊天记录还在，AI 就能找到吗？","Can an agent use everything it keeps?"),
    t("我们分开测三件事。能否找回出处，后来的更新有没有生效，缺少依据时会不会停下。","We separate finding a source, honoring a later update and stopping when support is missing."),
    bibliography(
      row(t("长上下文也会漏读","Long prompts can hide important facts"),
        t("Liu 等人改变信息在提示中的位置，发现一些模型更容易漏掉中间的内容。回顾一次变化时，先打开最早的约定和现在的说法。若要解释中间的转折，必须再查当时的原话。","Liu and colleagues found that some models missed details in the middle of a long prompt. To check what you originally asked, open the earliest message on that topic next to the latest one. To explain a turning point, look up the original quotes from that period too."),
        link(go("continuity/")+"#year",t("查阅一年的原话 →","View a year of quotes →"))+paper("https://arxiv.org/abs/2307.03172","Lost in the Middle")),
      row(t("时间和纠正要单独考","Test time and corrections separately"),
        t("LoCoMo 用跨会话对话考察长期理解。LongMemEval 把知识更新、时间推理、拒绝无依据问题等能力分开评估。我们用 LongMemEval 复测来源检索。另用虚构的选择题，检查模型有没有答对。","LoCoMo studies understanding across sessions. LongMemEval evaluates updates, time reasoning, abstention and other abilities separately. We use LongMemEval to check retrieval. A separate fictional test checks model choices and citations."),
        paper("https://arxiv.org/abs/2402.17753","LoCoMo")+paper("https://arxiv.org/abs/2410.10813","LongMemEval")),
      row(t("相关的原话也可能答非所问","A related quote may still miss the answer"),
        t("在 23 道缺少依据的英文留出题上，基础检索每次都给出了相关线索。接入方还要判断这些话能否支持所问的事实。审核时只能选原话编号，也可以一条都不选。","Basic retrieval returned leads for all 23 unsupported English holdout questions. The host still needs to check whether each lead supports an answer. A reviewer selects source positions and can reject all of them."),
        link(go("benchmarks/#answer-check"),t("看模型答错了什么 →","See the local answer test →"))+paper(github+"/blob/v0.6.4/src/agent.ts","review()"))
    ));
  const continuity=section("continuity",t("长期记忆","Long-term memory"),t("用户改了主意，哪些事也要跟着改？","What else needs to change when a goal changes?"),
    t("每篇研究都让我们给产品多出一道题。以下是忆序的工程选择，论文作者没有评测这款产品。","We turned these research questions into checks for Timeply. The implementations are ours. The studies did not evaluate this product."),
    bibliography(
      row(t("同样答应了，过程一样吗？","Two yeses, two different decisions?"),
        t("ES-MemEval 关注分散在多次对话中、随时间变化的个人信息。在我们的案例里，一次答应是因为来不及想，另一次可能是出于愿意。助手能核对当时的约定，只有她自己知道这次是怎么决定的。","ES-MemEval examines personal information scattered across conversations and changing over time. In our example, one yes came before she had a chance to think. Another might be a choice she wanted to make. We show the agreement and ask how it went."),
        link(go("continuity/")+"#year",t("试三种后续 →","Try three continuations →"))+paper("https://arxiv.org/abs/2602.01885","ES-MemEval")),
      row(t("目标改了，明早的提醒呢？","What about tomorrow’s reminder?"),
        t("关于状态依赖的研究提出，原始信息改了，由它推出来的计划仍可能被沿用。忆序让应用在约定上留下来源标记。发出提醒前，按标记复查相关主题的最新原话。内容变了、授权撤了或无法验证，先停下。","Work on state revision highlights plans that outlive the facts behind them. A host can bookmark the sources behind an agreement, then check the latest quote on each subject just before delivery. Changes, lost access or an inconclusive check stop the old prompt."),
        link(go("continuity/")+"#inspect",t("看复核过程 →","Trace the check →"))+paper("https://arxiv.org/abs/2611.02912","Dependency-Aware State Revision")),
      row(t("她说会去，后来去了吗？","She said she would go. Did she?"),
        t("QEMem 研究几条记录放在一起是否足以回答。另一项关于无答案问题的研究提醒我们，换了数据，判断也可能失准。我们单独记录没有后续的提问。能搜出她答应的原话，仍要把接到人这件事留作未知。","QEMem studies whether several records together support an answer. Research on unanswerable questions also finds that results can shift with the dataset. We count questions without evidence separately. An agreement to collect someone leaves the actual pickup unknown."),
        link(go("continuity/")+"#results",t("看测试设计 →","See the test →"))+paper("https://arxiv.org/abs/2610.22668","QEMem")+paper("https://arxiv.org/abs/2608.27924",t("无答案问题研究","Unanswerable questions"))),
      row(t("再让一个模型把关够吗？","Can a second model settle it?"),
        t("我们在本机用 Qwen3 对 420 组问题和候选原话做了对照。要求模型检查直接证据时，132 组缺乏依据的提问中仍有 12 组通过。换成只判断相关性，通过了 17 组。题组含重复故事。我们保留了查阅原话的入口，这个实验模型没有接入默认检索。","In a local diagnostic we gave Qwen3 420 questions and candidate lists. A direct-evidence prompt accepted 12 of 132 unsupported cases. A relevance prompt accepted 17. Some stories repeat. We kept the option to inspect sources and left this experimental model out of default retrieval."),
        link(github+"/tree/codex/initial-release/examples/continuity#local-reader",t("查看对照实验 ↗","Review the experiment ↗"))+paper("https://huggingface.co/Qwen/Qwen3-Reranker-0.6B","Qwen3-Reranker-0.6B"))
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
      row("Claude Code",t("Claude Code 先读简短的记忆入口，细节按需打开。忆序发给模型的是少量完整原话，应用保留编号到原消息的对应关系。","Claude Code starts with a short memory index and reads individual notes on demand. Our packet contains a few whole quotes. The host keeps the mapping to their original messages."),
        paper("https://code.claude.com/docs/en/memory",t("记忆文档","Memory docs"))),
      row("Today",t("Today.ai 把日常经历、关系和持续的目标放在一起。我们关心一个目标如何变成行动，或者被本人搁下。这里的 Today 指 today.ai。","Today.ai connects daily life, relationships and recurring goals. We follow what happened to a plan, including when someone decided to set it aside. This reference is to today.ai."),
        paper("https://today.ai/","Today.ai"))
    ),link(go("compare/"),t("对比六种记忆方案 →","Compare six memory systems →"),"inline"));
  const note=t("这些研究帮助我们提出设计问题。论文作者与所列产品没有为忆序背书。这里的例子是虚构的，不能用来评估心理治疗效果或诊断任何人。","The research informs design decisions. The authors and products do not endorse Timeply. Fictional examples cannot establish therapeutic outcomes or diagnose a person.");
  shell("research/",title,summary,mast(t("设计依据","Research notes"),title,summary)+`<div class="wrap"><nav class="jump">${link("#practice",t("关系类产品","Applications"))}${link("#change",t("人怎样变化","Change"))}${link("#retrieval",t("AI 怎样读","Retrieval"))}${link("#continuity",t("目标变化","Goal changes"))}${link("#products",t("参考产品","Products"))}</nav>${practice}${about}${evidence}${continuity}${models}<p class="study-note">${note}</p></div>`);
}
