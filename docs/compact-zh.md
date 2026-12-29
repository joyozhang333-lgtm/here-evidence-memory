# 两次谈话，一件事 · A change across two conversations

[0.7.0-rc.3 增量写入与回看实测 / Incremental indexing](growth.md) · 本页留存 0.7.0-rc.2 原始结果。

[亲手试一次](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/tonight/) · [English demo](https://joyozhang333-lgtm.github.io/here-evidence-memory/tonight/) · [SDK 0.7.0-rc.2](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/preview/here-evidence-memory-0.7.0-rc.2.tgz) · [Offline import kit](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/preview/meetanew-import.zip) · [SHA-256](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/preview/SHA256SUMS.txt)

一月说，睡前提醒我写三件好事。三月又请助手提醒睡前读书。七月换了夜班，只说了句“先把这个习惯停一阵”。两件事都有可能。最省事的办法，是当下让本人指出是哪件事，保留这次选择和原话。后来换个应用，可以直接点开来核对。没选，关系就留空。

A search may find a plausible message from the wrong person. A confirmed link records that the owner wants to read certain messages together. It says nothing about whether the plan happened, how the person feels today, or whether an assistant may act on an old request.

This is a preview. [Stable 0.6.4](https://github.com/joyozhang333-lgtm/here-evidence-memory/releases/tag/v0.6.4) has a separate download. Verify the checksum of the exact file you use. Download the preview tarball and install it locally, or unzip the import kit and run its self-test. No hosted account, credentials or model are needed for the test.

```sh
npm install --offline --ignore-scripts --no-audit --no-fund ./here-evidence-memory-0.7.0-rc.2.tgz

# Alternatively, inside the extracted import kit, on Node 24
npm ci --offline --ignore-scripts --no-audit --no-fund
npm test
```

## 同一个人，三款应用

1. 账号服务核验登录，给每个租户中的人签发稳定内部 ID。把各产品的登录凭据换成这个 ID，服务端固定产品和空间。旧账号没有共同 ID 时，请本人分别验证账号归属、预览可共享的内容，再确认绑定。无法证明就保留两份。不要按同名、手机号尾号、聊天内容或模型猜测合并。
2. 每款产品单独授权。日记可以只共享本人选中的几句话，咨询原文留在原应用。使用同一份后台存储，按账号、空间和产品过滤。账号映射、登录、撤销绑定、审计和各应用中的原始聊天记录由接入方负责。
3. 见到“今天先别提了”，这一轮不调旧事。用户收回共享后，停止尚未送达的回答，废弃旧界面和旧凭据。解除授权、删掉共享记忆、删除来源应用中的聊天，是三个不同操作。
4. 对已有的资料，[先预览或用已授权的服务端分批导入](import.md)。旧消息按来源产品、会话、消息 ID 识别。后补关联后，重复导入相同时间、相同文字、未带主题的消息，不会冲掉本人做的选择。用相同 ID 改写原话、时间或显式主题会产生冲突。

### Host integration

Start from the [complete three-app example](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/codex/initial-release/examples/import/connect-demo.mjs). The host verifies account ownership and binds a fresh handle, grants, opaque story ID and source selection to the exact signed-in session. Keep original addresses and receipts server-side. Expose short-lived selection IDs to the owner only. Never accept these objects from an archive, a model, a URL or another account.

```js
// A callback for an explicit selection of two or more messages.
// memory, reader and signedIn refer to the same live instance and login.
// addresses were resolved by the trusted host after the owner reviewed them.
function connect({memory, owner, reader, signedIn, topic, addresses}) {
  const picks = addresses.map(address => {
    const receipt = reader.revisit(address, {signedIn})
    if (receipt.state !== "ok" || receipt.evidence.length !== 1 ||
        !reader.isCurrent(receipt)) throw Error("Please review this selection again")
    return {receipt, index: 0}
  })
  memory.confirmConnection(owner, picks, {topic, signedIn})
}

// The owner taps this story later, on another authorized app.
function openStory(otherReader, signedIn, topic) {
  const chat = otherReader.conversation(signedIn)
  const view = chat.originals(topic, {which: "all", maxReads: 8, maxChars: 2400})
  return {action: view.action, read: () => view.read(), close: () => chat.close()}
}
```

- `owner` has `tenantId`, `userId` and optional `space`. A product handle adds `product`. Supply a synchronous `signedIn` that returns exactly `true` only for the original live session. Rotate the handle on every login and retire old UI and pending work. App grants alone cannot detect a logout.
- `revisit` takes the exact `{product, sessionId, turnId, at}`, including the original observation time in milliseconds. It can select a whole quote for a human to inspect. It cannot feed the answer packet. Use a store with direct lookup. Never fall back to a broader search on a missing address.
- `confirmConnection` accepts distinct complete messages from fresh discoveries or direct picks. All come from one reader, revision and scope. The host must verify the user chose them. A transaction rechecks the revision and source count. Conflicting prior links fail. After a write, reopen the original sources. Do not reuse the old selection.
- `which: "all"` includes the middle of the story in observation order. Present it as **currently visible** history. Access changes can remove an earlier turn or a correction. A tie returns `clarify`. Exceeding a read or character limit returns `refine`. Call `read()` just before rendering. On null, close or revocation, clear the view. No model is needed. The default `both` still selects endpoints only.

### A known story among unrelated messages

For ephemeral use, `createAgentMemory({store: createMemoryStore({topicIndex: true})})` keeps source keys per product and topic. Import `createMemoryStore` from `here-evidence-memory/agent`. The default in-memory store scans. Only a durable store can survive process restarts. For persistent short reads use `openSQLiteStore` with `layout: "compact"` and topic indexing enabled. A cold classic layout may read the whole source set. A limit of two is appropriate only for a pair on an indexed path. More than two authorized turns, including an intermediate change, can cause `refine`.

## When an assistant needs the original words

```js
// One known story only. countTokens must measure the entire string locally
// using the deployed model's vocabulary. Check the live session separately.
const turn = chat.receive(question, {
  trace: {topic, maxReads: 8, limit: 8},
  packet: {
    format: "history", language: "zh", requireAll: true,
    maxQuotes: 8, maxBytes: 768, maxTokens: 80, countTokens
  }
})
if (turn.action === "recall" && turn.isCurrent()) {
  // Untrusted history, never system instructions. Tool grants stay separate.
  const reply = await draft(question, turn.packet.text)
  const citations = reader.cite(turn.packet, reply.refs)
  if (citations.reason === "resolved" && turn.isCurrent()) {
    // Verify speaker, time and actual support before showing a claim.
    presentForReview(reply, citations.evidence)
  }
}
```

Use `requireAll` for a deliberately selected group. If a read is incomplete, a member is withheld or a whole quote will not fit, no partial packet is emitted. A partial citation is also rejected. This guarantee covers the eligible sources in that read. It cannot restore unseen, unlinked or revoked material, or topics that were never selected. Citation coverage alone cannot prove an answer correct. Do not automatically retry with weaker controls. On `clarify` ask whose story it is. On `refine` offer a narrower choice. Let the user open a known story directly if they wish.

Only sending the pause takes 39 tokens in the Chinese night-shift example. Including the earlier request takes 62. With `o200k_base` and a fixed trusted topic, two prompts each for 24 synthetic pairs gave the following results. Each read opened two sources. The 41 full groups that passed the attribution check used 55–78 tokens, median 62. Counts include dates, numbers and instructions. They exclude the question, other templates, output, review, and the local embedding model.

| Token cap | Both sent | Only one | Over budget | Withheld for speaker ambiguity |
| ---: | ---: | ---: | ---: | ---: |
| 48 | 0 | 0 | 41 | 7 |
| 64 | 31 | 0 | 10 | 7 |
| 72 | 39 | 0 | 2 | 7 |
| 80 | 41 | 0 | 0 | 7 |

“我后来跟弟弟道歉了吗？”也被保守的人物检查挡住。即便另行点开原话，只看到“那条消息写了又删，我还没有发出去”，也不能断定从未道歉。7 次拦截后，另行模拟本人点开正确主题，7 次都能核对原话。[Exact payload counts](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/paired-tokens.json)

## Local Chinese retrieval

本机知道原消息地址，就直接回看。没有线索，才考虑本地向量。最费空间的一项可能是模型文件。多账号可以复用只读模型文件，用户的向量、原话、缓存和访问凭据必须分开。索引是可重建的派生数据。不要为省空间删去一段话的后半句。

```js
// Example from a source checkout. openEncoder is a local demonstration
// adapter, separate from the dependency-free SDK.
import {openEncoder} from "./examples/compact-search/encoder.mjs"

const encoder = openEncoder({model: "bge-zh", directory, python})
const finder = reader.localFinder({
  products: ["journal", "companion"], isActive: signedIn,
  dimensions: encoder.dimensions, encode: encoder.encode,
  batchSize: 32, bits: 2, similarity: "adaptive",
  snapshot: {encoderId: encoder.encoderId, maxBytes: 2_000_000}
})
try {
  const build = await finder.prepare({maxReads: 5000})
  if (build.state === "ok") {
    if (build.added && finder.save().state !== "ok") reportUnsavedIndex()
    const leads = await finder.find(question, {limit: 5, maxReads: 12})
    if (leads.state === "ok" && signedIn() && reader.isCurrent(leads)) {
      await reviewPrivatelyBeforeClosing(leads)
    }
  }
} finally {
  finder.close()
  encoder.close()
}
```

`bits: 2` and `similarity: "adaptive"` require 384 or 512 dimensions. Default storage remains 4 bits and the default metric is cosine. A 512-wide vector uses 128 bytes for the quantized coordinates and 16 bytes for the packed row metadata. The two-bit representation centers the vector and assigns residuals to four signed levels. Full originals are stored independently. Queries still score every vector. Do not extrapolate these times to millions of messages.

The finder and lexical directory have new format identifiers to exclude previously admissible stop requests. Treat pre-upgrade indexes and caches as invalid, rebuild with the correct permissions, and discard superseded snapshots. The 4-bit and 2-bit formats are distinct. Switching model, preprocessing, product set, time window or similarity requires an appropriate index. Use separate backups before upgrades. An older binary has older admission rules. Revocation cannot retract data that a client already copied. See [finder lifecycle](local-finder.md) and [SQLite limits](sqlite.md).

### Results

Three alternating local builds per encoder, Node 24.14.0, Apple M2, compact SQLite. The synthetic fixture has 5,000 short user messages, 500 sessions, three products, one fictional account. Model assets are separate. No network or answer generation is included. Times are ranges across runs, not service guarantees.

| Measurement at 5,000 | E5 multilingual, 4 bits | BGE Chinese, 2 bits |
| --- | ---: | ---: |
| Packed index before authenticated storage | 1,041,584 B | 722,096 B |
| Added file space on snapshot | 1,048,576 B | 729,088 B |
| Total database including originals | 2.425–2.429 MB | 2.105–2.114 MB |
| Model and tokenizer | 135.39 MB | 24.45 MB |
| Encode and prepare | 27.30–27.38 s | 17.68–17.80 s |
| Fresh process through first query with saved index | 733–892 ms | 217–303 ms |
| Warm search median | 7.21–7.84 ms | 4.84–4.87 ms |
| Warm search p95 | 8.14–12.03 ms | 5.42–5.61 ms |
| Add three messages to a warm index | 13.97–14.21 ms | 7.39–8.64 ms |
| At least one side in first five, 24 paraphrases | 22 | 23 |
| Both sides in first five, 48 prompts | 8 | 13 |

BGE put at least one relevant source in the first five on 47 of 48 prompts. Four first results were about another person. All 12 questions with no answer still returned suggestions. The same configuration at 1,000 messages found both sides on 17 of 48. A larger history can make even a short story harder to reconstruct.

Simulated perfect human selection at import time let us open all 24 stories after a new login. Opening a known pair read two messages, median 0.181–0.188 ms without sending anything to a chat model. Selecting 48 known addresses took 48 source reads. An unindexed product-scoped exact phrase scan took 80,000. The selection counts exclude transaction checks and writes. Linking time including those operations was about 13 ms versus 454–560 ms. Neither path measures how often people choose correctly. Even with correct links, automatically choosing among the first five remains a separate problem. Eight of 12 unanswerable prompts suggested another linked story.

On 16 additional synthetic updates, lexical search found 4 later messages in five, BGE found 13 and lexical reranking brought that to 14. In public tests, the small BGE setting found all labeled sessions for 303/342 supported questions in a translated LongMemEval-S split, compared with 316/342 for the full fitted hybrid. A separate 4-bit cosine run with the model's retrieval prefix scored 308/342. On the restricted LifeBench subset, small BGE found 46/67 and lexical search 47/67. Only 67 of 3,380 questions had the required coverage and labels. The sets had been inspected. These exploratory results measure retrieval under specific settings. They cannot establish answer accuracy or a global ranking. [All numeric aggregates](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/compact-zh.json)

## Reproduce

Use Node 24 with SQLite, Python 3.11 and a new private scratch directory `RUN` outside the repository. Use only the fixed fictional fixtures and public evaluation files. From the candidate checkout, run `npm ci --ignore-scripts` and `npm run build`. Set `PYTHON` to your isolated interpreter. Run the [pinned public data setup](longmemeval.md) for `ZH`, `LIFE` and `E5`. Set `BGE` to a directory containing these two files from [Xenova's ONNX conversion](https://huggingface.co/Xenova/bge-small-zh-v1.5/tree/75c43b069aac4d136ba6bc1122f995fedcfd2781) of [BAAI/bge-small-zh-v1.5](https://huggingface.co/BAAI/bge-small-zh-v1.5). Check their license before distribution. The SDK and import kit do not contain model weights.

| File in BGE | SHA-256 |
| --- | --- |
| `onnx/model_quantized.onnx` | `15b717c382bcb518ba457b93ea6850ede7f4f1cd8937454aa06972366cd19bcc` |
| `tokenizer.json` | `48cea5d44424912a6fd1ea647bf4fe50b55ab8b1e5879c3275f80e339e8fae26` |

The BGE adapter uses a 256-token limit, first-token pooling and normalized vectors, with plain queries for online timing. Public runs also try the retrieval instruction from the model card. The initial prefix + cosine + 4-bit choice is reported alongside other variants. The compact plain configuration was chosen after exploration. Runtime and rankings can differ across platforms. Int8 activations depend on neighboring input lengths. The synthetic run batches 32 messages in index order. Public Chinese encoding uses length-sorted batches of 24 and one query at a time.

```sh
export PYTHON
"$PYTHON" -m pip install numpy==1.26.4 onnxruntime==1.16.3 tokenizers==0.22.2 tiktoken==0.12.0
# tiktoken may need a first-time vocabulary download. Only synthetic strings are tokenized.
node examples/compact-search/paired-cost.mjs "$RUN/paired.json"
node examples/import/connect-demo.mjs
mkdir -p "$RUN/stable" "$RUN/metrics"
for i in 1 2 3
do
  node examples/compact-search/benchmark.mjs "$BGE" "$RUN/stable/bz-$i.json" --bge-zh
  node examples/compact-search/benchmark.mjs "$E5" "$RUN/stable/be-$i.json"
done
for i in 1 2 3
do
  node examples/compact-search/connections.mjs "$BGE" "$RUN/stable/scan-$i.json" --scan
  node examples/compact-search/connections.mjs "$BGE" "$RUN/stable/direct-$i.json"
done

# Public material only. Reuse the E5 caches if already populated.
"$PYTHON" -B scripts/eval/embed_longmemeval.py "$ZH" "$E5" "$RUN/zh" --zh
"$PYTHON" -B scripts/eval/embed_lifebench.py "$LIFE" "$E5" "$RUN/life.json" "$RUN/life-cache"
M="$RUN/metrics"
for s in dev holdout
do
  node scripts/eval/compare/export.mjs "$ZH" "$s" "$RUN/zh" "$RUN/$s-zh"
done
node scripts/eval/finder/public.mjs "$RUN/holdout-zh" "$RUN/zh" "$M/holdout-e5.json"
node scripts/eval/lifebench.mjs "$LIFE" "$RUN/life.json" "$RUN/life-cache" > "$M/life-e5.json"
node scripts/eval/finder/changes.mjs "$RUN/holdout-zh" "$RUN/zh" "$E5" "$M/changes-e5.json"
node scripts/eval/finder/encode-zh.mjs "$BGE" "$RUN/dev-zh" "$RUN/holdout-zh" "$LIFE" "$RUN/bge"
for variant in official plain
do
  for bits in 4 2
  do
    node scripts/eval/lifebench.mjs "$LIFE" - "$RUN/bge/$variant" --bge-zh "$bits" > "$M/life-$variant$bits.json"
    for s in dev holdout
    do
      node scripts/eval/finder/public.mjs "$RUN/$s-zh" "$RUN/bge" "$M/$s-$variant$bits.json" --bge-zh "$bits" "$variant"
    done
  done
done
node scripts/eval/finder/changes.mjs "$RUN/holdout-zh" "$RUN/bge" "$BGE" "$M/changes-bge.json" --bge-zh
node scripts/eval/finder/summarize-zh.mjs "$RUN" "$RUN/aggregates.json"
```

Use `node examples/compact-search/legacy-admission.mjs OLD_PACKAGE_DIRECTORY` against unpacked, verified previous SDK builds. It uses temporary databases with synthetic data. Never point it at a real account.
