# 问的是我，怎么找到了姐姐的事？

[看两道题](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/learning/#mine) · [Read in English](https://joyozhang333-lgtm.github.io/here-evidence-memory/learning/#mine) · [Protocol](PROTOCOL.md) · [36 fictional examples](cases.json) · [All ranks and counts](observed.json)

> 今年过节我打算把爸妈接来我家住一周。
>
> 姐姐把公婆接到家住了一个星期。
>
> 他们惦记院里的菜，不肯来。我带着孩子回去了三天。

只读前两句，乍看都在说“一周”。后来那句，才说明我去了谁家，住了多久。

把这三句放进同一账号的不同应用里。没有预先连线。问“节日团聚是谁去了谁家，后来住了多久？”在有 5,000 条虚构消息的第一组里，普通查法把姐姐的事放在第一，我带孩子回去那句排在八条之外。我们用别的虚构故事训练了一个小小的改动，尝试让“我自己的经历”排到前面。这回新查法在第四条找到了后来的原话。姐姐的事仍在第二条。

也有反例。“我原本决定独自去复查，后来有人陪吗？”第六条曾经是给朋友发消息请求陪伴的原话。用了新查法，这句反而掉出了前八条。漏掉的恰好是一个人开始愿意求助的那一次。即便找到两句，助手也不能替他决定下次怎么去。

**这次没有把新查法设为默认。** 混合背景中有进步，其他背景进步很小或持平。把这个改动用在每个问题上，公开长对话的来源查找明显退步。SDK 安装包和正式应用保持原样。没有用户档案，没有用用户资料训练，也没有把搜到的消息发给大模型。

## What changed?

The optional example in [personal.mjs](personal.mjs) shifts the question vector. All readers share one fixed direction. It takes 512 signed bytes for the numerical parameters, before source-code and runtime overhead. The encoder, vocabulary, passage index and policies are unchanged. No account-specific weights, no extra passage embeddings, no second lookup. The normal search remains the default.

We adapted two ideas from retrieval research. Learn from pairs of relevant and competing passages, and keep the document encoder fixed while changing the query side. See [Burges et al.](https://www.microsoft.com/en-us/research/publication/learning-to-rank-using-gradient-descent/) and [Atlas, `2.4.3](https://www.jmlr.org/papers/volume24/23-0037/23-0037.pdf#page=10). The actual shift, objective settings and data here are our own engineering experiment. Neither paper tests or endorses this implementation.

[calibrate.mjs](calibrate.mjs) takes 70 stories from three published fictional development sets, excluding two stories blocked in the earlier admission checks. It contrasts each of two quotes with nine alternatives, including mentions of a different person, two questions and four locally similar routine activities drawn from 400 synthetic sentences. We use 80 gradient steps with pairwise logistic loss and L2 regularization. The fitted direction is quantized to int8. We chose the method and magnitude after exploring many development runs. The [protocol](PROTOCOL.md) and trained direction were fixed before writing this batch of 36 stories. A shared author and recurring style can still bias the result.

The personal query is the unit-length [BGE-small-zh-v1.5](https://huggingface.co/BAAI/bge-small-zh-v1.5) vector plus 0.48 times the unit direction. The SDK normalizes the sum. The prefix control embeds “我自己的事情。” followed by the question. All three modes use the same plain encoder and 2-bit streaming index. Each original question goes through the normal admission check before encoding. No prompt reaches a generative model.

## All three comparisons

One synthetic login. Three approved apps. 500 conversations. 5,000 messages each time, no fact IDs or reply links in the input. One choice per conversation after opening at most eight originals, with a generous 24,000-character allowance. All input messages were admitted in these fixtures. The filter blocked one personal question per background, which counts as a miss. P is the earlier position, C the update, O someone else’s similar experience, D a related detail. The 72 questions are two wordings for each of 36 stories. The three backgrounds use those same stories and positions. The rows are dependent.

| Background and mode | Both /72 | Either | P | C | P or C first | O visible | O first | D visible | Gained / lost pairs vs plain |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Routine · plain | 37 | 64 | 59 | 42 | 49 | 53 | 7 | 19 | — |
| Routine · prefix | 33 | 63 | 58 | 38 | 47 | 44 | 4 | 20 | 0 / 4 |
| Routine · adjusted | 37 | 60 | 57 | 40 | 46 | 40 | 2 | 23 | 4 / 4 |
| Mixed · plain | 35 | 63 | 55 | 43 | 43 | 43 | 4 | 19 | — |
| Mixed · prefix | 32 | 61 | 54 | 39 | 44 | 39 | 4 | 20 | 0 / 3 |
| Mixed · adjusted | 40 | 67 | 56 | 51 | 47 | 42 | 4 | 22 | 6 / 1 |
| Similar topics · plain | 34 | 66 | 57 | 43 | 53 | 52 | 5 | 14 | — |
| Similar topics · prefix | 30 | 62 | 58 | 34 | 47 | 43 | 5 | 16 | 2 / 6 |
| Similar topics · adjusted | 35 | 63 | 56 | 42 | 51 | 41 | 4 | 16 | 4 / 3 |

- **Deliberately ask about another person.** In 36 questions per background, the plain search found that person’s statement 35, 35 and 35 times, with 35, 33 and 35 first places. Forced personal mode found it 35, 35 and 34 times, with 34, 34 and 34 first places.
- **Ask for missing details.** All 36 questions returned leads in every setup. Never hand the results to an agent as established facts. All 144 questions per mode together used 143 question embeddings and 1,144 reads. Here, display rankings use cached embeddings from the fixed encoder. Timing runs below encode every query.
- **Translation background.** Mixed uses 4,856 public translated LongMemEval-S turns inside an artificial history. This is separate from the regression below. No public passage text or vectors are distributed.
- **A stricter challenge.** With similar first-person distractions and indirect phrasing, both statements appeared for 12/36 questions in plain mode and 14/36 with adjustment. Only giving the adjustment credit for gains would hide where it sometimes erased a change.

### Regression on previously examined public material

A separate replay of a Chinese translation of LongMemEval-S uses its original per-question histories and labels. Both modes opened at most eight originals and kept one per session. We intentionally applied the adjustment indiscriminately. Among 342 supported questions, all labeled sessions were present in the first five **295 times in plain search and 285 after adjustment**, with three gains and 13 losses. Top-one session hits fell from 293 to 280. A labeled original appeared in the first five for 232 and 222 of 301 questions with turn labels. All 22 unsupported questions still produced leads. One of 364 questions was filtered. A previous [growth test](../../docs/growth.md) used a different read budget. This is a regression check on familiar data, with no generated answers or claim to a benchmark ranking.

### Time, storage and consent

Three fresh encrypted SQLite databases on Apple M2, Node 24.14.0. In each, the initial build used 5,000 reads and about 19.5–19.8 seconds including local model setup. The closed main database was 1,245,184–1,249,280 bytes before saving the index and 1,974,272–1,978,368 bytes afterward. This includes a single 722,096-byte checkpoint. The pinned encoder and tokenizer are another 24.45 MB. Longer text, logs, backups, extra readers, runtime and transient memory cost more.

Two simulated login cycles per database restored the checkpoint without opening any original or re-encoding a passage. The two modes shared that index. Repeating the 72 questions twice per mode produced 142 admitted warm queries per mode in each run. The two blocked calls used no reads and no encoder. Every admitted query read eight messages. Medians in ms ranged from 5.33–5.38 for plain and 5.34–5.38 for adjusted mode. Adjusted P95 was 6.14–6.35. Median local encoder time was 3.31–3.33, and the final permission-checked display call took about 0.06. Timings include a compact scan and simulated login checks. No network, real identity provider, concurrent load, generation or mobile device was measured. Repeated results were checked before dropping the checkpoint.

### Host boundary

Treat `personalArchive` as a research harness for an owner’s own review. Use a fresh authorized `reader` for exactly one verified tenant, user, space, reading product and login. Give it the exact authorized `products`, a synchronous, non-reentrant `isActive` check bound to that login and the exact trusted local encoder. Only pass `focus: "mine"` at the person’s explicit request. The code cannot infer permission or identity. Never expose a raw reader, source IDs, or this option as a tool to an untrusted model. The view returns host-side positions for attribution. Recheck the live login and call `view.read()` immediately before rendering. Null means discard the result. A pause, edit, later question, source withdrawal or logout must cancel earlier output. Close the handle and model, clear displays, cached text and pending work. The SDK cannot claw back copies already sent. [Local finder contract](../../docs/local-finder.md)

### Reproduce

Use Node 24. The unit tests need no model. For the full replay, follow [the model, Python and public cache instructions](../../docs/compact-zh.md#reproduce). Set `BGE` to the verified local folder, `PYTHON` to that interpreter, and `RUN` to a fresh working directory outside this checkout. The optional public replay verifies the exact input and label files. Use only the published synthetic fixtures and the specified public data.

```sh
npm ci --ignore-scripts
npm run build
node --test test/my-story.test.mjs
node examples/my-story/calibrate.mjs "$BGE" "$RUN/fit.json"
node examples/my-story/compare.mjs "$BGE" "$RUN/fiction.json"
node examples/my-story/storage.mjs "$BGE" "$RUN/storage.json"
# Optional public input and read-only cache
node examples/my-story/compare.mjs "$BGE" "$RUN/counts.json" "$RUN/holdout-zh" "$RUN/bge"
node examples/my-story/public.mjs "$RUN/holdout-zh" "$RUN/bge" "$RUN/public.json"
node examples/my-story/summarize.mjs "$RUN/fit.json" "$RUN/counts.json" "$RUN/public.json" "$RUN/storage.json" "$RUN/observed.json"
```

Timing and file sizes vary. Compare ranks and counts in [observed.json](observed.json). Numerical reproduction may vary across runtimes. Review [the release checks](../../docs/REVIEW-MY-STORY.md) and the [0.7.0-rc.3 prerelease](https://github.com/joyozhang333-lgtm/here-evidence-memory/releases/tag/v0.7.0-rc.3).
