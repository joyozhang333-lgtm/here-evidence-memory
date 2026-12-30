export function accountGuide({t,section,link,go,github}){
  return section("account",t("跨产品账号","Accounts"),t("同一个人用三个产品，记忆怎样接上？","One person, three apps. What carries over?"),
    t("让三个产品都向你的登录服务确认同一个内部账号。用户在哪些应用开启了共享，哪些应用才能读写。","Use your sign-in service to resolve a single internal person ID. Only the apps this person enables may read or contribute."),
    `<ol class="flow">
      <li><h3>${t("昵称相同，能合并两个产品的账号吗？","Can matching names prove two accounts belong together?")}</h3>
      <p>${t("不能。日记、陪伴和日程三款应用，各自在服务端核验登录，用同一组 tenantId、userId、space 访问同一个存储，各自用不同的 product。已有独立账号时，要先验证两边的归属，再请本人确认关联。昵称、输入框里的手机号或相同设备都不够。","No. Verify ownership of both accounts, then ask the person to link them. For a journal, companion and planner, resolve tenantId, userId and space on the server. Use a different product ID for each and one persistent backend. A typed phone number, device or display name alone is insufficient.")}</p></li>
      <li><h3>${t("日程助手刚加入，会看到上周的日记吗？","Do my journal and coach get automatic access with one login?")}</h3>
      <p>${t("取决于当时怎么授权。只开日记这一边，日程助手看不到。两边都加入同一个共享空间，它就能读到这个空间里之前选过的旧记录。只想分享今天以后的消息，就建一个新空间。","No. If the user grants permission only to the journal and coach, the coach can see the shared excerpts and the planner cannot. Adding the planner to the space later grants access to prior contributions. Use a separate space for anything meant for two apps only.")}</p></li>
      <li><h3>${t("AI 还在写回复，现在取消分享来得及吗？","Can I revoke access while another app is writing a response?")}</h3>
      <p>${t("可以拦下还没发出的部分。撤回日记授权后，日记分享的记忆会被清除。应用发送前应再核对授权，丢弃失效的草稿。已发出的内容无法收回。对话原件、缓存与备份由各产品另行管理。","Revoke the journal’s access to remove its contributions from the shared account. Check permission again before sending a reply and discard stale drafts. Messages already delivered cannot be recalled. Each app separately manages its own conversations, caches and backups.")}</p></li>
    </ol>
    <h3 id="speaker">${t("家里人共用一个账号，能分清是谁在说话吗？","Can you identify who is typing on a family account?")}</h3>
    <p>${t("不能。验证登录只证明账号有访问权。把设备借给别人时，应用应先切换独立身份或开启访客模式，暂停读写个人记忆。已经混在一起的记录，先请本人挑选，再导入。","A login identifies an account. It cannot tell who is at the keyboard. Offer separate profiles or a guest session with personal memory turned off. For a mixed archive, let each person select their own messages before importing.")}</p>
    <h3 id="reply">${t("隔了几个月，能把一句话和当时的回复一起翻出来吗？","How do I follow a reply across apps?")}</h3>
    <p>${t("可以。比如接着“我报名了”回了句“后来没去”。如果本人点过“回复”，源应用可以记下两条消息的编号。先核对两头的账号、权限、空间和日期，再从各自的出处读原话。忆序提供接入示例。回复可能在讲室友，只能先给本人核对。旧聊天没有这层关系时，不能凭时间接近偷偷连上。","When someone taps Reply, the source app can retain just the two message IDs. Verify the account, permission, space and time at both ends before retrieving the originals. A reply might be about a roommate. Show it to its author for review. Never invent a reply from nearby timestamps in an export.")}</p>
    <div class="archive-links">${link(go("tonight/#replies"),t("打开合唱团的故事 →","Try the choir story →"),"inline")}
      ${link(github+"/tree/codex/initial-release/examples/replies",t("试用版接入代码 →","Preview integration →"),"inline")}</div>
    <h3>${t("工作和家里的机器人用同一个账号，记忆会串起来吗？","Can one login keep my home and work assistants separate?")}</h3>
    <p>${t("同一个账号可以有多个空间。服务端把私人日记放在 <code>personal</code>，工作记录放在 <code>work</code>。两边各自授权。不要让机器人从聊天文字里决定用户身份或切换空间。","Assign a private journal and a work assistant to separate spaces on the server. Their permissions stay separate even for the same account. Never let a chat message select an identity or switch spaces.")}</p>
    <h3>${t("换设备登录，机器人还认得我改过的偏好吗？","How do I resume on a different device?")}</h3>
    <p>${t("可以。服务端将加密 SQLite 数据库和密钥分开保管，同一项偏好按最新确认的版本读取。在另一台电脑登录后，服务端重新核验账号，连接同一个数据库和空间。浏览器内存只适合试用，退出后不能靠它恢复对话。","Keep the encrypted SQLite database and its key on the server, stored separately. After login on the new device, verify the account and reopen the same database and space. The in-memory demo cannot restore a signed-out session.")}</p>
    <h3>${t("归处、超师和生生怎么用？","How does this work in GuiChu, ChaoShi and ShengSheng?")}</h3>
    <p>${t("用同一手机号分别验证登录，再到各自的记忆设置开启共享。归处在个人中心里，可以从过去的会谈中挑选自己的文字。超师在「我的」里打开「共享记忆」，生生从「心路历程」里的「生生的记忆」进入。只开一边，另一边就读不到。","Verify the same phone number in each product, then opt in separately. In GuiChu, select individual past messages in your profile. In ChaoShi, open shared memory in your profile. In ShengSheng, look for the memory controls in your journey. A disabled app cannot see the others’ contributions.")}</p>
    <h3 id="listen">${t("助手总提起以前说过的事，能只聊今天吗？","Can I talk about today without bringing up the past?")}</h3>
    <p>${t("可以。用户说「今天不想再提这件事」，应用就能在回话时用 <code>listenOnly: true</code> 跳过历史检索。还要把相关内容从正在生成的草稿、摘要和其他上下文里移开。私密对话同时跳过保存。暂停一次不会删除旧记录。","Yes. If someone wants to leave a topic alone, pass <code>listenOnly: true</code> to pause history lookup for this turn. Keep it out of drafts and summaries too. For a private conversation, skip writes. Pausing leaves earlier records intact.")}</p>
    <h3>${t("如果用户在回答发出前改口呢？","What if someone changes a plan while the assistant is replying?")}</h3>
    <p>${t("给每段对话创建一个 <code>conversation</code>。每条新消息都交给 <code>receive()</code>，包括「今天先不聊」。发送前再查 <code>turn.isCurrent()</code>，这样即使用户这句话没入库，也能停下还没发出的旧回复。多台服务器要共同维护会话版本。","Create one <code>conversation</code> per chat. Call <code>receive()</code> on every new message. Check <code>turn.isCurrent()</code> before delivery. Drop an unfinished reply if a newer turn arrived, even if the new message is never saved. Across several servers, share a conversation version.")}</p>
    <div class="actions">${link(github+"/blob/v0.6.4/examples/accounts/demo.mjs",t("运行三产品示例 ↗","Run the three-app demo ↗"))}${link(go("import/"),t("迁移已有聊天","Migrate previous chats"))}${link(github+"/blob/v0.6.4/docs/agent.md",t("身份与授权文档 ↗","Access controls ↗"))}</div>`,
    link(go("#sources"),t("试试关闭日记共享 →","Revoke journal access in the demo →"),"inline"));
}

