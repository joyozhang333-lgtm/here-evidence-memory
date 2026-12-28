# Here Evidence Memory · AI Agent 长期记忆

一个人在日程助手里提到搬家。几周后，他换设备登录学习助手，问起现在的住处。只要两款产品都已取得授权，学习助手就能找到他当时的原话，查到来自哪款产品、哪次会话、哪一轮。用户后来更正了住处，检索可以优先采用新记录。撤销某款产品的授权，会删除该产品贡献的记忆。

[在线试用](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/) · [English](README.md) · [接口说明](docs/agent.md) · [原话检索旧接口](docs/evidence.zh-CN.md) · [MIT 许可](LICENSE)

TypeScript 编写，零运行依赖，支持中文和英文。默认在本地检索，无需调用模型、上传原话或配置向量数据库。也可以用自己的同义词表或本地相似度函数补充检索。

## 试试用户改口、换号或撤回授权后会发生什么

[AI 心理咨询](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/use-cases/counseling/) · [AI 陪伴](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/use-cases/companion/) · [倾诉](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/use-cases/listening/) · [个人 Agent](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/use-cases/personal-agent/)

用 12 个虚构实例了解跨产品记忆。[比较六种方案](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/compare/)，查看哪些场景适合原话检索、自动提取或时序图谱。

[重放一次漏检](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/benchmarks/#paraphrase)。同一套 SDK 回答 32 个中英文检索问题，只查最近 20 条时，有 12 题在前 3 条找到指定原话。查完整授权历史时有 24 题命中，仍漏掉 8 题。这里比较的是同一套 SDK 的两种读取范围。

同一空间内的获准应用默认可以读取该空间已有的获准记录。请按接收范围划分空间，只保存用户选择的内容。用户切换账号时，重新核对身份和授权。

## 安装与接入

在 Node.js 20 及以上版本中，从 GitHub Release 安装已经构建好的包。

```sh
npm install https://github.com/joyozhang333-lgtm/here-evidence-memory/releases/download/v0.4.0/here-evidence-memory-0.4.0.tgz
```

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

- 默认不共享。只有同一空间内已经开启的产品可以互相读取。工作与私人资料应使用不同的 `space`。
- 在新一轮开始时调用 `beginTurn()`，延迟写入时沿用当时的授权版本。中途撤权、清除或重新开启，旧请求不能用原来的版本重新写入。
- 私密会话应直接跳过检索和保存。写入时可传 `private: true`。自然语言过滤只能识别部分说法，不能单独承担隐私保护。
- `forget` 删除指定原话，`clear` 清除本产品贡献的记录并保留授权，`revoke` 清除且退出。副本、已经发送的模型请求和外部备份需要宿主另行处理。

## 检索质量和限制

在合成的三产品场景中，1,000 轮的 9 个问题、5,000 轮和 20,000 轮的 14 个问题，预期原话都排在第一条。每个检查点还有 3 个预期为空的提问。可以[查看问题和复测方法](docs/benchmark.md)。这些数字只描述这一组固定样本。换成没有共同词语的问法、复杂人物关系或含蓄的更正，仍然可能漏掉或认错。

用稳定的 `factKey` 标记可以被更新的事实。默认取已授权来源中时间最新的一条，询问历史时传 `history: true`。真实业务里，使用记忆前还应复核登录账号、授权版本和原始资料，避免把模型推测写成用户事实。

原有 0.3 的无状态检索接口继续保留。详细说明见[原话与引用核验](docs/evidence.zh-CN.md)和[安全边界](SECURITY.md)。
