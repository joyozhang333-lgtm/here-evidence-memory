# 下次，还能从一句找到后来那句吗？ · A return visit

[生日的花](https://guichu.chat/timeply/zh/continuity/#return-visit) · [放进抽屉的信](https://guichu.chat/timeply/zh/continuity/#return-letter) · [Try the English replay](https://joyozhang333-lgtm.github.io/here-evidence-memory/continuity/#return-visit) · [方法](PROTOCOL.md) · [原始计数](rebuilt.json) · [时间与空间](measurements.json)

去年她原本想给前夫订生日花。填地址时，她改成了自己的办公室。另一束白桔梗确实寄给了他，那天是结婚纪念日。

今年她说，“我想把花送给他。你会觉得我又退回去了吗？”

只听今天的话，可以问，“你说的退回去，是回到怎样的日子？”如果她想一起回看，也可以问，“上次你把地址改成自己的办公室时，最在意的是什么？今年呢？”

上次说的是哪一束花、是否把那两句原话一起留到今天、今天想怎么做，分别由她决定。网页用虚构账号回放本地程序的结果，回应是手写示例。页面不会替访问者开通共享。

## 实际接入

用户点开历史里的一句，应用可以用原始来源编号找回另一句。两个产品需要接到同一服务端账号和空间。先由宿主核实登录、产品和现有共享权限，再由本人单独选择哪些应用可以使用这条关联。此处的选择只限定这条关联，原聊天和其他检索入口有各自的权限。

**同一次核对**只把两句摆在眼前。用户可以停在这里。**下次也记得**另存一条加密记录，里面有两句的来源位置、可回看应用和校验信息。没有第二份聊天正文，也没有“已经放下”之类的人格或情绪判断。删除关联不删除聊天。新消息可能使屏幕上的旧结果失效，重新打开时仍显示这两句的原文。判断现在要听今天的话。

下例用 Node.js 24 和仓库内的预览版 SDK。可以先断网试试手动选取的路径。脚本只生成合成数据，临时目录用完即删。

```sh
npm ci --ignore-scripts
npm run build
node --test test/return-visit.test.mjs
node examples/return-visit/start.mjs
node examples/return-visit/start.mjs --large
node examples/return-visit/story.mjs
node examples/return-visit/footprint.mjs
```

## Integration boundary

This optional backend example uses the existing SDK. It changes neither the SDK defaults nor the account’s topic graph. Use it for two messages a person wants to revisit. Use the SDK’s [topic history](../../docs/continuity.md) to compare changes to a known goal over time.

```js
const shelf = openShelf({filename, key: settingsKey})
const visit = shelf.forLogin({
  memory, owner, product, products, isActive: currentVerifiedLogin
})
const choice = visit.inspect([earlierAddress, laterAddress])
// Render only a fresh choice.read(). Stop here for a one-time review.
// On a separate save action, show the two quotes and exact destination apps.
const saved = await visit.keep(choice, approvedApps, askOwnerToSave)
visit.close()

// A later, independently authenticated login, possibly another product.
const later = shelf.forLogin(verifiedHostSettings)
const view = later.fromSource(selectedHistoryRow)
const quotes = view.read() // null when the link or authorization is unavailable
// Only on a separate owner action
const removed = await later.remove(view, askOwnerToUnlink)
later.close()
shelf.close()
```

- Import `openShelf` from [shelf.mjs](shelf.mjs). The server supplies `owner` with verified tenantId, userId and space. It binds one allowed product, a list of readable products and a synchronous login guard to each handle. Never infer identity by nickname or content. None of these parameters, choices, addresses or methods are model tools.
- To start from an [unlinked search](../personal-search/README.md), use `visit.startSearch(encoder)` and its prepare, ask, compare and choose methods. A selection in that view is temporary. Only a separate `keep` call with a fresh receipt and a positive answer can save it. Use one interaction at a time. Close the viewer and encoder on navigation or logout.
- The old source can come from either side. No saved slot is needed for `fromSource`. If two visible pairs share the same source, it reports ambiguity. With more than eight indexed matches it stops. There is no recursive traversal. For a preselected pair, a confidential host can retain the random slot and call `open(slot)`. An address or slot by itself grants no authority. Duplicate pairs are refused, including in reverse order. Remove the old pair before changing its audience.
- The host checks `read()` immediately before rendering, discards copies on navigation, invalidation or logout, and never treats a display grant as permission to send text to a model. The SDK checks login, access, time, source and revision again. This example also suspends pair lookup in on-request mode. The pair is historical evidence only. The person can correct the underlying record independently.
- Use dedicated, private local files and separate 32-byte secrets for the source database and the settings store. Keep keys out of the repository, client, logs and agent. Store them in the host's secret manager. Settings use [Node crypto](https://nodejs.org/docs/latest-v24.x/api/crypto.html) with HKDF-derived keys, authenticated AES-256-GCM envelopes, keyed account and source lookups and a reset generation. Equal tags, group sizes, record lengths and access patterns are visible in the file. Use a purpose-built access service for a shared deployment.
- `shelf.purge(owner)` clears the space’s saved pairs and changes an opaque reset marker to stop late saves from other logins. Call it at account erasure and durable policy changes. Every source policy revision independently disables earlier links, including after regrant. Erase stale rows and maintain the reset marker in the host's retention plan. Changes in two separate databases are not a distributed transaction. Serialize policy changes and account deletion in the host. After restoring any backups, reconcile erasures and consent before serving reads. [SQLite page reclamation](https://www.sqlite.org/pragma.html#pragma_auto_vacuum) does not erase copies, logs, the original chat or old backups.

## What did the extra two reads buy?

Each row covers the same 24 fictional histories in a 5,000-turn store. Each cell with a slash gives the number recovering both sources, followed by the number that also excluded the specific competing episode. The second number can still include unrelated material. All counts are out of 24. Never pool these rows as independent trials.

The simulated first visit supplied a correct detail. A perfect reviewer agreed to save every visible correct pair. The return question used the *other* wording without a hint. The seven-result control and five-plus-pair experiment each allow at most seven original reads. The latter opens the first available connection in rank order, even if it is wrong for this question. This is a diagnostic. The viewer waits for a person to select a source.

| Background and first wording | Saved | Five results | Seven results | Five plus one pair | Other story opened | Pair opened on an unanswerable question |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Repeated, specific first | 21 | 4 / 2 | 6 / 4 | 14 / 11 | 8 | 20 |
| Repeated, indirect first | 9 | 11 / 0 | 13 / 0 | 15 / 0 | 3 | 10 |
| Mixed, specific first | 22 | 7 / 4 | 9 / 4 | 16 / 9 | 8 | 16 |
| Mixed, indirect first | 12 | 12 / 1 | 14 / 0 | 16 / 1 | 5 | 13 |

On the mixed background with a specific first question, restricting expansion to the very first result reduced other-story openings from eight to four. Complete pairs fell from 16 to 15. Intentionally saving a competing episode instead of the correct update introduced that episode on nine more returns. The [protocol](PROTOCOL.md) and [full results](rebuilt.json) retain these adverse cases. A prior confirmation cannot establish what a new question is asking.

### Measured cost of opening a known pair

The flower example starts with the local Chinese encoder and 5,000 fictional turns. The two-pass first review opened 11 originals, including repeats. Then the encoder closed. A separate run appends 95,000 short turns *after* confirmation. A returning owner opens a known source, without a new question embedding, chat request or index build. Every successful return read two originals. Source-read counts exclude grant checks, SQLite metadata and file access.

| Archive on return | Reopen both stores and read, median / p95 | Same login, median / p95 |
| --- | ---: | ---: |
| 5,000 | 1.633 / 2.038 ms | 0.559 / 0.625 ms |
| 100,000 | 1.696 / 1.955 ms | 0.568 / 0.627 ms |

Apple M2, Node 24.15.0. Each row has 21 database reopenings in one process and 630 warm reads. OS caches stayed intact. No network, real authentication, UI or language generation is timed. The flower envelope uses 179 bytes plus two 32-byte source tags, an account tag, slot and indexes. Five fresh files with 5,000 independent short pairs measured a median **2,961,408 bytes** for the entire settings file, about 592 bytes per pair. A new settings file used 28,672 bytes. After removing all pairs it returned to 28,672 bytes in these trials. Original histories, backups and model weights are separate. See [measurements](measurements.json).

## Reproduction with a local encoder

Follow the [pinned BGE instructions](../../docs/compact-zh.md#reproduce) for the model, Python runtime and public dev/holdout text exports. Set `BGE`, `PYTHON`, `DEV_ZH` and `ZH_DATA`. For a CPU-only replay using just the first synthetic background, no public files or cache are needed. The optional worker never downloads models.

```sh
export PYTHON
RUN="$(mktemp -d)"
LOCAL_PYTHON="$PYTHON" node examples/return-visit/start.mjs "$BGE"
LOCAL_PYTHON="$PYTHON" node examples/return-visit/start.mjs "$BGE" --large
node examples/return-visit/replay.mjs "$BGE" "$RUN/repeated.json"
node examples/return-visit/rebuild.mjs "$BGE" "$DEV_ZH" "$ZH_DATA" "$RUN/slices"
node examples/return-visit/baselines.mjs "$BGE" "$ZH_DATA" "$RUN/slices" "$RUN/controls"
node examples/return-visit/replay.mjs "$BGE" "$RUN/return.json" "$ZH_DATA" "$RUN/slices"
```

The archived [earlier comparison](../personal-search/observed.json) used a different public vector cache. We detected a mismatch in 1,321 of 4,928 background vectors, despite identical selected text. The encoder’s quantized output can vary with batch composition. We did not determine the cause for every differing vector. The rebuild preserves the documented length-sorted batches of 24, including neighboring inputs. The two earlier scripts run in scratch space with the same new vectors, preserving their exact cross-checks and leaving the published files alone.

Rebuilt first searches returned 13 / 48 complete pairs before the optional adjustment and 19 / 48 after it, compared with 14 and 17 on the earlier cache. Both returned 34 / 48 with a correct extra clue and review. Both mixed return visits had 16 complete pairs in each direction. [Archived-cache return](published-cache.json) and [rebuilt return](rebuilt.json) retain the ordered vector hashes and all controls. Compare like builds only. Other platforms or model versions may differ. No test here estimates real usage, general assistant accuracy or counseling outcomes.
