# 一句话后来怎样了？ · Following a change across conversations

[中文交互案例](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/continuity/) · [English story](https://joyozhang333-lgtm.github.io/here-evidence-memory/continuity/) · [API and permissions](../../docs/continuity.md) · [实验设计](PROTOCOL.md)

一月，她想练习拒绝。四月，她发现自己明明想去，却为了练习把自己逼到了另一个极端。到了年底，她问教练「我又答应了。这一年白练了吗？」

复盘要找回两次答应之间发生了什么，还得问她这次是怎样做决定的。已确认的目标、当时的选择和事情有没有做成，需要分别核对。先说好去接人，实际有没有到场还不知道。她后来把「给自己十分钟」改成「问我愿不愿意」，旧提醒也要停下。

## 一次跑通 · Quick run

Node.js 24. In a repository checkout, install locked build dependencies and run the example. The [downloadable kit](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/continuity/#start) includes the built SDK and runs without an installation or network access. See [START-HERE.md](START-HERE.md).

```sh
npm ci --ignore-scripts
npm run build
node examples/continuity/start.mjs 5000
node examples/continuity/start.mjs 100000 --json
node examples/continuity/start.mjs 5000 --en
```

模拟三款应用。导入、重试、关闭数据库、重登、查看旧目标和新目标、拦截旧提醒、核实实际结果、从关联回查、核对另一账号和撤回权限。程序使用一次性密钥和临时数据库。对话皆为虚构。生产环境由应用验证账号、管理密钥、请求用户确认和决定能否发送提醒。

These checks use fictional inputs, ephemeral keys and an encrypted local SQLite database. The service verifies identity, owns durable keys, asks for confirmation and controls delivery. Owner review does not call a chat model. The replies on the website were written for the example.

## 先把两类问题分开 · Two tasks

| 任务 | 输入和判定 | 一次本地实验 |
| --- | --- | --- |
| 本人选过的主题 | 复核同一账号下两个主题的约定和最近表述 | 100,000 条中文短发言，4 次原文读取。打开数据库到完成核对的中位数 7.666 ms |
| 没有整理的旧聊天 | 每次只给一个问题。5,000 条记录，前五条中同时含有起点与后续才算找齐 | 新增故事、混合背景，默认 17/48。可选排序也是 17/48，亲友排第一从 3 次降到 0 次 |
| 旧聊天中已有确认的关联 | 问题不给主题。先查至多 8 条，再按线索复看至多两组已确认原话，合计至多 12 条 | 同组前五条 17/48，回查后 42/48。再给背景分组制造干扰，回查后 38/48 |

最后一种做法需要在记入时已经建立正确的关联。42 次中，41 次把正确的一组放在首位。但 48 次查询里也有 16 次同时或单独给出了无关的候选。另有 24 个原文没有答案的问题，10 个仍会给出候选。用户查阅时可以核实，应用不能把一组相关的原话直接当成回答。

Read counts are opens of source records against prepared indexes. The runs do not count index building or authentication as part of online search. No claim about unrestricted chat, clinical outcomes or comparative product quality follows from these tasks. The examples share stories across wordings and backgrounds. Treat them as internal challenges.

## Storage and runtime

[scale.json](scale.json) contains the measurements, source hashes, machine and software versions. The query checks two known subjects. It opens at most four short original statements across three simulated apps. The 100,000-entry Chinese run used 31,178,752 bytes including the SQLite indexes. Reopening the file inside a fresh process took a median 7.666 ms through comparison. The warm result was 1.019 ms. File-system caches were left intact. Each group has eleven independent runs and each warm observation is a median of thirty reads. Ingestion, replay and index preparation are recorded separately. Long messages and other machines will differ.

The optional token examples count compact dated JSON using `o200k_base`. Two goal quotes used 65 tokens in Chinese and 62 in English, four quotes used 151 and 135 respectively. Include your own prompt, tool overhead, model output and tokenizer in production estimates.

```sh
RUN="$(mktemp -d)"
# PYTHON points to a local Python with tiktoken and the o200k_base vocabulary.
export PYTHON
node examples/continuity/measure.mjs "$RUN/scale.json"
```

## Reproducing the search comparisons

The mixed-background results here used an earlier public vector build. See the [matched replay](../return-visit/README.md#reproduction-with-a-local-encoder) to rebuild only the required public batches and reproduce the later comparisons on that same cache. Counts may change even when the selected public text is identical. The independent timing and known-topic examples need no public vectors.

Use the pinned BGE conversion and Python dependencies in [the setup guide](../../docs/compact-zh.md#reproduce). Set `BGE` to the verified local model directory. Set `PYTHON` to the isolated Python executable. Run from the repository root. Output paths must be new.

```sh
# Four groups of synthetic records, no external background.
node examples/continuity/replay.mjs "$BGE" "$RUN/repeated.json"

# Full comparison, after the public-data export and encode-zh.mjs steps.
# ZH_DATA is the holdout-zh directory with input.jsonl.
# ZH_CACHE contains public-bge.sqlite for the plain encoder.
node examples/continuity/replay.mjs "$BGE" "$RUN/all.json" "$ZH_DATA" "$ZH_CACHE"
```

The [public-data export](../../docs/local-finder.md) and [BGE replay](../../docs/compact-zh.md#reproduce) describe the optional translated LongMemEval background. The script checks the input digest, hashes distinct passages and takes two fixed slices. It adds fictional stories rather than using the benchmark’s questions or labels. These are our own tasks. Keep all inputs and caches outside the checkout.

Compare [observed.json](observed.json) and [PROTOCOL.md](PROTOCOL.md). Each group has 24 stories with two questions per story, plus questions with missing evidence. The public-background groups reuse the same stories. The plain retrieval options share one 2-bit streaming index. Timings use cached question vectors and exclude inference. Inspect gains and losses, including `otherFirst`, `unanswerableWithLeads` and `blocked`. The optional speaker preference only reorders leads and cannot establish who acted.

The separate `assisted` comparison supplies known links on the **source side**. The caller supplies only a question at lookup time. In the stress arm, every eight neighboring background records also receive a group. The counters distinguish correct first pair, any correct pair, any distracting pair, unrelated results alone and candidates on unsupported questions. See [linked.mjs](linked.mjs).

## Local reader

We also tested an optional local [Qwen3 reranker](https://huggingface.co/Qwen/Qwen3-Reranker-0.6B/tree/e61197ed45024b0ed8a2d74b80b4d909f1255473). It is absent from the runtime SDK. In 420 correlated cases the top five contained 109 complete pairs and 179 incomplete pairs. Another 132 questions lacked evidence. Seven empty inputs stayed blocked. At the same binary decision threshold, the topic prompt accepted 17 unsupported cases, the direct-evidence prompt 12 and the two-part prompt 19. Even the direct-evidence prompt accepted 127 incomplete cases. A missing endpoint matters when the task requires both.

On the additional mixed-background group, reordering up to twelve leads separately recovered 22 of 48 pairs in the top five, at a median 1,609.5 local input tokens for the personal-history instruction. This cost is additional to encoding. A model can only reorder candidates that reach it. The runtime keeps review explicit.

On Apple silicon use a separate environment matching [review.json](review.json). Point `MODEL` to the verified model revision above. `reader.py` checks the pinned model files. A diagnostic prefix tells the replay to create two private scratch files containing public background snippets and synthetic turns. Never publish the scratch files or run this with personal records.

```sh
umask 077
node examples/continuity/replay.mjs "$BGE" "$RUN/diagnostics.json" "$ZH_DATA" "$ZH_CACHE" "$RUN/inputs"
"$MLX_PYTHON" examples/continuity/reader.py "$MODEL" "$RUN/inputs" "$RUN/review.json"
```

The fixture digests can be compared across machines. Library builds, floating-point precision and hardware can change decisions near the threshold. No generative answer or psychological assessment was scored.
