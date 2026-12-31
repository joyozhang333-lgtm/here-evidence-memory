import {myStory} from "./mine.mjs";
import {illustrateLinks} from "./links.mjs";
export { explain };
function explain({t,lang,routes,shell,mast,more,github,link,release,e}){
  const src=github+"/blob/v0.6.4/";
  const example=github+"/tree/v0.6.4/examples/";
  function page(path,section,title,summary,blocks){
    const {go}=routes(path);
    const nav=`<nav class="jump" aria-label="${t("本页内容","On this page")}">${blocks.map(([id,label])=>link("#"+id,label)).join("")}</nav>`;
    shell(path,title,summary,mast(section,title,summary,"")+`<div class="wrap">${nav}`+
      blocks.map(([id,,heading,body])=>`<section class="flat paper" id="${id}"><h2>${heading}</h2><div>${body}</div></section>`).join("")+
      more(go)+"</div>");
  }
  const para=(...texts)=>texts.map(s=>`<p>${s}</p>`).join("");
  const snippet=(title,id,code)=>`<div class="terminal sample"><div class="block-title">${title}<button class="copy" data-copy="${id}" hidden>${t("复制","Copy")}</button></div><pre><code id="${id}">${e(code)}</code></pre></div>`;
  const {go}=routes("how-it-works/");
  page("how-it-works/",t("工作原理","How it works"),t("聊了几千轮，助手怎么找回一句话？","How does an agent find one sentence in thousands of turns?"),
    t("忆序把获准保留的原话存在应用自己的数据库里。每次对话，只挑出与眼前问题有关的几句，连同出处交给助手。","Timeply keeps approved statements in your application’s store. For each conversation, it selects relevant words and their sources for the agent."),[
      ["architecture",t("技术架构","Architecture"),t("一次检索，四个决定","Four decisions behind a lookup"),
        `<div class="pipeline" aria-label="${t("从写入到显示","From storage to display")}">
           ${[
             ["01","remember()",t("原话入库","Store")],
             ["02","trail() / trace()",t("寻找前后文","Retrieve")],
             ["03","packet()",t("限制输入","Budget")],
             ["04","isCurrent()",t("发送前复核","Recheck")]
           ].map(([n,id,name])=>`<div><small>${n}</small><b>${name}</b><code>${id}</code></div>`).join("")}
         </div>`+
        para(t("这套 TypeScript SDK 把用户授权、原文检索和模型生成分开。应用持有账号与存储，选择向模型开放哪些原话。相同的记忆可以配合不同模型使用。","The TypeScript SDK separates consent and retrieval from generation. The host owns authentication and storage. It chooses which sources, if any, go to a model and can change models without rebuilding a profile."))+
        `<ol class="method-notes">${[
          [t("先确定能查哪一段历史","Scope the history before retrieval"),
            t("由服务端核验 tenantId、userId、space 和 product。只写入本人授权的发言，保留时间、会话与轮次。可选的 SQLite 适配器用 AES-256-GCM 加密记录和授权策略，应用负责保管密钥。","Bind tenantId, userId, space and product on the server. Save approved words with time, session and turn. The optional SQLite adapter encrypts records and policies with AES-256-GCM. The application manages the key."),"docs/sqlite.md"],
          [t("新话题按词查，已确认的事按时间查","Find a new lead or follow a confirmed topic"),
            t("检索会结合消息和会话两层的 BM25 分数。trail() 从命中的原话提取短语，再查另一端的记录。如果应用已确认两段话讲的是同一件事，trace() 可以沿 factKey 按日期取回前后版本。","Rank candidate messages with BM25 at both message and session level. trail() follows phrases in the first match. When the host has confirmed that two statements belong together, trace() follows that factKey over time."),"src/retrieval.ts"],
          [t("读取预算和模型输入分开算","Measure source reads and prompt tokens separately"),
            t("maxReads 控制读取原文的次数。packet() 组合选中的引文、日期和引用编号。传入模型对应的分词器后，用 maxTokens 限制这部分输入。用户自己查原话时，可以完全跳过模型调用。","maxReads limits reads of original messages. packet() assembles quotes, dates and references. Pass the model’s tokenizer to apply maxTokens to that payload. An owner opening a quote does not need to call a model."),"src/packet.ts"],
          [t("回答发出去之前，再检查一次","What if someone changes their mind halfway through a reply?"),
            t("应用在生成后复查当前登录，并用 isCurrent() 核对原始读取结果。用户已撤回或更新时，丢弃未发送的草稿，按新权限重新查。要避免流式回复先发出旧内容，先缓冲，再复核。","Buffer the answer. Before sending it, verify the current login and permission, then call isCurrent() on the original receipt. Discard a stale draft when the person corrects the record. A message already sent can’t be taken back."),"docs/agent.md"]
        ].map(([h,p,ref])=>`<li><h3>${h}</h3><p>${p}</p>${link(src+ref,t("查看实现 ↗","Implementation ↗"),"inline")}</li>`).join("")}</ol>
         <div class="sources">${link(go("#method"),t("查看 5,000 条检索演示 →","See the 5,000-message visualization →"))}${link(go("guide/#local"),t("运行示例 →","Run the example →"))}</div>`],
      ["purpose",t("为什么需要","Why"),t("把所有聊天都交给模型，会怎样？","Why not send the entire conversation?"),
        para(t("三月说“不讲了”，九月说“决定去讲”。只看三月，会误以为她一直不想讲。只看九月，又不知道她当初为什么犹豫。把半年聊天全发过去，里面还夹着许多和读书会无关的事。","In March she declined. In September she decided to speak. March alone misses the decision. September alone misses her hesitation. Six months of chat also contains personal details unrelated to the talk."),
          t("应用可以只保留她同意留下的几句。问到读书会时，把这几句按时间排好。决定去讲和已经讲完，仍然是两件事。","Keep the entries she chose. Bring them back in time order when the book club comes up. Wanting to speak, deciding to speak and actually going through with it are different. If there is no evidence the talk happened, ask."))+link(go("#timeline"),t("回到读书会的三次谈话 →","See the three conversations →"),"inline")],
      ["trail",t("找线索","Following clues"),t("从一把钥匙找到一只闹钟","From a set of keys to a clock"),
        para(t("先让 trail() 在已授权的发言里找与这次输入吻合的原话。六月那句里有“钥匙”。接着从这一句里选出较有辨识度的词组，再找共享这些词组的原话。","The first pass of trail() looks for a distinct match among authorized turns. June’s message mentions the keys. The next pass searches for phrases shared with that message."),
          t("“修表铺”在六月和二月出现过。“工作台”同时出现在六月和十月。每条连接都能指出具体的字词，无需提前标记话题。换一种说法可能找不到，同一个词也可能说的是另一件事。","June shares “repair shop” with February and “workbench” with October. You can inspect each shared phrase. No topic tags are needed. Paraphrases can still be missed and identical words may refer to different things."),
          t("如果同一条线索既像自家的修表铺，又像隔壁的店，助手应该先问“你说的是哪一把钥匙？”两件事可以都留着，等本人确认再连起来。首页用 SDK 实际查找和撤权，回复为示例。","If the same clue fits two places, ask “Do you mean the keys to your shop or the one next door?” Keep both stories separate until the person confirms a link. The homepage replies are written examples. The SDK runs the search and permission changes."))+
        snippet("TypeScript","trail-example",t('const clues = tutor.trail("今天，我把店里的钥匙交了。")','const clues = tutor.trail("I handed back the keys today.")')+'\nif (tutor.isCurrent(clues)) {\n  const { evidence, links, reason } = clues\n}')+
        `<div class="sources">${link(go("#sources"),t("试一试 →","Try it →"))}${link(src+"src/trail.ts",t("查找源码 ↗","Source code ↗"))}${link(go("research/"),t("为什么仍然要听她自己说？","Why ask again?"))}</div>`],
      ["flow",t("存和取","Storage"),t("一次提问，经过哪几步？","Where does a question go?"),
        `<ol class="flow">${[
          [t("先确认是谁","Verify identity"),t("服务端核对登录账号、应用和共享空间。不同账号分开。没有授权的内容不会交给排序函数。","The server binds the signed-in user, app and space. Unauthorized records never reach the scoring function.")],
          [t("回到原话核对","Can I inspect the source of a claim?"),t("用户对回答有疑问时，应用可以让本人查看引用的原话、日期和来源应用，再回到那次会话里的具体一轮。","Yes. Inspect the original quote, its date, source app and conversation. The host can take the person back to that turn if they challenge what the assistant said.")],
          [t("查后来有没有变化","Look for updates"),t("同一个话题可以有固定编号。凭三月的关键词找到一条记录后，沿着编号往后查。即使九月那句话没重复关键词，也能一起带回来。","An intention in March and a decision in September may use completely different words. Connect them with a shared topic key so the earlier clue also finds the later choice.")],
          [t("发出前再核对","Check before sending"),t("用户可能刚改口、删除记录或关闭共享。应用再查一次当前登录和记忆是否有效，失效就丢弃旧回答。","A person can correct or remove a record or revoke access during generation. Verify the login and the retrieval again. Discard stale replies.")]
        ].map(([title,body])=>`<li><h3>${title}</h3><p>${body}</p></li>`).join("")}</ol>`],
      ["links",t("旧对话","Older visits"),t("当初没做标记，还能找回来吗？","What if nobody linked the original visits?"),illustrateLinks(t)],
      ["change-of-mind",t("改主意","Revisions"),t("后来不想去了，要删掉原来的打算吗？","If I change my mind, do I have to erase the old plan?"),
        para(t("去年 11 月，她在日记里写“我想去外地工作，离家远一点也行。”今年 3 月，她告诉陪伴助手“我决定留在这儿，接下了店长的工作。”",
               "In November she wrote, “I’d move away for a job.” In March she told a companion, “I’ve decided to stay. I accepted the manager’s job here.”"),
             t("如果她愿意保留这两次谈话，就让每句话都有自己的出处。日记和陪伴助手各自记录日期、会话和原话编号。等她确认两段话谈的是同一个选择，再把它们连起来。",
               "With her permission, keep both statements with their own date, app, conversation and message ID. Connect them after she confirms they describe the same choice."),
             t("问“当初怎么想的”，可以打开去年的日记。问“最后怎么选的”，看三月的决定。今天她又点开一份外地职位，先听听她看中了什么。",
               "To revisit the first idea, open the journal. For her last decision, show the March update. If she’s looking at a new job today, ask what interests her about it."))+
        link(go("benchmarks/#answer-check"),t("同一件事，试着换个时间问 →","Try asking about a different time →"),"inline")
      ],
      ["source",t("原话与推断","Interpretation"),t("怎么区分当时的感受和现在的情况？","Does an old feeling still apply?"),
        para(t("“我一上台就紧张”是一句带日期的自述。应用可以据此问一句“上次说起提问环节时，你挺紧张的。后来怎么样？”把她写成一个永远害怕发言的人，就超出了原话。","“I get nervous on stage” is a dated report. It can help an agent ask how the questions went. It cannot establish that someone will always be afraid of speaking."),
        t("本地规则能初步区分偏好、决定、感受、自我描述、反思和经历。遇到转述、犹豫、时间冲突或多句话混在一起，系统会建议核实。规则可能看错，应用应允许用户查看、更正或删除原话。","Local rules distinguish some preferences, decisions, feelings, self-descriptions, reflections and events. They flag reported speech, uncertainty, ties and mixed statements for confirmation. Rules can misread a sentence. Let people inspect, correct or remove their words.")),
      ],
      ["stack",t("技术栈","Stack"),t("开发者要准备什么？","What does the app need?"),
        para(t("核心用 TypeScript 编写，提供 ESM 和 CommonJS。默认在本地运行，无需模型、向量库或网络。浏览器和内存示例在进程结束后会丢失。","The TypeScript core ships as ESM and CommonJS. Its default search needs no model, vector database or network. The in-memory demos do not survive a restart."),
        t("要跨设备登录，应用后端需要共用一份持久化存储。单机可用内置的加密 SQLite 适配器。多台服务器可按 MemoryStore 接口实现自己的数据库适配器，保证授权检查和写入在同一笔事务里完成。","For cross-device use, connect your backend to one persistent store. A single host can use the encrypted SQLite adapter. For multiple servers, implement MemoryStore with an atomic policy check and write in your database."),
        t("SQLite 适配器需要支持 node:sqlite 的 Node.js 22.13 或更高版本。新库可选紧凑格式。按话题编号可直接找记录。没有编号时，可以在后台用 indexHistory() 为各来源建加密的词索引。条件不适用时仍会遍历已授权记录。","The SQLite adapter needs Node.js 22.13+ with node:sqlite. New stores can opt in to compact layout. Known topics support direct lookup. For other searches, indexHistory() can build an encrypted directory per source. Unsupported conditions fall back to scanning permitted rows."))+
        `<div class="sources">${link(src+"src/retrieval.ts",t("排序源码 ↗","Ranking code ↗"))}${link(src+"src/trace.ts",t("变化判断源码 ↗","Timeline code ↗"))}${link(go("guide/"),t("接入指南 →","Quickstart →"))}</div>`
      ],
      ["erase",t("删除","Deletion"),t("不想让助手再提这件事呢？","What if the person wants it forgotten?"),
        para(t("私密对话从一开始就跳过读写。只想删一句，可以按来源删除。如果整件事都要忘掉，可以在核实本人身份后，删除这个共享空间下同一话题编号的所有记录。没有标上这组编号的其他说法，要另外检查。","Skip reads and writes for private conversations. Delete a single turn by source, or let the verified owner remove all entries with a given topic key from a space. Untagged references require separate review."),
        t("关闭某款应用的共享会清掉它贡献的记录。已发给模型的内容、原产品里的聊天和备份要分别处理。","Revoking an app deletes the records it contributed. Copies already sent to a model, source transcripts and backups need separate handling."))+
        link(go("learning/"),t("模型训练和个人记忆是什么关系？ →","How do memory and training differ? →"),"inline")
      ]
    ]);
  page("learning/",t("记忆与训练","Learning"),t("记住一个人，需要重新训练模型吗？","Do you need to retrain a model to remember a person?"),
    t("不用。原话放在本人授权的数据库里，模型换了也能查。我们另外训练了检索程序，测试它能不能分清我和家人的经历。","Timeply keeps long-term memory in an authorized store without changing the language model’s weights. We trained a separate search step to help distinguish the speaker’s experience from a relative’s."),[
      ["continuity",t("延续","Continuity"),t("更换模型服务商，以前的原话还在吗？","Will I lose my history if I switch model providers?"),
        para(t("换掉聊天模型，以前留下的那段话仍在应用自己的数据库里。应用核验同一账号、同一空间和当前授权后，用原来的密钥就能读到它。更换检索用的向量模型时，通常要重建索引。","Changing the chat model leaves your history in the app’s own database. The app verifies your account, space and current permissions, then uses its key to reopen the original words. Switching embedding models usually requires rebuilding the search index."),
          t("如果只存了“她喜欢独处”这一句总结，换个模型也看不到细节。保存“这周想自己待一会儿”的原话和日期，下一次就知道这句话说的是哪一周。","A summary such as “she likes solitude” loses the timing. The dated words “I’d like some time alone this week” keep that context intact."))],
      ["update",t("更新","Updates"),t("过去的理解，怎么帮助今天的谈话？","How can the past help without defining the present?"),
        para(t("“上学时，我在班里很内向。”旧会谈里这句话有时间、有场合。如果把它存成性格标签，今天他主动报名主持年会时，助手可能还在劝他别勉强自己。更值得问的是，“这次你为什么想上台？”","“I was shy in school.” That quote belongs to a time and a place. Turn it into a personality label and an assistant might try to talk the person out of hosting a meeting today. A better question is “What made you want to host this time?”"),
          t("对明确的偏好和决定，应用可以给多次说法同一个编号。今天的回答如果又变了，就按今天的说法更新。没有把握时，只在和眼前话题有关的情况下轻轻确认一次。","A stable key links successive versions of an explicit preference or decision. A correction today becomes a new record. Ask for an update only if it matters to this conversation."))],
      ["mine",t("谁的经历","Whose experience"),t("问的是我，怎么找到了姐姐的事？","I asked about my visit. Why did my sister’s come up?"),
        myStory({t,e,github,link,prefix:routes("learning/").prefix})],
      ["train",t("训练","Training"),t("我说过的话，会被拿去更新模型参数吗？","Does changing a saved preference retrain the language model?"),
        para(t("忆序不会拿个人原话训练聊天模型。个人记忆单独存放，本人随时能修改或撤回。另一部分是检索排序，可以用公开样本微调。给定一个问题和几次相似的谈话，模型学习哪种线索更有用。输入包括原句匹配、整段会话匹配、问题覆盖程度和可选的语义相似度。模型只需要学会给这些线索分配权重。","No. Timeply stores a preference in a database. People can correct or remove their messages without retraining the language model. Permission to keep a conversation is separate from consent to use it as training data. No model updates are needed to remember someone. We fit a small search ranker to improve retrieval. Given a question and several plausible sessions, it learns how much to weight the passage, the session, query coverage and optional semantic similarity."),
          t("实验使用 LongMemEval-S 的公开样本。先固定开发集和保留集，再用开发集的相关会话和易混淆会话做成配对。模型学到的是四个数。个人的日记、咨询记录和在线演示输入均未用来训练。","The experiment uses public LongMemEval-S data. We fixed a development split and a held-out split, then paired relevant and easily confused sessions in the development split. The ranker learns four numbers. No private journals, counseling records or live demo entries were used."),
          t("如果一款产品想改进回答风格，可以另外设计合成对话，让评审者检查它有没有乱猜、遗漏更正、反复追问。用户同意助手记一件事，不能据此认定他也同意用这段话训练。","To improve conversational behavior, use separate synthetic scenarios and review for guessing, missing corrections and repetitive follow-ups. A choice to save a memory does not grant permission to train on it."))+
        `<div class="sources">${link(go("benchmarks/"),t("查看实验 →","Experiments →"))}${link(src+"scripts/eval/longmemeval.mjs",t("训练脚本 ↗","Fitting code ↗"))}${link("https://arxiv.org/abs/2410.10813","LongMemEval ↗")}</div>`],
      ["limits",t("边界","Limits"),t("一年前的原文还在，助手为什么还会答错？","Why did the assistant get it wrong when last year’s message is still there?"),
        para(t("检索能查到正确原文，回答仍可能答非所问。比如找到了以前的打算，却漏掉了后来的更正。我们把相关原话直接给一个小模型，24 道中文选择题，它答对 16 道，选错 2 道，另外 6 道放弃作答。","Check the search results, look for a later correction, then check how the agent read the words. Given the relevant quotes, a small model answered 16 of 24 Chinese multiple-choice questions correctly, chose incorrectly twice and abstained six times."),
          t("用户提过“我买了两张票”，助手可以核对购票数量。要回答“最后谁和我一起去的”，还缺一条证据。","The words “I bought two tickets” can establish a quantity. They cannot tell you who eventually went."),
          t("接入方可以让本地模型或人工再核对候选原话。系统只接受所选记录的编号，无法把模型编写的文字当成用户原话。核对也可能出错。没有依据时，应明确说还不知道。","A local model or a human can review the retrieved passages. The SDK accepts only indexes into those passages, never a new quote written by the reviewer. The reviewer can still be wrong. Leave unsupported questions open."))+
        link(go("benchmarks/#answer-check"),t("看模型读错了什么 →","Inspect the reading test →"),"inline")]
    ]);
  page("mcp/",t("接入指南","Integration"),t("让其他 Agent 通过 MCP 查询记忆","Connect another agent over MCP"),
    t("支持 MCP 的客户端可以调用一个只读工具，查询同一个人以前说过的话。应用负责登录、授权和写入。示例只使用虚构的读书会对话。","An MCP client can use one read-only tool to look up earlier statements. The host app controls login, consent and writes. Try the fictional book club example locally."),[
      ["install",t("安装","Install"),t("先运行示例","Run the example"),
        para(t("需要 Git、Node.js 20 及以上版本和 npm。以下命令会构建记忆库，并用独立客户端启动和测试 MCP 服务。","Use Git, Node.js 20+ and npm. These commands build the library and test the server from a separate client."))+
        snippet("Shell","setup-mcp",`git clone --branch v0.6.4 ${github}.git
cd here-evidence-memory
npm ci --ignore-scripts
npm run build
cd examples/mcp
npm ci --ignore-scripts
npm test
node -p "require('node:path').resolve('demo.mjs')"` )],
      ["connect",t("连接","Connect"),t("在客户端里添加本地服务","Register a local server"),
        para(t("最后一行打印脚本的绝对路径。选择支持标准输入输出的 MCP 客户端，命令填 node，参数填这个路径。支持 mcpServers 配置的客户端可以参考下面的格式。","The last line prints the script’s absolute path. In an MCP client that supports stdio, set the command to node and the argument to that path. Clients with mcpServers configuration can use this format."))+
        snippet("JSON","mcp-json",JSON.stringify({mcpServers:{"here-memory":{command:"node",args:["/absolute/path/to/here-evidence-memory/examples/mcp/demo.mjs"]}}},null,2))+
        para(t("把路径换成刚才的输出。连接后，请 Agent 用 trace_memory 查询“读书会”。应返回三句带编号、日期和使用提示的原话。","Replace the path with the printed value. Ask the agent to call trace_memory with “book club”. Look for three numbered, dated quotes with usage guidance."))],
      ["clients",t("客户端","Clients"),t("Codex 和 Claude Code 怎么接入？","How do I connect Codex or Claude Code?"),
        para(t("在上面的 examples/mcp 目录里，按你使用的客户端选一条注册命令。下面用 timeply 作为本机的服务名，已接入的项目可以沿用原来的名称。以下命令只连接六条虚构发言，不会读取电脑上的聊天记录。","From examples/mcp, use the registration line for your client. Use an available server name such as timeply. Existing registrations keep their names. This connects to six fictional messages only. It never reads chats on your computer."))+
        snippet("Codex","codex-mcp",'codex mcp add timeply -- node "$PWD/demo.mjs"')+
        snippet("Claude Code","claude-mcp",'claude mcp add --transport stdio --scope local timeply -- node "$PWD/demo.mjs"')+
        para(t("Codex 默认按用户注册。Claude Code 的 local 限于当前项目，需要在该项目打开客户端。想从另一个目录使用时，请把参数替换成演示脚本的绝对路径，再从目标项目注册。","Codex registers the server for this user. Claude Code’s local scope applies to the current project. To run from a different project, register there with the script’s absolute path."),t("试完可以移除对应的服务。","Remove the matching registration when you’re done."))+
        snippet("Codex","codex-remove","codex mcp remove timeply")+
        snippet("Claude Code","claude-remove","claude mcp remove --scope local timeply")],
      ["host",t("正式接入","Production"),t("MCP 能替另一个用户开启记忆吗？","Can an MCP client enable memory for another user?"),
        para(t("不能。这个 MCP 工具只有读取权限。演示脚本只连接虚构账号。正式接入时，由服务端为每个已验证的会话创建一个独立服务，绑定该用户的读取入口。每次请求都要确认登录仍有效，并由用户或应用确认是否允许这次查询。","No. The MCP tool is read-only. It cannot change user IDs or grant access. The demo has no connection to real accounts. In production, create a server for each verified session. Bind the reader to the signed-in person, check the session on each request and require approval for that lookup."),
          t("工具默认最多读取 512 条记录，每次发给模型的记忆最多 512 字节。后台可另设 token 限制。来源编号由服务端保管。模型只能传入问题，不能切换账号、开启共享、写入或删除。对话发言由原产品在用户同意后写入。更换账号时关闭旧服务。原话一旦交给客户端，SDK 就无法撤回它。","The default tool limits reads to 512 records and the memory payload to 512 bytes. The host can set a separate token budget and keep source IDs on the server. The tool accepts a question only. It cannot switch accounts, grant access, write or erase memories. The source application writes user-approved turns. Close the old server on logout. Data already returned to the client cannot be recalled."))+
        `<div class="sources">${link(example+"mcp",t("完整示例 ↗","Full example ↗"))}${link(go("guide/"),t("直接使用 TypeScript →","Use TypeScript directly →"))}${link("https://modelcontextprotocol.io/docs/develop/build-server",t("MCP 官方文档 ↗","MCP documentation ↗"))}</div>`]
    ]);
}
