# 忆序 Timeply · 一年的对话

解压整个文件夹。使用 Node.js 24，在包含本文的目录运行

```sh
node start.mjs
```

无需联网或安装依赖。程序只用虚构记录，不会打开其他应用或读取你的聊天。结束时会关闭并清理示例用的临时数据库。不要把真实密钥放进这个目录。

**先看结果。** 一月想练习拒绝，四月把目标改为想一想自己愿不愿意。十月也是一句“好”，做决定的过程已经不同。程序回查两条旧依据和两条新依据，检查提醒能否沿用。记录只能说明她答应了。她最后有没有去接弟弟，要另有依据。

**再看后来的更正。** 她先想起了一颗糖，后来记起那是九月的事。程序实际写入两条补充记录，复核十月接送的最新来源。旧草稿失效，原来的承诺仍然有出处。这两条新记录在计时、统计大小后写入。

**再改一个条件。** 在 `examples/continuity/start.mjs` 中搜索 `maxReads:4`。这是两个已确认主题的总预算。下一次测试把它降到 3，检查 SDK 会不会把少了一句的复盘当成完整结果。再试一次撤回，旧画面手里的查阅凭据会失效。

**试试更长的历史**

```sh
node start.mjs 1000
node start.mjs 100000 --json
node start.mjs 5000 --en
```

`records` 是复盘时已有的发言数。`compareReads` 为查看两项约定读取的原文数，`guardReads` 是拦下旧提醒的独立读取次数。`linkedReads` 含一次字面搜索和关联查阅。`sqliteBytes` 为关闭后重开前的本地数据库大小，包含索引。`warmMedianMs` 来自同一数据库打开后的 30 次复盘。写入、索引和重开分别计时。不同机器会有差异。

`automaticReads` 和 `ownerReads` 来自独立的私人留言空间。一次是普通对话，一次是本人明确点击查看。这个设置要配合经过身份验证的本人入口。应用需要自己维护授权、撤回和外部副本。

**接入。** 示例使用可读源码。应用内使用同目录中的 `here-evidence-memory-0.7.0-rc.4.tgz`。这是预览版，请先在隔离环境验证。`docs/continuity.md` 说明如何使用登录回调、确认关联、比较版本和拦住旧草稿。[完整开源项目](https://github.com/joyozhang333-lgtm/here-evidence-memory)

## Run the example offline

Extract the full folder and run `node start.mjs 5000 --en` with Node.js 24. No network, external service, package installation or private history is required. Run `node start.mjs 100000 --en --json` to increase the history to 100,000 synthetic entries.

The script imports in batches, repeats the import, builds an encrypted local SQLite directory, closes and reopens it, checks an earlier plan, reviews the four sources and verifies revocation. After the timed lookup, the speaker adds a report and corrects its date. Check that the draft about the sweet stops while the promise remains on record. A separate archive can be opened by the user and stays quiet during automatic search. The temporary database is removed at the end.

The host knows the two subjects of this review. The time and storage measurements are for local, short, synthetic turns. Coverage of free-form questions is a separate experiment. The bundled MIT preview can be installed into your own test project from the included tarball. Read `docs/continuity.md` before enabling it across applications.
