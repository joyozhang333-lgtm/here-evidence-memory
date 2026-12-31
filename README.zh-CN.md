<a href="https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://joyozhang333-lgtm.github.io/here-evidence-memory/brand/reverse.svg">
  <img src="https://joyozhang333-lgtm.github.io/here-evidence-memory/brand/timeply.svg" width="192" alt="忆序 Timeply">
</picture></a>

# 忆序 Timeply · AI Agent 长期记忆

**给 AI 助手加上长期记忆。** 用户说“今天，我把店里的钥匙交了。”二月，用户说店开着，就觉得爸爸还在。六月，决定不再续租修表铺，想把工作台搬回家。十月，工作台已经搬回来，用户和女儿一起修好了第一只闹钟。

忆序帮助手找回这三句原话，核对时间和出处。至于交钥匙那一刻是难过，还是松了一口气，由本人今天自己说。这是一个虚构的例子。

**[她又答应了。这一年白练了吗？](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/continuity/)** 一月想学会拒绝，四月想给自己留十分钟。十月，同样回答“好”，她先挂断电话、看完课表，再给妈妈回话。如果今天连等十分钟都成了考试，教练该怎么问？

**[0.7.0-rc.4 预览](docs/continuity.md)** · [下载离线示例](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/preview/0.7.0-rc.4/timeply-continuity.zip) · [逐组评测](examples/continuity/README.md)

- 本人确认过两段话的关系，换个问法也能从一句追到另一句。一个中文模拟题组中，前五条同时找到两句为 17/48，沿已确认关联回查为 42/48。无答案的 24 问中有 10 问仍出现候选，需由本人核对。
- 检查旧计划依赖的原话。草稿待发时出现新消息、授权收回或目标更新，交付前的复核可以让应用停下。
- 把一段私人往事放进单独的空间。选择「由我打开」后，日常对话不再自动查这段历史，本人仍可明确点开。

[下载中文离线演示](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/timeply-zh.html) · 用电脑浏览器打开保存的 HTML 文件。试查 5,000 条虚构消息，撤回十月那句，再看助手还能说什么。无需注册或模型密钥。

[我答应主持年会。那天晚上，我上台了吗？](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/import/) 试试只勾前三句，搜“年会”。关键的一句并没有这个词。展开前后文，再决定哪些话要一起带走。[下载 0.7.0-rc.3，查看逐条写入 5,000 次的实测](docs/growth.md)

[**“先把这个习惯停一阵”，说的是哪件事？**](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/tonight/) 选一句原话，换个应用，再关掉一次共享。用 5,000 条虚构中文消息问了 48 次，自动搜索在前五条找齐前后两句的有 13 次。点开本人已经正确关联的事，24 组都能直接找齐。[下载试用版、复现实测，看看漏掉了什么](docs/compact-zh.md)。

