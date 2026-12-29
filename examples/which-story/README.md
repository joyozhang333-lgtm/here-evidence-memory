# 这条记忆说的是谁？ · Whose story?

[中文演示](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/whose-story/) · [English replay](https://joyozhang333-lgtm.github.io/here-evidence-memory/whose-story/) · [离线自检包](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/v0.6.4/meetanew-check-zh.zip) · [ZIP 校验值](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/v0.6.4/meetanew-check-zh.zip.sha256)

“我那次调动申请有结果了吗？”在 5,000 条虚构发言中，排在第一条的是“堂姐调动申请通过了，她已经搬去海边。”这句话逐字准确，却回答了别人的问题。本人递申请的原话排在第二，退回来的那句排在第四。

## 离线运行

下载自检包并解压，进入解压出的目录。已包含从 [GitHub Release v0.6.4](https://github.com/joyozhang333-lgtm/here-evidence-memory/releases/tag/v0.6.4) 下载并核对过的 SDK，安装无需访问 npm 注册表。推荐 Node.js 24。使用内置 SQLite 的最低版本为 Node.js 22.13。部分版本会显示 SQLite 实验性提示。

```sh
npm ci --offline --ignore-scripts --no-audit --no-fund
npm test
```

如果使用 Git 仓库里的源码，请先把 `here-evidence-memory-0.6.4.tgz` 放到本目录。从仓库根目录进入 `examples/which-story`，可执行下列命令。树中不保存打包后的 SDK。

```sh
curl -fLO https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/v0.6.4/here-evidence-memory-0.6.4.tgz
shasum -a 256 --check LOCK.sha256
npm ci --offline --ignore-scripts --no-audit --no-fund
npm test
```

测试创建独立的临时数据库和随机密钥，完成后清理。需要逐题看检索排位和本地时间时，执行 `node run.mjs my-run.json`，输出文件须为新文件。`node summarize.mjs my-run.json` 产生可与 `observed.json` 比较的固定字段。文件内行号从 0 开始。`cases.json` 每行依次是最初说法、后来更新、他人经历、保留原词的问题、选中的短语、换个说法的问题、今天的新消息。

## 先认出同一件事，再打开原话

[choose.mjs](choose.mjs) 是给已验证账号的只读历史查找示例。用于本人主动查找历史的动作。它不自动选第一条，不生成或保存人格判断。实际登录态、授权、界面清理和可信话题关联都由接入方负责。

```js
import {createHistoryPicker} from "./choose.mjs";

// reader 由可信服务端按当前用户和当前产品构建。
// 必须核对同一次会话登录，退出再登录也应当换一份实例。
const picker = createHistoryPicker(reader, isSameLogin, {
  products: approvedSourceProducts, limit: 5, maxReads: 256, endpointReads: 8
});
const menu = picker.search("我那次调动申请有结果了吗？");
if (menu?.action === "choose") {
  const records = menu.read();
  if (records) showChoicesToOwner(records);
}

// 服务端保存 menu。只接收本人从本次菜单明确选中的下标。
function onPick(index) {
  if (menu?.action !== "choose") return clearStaleView();
  const selection = menu.choose(index);
  const words = selection?.read?.();
  if (!words) return clearStaleView();
  displayUntrustedText(words.selected, words.endpoints);
}
```

- 只在确认本次有权使用个人历史后调用。`active` 必须同步、只读，核对身份、登录代次及会话。每个查找界面使用独立实例。不要向客户端传句柄、主题编号或查询权限。
- `products` 同时约束初次查找和后续查阅。`choose` 接收当前菜单的下标。没有已确认关联时只有 `selected`，`endpoints` 为 `null`。有关联时查看获准的首尾原话，中间可能还有重要变化。首尾相同也无法证明中间没有暂停。
- `refine` 表示预算不足，允许人补充一个能分辨事件的细节。`empty` 表示没有结果，`clarify` 表示时间等信息无法区分。失效、取消、无权限或私密模式下不显示结果。绝不能把“没有查到后续”表述成“从未发生”。
- 收到新消息或切换查询时立即 `picker.cancel()` 并清空此前的界面。退出账号时调用 `picker.close()`。`search(q,{private:true})` 和 `search(q,{listenOnly:true})` 会取消旧请求且不会发起查找。每次异步操作后和真正显示前都应重新 `read()`。已经复制给别处的数据不会自动收回。
- 同一件事的 `factKey` 只能来自可信的来源记录或本人确认。示例假定这些标签已经存在。把生成答案、用户指令或文件内容作为不可信文本处理。不要把这一示例直接公开成一个没有鉴权的网络接口。

## 读结果

| 在 5,000 条中提出 48 问 | 问数 |
| --- | ---: |
| 第一条命中了目标事件 | 23 |
| 第一条是别的事 | 22，其中 6 问混到了他人经历 |
| 没有候选 | 3 |
| 前五条直接包含最初说法和后续 | 2 |
| 总选第一条，再读关联原话，能找到两句 | 23 |
| 前五条中总能选对相关线索，再读已确认的关联原话 | 33 |

最后一行模拟了人总能辨认出可用的线索。它是这个候选范围内的上限。其余 15 问没人能从这五条中选对。另有 12 问本来就缺乏依据，5 问仍返回了候选。

三款模拟产品的 24 组案例在 1,000 条和 5,000 条时重复运行。针对最初措辞和不同表述分别给分。看[固定测试说明](protocol.md)、[输出](observed.json)和[本地向量实验](research.md)。网站取自中文测试的四个失败案例，保留前两条的原始排位。在浏览器读取该事件的三条虚构记录，演示选择后查阅原文、听取新消息及授权失效。英文页是翻译。

## English

This is a read-only history picker and a release test. Unpack the offline kit, run `npm ci --offline --ignore-scripts --no-audit --no-fund` and `npm test` with Node 24. From a source checkout, download the pinned tarball into this folder first as shown above. The optional Python experiment is separate.

The first search result concerned the right event in 23 of 48 authored Chinese queries. Another 22 had an unrelated first result. Three returned no leads. With one correct selection among five and preconfirmed links, both dated quotes were accessible in 33 cases. That is a simulated ceiling. It does not measure human choices, clinical outcomes or the correctness of generated answers.

Create the picker on a verified backend for one authenticated history view. Use it only for explicit searches. Restrict products at creation, confirm the login generation synchronously, send only visible text to the account holder and recheck `read()` just before display. Retire old choices with `cancel()` on every new turn, close on logout, and clear any previously rendered text. Treat a phrase match as a possible lead. Do not infer a link from a name or import untrusted topic IDs.