export function packetGuide({t,section,link,go,github,e}){
  const code=`const proof = tutor.trace(${t('"上次我说住哪儿？"','"Where did I say I live?"')}, {
  topic: "home"
})
const packet = tutor.packet(proof, {
  language: "${t("zh","en")}",
  maxBytes: 1024,
  requireFirst: true,
  maxTokens: 128,
  countTokens: text => tokenizer.encode(text).length
})
if (packet.text && tutor.isCurrent(packet)) {
  // ${t("把 packet.text 作为不可信数据随问题发送","Pass packet.text as untrusted data")}
  // ${t("展示前再次核对登录和 tutor.isCurrent(packet)","Recheck login and tutor.isCurrent(packet) before display")}
}`;
  return section("packet",t("成本","Context cost"),t("怎样给记忆输入设置 token 上限？","Can I set a token budget?"),
    t("用模型对应的本地分词器计算，把记忆输入的预算交给 <code>maxTokens</code>。单独使用 maxBytes 只能限制 UTF-8 字节数。两种预算一起设置，先到哪个就停在哪个范围内。","Use your model’s local tokenizer. maxBytes alone bounds UTF-8 bytes only. When both limits are set, the packet must fit both."),
    `<div class="terminal sample"><div class="block-title">TypeScript · ${t("自备分词器","Bring a local tokenizer")}</div><pre><code>${e(code)}</code></pre></div>
    <h3>${t("原话太长，会把半截话发给模型吗？","Will the model see half a quote if the input is too long?")}</h3>
    <p class="outcome">${t("不会。token 预算包括记忆说明和引文。放不下一句完整原话，就跳过这一句。如果最新更正放不下，不会退回同一条时间线上更早的说法。没找到合适的依据时，记忆文本可以为空。","No. Both instructions and quotes count toward the token budget. Oversized turns are skipped whole. If the latest correction cannot fit, the packet will not fall back to an older statement on that thread. It can be empty.")}</p>
    <p class="caution">${t("只把 packet.text 交给模型。上限不包括其他提示、消息封装和输出。","Send only packet.text. The limit excludes other instructions, message wrappers and output.")}</p>
    <h3 id="citations">${t("它说记得，能打开原话吗？","Can I check what the person actually said?")}</h3>
    <p>${t("“周六的木工课，我已经报名了。”隔了几天，同一个人又说“我想周六去上木工课。可是今天收到通知，课取消了。”只截取第二次发言的前半句，助手可能又会提醒你去上课。","“I signed up for the class on Saturday.” A few days later came another message. “I wanted to go on Saturday. The class was canceled today.” Quoting only the first sentence could produce a reminder for a canceled class.")}</p>
    <p>${t("查具体细节时，把 <code>findSessions</code> 的 <code>turnsPerSession</code> 设为 2，同一次对话就能带回第二条线索。先核对两句是否在说同一件事。用 <code>review</code> 看完整发言，装不下最新变化就先不回答。","For a detail, set <code>turnsPerSession</code> to 2 in <code>findSessions</code>. Verify that both leads concern the same event. Use review to inspect complete messages. Withhold a claim if its correction cannot fit.")}</p>
    <p>${t("如果下一句连关键词都没重复，用 <code>reviewNext</code> 让复核者一起读这两句。默认只看同一产品、同一场对话里 30 分钟内紧接着的下一条留存发言。两句必须一起通过，引用也要成对保留。","If the next turn shares no search terms, use <code>reviewNext</code> on an original search hit. The reviewer sees the hit and the next retained turn in that product and chat, within 30 minutes by default. Approve and cite both or neither.")} ${link(go("benchmarks/#gift"),t("试试红伞的例子 →","Try the umbrella example →"),"inline")}</p>
    <p>${t("让模型只报编号，应用用 <code>tutor.cite(packet, [1])</code> 从本次结果取回原文、日期和来源。编号不在本次结果中、授权刚刚撤回，或同一话题只引了被更新的旧决定，都应停下来。核对编号后，还要检查回答有没有曲解原话。","Ask the model for reference numbers. Use <code>tutor.cite(packet, [1])</code> to resolve the quote, date and source on the server. Check for invalid references, withdrawals and missing updates. Check the meaning of the response separately.")}</p>
    <div class="sources">${link(github+"/blob/v0.6.4/examples/citations/demo.mjs",t("运行木工课示例 ↗","Run the class example ↗"))}${link(go("benchmarks/#quote-budget"),t("试试不同 token 上限","Compare token limits"))}</div>
    ${link(github+"/blob/v0.6.4/docs/cost.md",t("完整例子与适用范围 ↗","Details and examples ↗"),"inline")}`,
    link(go("benchmarks/#cost"),t("看耗时、token 和存储实测 →","Time, tokens and storage →"),"inline"));
}
