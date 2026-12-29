import {deskSection} from "./desk.mjs";
export function migration({lang,t,go,link,shell,github,e,section}){
  const file="meetanew-"+lang+".html";
  const title=t("怎样把旧聊天导入 AI 助手？","How to import an agent’s chat history");
  const description=t("知今可以从 JSON、JSONL 或客户自己的数据库导入旧对话。先在本地核对原话，个人可以挑选，企业可以在用户授权后分批迁移。","Preview old messages locally. Select individual turns from a JSON or JSONL export or import a consenting user’s history from your own database in batches.");
  const hero=`<section class="wrap migrate" id="preview">
    <div>
      <h1>${t("换了助手，<br>以前的对话怎么办？","New assistant.<br>What about the old chats?")}</h1>
      <p class="lead">${t("把旧对话导进来。知今会认出常见格式，按时间排好你说过的话，让你挑选哪些值得带走。","MeetAnew recognizes common exports, sorts your messages by date and lets you choose what to bring along.")}</p>
      <p>${t("如果你在开发一款产品，拿到用户授权后，也可以从自己的数据库分批自动导入。","Building a product? With permission, you can also import in batches directly from your own database.")}</p>
      <div class="actions"><a class="button" href="${file}" download>${t("下载离线预览工具","Download offline preview")}</a>${link("#batch",t("接入数据库 ↓","Database import ↓"))}</div>
      <p class="disclosure">${t("这是一个独立的 HTML 文件。下载后可以断网打开。","One self-contained HTML file. You can open it offline.")}</p>
    </div>
    <iframe title="${t("在隔离页面试用导入","Sandboxed local preview")}" id="inspector" referrerpolicy="no-referrer" src="${file}" sandbox="allow-scripts"></iframe>
  </section>`;
  const list=[
    ["ChatGPT",t("从解压的 conversations.json 或编号文件中，沿当前分支找回本人写的文字。跳过改写前的旁支、隐藏内容和附件。","Use an unzipped conversations.json or numbered part. Only text on the active branch is considered. Detached edits, hidden content and attachments are excluded."),"https://help.openai.com/en/articles/9106926-transfer-exported-conversations-between-chatgpt-accounts"],
    ["Claude",t("读取带 chat_messages 的导出。保留能确认是本人写的纯文本，跳过有分支歧义的对话。","Reads exports with chat_messages. Only attributable human text qualifies. Ambiguous branches are skipped."),"https://privacy.claude.com/en/articles/9450526-export-your-claude-data"],
    ["Codex",t("由宿主提供带 turns 的 thread/read 结果。只读已完成、非临时对话的单段用户文字。","Supply the thread/read result with turns. Only single text inputs in completed, non-ephemeral turns qualify."),"https://learn.chatgpt.com/docs/app-server"],
    ["Claude Code",t("选定 JSONL 中标有主线的本人文字。工具结果、侧线和框架提示会被过滤。","Choose the JSONL transcript. The importer requires a main-thread user message and filters tools, sidechains and recognized framework prompts."),"https://code.claude.com/docs/en/memory"],
    [t("你自己的产品","Your own product"),t("提供带会话 ID、消息 ID、发言角色、原始时间和正文的 JSON 数组或 JSONL。每份文件只放同一个人的数据。","Send JSON or JSONL with session ID, message ID, role, original time and text. Use one person per file."),github+"/blob/v0.6.4/docs/import.md"]
  ];
  const formats=section("formats",t("格式","Formats"),t("ChatGPT、Claude、Codex 和 Claude Code 的旧对话，哪些可以导入？","Which chat exports can I import?"),
    t("先用上面的工具打开文件。能导入的原话会按日期列出来，跳过的消息会显示原因。知今不会登录第三方服务或扫描你的电脑。下表列出已测试的格式，其他版本可能有差异。","These are tested text subsets. Export formats can change. MeetAnew doesn’t sign in to a service, ask for a password or scan your files."),
    `<dl class="imports">${list.map(([name,body,url])=>`<div><dt>${link(url,name+" ↗")}</dt><dd>${body}</dd></div>`).join("")}</dl>`);
  const steps=section("transfer",t("个人选择","Selection"),t("文件选好了，谁能看到？","Who can see my file?"),
    t("网页里的试用只在本机内存里运行。它不会把任何记录写进你的正式账号。","The preview runs in your browser’s memory. It cannot write to a live account."),
    `<ol class="flow">
      <li><h3>${t("先看跳过了什么","Review excluded turns")}</h3><p>${t("示例中有五条消息。助手写的一条、标为私密的一条会被跳过。剩下三条都由你决定。","The example has five messages. The assistant’s reply and one private message are excluded. You decide which of the other three to keep.")}</p></li>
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
      <div class="actions">${link(github+"/tree/v0.6.4/examples/import",t("运行示例 ↗","Run the examples ↗"))}${link(github+"/blob/v0.6.4/docs/import.md",t("输入格式与错误处理 ↗","Format and errors ↗"))}</div>`,
    link(go("guide/#account"),t("同一账号怎样跨应用共享 →","Linking apps to one account →"),"inline"));
  shell("import/",title,description,hero+`<div class="wrap">${deskSection({lang,t,go,section,link,e})}${steps}${formats}${batch}</div>`);
}
