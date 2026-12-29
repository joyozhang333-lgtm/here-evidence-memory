# 每天多聊一句，半年后还找得回来吗？

[亲自试用](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/import/) · [Try the story](https://joyozhang333-lgtm.github.io/here-evidence-memory/import/) · [SDK 0.7.0-rc.3](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/preview/0.7.0-rc.3/here-evidence-memory-0.7.0-rc.3.tgz) · [Offline kit](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/preview/0.7.0-rc.3/meetanew-import.zip) · [SHA-256](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/preview/0.7.0-rc.3/SHA256SUMS.txt) · [Data](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/growth.json) · [Methods in English](#replay)

“我答应主持年会。”两个月后，又说“工作室的年会昨天开完了”。搜“年会”，这两句都能找到。第三句没有用这个词。“临时停电，我拿着手电在门口领人进场，整晚没上台。”

这三句能说明说话的人当晚没上台。谁主持了年会？还不知道。至于明年愿不愿意主持，应该重新问本人。

**试一次。** 打开导入工具，选“谁主持了年会？”，勾前三句，搜“年会”。展开已选的前后文，核对后再给同一模拟账号的另一个助手看。试着撤回。导出文件可能有遗漏，预览不会替你断定哪一句紧接着另一句。

## 逐条记与一次导入

在一台 Apple M2 上，给三款模拟应用同一个内部账号。按同样的顺序存入 5,000 条虚构中文发言，去掉主题标签。集中建索引与每条发言后更新索引分别测试。逐条写入期间，关库重开 22 次，每次重新检查登录，用零条原文恢复索引。这里模拟登录状态，没有使用第三方账号。

每次检查，问同样的 60 个问题。48 问涉及 24 组前后变化，另 12 问没有答案。每问最多打开 12 条原话，看排在前五的结果。下表“找齐”要求前后两句都出现，“排序一致”要求两次建索引得到的整列结果完全相同。

| 编码方式 | 发言条数 | 索引方式 | 逐条找齐 /48 | 集中找齐 /48 | 排序一致 /60 |
| --- | ---: | --- | ---: | ---: | ---: |
| BGE 中文 2 位 | 1,000 | adaptive | 4 | 16 | 1 |
| BGE 中文 2 位 | 1,000 | streaming | 16 | 16 | 60 |
| BGE 中文 2 位 | 5,000 | adaptive | 0 | 14 | 0 |
| BGE 中文 2 位 | 5,000 | streaming | 12 | 12 | 60 |
| E5 多语言 4 位 | 1,000 | adaptive | 5 | 15 | 0 |
| E5 多语言 4 位 | 1,000 | streaming | 13 | 13 | 60 |
| E5 多语言 4 位 | 5,000 | adaptive | 3 | 10 | 1 |
| E5 多语言 4 位 | 5,000 | streaming | 9 | 9 | 60 |

**怎样选。** 已经有完整历史，可以先试集中建索引。每条新消息都要更新时，可以试 `streaming`。两种都是可选试验，默认仍为 `cosine`。新方法解决了这次的写入分批差异。BGE 逐条写入 5,000 句后，仍有 34 问只找回一半、2 问两句都没找到，另一个人的经历有 3 次排第一。12 个没有答案的问题都有候选。候选只能给本人查找，不能当作答案或执行依据。

**花费。** BGE 逐条写入跑了三次。5,000 条短消息的加密 SQLite 主文件关库后 1,978,368–1,990,656 字节，包含一份 722,096 字节的索引内容。1,000 条时索引 146,096 字节。BGE 模型和分词器另约 24.45 MB。数据库用量取决于消息长度、页分配、快照数量和备份策略。活跃日志、进程、目录、备份、模型和临时文件另算。多读者可能各存一份索引。

逐条编码、压缩和建索引累计 18.29–19.51 秒，分散到 5,000 次写入。一次更新中位 3.64–3.88 毫秒。重开后恢复最后一份索引 1.008–1.162 毫秒，只计 `prepare`。预热查询中位 4.69–5.19 毫秒，P95 为 5.37–5.78 毫秒。只看原话时，发给聊天模型的输入为 0 token。仍有本地分词、编码、扫描和核验开销。数字不含手机、网络或生成回答。需要发给模型时，另看[完整引用和输入预算](compact-zh.md)。

**怎样省空间。** 每次保存，都在同一次 SQLite 事务中释放该读者的旧索引，再写新索引。替换失败会回滚。测试故意中断插入，关闭再打开文件，检查两个读者保存的内容和上一次相同。此操作不删聊天原文，也不保证已有数据库文件立即变小。单次旧版对照使用同一工作负载，主文件为 2,707,456 字节。只在需要跨登录保留时保存快照，避免每到一条消息都重写整个文件。

**大量旧记录导入时的内存。** `streaming` 每编码完一批就压缩，下一批失败时回滚到原来的位置、均值和分数参数。单批一条、512 维、2 位时，5 万条的数组缓冲区观测值从 102,397,952 降到 7,211,008 字节。另做 5,000 条对照，从 10,237,952 降到 732,160 字节。每 1,000 条在下一次编码前触发垃圾回收后采样，扣除基线。使用相同的合成向量，不含真实编码器。这个数字只反映采样到的数组缓冲区。消息列表、应用对象、进程占用和瞬时峰值可能更大。`adaptive` 集中建索引还要保留一整批向量。

## 藏在下一句里的变化

另一组 24 件事。每件有一个旧决定、一句线索、一句后续、另一人的相似经历。每件两种问法和一道没说过的问题。三款应用，共 500 段对话，5,000 条发言。没有主题编号。所有原话在对照组中仍属于同一产品，只把后续和远处另一条发言交换位置。两组都用一次建好的 BGE 2 位 `adaptive`，每批编码一条。

| 每次最多读 8 条原话 | 后续紧接线索，找齐 /48 | 后续在另一次对话，找齐 /48 |
| --- | ---: | ---: |
| 每段对话最多给一句 | 2 | 17 |
| 每段对话最多给两句 | 17 | 17 |
| 先找 4 条，再核对各自下一句 | 34 | 6 |

只要把后续挪走，顺着读就容易读偏。建议先呈现最相关的几条，请本人选择是否展开，只有本人确认才能把几句话关联起来。控制组每次仍给顺着读的办法预留四次查阅，读不到时不挪作他用。全量结果包含一次问句被判作当前要求而没有检索的失败。两组都有 6 问把他人的经历排第一。24 问没有答案，语义搜索仍每次都有候选。多看一句既不能确认是同一件事，也不能据此授权模型。

## Implementation

When you can prove the order in an authenticated conversation, `nextOriginal` lets its owner inspect one following user message. A separate `turnsPerSession:2` setting retains two independently ranked matches. An application with only an export should use `revisit` on user-selected addresses and disclose that there may be gaps. See the [executable example](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/codex/initial-release/examples/import/next-demo.mjs).

```js
// Host variables must come from the signed-in application and the same approved scope.
const finder = reader.localFinder({
  products, dimensions: 512, bits: 2, similarity: "streaming", batchSize: 1,
  encode: localBge, isActive: signedIn,
  snapshot: {encoderId: pinnedEncoderVersion, maxBytes: 2_000_000}
})
try {
  const ready = await finder.prepare({maxReads: approvedNewRows})
  if (ready.state === "ok") {
    const leads = await finder.find(question, {limit: 4, maxReads: 8, turnsPerSession: 2})
    if (leads.state === "ok" && reader.isCurrent(leads) && leads.evidence.length) {
      // Only in response to the owner's choice, while this search is current.
      const more = reader.nextOriginal(leads, chosenIndex, {signedIn, nextUserTurn})
      if (more.state === "ok" && reader.isCurrent(more)) showOwner(more.evidence[0])
    }
    if (shouldCheckpoint && signedIn()) finder.save()
  }
} finally {
  finder.close()
}
```

- Treat every callback as trusted host code. Bind `signedIn` to one login instance and `nextUserTurn` to the same tenant, user, space, product, session and unchanged transcript revision. Return only `{product, sessionId, turnId, at}` or `null`. A direct lookup checks identity and time again. Refuse cuts, edits, equal timestamps, missing or hidden messages, expired permissions, and unverifiable paths. Never infer continuity from row numbers, a sorted export or timestamps alone. The default maximum gap is 30 minutes and can be narrowed.
- Set a combined read budget in the host. Each explicit request may spend **one additional read** beyond the search. No broad scan or chain. Both quotes together must fit the original per-pair character allowance. The returned receipt is for owner inspection, ineligible for a model packet. Revalidate immediately before display or confirmation and clear the UI on logout. New search, changed order, added messages, new grants or closure can invalidate a result. Existing text shown to a user cannot be recalled.
- Open a persistent store with the correct key. The encrypted checkpoint is optional. It belongs to one reader, scope, grant revision, encoder ID and settings. On any change to model files, tokenizer, truncation, normalization or batching, give the encoder a different version. If the old checkpoint is incompatible, prepare again with an explicit budget. Do not use cached state to work around a missing permission. The caller owns the encoder, key, source authentication and retention.
- Growth is stable for identical ordered inputs, permissions and encoder outputs. Int8 activations can depend on other examples in a batch. Streaming defaults to one passage per call. Larger batches may be faster during a backfill and may change rankings. A fixed bulk pass and an incremental build can legitimately differ when their encoder inputs differ. [The earlier 13/48 measurement](compact-zh.md) used a different batch setting.

### Index arithmetic

The adaptive method chooses the center on the first nonempty build. Below 64 passages that means a zero center and a fixed penalty even after thousands of appends. Streaming encodes a passage relative to the mean of *reconstructed* unit vectors up to that point. For row i, quantize the residual, decode it as dᵢ, and store kᵢ, the inverse length of the reconstructed row, in the existing bias field.

```text
m₀ = 0
vᵢ = (mᵢ₋₁ + dᵢ) kᵢ
mᵢ = mᵢ₋₁ + (vᵢ − mᵢ₋₁) / i
a = q − (1 − β) mₙ
p₀ = 0
scoreᵢ = (pᵢ₋₁ + a · dᵢ) kᵢ
pᵢ = pᵢ₋₁ + (scoreᵢ − pᵢ₋₁) / i
```

For unit vectors the score differs from the centered, length-penalized dot product only by a query constant, up to rounding. Update p before filtering. The search scans every vector, keeping one prefix projection and a bounded heap. It does not decode a full matrix per query. The checkpoint takes `48 + 4 × dimensions + n × (16 + bits × dimensions / 8)` bytes before its envelope.

At 64, 128 and each multiple of 256 rows, reassess residual overlap on up to 128 positions sampled evenly from the compressed prefix. For the two-bit quantizer the Gaussian approximation to input/output correlation is 0.93867. The correction uses its fourth power, 0.77635479, on pairwise squared dot products above the isotropic baseline. This heuristic and the adaptive thresholds are uncalibrated. The score is neither confidence nor evidence of a match.

### Public replay

These questions had already been inspected. No claims about a new holdout, production users, therapeutic effects or generated answers. Same stored passage and query vectors, plain query prefix, no text reranking in this table. LongMemEval counts all labeled sessions found in five results for supported questions. LifeBench uses the eligible **67 of 3,380** questions under the source filter. The metadata in [the aggregate file](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/growth.json) also includes reranked and lexical comparisons.

| Test | Cosine | Adaptive | Streaming |
| --- | ---: | ---: | ---: |
| LongMemEval-S translated Chinese, BGE 2-bit /342 | 307 | 303 | 302 |
| Same, BGE 4-bit /342 | 305 | 303 | 303 |
| Same, E5 4-bit /342 | 307 | 308 | 309 |
| LongMemEval-S English, E5 4-bit /365 | 323 | 318 | 315 |
| LifeBench, BGE 2-bit /67 | 45 | 46 | 45 |
| LifeBench, BGE 4-bit /67 | 46 | 46 | 47 |

## Handling failures

Streaming packs each completed encoder batch immediately, wiping the normalized scratch vectors. A later failure restores the previous compressed length, mean and penalty, including the unfilled end of a storage block. A concurrent logout erases the handle instead. Reusing one synthetic 512-dimensional vector let us isolate retention of temporary per-row buffers. At 50,000 rows and 2 bits, the largest sampled ArrayBuffer increase with the earlier bulk implementation was 102,397,952 bytes. This implementation measured 7,211,008 bytes on Node 24.14.0 after forced collections at 1,000-row intervals. This does not bound the process high-water mark. Source documents, the host runtime and actual model memory are outside this comparison.

## Replay

Use Node 24 and a fresh scratch directory outside your checkout. Run `npm ci --ignore-scripts` then `npm run build`. Follow [the pinned encoder and public-data instructions](compact-zh.md#reproduce) first. Define `BGE`, `E5`, `PYTHON`, `LIFE` and `RUN` accordingly. The synthetic tests never read a real account. The public comparison needs the generated, hash-checked input directories and the public embedding caches. Set `EN_INPUT` to the exported English holdout directory and `EN_CACHE` to the directory containing its `public-e5-v1.sqlite`. Do not export user data.

```sh
export PYTHON OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
node examples/import/next-demo.mjs
# Sample live ArrayBuffers every 1,000 rows with a reusable synthetic vector.
# Compare retained dense passages (adaptive) and incremental packing (streaming).
node --expose-gc examples/next-original/buffers.mjs adaptive 50000 2
node --expose-gc examples/next-original/buffers.mjs streaming 50000 2
for suffix in b c d
do
  node examples/next-original/growth.mjs "$BGE" "$RUN/grow-$suffix.json" bge-zh 2
done
node examples/next-original/growth.mjs "$E5" "$RUN/grow-e5.json" e5 4
node examples/next-original/comparison.mjs "$BGE" "$RUN/solo.json" 1
node examples/next-original/comparison.mjs "$BGE" "$RUN/group.json" 32

export MEETANEW_STREAMING=1
P="$RUN/fit1"
mkdir -p "$P"
for bits in 2 4
do
  node scripts/eval/finder/public.mjs "$RUN/holdout-zh" "$RUN/bge" "$P/zh-$bits.json" --bge-zh "$bits" plain
  node scripts/eval/lifebench.mjs "$LIFE" - "$RUN/bge/plain" --bge-zh "$bits" > "$P/life-$bits.json"
done
node scripts/eval/finder/public.mjs "$EN_INPUT" "$EN_CACHE" "$P/en-e5.json"
node scripts/eval/finder/public.mjs "$RUN/holdout-zh" "$RUN/zh" "$P/zh-e5.json"
node scripts/eval/finder/changes.mjs "$RUN/holdout-zh" "$RUN/bge" "$BGE" "$P/other.json" --bge-zh
node examples/next-original/summarize.mjs "$RUN" "$RUN/replayed.json"
```

The summarizer re-counts paired evidence from returned source positions and checks the multiset of texts per product. The digest covers ordered positions, excluding time measurements. Warm percentiles use nearest-rank statistics across 60 questions after restore. Ranges span three BGE runs on one Apple M2. E5 was a single cross-check. Preparation times exclude the application write, login, checkpoint, and query phases. File sizes are main SQLite files after close, excluding logs and keys. Timings and exact rankings may differ on other machines. This is a development diagnostic with easy distractors and deliberately hard changes. No clinical or end-to-end accuracy is implied.
