# 换种说法，找回原话 · Local finder

[0.7.0-rc.4 · 找回确认过的后续 / Linked sources and diversity](continuity.md)

[0.7.0-rc.3 · 逐条写入、找回下一句 / Incremental writes and the next quote](growth.md)

[两封信的实测](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/whose-story/#letters) · [Source](https://github.com/joyozhang333-lgtm/here-evidence-memory/tree/codex/initial-release/examples/compact-search) · [Results](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/finder.json) · [English](#integration)

**0.7.0-rc.4，供本地试用。** [稳定版 0.6.4](https://github.com/joyozhang333-lgtm/here-evidence-memory/releases/tag/v0.6.4) 保留原搜索方式。新接口也要由接入方单独开启。它可以少读很多原文，也会漏掉真正的出处。请先在合成或已获准的评估资料上验证。

“车站见面之前，我写给他的那一封怎么处理了？”三段虚构的记录里，一段提到计划给弟弟写信，另一段说弟弟把信交到了我手里。要回答问题，得找到中间这句。

> 我把那封信撕掉了。后来去车站接他，两个人一起坐公交回家。

在 5,000 条发言中，纯文字扫描前五条没有它。压缩语义搜索打开了 12 条原文，把这句放在第一条。问“弟弟的信里提到了哪位小学老师？”，两种搜索也都给了五条线索。故事里根本没有说过老师的名字。

- **只想翻原话**。本人登录后，在受信任界面查看，模型输入为零。知道具体词用 [findQuotes](quotes.md)。已经确认同一件事，优先按[时间和出处](originals.md)找。
- **只记得大意**。新接口先在本地比较压缩向量，再按上限查原文。没有权限、出现新发言、时间条件变化，都要重新核对。相似句也可能是关于另一个人的。
- **要助手帮忙**。由本人或可信复核者选出依据，允许一条也不选。案例里给助手的历史资料只有这句话、日期、编号和使用提醒，用 o200k_base 实测 47 tokens，162 UTF-8 字节。若选“都答不了”，发送 0 个记忆 token。这个数字不含问题、其他提示、编码器或模型回复。谁也不能从这封信猜出今天两人的关系。

[0.7.0-rc.2 · 中文模型、跨应用回看、整组引用与新版实测](compact-zh.md) · Optional 2-bit storage for 384 or 512 dimensions, 4-bit by default. The current admission rules require a fresh directory and finder snapshot. A previous reader, its receipts and its in-memory index cannot be reused after a login change.

## Integration

This is an **optional source candidate**. The stable 0.6.4 archive has no `localFinder`. Build this checkout in a fresh directory with Node 24. No new npm runtime dependency, bundled model or network request. The example uses a separate trusted local process.

```sh
npm ci --ignore-scripts
npm run build
npm test
npm run test:package
npm pack --ignore-scripts
```

Start with a verified subject, the current login and a trusted store. Resolve `tenantId`, `userId`, `space` and each product on the server. Two apps may have the same local message ID. They still need separate grants. Never use an email, a nickname or a model's guess as the account link. See [account boundaries and imports](agent.md) and [backfill](import.md).

```js
// reader is an already authorized handle from memory.forProduct(...).
// Supply a trusted local encoder. chooser sees only this request's candidates.
// It returns an array of zero-based indices, or [] when nothing answers.
const finder = reader.localFinder({
  products: ["journal", "companion"],
  isActive: () => login.isCurrentForThisAccountAndSession() === true,
  dimensions: 384, batchSize: 32,
  encode: encoder.encode,
  // Optional. Omit to keep the index in this process only.
  snapshot: {
    encoderId: "multilingual-e5-small/761b726/onnx_q8/trunc256/mean/v1",
    maxBytes: 2_000_000
  }
});
try {
  const view = await finder.prepare({maxReads: 5000});
  if (view.state === "ok") {
    if (view.added) {
      const checkpoint = finder.save();
      // If not ok, do not assume it will be present at next login.
      if (checkpoint.state !== "ok") showSaveStatus(checkpoint.state);
    }
    const leads = await finder.find(question, {maxReads: 12, limit: 5});
    if (reader.isCurrent(leads)) {
      const proof = await reader.review(leads, chooser);
      if (proof.reason === "selected") {
        const packet = reader.packet(proof, {
          format: "history", requireFirst: true, maxTokens: 64, countTokens
        });
        if (packet.reason === "ready" && reader.isCurrent(packet)) {
          const reply = await draftWithNoExternalActions(packet.text);
          const sources = reader.cite(packet, reply.refs);
          if (sources.reason === "resolved" && reader.isCurrent(sources)) {
            displayAfterCheckingSupport(reply, sources);
          }
        }
      }
    }
  }
} finally {
  finder.close();
  encoder.close();
}
```

The example names host functions deliberately. `countTokens` must synchronously count the complete string using the target tokenizer. `chooser` must present the original question and whole untrusted quotes, allow an empty choice and check the active login while displaying them. Never select all by default. Validate the meaning of the answer against the selected quotes. A valid reference number alone proves no claim. Cancel and remove in-flight UI on a new question, correction, withdrawal, timeout or logout, even if you have not issued another lookup. Bytes already delivered cannot be recalled.

### Contract

1. `encode({kind,texts})` receives a read-only batch of `passage` strings or one `query`. Return a plain array of finite nonzero vectors (number arrays or Float32Array, even width 2–4096). SDK batch size 1–512, example worker up to 32. Use one encoder version throughout a handle. No remote API. A host-supplied function can read every string it receives. Do not save its inputs, cache vectors across identities, or allow it to call tools. Keep the model, tokenizer and preprocessing fixed. Truncating for embedding can miss details near the end. The source remains whole.
2. `prepare({maxReads})` opens every newly visible original, in ingestion order. Set this budget explicitly. Zero allows a complete restore only when no new originals need opening. A first build may hold **all** new originals and float vectors transiently. Batching limits encoder work per call, not peak memory. Fixed `since` and `asOf` are inclusive UTC observation times in milliseconds. Excluded dates still cost reads at preparation. An incomplete refresh returns `refine`. No partially refreshed results. This is an offline preparation step, not a query deadline.
3. `find(question,{maxReads,limit,maxChars,weights})` scores the whole packed index, then opens at most `maxReads` originals, keeping at most one per product/session. The first limit is positive. Defaults are five results and 2,400 UTF-16 code units of whole quotes. A single long message or multiple hits from one session can reduce coverage. `scored` counts packed rows. `readCount` counts source reservations. `weights` reranks only the opened rows using text and relative semantic similarity. A high rank has no calibrated meaning. There is **no automatic relevance cutoff**. Current corrections, private requests or explicit dates may return `private` or `refine`. Pass a verified time window to an appropriate history lookup. Avoid converting a refusal into a broader search.
4. `find` returns leads. They cannot be passed directly as a model context. After review, packets remain historical. Choose a connected pair only if it is supported by the originals. The newest result supersedes the preceding one on this finder even when the new query is withheld. Check `reader.isCurrent` immediately before use and again before delivery. An append in any selected product retires the previous read. Run `prepare` again. A grant change, erasure or topic edit retires the finder. Start a new one after verifying access. Do not keep a finder across logins. Other concurrent calls can return `refine`. Use one pending operation per finder.
5. `isActive` is a synchronous, exact-per-login check. A false value or exception retires the handle. Explicitly call `close()` on every exit, including sign-out while idle. Stop the encoder and clear application UI, logs and caches. Calls across database connections recheck the policy on access. A JavaScript receipt cannot prevent the host from copying a quote. Dynamic per-source `allow` and unsupported stores are rejected. Use the regular filtered lookup in those cases.

### Storage and privacy

The in-memory store and [compact SQLite](sqlite.md) support volatile search. No reusable index survives handle closure by default. Optional snapshots require compact SQLite or an equivalent trusted adapter. Calling `save()` explicitly writes one authenticated, encrypted checkpoint per tenant, subject, space and reader product. It can replace a different selection for that reader. The source set **and order**, revision, time window, encoder ID, width, similarity mode and format must match for reuse. A different model or preprocessing version requires a new encoder ID. The SDK cannot identify weights from a callback. Rotate the ID when changing them.

`maxBytes` covers the packed payload, at most 64 MiB. It does not include the encryption envelope, SQLite pages or backups. `dropSaved()` removes only a matching saved copy. Active vectors live until `close()`. The SQLite policy-update trigger removes the owner's saved copies on every policy update, including a revocation by a tested 0.6.4 writer. Use the SDK for all writes. Backups, logs, file-system snapshots and WAL have their own retention cycle. An encrypted vector is sensitive data. Account access, keys, backup erasure and database rollback protection are host responsibilities. See [security](../SECURITY.md).

A 384-dimensional row uses 192 bytes of packed residuals, 8 bytes for scale and squared-length adjustment, and an 8-byte source pointer. A checkpoint uses `48 + 4d + n × (d/2 + 16)` bytes. RAM arrays reserve multiples of 64 rows and omit the file header. Do not estimate total process memory from these arrays.

The first nonempty batch of history fixes the coordinate system. Below 64 rows use a zero mean. Otherwise subtract the normalized corpus mean vector (mean of unit vectors, without renormalizing the mean). Quantize the residual to 15 signed levels using its largest coordinate and rescale to the original residual length. Rank by `(q − m) · approx(v − m) − λ ‖v − m‖² / 2`. Default `cosine` sets λ to 1. For unit vectors this gives cosine up to a query constant and quantization error. Optional `adaptive` is an exploratory 384-wide E5 adjustment for repeated background. For at least 64 rows, estimate squared direction overlap on up to 128 evenly spaced residuals and reduce λ from 0.7 toward 0.2 as overlap grows. No relevance labels enter this fit. The constants were chosen during development. Incremental additions keep the original fit. If the vocabulary changes substantially, remove the snapshot, close and rebuild. A heap limits the retained candidates, but scan time is still linear in the number of packed coordinates.

## What we measured in 0.7.0-rc.1

The tables and commands below are the original [rc.1 run](https://github.com/joyozhang333-lgtm/here-evidence-memory/tree/ca58609e921beb859b9757e42b1261af099d0dd8). Use that revision to reproduce them. The current candidate has its own [measurements and commands](compact-zh.md#reproduce).

[Machine-readable results](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/finder.json). Synthetic fixtures and public corpora only. No customer history. These are retrieval counts. We never scored a generated answer here.

### Whole cost, not just warm search

Apple M2, arm64 Node 24.14.0, Python 3.11.9, CPU ONNX Runtime 1.16.3 with two threads, SQLite compact layout. Fresh random key per repeat. Three final runs, nearest-rank percentiles within each run, ranges across runs. The script rechecks every returned ID and order. The text directory can open different amounts of source material under different keys. All 60 questions per size count, including the twelve unsupported ones. Fixed order per question was text, adaptive and adaptive plus text. This is a single sequential local workload. Different temperatures, workloads and encoder batches will change results.

| Operation | 1,000 messages | 5,000 messages |
|---|---:|---:|
| Encrypted originals and text index, bytes after close | 331,776–335,872 | 1,372,160–1,392,640 |
| Extra SQLite bytes for one saved checkpoint | 217,088 | 1,048,576 |
| Packed checkpoint bytes | 209,584 | 1,041,584 |
| Numeric arrays in memory, bytes | 214,528 | 1,053,184 |
| First preparation, seconds | 6.14–6.18 | 28.42–29.52 |
| Explicit save, ms | 1.91–2.02 | 4.40–5.47 |
| SQLite reopen and restore, same process, ms | 5.58–7.22 | 10.67–15.14 |
| Restore in a fresh process before encoder, ms | 7.04–10.04 | 12.84–15.69 |
| New process through first query and exit, ms | 752–794 | 802–1,081 |
| Append refresh for three new originals, ms | 15.41–15.91 | 15.52–15.91 |
| Text p50 / p95 originals opened | 53–57 / 195–212 | 249 / 1,036 |
| Semantic p50 / p95 originals opened | 12 / 12 | 12 / 12 |
| Text warm p50 / p95 ms | 1.39–1.65 / 4.06–4.93 | 4.56–4.73 / 15.91–18.69 |
| Semantic warm p50 / p95 ms | 6.25–6.37 / 7.39–7.98 | 7.47–7.68 / 8.57–10.32 |

The 5,000-message build follows the 1,000-message build in the same encoder process. The fresh subprocess includes a new Node process, SQLite open, restore, a new Python worker, model load and one query. An unchanged checkpoint needs **zero original reads** to restore. The first question still needs 12 originals. Refreshing three new sources opened and embedded only those three. A separate first-pass set before the last login checks gave the same quality counts, but faster warm times (5,000 messages, 7.19–7.33 ms median) and a slightly faster build (27.44–27.48 s).

Model assets are an additional 135,390,915 bytes per installation. Neither database size nor numeric array size covers model RSS, transient buffers, process overhead, WAL or backups. Text search is faster at the median on this machine. The semantic path shifts some work to preparation, adds disk usage if saved and reduces the number of raw messages opened on each search. Both retrieval paths use **zero generative prompt tokens**. The semantic worker tokenizes and encodes every new source and question locally. An eventual chat response has its own cost.

### Three different ways a memory search can fail

First fixture, 24 stories in 5,000 short fictional messages, no topic IDs. Search each twice with different wording. The measure in the first two columns accepts either relevant sentence. Always check the later one when asked about the outcome. The third sentence in each story is another person's experience. Background text is repetitive. We developed the adjustment on this fixture.

| Search | Cue found /24 | Rephrase found /24 | Relevant first /48 | Later in five /48 | Both in five /48 | Other person first /48 | Leads without support /12 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Indexed text | 24 | 9 | 23 | 8 | 2 | 6 | 5 |
| Adaptive | 24 | 22 | 32 | 16 | 8 | 6 | 12 |
| Adaptive plus text | 24 | 20 | 32 | 17 | 10 | 4 | 12 |

Second fixture, 16 new stories mixed with 4,952 distinct distractors from the public Chinese translation. [Fixed protocol](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/codex/initial-release/scripts/eval/finder/changes.md). This time each question requires one specified sentence. All three rows must remain distinguishable. Each slash separates first place and anywhere in the first five for **16** questions in each group. All methods, including text, returned candidates on all 16 additional questions missing a detail. Text uses the in-memory store without a directory here and scans all 5,000. This is a recall test, not the timing comparison above. The same team wrote both fixtures.

| Search | Earlier statement | Later outcome | Other person's report | Same story but wrong sentence first /48 |
|---|---:|---:|---:|---:|
| Text | 7 / 9 | 4 / 4 | 12 / 16 | 5 |
| Cosine | 10 / 13 | 9 / 11 | 14 / 16 | 2 |
| Adaptive | 10 / 13 | 9 / 11 | 15 / 16 | 4 |

Public data, required sessions in the first five, followed by any annotated **user turn** in those five. The Chinese translation overlaps English. LifeBench uses only the 67 questions out of 3,380 whose evidence lies entirely in earlier agent chats. Date handling and refusals count as misses. Compact search returned nothing on seven of these 67, versus one for text. The full-precision comparison uses a broader source set and an earlier fitted method. Those differences prevent attributing each change to quantization alone.

| Method | LongMemEval-S English /365, /321 | Chinese translation /342, /301 | Native Chinese LifeBench /67 |
|---|---:|---:|---:|
| Text | 317, 250 | 295, 241 | 47 |
| Full E5 embeddings with fitted weights | 337, 265 | 316, 245 | 51 |
| Compact cosine | 323, 246 | 307, 225 | 42 |
| Compact cosine plus text | 331, 256 | 310, 234 | 41 |
| Compact adaptive | 318, 249 | 308, 228 | 43 |
| Compact adaptive plus text | 322, 256 | 311, 242 | 43 |

The mixed experiment keeps the three text coefficients fitted on English development examples and sets the semantic weight to 50 after development trials. All four compact methods cap source reads at 12. Public answers and earlier aggregate results were already available. These are exploratory comparisons. Some queries improved while **native Chinese recall fell**. We kept the stable default unchanged.

### Reproduce

Use [the pinned data files, models and splits](longmemeval.md). Place tools in an isolated environment, with `E5` pointing to the directory with the two pinned assets. Set `PYTHON` to the interpreter in that environment. Use a fresh private scratch directory `RUN` outside the repo. Do not feed personal conversations to these benchmark scripts. The fixture is deterministic. Exact timings and E5 ranks can vary on other machines.

```sh
"$PYTHON" -m pip install numpy==1.26.4 onnxruntime==1.16.3 tokenizers==0.22.2
node examples/compact-search/demo.mjs "$E5" changed
node examples/compact-search/demo.mjs "$E5" unknown
for i in 1 2 3
do
  node examples/compact-search/benchmark.mjs "$E5" "$RUN/replay-$i.json"
done

# Public evaluation only. Skip the two embedding steps if the pinned
# LongMemEval-S caches from longmemeval.md already exist.
"$PYTHON" -B scripts/eval/embed_longmemeval.py "$EN" "$E5" "$RUN/en"
"$PYTHON" -B scripts/eval/embed_longmemeval.py "$ZH" "$E5" "$RUN/zh" --zh
node scripts/eval/compare/export.mjs "$EN" holdout "$RUN/en" "$RUN/holdout-en"
node scripts/eval/compare/export.mjs "$ZH" holdout "$RUN/zh" "$RUN/holdout-zh"
node scripts/eval/finder/public.mjs "$RUN/holdout-en" "$RUN/en" "$RUN/english.json"
node scripts/eval/finder/public.mjs "$RUN/holdout-zh" "$RUN/zh" "$RUN/translation.json"
node scripts/eval/finder/changes.mjs "$RUN/holdout-zh" "$RUN/zh" "$E5" "$RUN/changes.json"
"$PYTHON" -B scripts/eval/embed_lifebench.py "$LIFE" "$E5" "$RUN/life.json" "$RUN/life-cache"
node scripts/eval/lifebench.mjs "$LIFE" "$RUN/life.json" "$RUN/life-cache" > "$RUN/native.json"
node scripts/eval/finder/summarize.mjs "$RUN/summary.json" "$RUN/changes.json" \
  "$RUN/english.json" "$RUN/translation.json" "$RUN/native.json" \
  "$RUN/replay-1.json" "$RUN/replay-2.json" "$RUN/replay-3.json"
```

For the cross-version check, install the verified 0.6.4 archive in a separate directory and run `node examples/compact-search/compatibility.mjs /path/to/node_modules/here-evidence-memory`. It uses a new temporary database and random key. Do not substitute a production store.
