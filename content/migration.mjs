import {deskSection} from "./desk.mjs";
export function migration({base,lang,t,go,link,shell,github,e,section}){
  const file="meetanew-"+lang+".html";
  const title=t("怎样把旧聊天导入 AI 助手？","How to import an agent’s chat history");
  const description=t("知今可以在本机打开聊天导出 ZIP 或多份编号文件，找回用户原话。按日期和关键词挑选，也能从已有数据库按授权自动迁移。","Open a chat export ZIP, numbered JSON parts or one JSONL file locally. Select original messages by date or keyword. Migrate an approved account history in batches.");
  const hero=`<section class="wrap migrate" id="preview">
    <div>
      <h1>${t("换了助手，<br>以前的对话怎么办？","New assistant.<br>What about the old chats?")}</h1>
      <p class="lead">${t("打开一份聊天导出包。知今把你说过的话按时间排好。输入“外婆”，就能挑出想带到新助手的那几段。","Open a chat export. MeetAnew puts your words in order. Type “Grandma” and pick the messages you want to bring along.")}</p>
      <p>${t("如果你在开发一款产品，拿到用户授权后，也可以从自己的数据库分批自动导入。","Building a product? With permission, you can also import in batches directly from your own database.")}</p>
      <div class="actions"><a class="button" href="${file}" download>${t("下载离线预览工具","Download offline preview")}</a>${link("#batch",t("接入数据库 ↓","Database import ↓"))}</div>
      <p class="disclosure">${t("这是一个独立的 HTML 文件。下载后可以断网打开。","One self-contained HTML file. You can open it offline.")}</p>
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
    t("先用上面的工具打开文件。能导入的原话会按日期列出来，跳过的消息会显示原因。知今不会登录第三方服务或扫描你的电脑。下表列出已测试的格式，其他版本可能有差异。","These are tested text subsets. Export formats can change. MeetAnew doesn’t sign in to a service, ask for a password or scan your files."),
    `<h3 id="archives">${t("ChatGPT 导出的对话分成了几份，怎么选？","How do I select numbered ChatGPT export files?")}</h3>
    <p>${t("同一批次的文件一起选择，工具会按编号核对。两份文件里完全相同的会话只保留一份。发现编号中间有缺口或同一会话出现不同版本，会暂停。工具无法判断最后一份是否漏选，也不能验证文件属于谁。","If an export has several parts, select them together. Exact duplicate conversations count once. A gap between part numbers or competing versions stops the preview. The tool cannot verify ownership or tell if the last part is missing.")}</p>
    <h3>${t("离线预览支持多大的 ZIP？","What is the ZIP data limit for the offline preview?")}</h3>
    <p>${t("限制按对话数据计算。常规 ZIP 支持未压缩或 DEFLATE 的对话 JSON。解压后的对话文件合计最多 32 MiB，最多 64 份。更大的数据库可分批迁移。","The limit applies to conversation data. A standard ZIP may contain up to 64 files and 32 MiB of uncompressed conversation JSON. Stored and DEFLATE entries are supported. Use a batch import for larger histories.")} ${link(github+"/tree/codex/initial-release/examples/import",t("查看文件接入示例","See the file adapter"))}</p>
    <h3>${t("每种来源会跳过什么？","Which messages are excluded by source?")}</h3>
    <dl class="imports">${list.map(([name,body,url])=>`<div><dt>${link(url,name+" ↗")}</dt><dd>${body}</dd></div>`).join("")}</dl>`);
  const kit=base+"downloads/preview/meetanew-import.zip";
  const stable=base+"downloads/v0.6.4/meetanew-import.zip";
  const steps=section("transfer",t("个人选择","Selection"),t("文件选好了，谁能看到？","Who can see my file?"),
    t("网页里的试用只在本机内存里运行。它不会把任何记录写进你的正式账号。","The preview runs in your browser’s memory. It cannot write to a live account."),
    `<ol class="flow">
      <li><h3>${t("先看跳过了什么","Review excluded turns")}</h3><p>${t("示例把五条消息放在两份文件中。跳过一条助手回复和一条标为私密的发言。剩下三条由你决定。","The example spans five messages in two files. The assistant’s reply and one private message are excluded. You decide which of the other three to keep.")}</p></li>
      <li><h3>${t("试着只留下第二句","Keep only the second line")}</h3><p>${t("勾选改坐火车那句，搜索「外婆」。这次能找到改乘火车的决定，找不到另外两条原话。","Select the switch to the train, then search for “Grandma”. You can retrieve that change of plan, but the other two lines stay out.")}</p></li>
      <li><h3>${t("在自己的产品里完成迁移","Finish inside your product")}</h3><p>${t("试用结束后点「清空」。正式迁移由接入方核验身份、选定账号和应用、记录授权、设置保存期限。","Clear the preview when done. The integrating app needs to verify the person, destination account and apps, record permission and set retention.")}</p></li>
    </ol>`);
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
  const batch=section("batch",t("批量迁移","Backfill"),t("几千条记录，能自动导入吗？","Can I automate a large import?"),
    t("可以。用用户授权时的账号、数据快照和版本启动任务。每次读取和写入前都要复核。公司已有的登录系统负责认人。","Yes. Start from a verified person, an approved snapshot and the original permission revision. Check again before each read and write. Your login system verifies who is who."),
    `<div class="terminal sample"><div class="block-title">TypeScript · ${t("接入示意","Integration sketch")}</div><pre><code>${e(code)}</code></pre></div>
      <h3>${t("聊天记录导入中断，重跑会保存两份吗？","Will a restarted import duplicate my messages?")}</h3>
      <p>${t("只要沿用原来的会话和消息编号，同一条消息就只存一份。我们在 5,000 条测试记录中模拟断线，重启后重复读了 250 条，最后库里仍是 5,000 条。","Keep stable conversation and message IDs. In the 5,000-message demo we simulated a disconnect and replayed 250 records. The final count was still 5,000.")}</p>
      <p class="outcome">${t("每页单独保存。同一编号的内容变了，整页暂停，先核对来源。用户撤回授权后，旧任务失效。","A page commits as a unit. If the same ID has different content, the whole page stops for review. Revocation invalidates the old job.")} ${link(github+"/blob/v0.6.4/examples/import/backfill.mjs",t("运行断线示例 ↗","Replay the interruption ↗"),"inline")}</p>
      <p class="caution">${t("上面的 archive、grants、jobs 由客户服务端提供。请先生成只含获准记录的固定快照。实时新消息和后台迁移共用稳定的来源编号。","The archive, grants and jobs services belong to the host. Start from an approved, stable snapshot. Use the same source IDs for live writes and migration.")}</p>
      <h3>${t("换个应用登录，刚导入的记录还在吗？","What happens on the next sign-in?")}</h3>
      <p>${t("下载自检包，在电脑上用虚构账号试一次。四份文件共 5,000 轮，只留用户写的 5,000 条。换到另一个已授权应用，搜“外婆”，能看到坐渡轮的心愿、改坐火车的决定和留下来的两张票。再导一次不会重复。撤回后，即使重新授权，原来那一包也不能把这些话带回来。","Run the offline kit with a fictional account. From four files spanning 5,000 turns it keeps 5,000 user messages. A second authorized app finds Grandma’s ferry plan, the switch to a train and the two tickets she kept. A replay adds no copies. Withdrawal prevents the old archive from restoring those messages, even after a new grant.")}</p>
      <p class="caution">${t("含与本页配套的 0.7.0-rc.2 试用版 SDK 和离线预览。用 Node.js 24 还可以验证三款应用间的原话关联。","Includes matching 0.7.0-rc.2 candidate software and offline previews. With Node.js 24 you can also check three linked messages across apps.")}</p>
      <div class="actions"><a class="button" href="${kit}" download>${t("下载导入自检包","Download the import kit")}</a>${link(kit+".sha256",t("核对 SHA-256","Check SHA-256"))}</div>
      <div class="actions">${link(stable,t("旧版自检包 0.6.4","Stable 0.6.4 kit"))}${link(stable+".sha256",t("旧版校验值","Stable checksum"))}</div>
      <div class="actions">${link(github+"/tree/codex/initial-release/examples/import",t("运行示例 ↗","Run the examples ↗"))}${link(github+"/blob/codex/initial-release/docs/import.md",t("输入格式与错误处理 ↗","Format and errors ↗"))}</div>`,
    link(go("guide/#account"),t("同一账号怎样跨应用共享 →","Linking apps to one account →"),"inline"));
  shell("import/",title,description,hero+`<div class="wrap">${deskSection({lang,t,go,section,link,e})}${steps}${formats}${batch}</div>`);
}
