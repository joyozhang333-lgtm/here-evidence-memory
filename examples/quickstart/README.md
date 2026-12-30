# 忆序 Timeply · 修表铺的钥匙

[打开演示](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/#path) · [中文手册](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/timeply-zh.pdf) · [English guide](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/timeply-en.pdf) · [Download the offline kit](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/timeply-start.zip)

## 先在自己的电脑上试一遍

下载压缩包，在一个新目录里解压。用 Node.js 24 进入解压后的 `timeply-start` 目录，执行下面这行。可断网运行，不用装依赖，也不用模型密钥。部分 Node 版本会显示 SQLite 实验性功能提示。

```sh
node start.mjs
```

先在日记和陪伴助手里写入虚构发言。把数据库关掉。再用同一人的另一个登录身份打开倾诉助手，问「今天，我把店里的钥匙交了」。两组测试分别使用 1,000 和 5,000 条消息。身份核验和用户同意由示例模拟。导入、再次导入、读写、关闭重开、检索、撤回与权限检查调用稳定版 SDK 0.6.4。

| 操作 | 验收 |
| --- | --- |
| 重复导入相同的消息 | 第二次新增 0 条 |
| 尚未开启共享，或换了账号、空间 | 读不到这个人的三句话 |
| 在已获授权的第三款应用里问钥匙 | 找到二月的修表铺、六月的打算和十月搬回家的工作台 |
| 又出现分店的钥匙 | 要先弄清是哪一把。删掉分店那条，重新查询才恢复三句 |
| 撤回十月的原话 | 旧结果失效。六月的计划还在，搬回家的结果已经不能引用 |
| 日记退出共享，再关库重开 | 只剩陪伴助手里六月的那句话 |

试一下 `node start.mjs --one-read`。把查找限制在读取一次原文，返回的原话应为零。这个示例给普通查询设置了 128 次的上限，偶尔也会耗尽预算。这时需要更具体的线索。脚本下半段是独立的固定样本检查，允许最多两次遍历，不会用其结果替代上半段查找。不要在产品中自动放宽上限。

这个问题刻意保留了「钥匙」。字面线索能把几句话联系起来，仍需用户或接入方判断它们是否讲同一件事。换个说法可能找不到。有争议时先等用户确认。示例不生成答复，不把原话发给模型。`examples/quickstart/check.mjs` 是完整运行代码。

若要接入自己的产品，在另一个项目里安装压缩包附带的 `here-evidence-memory-0.6.4.tgz`。生产环境使用服务端核验的身份，单独取得每款产品的授权。给数据库配置安全保管的长期密钥。这里的随机密钥、临时文件和固定登录表只用来测试。完整步骤见[接入文档](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/guide/)。

## Run it in English

Extract the ZIP to a new directory. In `timeply-start`, use Node.js 24. The command runs offline with the bundled components from release 0.6.4. No model or npm install is required. Node may print an experimental SQLite warning.

```sh
node start.mjs --en
```

A fictional owner shares two sources with a third app. The test imports each source twice, closes the encrypted SQLite store and reopens it. It checks all three dated quotes, the ambiguity of a second key, withdrawing a single line, revoking a source and opening a different user or space. The earlier search results must expire on each change. The final lookup after a restart retains only the June plan. Repeated words make this case searchable. A match cannot establish how the owner feels today.

Try `node start.mjs --en --one-read`. The lookup cannot return three complete records with a single read, so it returns no quotes. Even the example’s 128-read budget can be too small. Ask for a narrower clue. The separate fixture checks allow up to two passes. Their results never replace the bounded lookup. Do not use a larger automatic retry in a live request.

The demo supplies simulated identity and approval decisions. Its temporary store and random key are discarded. Never use them for real messages. An actual host resolves identity and consent on the server, keeps a stable key and checks the login and current permissions before showing a result. See the [integration guide](https://joyozhang333-lgtm.github.io/here-evidence-memory/guide/).

## Reproduce measurements

Run `node start.mjs --1000 --json` and `node start.mjs --5000 --json` in separate processes. Add `--en` for English. Every run uses a new key. The first lookup starts after reopening and enabling the reader. It excludes import, building the index, sign-in, model time and network latency. The count is the SDK's original-row read budget, including rechecks. It excludes index traffic. The size covers the closed main database before the reader opts in. Keys, database pages and host load can affect the numbers. The script prints the synthetic quotes.

To compare separate limits on the same synthetic database, run `node start.mjs --compare-budgets`. It prints JSON lines. For each count, `out[limit]` contains `[foundAllThree, reservedReads]`. Add `--repeat-100` to build 100 new databases per size. The [measured sample](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/codex/initial-release/examples/quickstart/results.json) uses the same single Chinese question every time. It measures a cap on original-row reservations. It cannot establish general recall accuracy.

The source repository also supports `node examples/quickstart/check.mjs` after a local build. That runs the working tree. Use the ZIP to reproduce the stable SDK example. The historical package name and its original banner remain unchanged in the ZIP. Verify the external [checksums](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/timeply-start.sha256) before running the download.
