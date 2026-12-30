import {deskSection} from "./desk.mjs";
export function migration({base,lang,t,go,link,shell,github,e,section}){
  const file="meetanew-"+lang+".html";
  const title=t("怎样把旧聊天导入 AI 助手？","How to import an agent’s chat history");
  const description=t("忆序可以在本机打开聊天导出 ZIP 或多份编号文件，找回用户原话。按日期和关键词挑选，也能从已有数据库按授权自动迁移。","Open a chat export ZIP, numbered JSON parts or one JSONL file locally. Select original messages by date or keyword. Migrate an approved account history in batches.");
  const hero=`<section class="wrap migrate" id="preview">
    <div>
      <h1>${t("换了助手，<br>以前的对话怎么办？","New assistant.<br>What about the old chats?")}</h1>
      <p class="lead">${t("“我答应主持年会，后来上台了吗？”<br>最关键的一句里，偏偏没有“年会”。","“I agreed to host the party. Did I get on stage?” Try searching for “party”. The line that matters doesn’t use that word.")}</p>
      <p>${t("打开聊天导出包，挑出想带走的原话。也可以授权应用从数据库分批导入。","Open a chat export and choose what to bring along. Developers can also import in batches from an existing database with the user’s permission.")}</p>
      <div class="actions"><a class="button" href="${file}" download>${t("下载离线预览工具","Download offline preview")}</a>${link("#batch",t("接入数据库 ↓","Database import ↓"))}</div>
      <p class="disclosure">${t("下载后可以断网打开。","A self-contained HTML file.")} ${link("#transfer",t("试用步骤 ↓","Walkthrough ↓"),"inline")}</p>
    </div>
    <iframe title="${t("在隔离页面试用导入","Sandboxed local preview")}" id="inspector" referrerpolicy="no-referrer" src="${file}" sandbox="allow-scripts"></iframe>
  </section>`;
  const list=[
    ["ChatGPT",t("打开常见导出 ZIP，或选中 conversations.json、同一批次的连续编号文件。仅检查当前分支的本人文字，跳过旧分支、标记隐藏的内容和附件。","Open a supported ZIP, conversations.json or consecutive numbered parts from a single export. Only text on the active branch is considered. Detached edits, marked hidden content and attachments are excluded."),"https://help.openai.com/en/articles/9106926-transfer-exported-conversations-between-chatgpt-accounts"],
    ["Claude",t("读取带 chat_messages 的导出。保留能确认是本人写的纯文本，跳过有分支歧义的对话。","Reads exports with chat_messages. Only attributable human text qualifies. Ambiguous branches are skipped."),"https://privacy.claude.com/en/articles/9450526-export-your-claude-data"],
    ["Codex",t("由宿主提供带 turns 的 thread/read 结果。只读已完成、非临时对话的单段用户文字。","Supply the thread/read result with turns. Only single text inputs in completed, non-ephemeral turns qualify."),"https://learn.chatgpt.com/docs/app-server"],
    ["Claude Code",t("选定 JSONL 中标有主线的本人文字。工具结果、侧线和框架提示会被过滤。","Choose the JSONL transcript. The importer requires a main-thread user message and filters tools, sidechains and recognized framework prompts."),"https://code.claude.com/docs/en/memory"],
    [t("你自己的产品","Your own product"),t("提供带会话 ID、消息 ID、发言角色、原始时间和正文的 JSON 数组或 JSONL。每份文件只放同一个人的数据。","Send JSON or JSONL with session ID, message ID, role, original time and text. Use one person per file."),github+"/blob/codex/initial-release/docs/import.md"]
  ];
  const formats=section("formats",t("格式","Formats"),t("ChatGPT、Claude、Codex 和 Claude Code 的旧对话，哪些可以导入？","Which chat exports can I import?"),
    t("要把多年前的聊天搬进自己的机器人，先拿到本人授权。用上面的工具打开 ChatGPT 或 Claude 导出文件，检查哪些原话能导入、哪些被跳过。忆序不会登录第三方服务或扫描你的电脑。下表是测试过的格式。","Moving an old chat archive to a new assistant? Supported sources include selected text from ChatGPT and Claude exports. Review skipped messages first. Formats can change. Timeply cannot sign in to another service or scan your files."),
    `<h3 id="archives">${t("ChatGPT 导出的对话分成了几份，怎么选？","How do I select numbered ChatGPT export files?")}</h3>
    <p>${t("同一批次的文件一起选择，工具会按编号核对。两份文件里完全相同的会话只保留一份。发现编号中间有缺口或同一会话出现不同版本，会暂停。工具无法判断最后一份是否漏选，也不能验证文件属于谁。","If an export has several parts, select them together. Exact duplicate conversations count once. A gap between part numbers or competing versions stops the preview. The tool cannot verify ownership or tell if the last part is missing.")}</p>
    <h3>${t("离线预览支持多大的 ZIP？","What is the ZIP data limit for the offline preview?")}</h3>
    <p>${t("限制按对话数据计算。常规 ZIP 支持未压缩或 DEFLATE 的对话 JSON。解压后的对话文件合计最多 32 MiB，最多 64 份。更大的数据库可分批迁移。","The limit applies to conversation data. A standard ZIP may contain up to 64 files and 32 MiB of uncompressed conversation JSON. Stored and DEFLATE entries are supported. Use a batch import for larger histories.")} ${link(github+"/tree/codex/initial-release/examples/import",t("查看文件接入示例","See the file adapter"))}</p>
    <h3>${t("旧聊天里，助手的猜测会被记成我说的话吗？","Will a chatbot’s guesses become part of my profile during migration?")}</h3>
    <p>${t("助手问过「你是不是一直害怕上台？」不等于用户承认自己害怕。导入工具按消息角色跳过助手的问答，只接收能识别为用户发言的文字。如果用户引用了助手的话，或多人共用一个账号，角色标签仍分不出是谁说的。导入前请本人逐条确认。","An assistant asking “Have you always been afraid of public speaking?” is no evidence that you are. The importer skips assistant messages and keeps only text identified as coming from a user. A user may quote the bot or share an account. In those cases, review the originals before saving.")}</p>
    <h3>${t("每种来源会跳过什么？","Which messages are excluded by source?")}</h3>
    <dl class="imports">${list.map(([name,body,url])=>`<div><dt>${link(url,name+" ↗")}</dt><dd>${body}</dd></div>`).join("")}</dl>`);
  const kit=base+"downloads/preview/0.7.0-rc.3/meetanew-import.zip";
  const stable=base+"downloads/v0.6.4/meetanew-import.zip";
  const steps=section("transfer",t("个人选择","Selection"),t("那天晚上，到底是谁上了台？","Who ended up on stage?"),
    t("先在上面打开“谁主持了年会？”。这是一个虚构故事。你也可以选自己的文件。试用只在本机内存中进行。","Try “Who hosted the party?” above. The story is fictional. You can also select a file of your own. The preview runs in browser memory."),
    `<ol class="flow">
      <li><h3>${t("只选前三句","Choose the first three lines")}</h3><p>${t("第四句说的是小杜，先留在原文件里。点进本机试用，搜“年会”。能看到你答应过主持，年会也的确开完了。","Leave the line about Du unchecked. Start the local trial and search for “party”. You’ll see that you agreed to host it and that the party happened.")}</p></li>
      <li><h3>${t("展开前后文","Open the other selection")}</h3><p>${t("“临时停电，我拿着手电在门口领人进场，整晚没上台。”现在能回答你有没有上台。只凭这三句，仍然不知道谁主持了年会。","“The power went out. I guided people in with a flashlight and never got on stage.” You can answer your question now. Those three lines still don’t tell us who hosted.")}</p></li>
      <li><h3>${t("换一个助手试试","Try a second assistant")}</h3><p>${t("核对这三句，确认是同一件事，给模拟账号里的另一个助手看。再撤回共享。它就读不到了。点“清空”或刷新，试用记录随之消失。","Review those lines together and let another assistant on the same simulated account read them. Revoke access and try again. Clear or refresh to remove the trial records.")}</p></li>
    </ol>
    <h3>${t("预览会把整个聊天文件上传到我的正式账号吗？","Does the local preview write to my account?")}</h3>
    <p>${t("不会。试用只在本机内存里处理所选文件。展开时只显示你勾选的前后文，中间可能有遗漏。正式导入要由接入方核对登录身份、目的账号和应用，记录授权与保存期限。","No. The preview runs in browser memory and cannot write to a live account. Nearby selections may have gaps. A real import needs an authenticated person, approved destination apps, recorded consent and a retention period.")}</p>`);
  const code=`const result = await source.importPages(
  cursor => archive.readPage(job.snapshot, cursor),
  {
    revision: job.approvedRevision,
    cursor: job.cursor,
    format: "messages",
    authorize: () => grants.stillValid(job),
    checkpoint: next => jobs.save(job.id, next)
  }
)`;
  const batch=section("batch",t("批量迁移","Backfill"),t("几千条旧聊天，能自动导入吗？","Can I automate a large chat import without a provider login?"),
    t("可以。用用户授权时的账号、数据快照和版本启动任务。每次读取和写入前都要复核。公司已有的登录系统负责认人。","Yes, if you control the archive. Start with a verified account, a snapshot the user approved and the original permission revision. Recheck them before each read and write. This does not sign in to another provider."),
    `<div class="terminal sample"><div class="block-title">TypeScript · ${t("接入示意","Integration sketch")}</div><pre><code>${e(code)}</code></pre></div>
      <h3>${t("聊天记录导入中断，重跑会保存两份吗？","Will restarting a paginated backfill duplicate my chat history?")}</h3>
      <p>${t("只要沿用原来的会话和消息编号，同一条消息就只存一份。我们在 5,000 条测试记录中模拟断线，重启后重复读了 250 条，最后库里仍是 5,000 条。","Importing a chat archive twice stores one copy of each message if the source IDs are stable. To restart an interrupted database import, keep the original conversation and message IDs. In a 5,000-message test we simulated a disconnect and replayed 250 records. The final count was still 5,000.")}</p>
      <p class="outcome">${t("每页单独保存。同一编号的内容变了，整页暂停，先核对来源。用户撤回授权后，旧任务失效。","A page commits as a unit. If the same ID has different content, the whole page stops for review. Revocation invalidates the old job.")} ${link(github+"/blob/v0.6.4/examples/import/backfill.mjs",t("运行断线示例 ↗","Replay the interruption ↗"),"inline")}</p>
      <p class="caution">${t("上面的 archive、grants、jobs 由客户服务端提供。请先生成只含获准记录的固定快照。实时新消息和后台迁移共用稳定的来源编号。","The archive, grants and jobs services belong to the host. Start from an approved, stable snapshot. Use the same source IDs for live writes and migration.")}</p>
      <h3>${t("删掉一句话，再导入旧备份，它会回来吗？","Can an old backup undo a deletion?")}</h3>
      <p>${t("不会，前提是使用原始时间戳和同一个共享空间。删除或撤回会设置时间界限。之后补录时，时间早于或等于这个界限的发言都不能再导入。其他产品尚未导入的旧话也受影响，已经保留的其他记录仍在。请保留来源日期，核对跳过的条数。","The SDK blocks dated imports at or before the last deletion or revocation in that shared space. This also affects older messages from other apps that were never imported. Other retained entries stay available. Keep the original timestamps and review skipped rows.")}</p>
      <h3>${t("换个应用登录，刚导入的记录还在吗？","What happens on the next sign-in?")}</h3>
      <p>${t("下载自检包，在电脑上用虚构账号试一次。四份文件共 5,000 轮，只留用户写的 5,000 条。换到另一个已授权应用，搜“外婆”，能看到坐渡轮的心愿、改坐火车的决定和留下来的两张票。再导一次不会重复。撤回后，即使重新授权，原来那一包也不能把这些话带回来。","Run the offline kit with a fictional account. From four files spanning 5,000 turns it keeps 5,000 user messages. A second authorized app finds Grandma’s ferry plan, the switch to a train and the two tickets she kept. A replay adds no copies. Withdrawal prevents the old archive from restoring those messages, even after a new grant.")}</p>
      <p class="caution">${t("含与本页配套的 0.7.0-rc.3 试用版 SDK 和离线预览。用 Node.js 24 还可以验证三款应用间的原话关联。","Includes matching 0.7.0-rc.3 candidate software and offline previews. With Node.js 24 you can also check three linked messages across apps.")}</p>
      <div class="actions"><a class="button" href="${kit}" download>${t("下载导入自检包","Download the import kit")}</a>${link(kit+".sha256",t("核对 SHA-256","Check SHA-256"))}</div>
      <div class="actions">${link(stable,t("旧版自检包 0.6.4","Stable 0.6.4 kit"))}${link(stable+".sha256",t("旧版校验值","Stable checksum"))}</div>
      <div class="actions">${link(github+"/tree/codex/initial-release/examples/import",t("运行示例 ↗","Run the examples ↗"))}${link(github+"/blob/codex/initial-release/docs/import.md",t("输入格式与错误处理 ↗","Format and errors ↗"))}</div>`,
    link(go("guide/#account"),t("同一账号怎样跨应用共享 →","Linking apps to one account →"),"inline"));
  const preview=base+"downloads/preview/0.7.0-rc.3/";
  const growth=section("growth",t("复测","Replay"),t("每天更新记忆，和年底一次性导入全部聊天，检索结果一样吗？","Does updating AI memory after every chat match a single import?"),
    t("用试验版的逐条索引，60 问的结果和顺序都一致。我们把三款应用里同一人的 5,000 条虚构发言按原顺序写了两遍。一遍集中建索引。另一遍每写一句就更新索引，中间关库重开 22 次。","The experimental streaming index gave identical results on 60 questions. We used the same 5,000 fictional messages across three apps, in the same order. We built one index in bulk and one a message at a time, reopening the database 22 times."),
    `<h3>${t("第 1,000 条和第 5,000 条时，分别问同样的 60 个问题","We asked the same 60 questions at 1,000 and 5,000 messages")}</h3>
    <p>${t("两次检查，看的都是前五条。48 道问到前后变化的题，第一次只找齐 16 道，第二次只找齐 12 道。另外 12 道根本没说过的事，次次都有相似结果。","With the optional streaming index, the first five results were identical in order for every question at both checkpoints. For the 48 questions about a change, both messages appeared 16 times at 1,000 and 12 times at 5,000. All 12 questions about things never mentioned still returned leads.")}</p>
    <h3>${t("点开搜索结果后，下一句就一定是紧跟着说的吗？","Can the next message explain an earlier promise?")}</h3>
    <p>${t("不一定。导出时可能漏掉一句，得回原应用核对。另一组 48 问，每次最多打开 8 条原话。如果转折就在下一句，每段对话只取一句，前因后果只找齐 2 次。允许取两句，找齐 17 次。查 4 条线索，再请原应用核对每条后面的发言，找齐 34 次。把转折移到另一次对话，三种办法分别找齐 17、17、6 次。","In a separate test of 48 questions, we allowed eight reads per question. When the update came right after a clue, one result per conversation found both messages twice. Two results per conversation found 17 pairs. Four hits plus up to four verified follow-ups found 34. When the update came in a different conversation, the counts were 17, 17 and 6.")}</p>
    <p class="outcome">${t("原应用能核实顺序，才展示下一句。对话中断、记录缺失或授权失效就停下。两句话挨在一起，未必说的是同一件事。","Only a trusted source app can establish what came next. A gap or a withdrawn grant stops the lookup. Even consecutive lines can be about different things.")}</p>
    <h3 id="resume-index">${t("存了 5,000 条发言，隔天再开要重新算向量吗？","Must all 5,000 messages be encoded again after a restart?")}</h3>
    <p>${t("不用每次都重算。把索引快照加密保存，重开时核对登录、授权范围和编码器版本。测试中，恢复 5,000 条消息的索引，读取旧原文 0 条。换模型、授权改变或没有可用快照时，可能要重新建索引。","A saved encrypted index can be restored after verifying the login, permissions and encoder version. Restoring the 5,000-message index read zero old messages in this test. Missing snapshots, different models or new permissions may require rebuilding it.")}</p>
    <h3>${t("在电脑上查五千条，需要多少时间、空间和 token？","What do 5,000 messages cost to search?")}</h3>
    <p>${t("Apple M2 本机，逐条写入 5,000 条中文短消息。数据库连同索引约 1.98–1.99 MB，其中索引内容 722,096 字节。另需 BGE 模型和分词器约 24.45 MB。预热后一次查询中位 4.69–5.19 毫秒。只看原话，发给对话模型的 token 是 0。本地编码仍有计算开销。","On an Apple M2 the database of 5,000 short Chinese messages grew to 1.98–1.99 MB, including 722,096 bytes of index data. The BGE model and tokenizer took another 24.45 MB. Median warm search took 4.69–5.19 ms. Viewing the originals sends zero tokens to a chat model. Local encoding still takes work.")}</p>
    <p class="caution">${t("0.7.0-rc.3 试用版。本机三次运行，模拟登录。只测查找，没有生成回答或测量手机性能。","Candidate 0.7.0-rc.3. Three local runs with simulated sign-ins. Retrieval only. No generated answers or phone measurements.")}</p>
    <div class="actions">${link(github+"/blob/codex/initial-release/docs/growth.md",t("阅读测试方法和漏查原因","Methods and misses"))}${link(base+"benchmarks/growth.json",t("查看数据 JSON","Read the data"))}</div>
    <div class="actions">${link(preview+"here-evidence-memory-0.7.0-rc.3.tgz",t("下载 0.7.0-rc.3 试用版","Download 0.7.0-rc.3"))}${link(preview+"SHA256SUMS.txt","SHA-256")}</div>`,
    link(go("tonight/#tokens"),t("要把两句一起发给模型，需要多少 token？ →","What if the model needs both quotes? →"),"inline"));
  shell("import/",title,description,hero+`<div class="wrap">${steps}${deskSection({lang,t,go,section,link,e})}${formats}${batch}${growth}</div>`);
}