[明明问的是我，怎么找到了堂姐？](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/whose-story/) 看一次找错人的检索，试着从原话找到后续。[下载自检包与接入示例](https://github.com/joyozhang333-lgtm/here-evidence-memory/tree/codex/initial-release/examples/which-story)。

[带着 5,000 条记录试一遍](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/#sources) · [导入已有聊天](docs/import.md) · [控制耗时、空间和 token](docs/cost.md)

[在线试用](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/) · [English](README.md) · [接口说明](docs/agent.md) · [原话检索旧接口](docs/evidence.zh-CN.md) · [MIT 许可](LICENSE) · [品牌素材](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/brand/)

TypeScript 编写，零运行依赖，支持中文和英文。默认在本地检索，无需调用模型、上传原话或配置向量数据库。也可以用自己的同义词表或本地相似度函数补充检索。

[给弟弟的信，弟弟给我的信](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/whose-story/#letters) · [试用本地语义搜索](docs/local-finder.md)。0.7.0-rc.3 源码提供了一个可选接口。换种说法更容易找到一些原话，也更容易搜到没有答案的相似句。中文原生评测有退步。稳定版仍为 0.6.4。

[![在浏览器里运行 5,000 轮示例](https://joyozhang333-lgtm.github.io/here-evidence-memory/brand/axis.webp)](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/)

## 只想翻出当时的原话

[两个周三之间，发生过什么？](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/benchmarks/#originals) 一月和十一月，她说了同一句话。中间有一次，她想停一阵。点开看看，撤回日记的共享，再看助手还能引用哪些话。

在三款模拟应用合计十万条短句的测试中，提前确认同一主题并建好时间索引，查首尾只读两条原文，只看最近就读一条。直接给本人展示，不调用模型。Apple M2 本机，重开 SQLite 后首次查询 2.08–4.96 毫秒，建索引时间另计。自由提问与模型作答要分开测。[接入、测量方法与边界](docs/originals.md)

## “我报名的木工课，后来去上了吗？”

报名的消息里写着“给女儿做张书桌”，下一句只说“我在门口站了一会儿，还是没进去”。[在 5,000 条旧话里找这张书桌](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/import/#desk)。试着让原记录缺一句，或告诉助手“后来我又去了”。这两个变化会让助手用到的原话完全不同。

`findQuotes` 在同一条原话里找几个词。`reviewAdjacent` 请原应用核实两句之间有没有缺失。缺了凭据就不拼接。备选太多时，可以再问一个具体细节。[运行示例](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.4/examples/citations/adjacent.mjs) · [接入与成本](docs/quotes.md) · [查看哪些情况仍会漏掉](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/benchmarks/#clues)

## 试试用户改口、换号或撤回授权后会发生什么

[AI 心理咨询](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/use-cases/counseling/) · [AI 陪伴](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/use-cases/companion/) · [倾诉](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/use-cases/listening/) · [个人 Agent](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/use-cases/personal-agent/)

用 12 个虚构实例了解跨产品记忆。[比较六种方案](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/compare/)，查看哪些场景适合原话检索、自动提取或时序图谱。

[同一批原话，换成 64、128 或 256 个 token 试试](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/compare/#same-history)。忆序调过权重的版本在 365 道英文题中找齐了 337 道的相关对话。只给 64 个 token，在有用户原话标注的 321 题里，Mem0 带回 126 题的关键原话，忆序调权重的版本是 122 题。另有 23 道缺少依据的英文题，五种配置都返回了候选。[方法、限制与逐题对照汇总](docs/source-comparison.md)

[重放一次漏检](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/benchmarks/#paraphrase)。同一套 SDK 回答 32 个中英文检索问题，只查最近 20 条时，有 12 题在前 3 条找到指定原话。查完整授权历史时有 24 题命中，仍漏掉 8 题。这里比较的是同一套 SDK 的两种读取范围。

同一空间内的获准应用默认可以读取该空间已有的获准记录。请按接收范围划分空间，只保存用户选择的内容。用户切换账号时，重新核对身份和授权。

## 安装与接入

旧名知今 MeetAnew。仓库地址、包名 `here-evidence-memory` 和已发布版本不变。

在 Node.js 20 及以上版本中，从 GitHub Release 安装已经构建好的包。

```sh
npm install https://github.com/joyozhang333-lgtm/here-evidence-memory/releases/download/v0.6.4/here-evidence-memory-0.6.4.tgz
```

[备用安装地址](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/guide/#alternate) · [忆序接入手册（PDF，8 页）](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/timeply-zh.pdf) · [SHA-256](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/timeply-start.sha256)

[下载修表铺示例包](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/timeply-start.zip)。解压后进入 `timeply-start`，用 Node.js 24 运行 `node start.mjs`。把 5,000 条虚构发言写入临时 SQLite，关库重开后换应用登录，撤回十月那句话，看看还能引用什么。身份和同意由示例模拟。[测量方法与限制](https://github.com/joyozhang333-lgtm/here-evidence-memory/tree/codex/initial-release/examples/quickstart)

下面用两个虚构的产品演示。正式产品应当由服务端从已验证的登录态取得账号和产品身份。两处授权分别来自用户在各产品中的选择。

```js
import { createAgentMemory } from "here-evidence-memory/agent";

const memory = createAgentMemory();
const user = { tenantId: "demo", userId: "member-42", space: "personal" };
const planner = memory.forProduct({ ...user, product: "planner" });
const tutor = memory.forProduct({ ...user, product: "tutor" });
planner.grant();
tutor.grant();

const turn = planner.beginTurn();
turn.commit({
  sessionId: "spring", turnId: "first",
  text: "我现在住在杭州。", factKey: "home",
});
const result = tutor.recall("我现在住在哪？");
const quote = tutor.isCurrent(result) ? result.evidence[0]?.text : undefined; // 我现在住在杭州。

planner.revoke();
console.log(tutor.isCurrent(result)); // false
console.log(tutor.recall("我现在住在哪？").evidence.length); // 0
```

示例默认保存在进程内。**跨登录、重启后仍能找回**，需要在受信任的后端接入[加密 SQLite](docs/sqlite.md)，并妥善保管同一把密钥。单机方案要求 Node.js 22.13 或以上版本并启用内置 SQLite。多个设备和产品通过自己的后端访问同一服务。不同企业、用户和共享空间相互隔离。

## 用户可以控制什么

“我现在喜欢什么？”可以查上一次的原话。“我现在喜欢喝茶”先听用户说。如果用户选了“这次只听我说”，传 `chat.receive(text, {listenOnly:true})`，这一轮不查记忆。私密模式仍优先。接入方还要单独控制写入、日志和其他工具。

- 默认不共享。只有同一空间内已经开启的产品可以互相读取。工作与私人资料应使用不同的 `space`。
- 在新一轮开始时调用 `beginTurn()`，延迟写入时沿用当时的授权版本。中途撤权、清除或重新开启，旧请求不能用原来的版本重新写入。
- 私密会话应直接跳过检索和保存。写入时可传 `private: true`。自然语言过滤只能识别部分说法，不能单独承担隐私保护。
- `forget` 删除指定原话，`clear` 清除本产品贡献的记录并保留授权，`revoke` 清除且退出。副本、已经发送的模型请求和外部备份需要宿主另行处理。

## 一个人可以改变主意

[同一段话，换三个问题](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/#timeline)。v0.6.4 的 `trace` 和 `brief` 可以通过 `questionKind` 指定需要哪类依据。询问是否做过，传 `"outcome"`。即使刚刚说过“决定去”，助手也只能引用当时的决定，不能由此断定已经去过。

“我决定下个月去讲十分钟”，能证明当时的决定。要知道那天有没有去、现在还紧不紧张，需要听本人接着说。

- 只知道一句旧话时，`findSessions` 在获准会话里查找原话。找到的内容是线索，还要核对能不能回答眼前的问题。
- 确认两次谈话说的是同一件事，就能用 `trace` 看前后变化。`brief` 同时看几件事，分别保留出处和日期，不给用户套一个永久的性格结论。
- 每次交给模型前和生成后，都要复核登录与授权。用户可以取消关联、删一句或删除同一话题下已关联的原话。私密对话跳过读写。

```js
// 另一个独立、虚构的共享空间。继续使用上面创建的 memory。
const book = memory.forProduct({ ...user, space: "club", product: "tutor" });
book.grant();
const preview = book.previewImport([
  {sessionId:"a", turnId:"1", role:"user", at:"2025-03-12T01:00:00Z",
   text:"我一上台就紧张，这次读书会我不讲了。"},
  {sessionId:"b", turnId:"2", role:"user", at:"2025-09-18T03:00:00Z",
   text:"我决定下个月去读书会讲十分钟。"}
], {topicFor: () => "stage"}); // 已经由本人确认是同一件事
book.commitImport(preview, [0, 1]);
const timeline = book.trace("上台", {topic:"stage", freshForMs:0});
const packet = book.packet(timeline, {language:"zh", maxBytes:512});
if (book.isCurrent(packet)) console.log(packet.text);
```

已有聊天怎样关联、如何删除、哪些情况下先听本人现在的说法，见[工作原理](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/how-it-works/)。其他 Agent 可参照[只读 MCP 示例](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/mcp/)。SDK 的包名保持 `here-evidence-memory`。

## “周六的木工课，还去吗？”

用户先说“我已经报名了”，几天后又说“我想周六去上木工课。可是今天收到通知，课取消了。” 如果只记前半句，助手就可能在周六提醒他出门。

把 `turnsPerSession` 设为 2 可以在同一次对话里多看一条命中的原话。后一句没重复关键词时，用 `reviewNext` [连着读两句](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/benchmarks/#gift)。用 `review` 核对整段发言，用 `cite(packet, [1])` 在应用端取回本轮编号对应的原话和日期。装不下同一话题的新说法，就放下旧说法。编号可以核对，回答有没有曲解原意还需要另行检查。

[运行木工课示例](examples/citations/demo.mjs) · [比较 128 到 512 个 token 能保留多少依据](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/benchmarks/#quote-budget) · [接入文档](docs/agent.md#check-the-source-behind-a-reference)

## 一个账号，三个产品

把各产品核验过的登录身份映射到同一个内部账号。每个产品都要得到本人授权。工作和私人资料使用不同的共享空间。打开[三产品示例](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.4/examples/accounts/demo.mjs)，可以复现换设备、授权、换号和撤回。

用户又补了一句“今天不想聊”，即使这句没存入数据库，也要拦住还没送达的旧回复。为每段谈话创建一个 `conversation`，每轮调用 `receive()`，发送前检查 `turn.isCurrent()`。[会谈示例](docs/agent.md#handle-a-correction-while-an-answer-is-being-written)。

## 接入旧数据和其他 Agent

- 已有对话可按用户选择导入，或用 `importPages` 自动分批迁移已批准的记录。支持常见 JSON / JSONL、ChatGPT 和 Claude 导出文件、Codex 线程读取结果与 Claude Code 文字记录的部分格式。[离线试用](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/import/)。
- 没有预先关联的旧话，可以用 `trail` 找共同线索。两把钥匙指向不同的事时，应先确认说的是哪一把。`screen` 可要求关键细节出现在同一条原话里。相同的词仍不能证明事情发生过。
- [在 Codex 和 Claude Code 里试读](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/mcp/)。示例默认只返回带日期和编号的文字，内部身份留在应用侧。
- [实测](docs/cost.md)记录了具体条件。十万条合成短句加密后，紧凑格式含索引为 27.23 MB。一个案例中的三句中文原话连同日期和提示，从 309 个 token 减到 124 个。多义、高频或需要额外核实的问题可能更慢。

## 问最初，还是问现在？

二月，作者让出版社把样书寄到北街。十一月，她改成了南巷。问“我最初说寄到哪儿”，助手应当引用二月的原话。问“现在寄哪儿”，要看后来那条更正。如果作者只说“先别往北街寄了”，新地址就还得再问。

[试四种情况](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/benchmarks/#answer-check) · [按时间选原话](examples/citations/when.mjs) · [复测与失败案例](docs/answer-checks.md)

一次已知话题的 5,000 条发言测试里，24 道有明确答案的中文三选一题都找到了正确原话。小模型答对 16 题，错了 2 题，放弃 6 题。试题是虚构的。另有 16 题考察没有定论或用户撤回授权时，应用能不能停下来。

## 检索质量和限制

在 LongMemEval-S 的 365 道有依据的英文保留题上，原检索在前五条里找全 291 题的相关会话，新版本地检索找到 317 题，可选的语义模型和训练排序找到 337 题。中文译本的 342 道对应题中，三种方法分别找到 279、295 和 316 题。23 道缺少依据的英文提问，三种方法都仍然返回候选。这些线索不能直接当答案。[公开数据、十万轮重连和复测方法](docs/longmemeval.md)。

在合成的三产品场景中，1,000 轮的 9 个问题、5,000 轮和 20,000 轮的 14 个问题，预期原话都排在第一条。每个检查点还有 3 个预期为空的提问。可以[查看问题和复测方法](docs/benchmark.md)。这些数字只描述这一组固定样本。换成没有共同词语的问法、复杂人物关系或含蓄的更正，仍然可能漏掉或认错。

用稳定的 `factKey` 标记可以被更新的事实。默认取已授权来源中时间最新的一条，询问历史时传 `history: true`。真实业务里，使用记忆前还应复核登录账号、授权版本和原始资料，避免把模型推测写成用户事实。

原有 0.3 的无状态检索接口继续保留。详细说明见[原话与引用核验](docs/evidence.zh-CN.md)和[安全边界](SECURITY.md)。
