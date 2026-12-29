# 把旧对话带过来 · MeetAnew import kit

[个人预览](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/import/) · [Offline kit](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/preview/0.7.0-rc.3/meetanew-import.zip) · [SHA-256](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/preview/0.7.0-rc.3/meetanew-import.zip.sha256) · [Integration](#integration)

这一包使用 0.7.0-rc.3 的预览和 SDK。解压后可完全断网运行。第二个例子用同一账号的三款应用核对三条本人选中的原话。观察重复导入、换产品、撤回和退出登录后的变化。[稳定版 0.6.4 自检包](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/v0.6.4/meetanew-import.zip)保留原有预览和筛选规则。

### 在自己的设备上试

从[官网](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/import/)下载离线 HTML，或解压离线工具包，打开顶层的 `meetanew-zh.html`。先打开虚构样例。

1. 两份文件里有五条消息。跳过助手回复和标成私密的消息，留下三条。“带外婆坐渡轮”是原来的心愿。后来外婆容易晕船，改坐火车。最后她还保留着车票。
2. 按“火车”筛选并选中两条。点“只看已选”复核。要是只挑了第二句，之后就没有依据说她保留了车票。
3. 选好后在本机试用，搜“外婆”。这里最多显示五条匹配的原话，每段对话最多两条。要重新选，点“清空”，重新打开样例。页面刷新也会清空预览，原文件不受影响。

只选择一次导出、同一个账号的文件。预览没有真实账号，无法替你验证文件归属。若想检查自己的数据，建议在可信设备上用离线副本，关闭不必要的扩展。浏览器插件、输入法和系统备份不在此工具的控制范围。旧档案可能缺少后来的删除或撤回记录。请先核对来源和授权。

- 可选一份支持的 ZIP，或一起选择从 0 或 1 开始、连续编号的对话 JSON。支持例如 `conversations-000.json`、`conversations-001.json`。不能从已选文件判断是否缺少最后几份。单独选择一份可只检查这一份。
- 也可打开一份 UTF-8 JSON 或 JSONL。ChatGPT 当前分支、Claude 对话数组、Codex thread/read、Claude Code 主线及通用消息等子集各有要求。[具体说明](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/codex/initial-release/docs/import.md)。
- 工具只检查和试用，不会替你登录第三方应用、上传记录或写入真实账号。需要批量自动迁移时，请接入服务器上的 `importPages`，核对用户、原始记录、保留期限、排除清单与目的地授权。先测试重复、撤回和恢复。

### 答应了主持，后来上台了吗？

选“谁主持了年会？”，只勾前三句，在本机试用。用“年会”搜索，再点“看看这句话的前后文”。关键的第三句里没有“年会”。可以在同一模拟账号中核对三句话、试着一起共享，再撤回。别人的第四句始终不在选择里。文件可能有省略，这里只能说是你选中的前后文。

`next-demo.mjs` 另演示了接入产品有完整原始顺序的情形。顺序缺失就不读取。一次最多多读一句，给本人核对。不能据此推断两句讨论同一件事。

## Run the offline example

Extract the downloaded kit into a new directory and enter `meetanew-import`. The archive includes the two standalone previews, this adapter, synthetic fixtures, an MIT-licensed 0.7.0-rc.3 candidate SDK tarball and a lockfile. Use Node 24. No model, token or account required.

```sh
npm ci --offline --ignore-scripts --no-fund --no-audit
npm test
```

In a full source checkout use `npm ci --ignore-scripts`, `npm run build` and `node examples/import/archive-demo.mjs` instead. The same example also runs on the candidate SDK. It creates a temporary encrypted database with a disposable random key. It never reads a personal chat archive.

The example constructs four numbered JSON files in a single ZIP with 500 conversations, 5,000 fictional user messages and 5,000 assistant replies. Stable IDs prevent duplicate imports. On reopening, a second authorized reader looks up three originals containing the same literal word for “Grandma” with a 32-original limit. A different account sees none. Revoking the source stops a pending job. A fresh grant does not restore the withdrawn archive. These checks use synthetic data and explicit host decisions. They say nothing about automatic topic recognition, sign-in to another service or clinical results.

`connect-demo.mjs` reopens three owner-confirmed quotes across products. `next-demo.mjs` simulates an application with a complete, authenticated transcript. It reads one following quote on demand and stops on a gap. Only the owner can link these lines. File previews can show nearby selections, which may have gaps. Neither workflow sends them to a model.

## Integration

`examples/import/archive.mjs` works on selected local `File` objects. Keep it with the trusted UI or a local operator, separate from model tools. Import it from source. It is not included in the 0.6.4 npm tarball. Use `previewArchive` only after establishing the export owner, scope and destination. It handles one snapshot at a time. The browser preview has a fresh sandbox identity. Any explicit ID conflicting with it is filtered out.

```js
import {previewArchive} from "./examples/import/archive.mjs";

// Host-provided functions. Never take the owner, product or consent from file metadata.
// Only run if the exact source snapshot is independently approved and still current.
const active = () => login.isCurrent() && consent.isCurrent(snapshotId);
const {report, parts, duplicates} = await previewArchive(writer, selectedFiles, {
  authorize: active, signal
});
if (!active()) throw Error("Expired");
const rows = writer.inspectImport(report);
// Render originals literally and bind selection to this exact preview.
// The host decides which source rows remain available for this operation.
const indices = await askOwnerToChoose(rows, {parts, duplicates});
if (active() && Array.isArray(indices) && indices.length &&
    await source.stillEligible(snapshotId, indices.map(i => rows[i]))) {
  if (!active() || signal?.aborted) throw Error("Expired");
  const result = writer.commitImport(report, indices);
  if (result.state !== "ok") throw Error("Review a fresh preview");
}
```

`authorize` must return exactly `true` synchronously and should be inexpensive. It is checked during reads. The example also checks the product grant revision at file boundaries and around the SDK preview. The host must keep its own account and snapshot checks current through the commit, clear previews on logout, handle concurrent withdrawal, and never log row bodies. Selection indices refer to the original chronological preview. Preserve gaps and original IDs if a later request depends on the very next message. For retained service histories and larger jobs use [authorized pages and resumable checkpoints](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/codex/initial-release/docs/import.md#approved-batch-migration).

### Exact file scope

- One plain JSON or JSONL file uses SDK auto-detection. A supported ZIP or a multi-file selection contains a single family of ChatGPT or Claude conversation arrays. Recognized filenames are `conversations.json` or `conversations` with an optional dash, underscore or period followed by one to six digits and `.json`. Use the same pattern and folder for all parts. For selected loose files the browser does not reliably report a parent folder, so the person must verify their source.
- A repeated conversation ID in provider arrays is checked as a whole before processing the selected branch. Identical parsed JSON, including field order, counts once. Competing versions stop the batch. This covers named conversation files, not arbitrary single-file formats. The SDK then applies author checks, exclusions and message-level duplicate checks. Treat all file data as untrusted.
- The ZIP reader inspects the directory and only decodes supported conversation members. Nothing is extracted to disk. One disk, ZIP32, UTF-8 filenames, stored or raw DEFLATE, no password or links for conversation members. Other files, including HTML, recordings and profile exports, are not interpreted. Unsupported archives can be unpacked with a trusted local tool before selecting the conversation files. No export-format guarantee is implied.
- Limit of 64 conversation files and 32 MiB of conversation JSON in total after decompression. Additional bounds include a central directory of 8 MiB, 33 MiB of compressed conversation bytes, 50,000 conversations in the combined arrays, and conservative parser depth and complexity limits. No persistent background upload or automatic account merging. The checksum inside the ZIP helps detect damage. It cannot verify account ownership.
- The offline tool runs in a recent browser. DEFLATE requires [raw DEFLATE support](https://compression.spec.whatwg.org/). For export instructions see [OpenAI](https://help.openai.com/en/articles/9106926-transfer-exported-conversations-between-chatgpt-accounts) and [Anthropic](https://support.claude.com/en/articles/9450526-export-your-claude-data). See also the [ZIP format specification](https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT).
