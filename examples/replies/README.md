# 接着这句聊 · Follow a direct reply

[试试合唱团的故事](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/tonight/#replies) · [Try it in English](https://joyozhang333-lgtm.github.io/here-evidence-memory/tonight/#replies) · [Example](start.mjs) · [Host contract](#host-contract) · [Replay](#replay) · [Raw counts](observed.json)

三月，她说自己没答应去合唱团。十月，她点开那篇日记，在陪伴应用里回了一句。

> 上周我进合唱团了。人多反倒很安心。独唱还是算了。

现在指挥请她独唱开头那一句。十月的话能帮助手问得更具体。今天想不想试，只有她自己知道。如果十月写的是“室友参加合唱团，第一次就被挑去独唱”，即使她是直接回复三月的日记，也不能说她本人加入了合唱团。

## 跑一遍

在本仓库根目录执行。需要 Node.js 20 或更新版。

```sh
npm ci --ignore-scripts
npm run build
node examples/replies/start.mjs
node --test test/replies.test.mjs
```

也可以在独立目录安装 [0.7.0-rc.3](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/preview/0.7.0-rc.3/here-evidence-memory-0.7.0-rc.3.tgz)，核对 [SHA-256](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/preview/0.7.0-rc.3/SHA256SUMS.txt)，把 [reader.mjs](reader.mjs)、[start.mjs](start.mjs) 放在同一目录，运行 `node start.mjs`。两个文件是接入示例，独立于已发布的 SDK 安装包。读取指定原话不需要下载向量模型。

- **本人点开一条旧消息。** 应用从已经核验的消息列表取地址，调用 `inspect`。本人选择查看回复时，`open(0)` 最多多读一条。两个产品的授权都得有效。只向本人展示原话。另见[从导出包开始](../../docs/import.md)。
- **只记得一点线索。** 提供本地索引，先用 `search` 找候选。每个候选最多多看一条直接回复。搜索结果里已经有那句，就返回位置，避免再读。撤销、改动、退出或新查询后，旧视图失效。
- **以前的记录没有保存回复关系。** 先查原话，让人选中确认。普通导出文件里的父子节点可能表示对话分支或模型推理过程。不能据此声称用户曾选中过某句。不要从同名、相近时间或模型的猜测补造这段关系。

## Host contract

This optional owner-facing example works with the unmodified 0.7.0-rc.3 SDK. `reader.mjs` uses standard JavaScript. `start.mjs` simulates sign-in and two source apps. The host provides durable storage, authentication, app-level consent and the authoritative reply relation. Nothing here signs into a provider, sends memory to a model, changes a calendar or establishes a fact about the user.

1. Resolve the tenant, internal user ID, space and reading product on the server. Bind one new reader to that exact login. Set `products` to the specific authorized sources, with the optional inclusive `since` and `asOf` time window in UTC milliseconds. Check the current grant in each product. Do not identify people by words in the archive.
2. Record the two immutable source positions **only when the author uses Reply** and consents to this use. Keep that metadata under the source’s own access controls. A position contains product, session ID, turn ID and timestamp. Store no duplicate text in this relationship. Treat the mapping itself as sensitive. Use a durable owner-scoped lookup in both directions. Use versioned positions for edits and never recycle identifiers.
3. Supply fast, synchronous, read-only, non-reentrant callbacks. `signedIn(login)` checks this particular session, including the calling product. `version(login)` returns a nonnegative, never-reused safe integer tracking source, link and permission mutations. `resolve(login, origin)` consults the authorized source catalog. In either direction return the same `{parent,reply}`, with the original owner fields `tenantId,userId,space` attached separately to each address. Return null for hidden messages, edits, ambiguous or multiple edges, unverifiable authorship, missing permission, intervening privacy boundaries or a stale catalog. Confirm the earlier and later source have the same verified author. A host using remote services must refresh an authorized, consistent view before serving the request. Callbacks must never fetch the whole archive on demand.
4. `inspect` requires a server-selected address with its owner fields, or pass the local encoder settings in `index`, call `prepare` and use `search`. The latter is for previously authorized history only. Honor private, paused or disallowed requests before invoking either path. Settings default to four leads and 2,400 UTF-16 code units total, including opened replies. The initial query and an expansion each have a read budget. An expansion cannot trigger a new search. `open(i)` takes a position in the current view, never a message ID supplied by a model.
5. Read `view.read()` immediately before display and check the actual login again before delivery. It returns immutable display fields or null. A visible pair includes a direction and either `other` or a zero-based `otherIndex` in that same result. `reads()` counts original reads, excluding lookup metadata, the initial index build and encoder calls. No automatic tag, profile, model packet or implied decision follows. Multiple links can require a separate, user-directed conversation view.
6. Close and discard this handle, rendered quotes, caches, drafts, in-flight work and any local encoder on sign-out, removal, timeout or account switch. Purge withdrawn source links and invalidate the generation even when the memory database also changed. A copied response already delivered cannot be recalled. Untrusted agents must have no access to these handles or resolution callbacks. The example cannot detect lies from a trusted host.

## Replay

[Fixed protocol](PROTOCOL.md) · [24 invented cases](cases.json) · [Counts and file digests](observed.json). Every story was written by the product team. Two questions per story refer to the same change. The two backgrounds reuse these questions. The results are diagnostics, not independent samples or a general memory score.

One account across three simulated apps, 500 sessions and 5,000 input messages. A prior statement, a later reply and a remark about another person appeared in three different apps. We changed the background while keeping the questions and placement fixed. Prior letters and repetitive daily routines make up one background. The second uses public LongMemEval-S Chinese translations as distractors. There is no training or model generation in these runs.

| What was available | Both originals, fictional /48 | Both, mixed /48 | Other person's remark in view, mixed /48 | Reads, mixed /72 questions |
| --- | ---: | ---: | ---: | ---: |
| Top eight by text alone | 19 | 23 | 35 | 560 |
| Diversify the text results | 23 | 22 | 34 | 560 budgeted |
| Four hits, no target replies | 11 | 16 | 31 | 313 |
| Four hits, half the stories have a direct reply | 24 | 27 | 31 | 335 |
| Four hits, all stories use Reply | 40 | 39 | 31 | 357 |
| Four hits, the reply concerns somebody else | 13 | 17 | 40 | 332 |

- Only 4,998 messages were admitted. Two fictional replies in stories 17 and 19 contained wording that the privacy filter refused. All four affected questions stay in the denominator. Two prompts were also blocked. The 24 additional questions without specified answers all returned leads in every condition. Another person's remark ranked first on 8 of 48 questions. These are not verified answers.
- The first two rows use only message text. The second is a slow offline ranking experiment inspired by [neighborhood density correction](https://arxiv.org/abs/1710.04087), with different scoring and a bounded pool. It simulates opening eight originals. In the mixed background it gained one pair and lost two. It does not ship in the SDK. `lookupMsCached` excludes embedding generation and the second row excludes original reads.
- The other rows use extra source metadata and up to four additional reads. Each has 493 irrelevant reply pairs in the background. Full coverage adds 22 readable story links, half coverage adds 10, and the misleading condition adds 24. Without relevant links, spending just four reads on direct search lost seven mixed-background pairs relative to eight. Keep the full search budget when your product has no source links. The last condition brought a relative or other person's story into view on nine additional mixed-background questions compared with the four-hit control.
- In the data, `perGroup` reports the three consecutive groups of eight stories. `added`, `lost` and `otherAdded` compare with the eight-hit baseline for `extra` and `none`, and with the four-hit `none` control for the other cases. Direct lookup in `reopen` starts from a deliberately selected prior message. It cannot measure whether a search would find that message.

### Commands

Use the [local model and public data instructions](../../docs/compact-zh.md#reproduce). Set `BGE` to the verified BGE directory and `PYTHON` to the local Python with the listed dependencies. Use Node 24, run from repository root and use new output filenames. The second command needs only the local model. The third also needs the exact public holdout and public embedding cache. No customer archives.

```sh
node examples/replies/reopen.mjs "$RUN/reopen.json"
node --experimental-transform-types examples/replies/compare.mjs "$BGE" "$RUN/fictional.json"
node --experimental-transform-types examples/replies/compare.mjs "$BGE" "$RUN/both.json" "$RUN/holdout-zh" "$RUN/bge"
```

On an Apple M2 with Node 24.14.0, three separate runs each reopened an encrypted SQLite store 12 times and checked 288 warm views with simulated logins. Every round recovered both originals in 22 of 24 stories. The two rejected messages stayed absent. Totals per run were 264 pairs and 24 first messages only, for 552 original reads. The measured warm median was 0.386–0.390 ms and P95 was 0.515–0.516 ms. The median first view including reopening was 0.942–0.947 ms inside the running process. The database was 1.245–1.249 MB after closing. This was direct lookup with no vector index, no model and no network. The in-memory host map held 515 reply pairs outside the measured database. Timing includes the simulated login, inspecting the first message, attempting to open its direct reply, verifying the view and ending the login. Real source checks, concurrent writes, remote identity and device costs need separate measurement.
