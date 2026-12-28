# Can an agent find the right conversation?

The Xuye SDK returns evidence. A search hit means that the person can inspect a source. The tests here do not grade generated answers, diagnose people or establish how a real counseling session went. The SDK runs without an encoder. All models used in these diagnostics ran offline on public fixtures. No account, diary or product conversation was used.

[Report and data](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/#public-sources) · [Raw aggregate counts](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/evaluation.json) · [Scope and deletion probes](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/codex/initial-release/docs/boundaries.md)

## What was measured

The [LongMemEval paper](https://arxiv.org/abs/2410.10813) studies long-term conversational memory. This is a project-specific **source retrieval diagnostic** on the cleaned S fixture. It is not a submission to the answer-generation leaderboard. Do not compare these scores to end-to-end question answering.

- Each question gets an isolated pair of approved products. Only user turns admitted by the library are eligible. The agent receives opaque numeric IDs. The reader sees the question and allowed text. Gold labels and assistant messages never enter retrieval. The fixture supplies the full history, with its observation dates.
- The first four bytes of SHA-256 of `hem/` followed by the question ID, read as an unsigned big-endian integer modulo five, select the development set on remainder zero. The 112 development and 388 held-out questions have disjoint IDs. This design does not imply disjoint underlying histories or exclude model pretraining exposure. Public examples are not a sample of our users.
- Among 388 held-out English questions, 365 have supporting sessions and 23 have no supported answer. **All@5** requires all labeled sessions to appear in the first five distinct returned sessions. Each session contributes one user turn. The generous 1,000,000-character ceiling avoids measuring a production context limit. A session match can still return the wrong sentence.
- **Turn@5** asks whether a returned user turn itself carries a supporting label. Only 321 of the 365 have a positive user-turn annotation. A session containing an answer in an assistant reply can count for All@5 while offering no eligible quote. **No lead** counts empty results on the 23 unsupported questions. An empty list cannot give a false citation. A non-empty list does not establish an answer.
- No thresholds or search weights were selected on these English holdout results. The 0.4-compatible comparison calls `recall(history:true)` and keeps the first result per session. It is run inside the same 0.5 checkout, with the same inputs.

| Method | First session /365 | Any@5 /365 | All@5 /365 | Turn@5 /321 | No lead /23 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Previous retrieval | 288 | 346 | 291 | 232 | 0 |
| Local session search | 324 | 351 | 317 | 250 | 0 |
| Local plus E5 | 323 | 353 | 320 | 256 | 0 |
| E5 and four fitted weights | 333 | 356 | 337 | 265 | 0 |
| Same five candidates then a MiniLM reader | 192 | 196 | 122 | 167 | 15 |

The local method recovered 31 misses and lost 5 previous hits. The fitted method recovered 47 and lost 1. On the 97 multi-session questions the counts were 61, 77 and 88 for previous, local and fitted search. On the 95 temporal questions the same methods found all supporting sessions 70, 76 and 83 times. The last row rejects many unsupported examples at a high cost. It returned nothing for **150 supported questions**. The optional reader is a negative result and is disabled by default.

## Learning without making a permanent user profile

The encoder was frozen. The search experiment combines lexical passage relevance, relevance in the rest of the session, query coverage and embedding similarity. On the 105 supported English development questions, the four methods before the reader scored 86, 92, 92 and 96 on All@5. Training used 546 relevant-versus-distractor pairs, at most three hard negatives per relevant candidate session, and a nonnegative pairwise logistic objective. The checked-in [weights file](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/codex/initial-release/examples/local-search/weights.json) contains four numbers. It contains no user text. The core uses its original default weights unless a host explicitly passes the example.

This improves the order in which an agent reads earlier conversations. Durable, permissioned history is separate from training. New statements, corrections and erasures can take effect at the next read without changing model weights. Avoid learning personal facts into global model parameters. For a domain-specific experiment start with licensed examples and consent appropriate to the use. Keep evaluation users separate from training users. Measure unsupported answers and earlier decisions resurfacing as current facts, as well as recall.

## Other languages

The [memory-eval-zh translation](https://huggingface.co/datasets/justis-xu/memory-eval-zh) contains 470 matching questions. The split uses the same question IDs. Its 364 held-out items and the two swapped-language tests overlap with English. The baseline uses the same frozen weights and threshold in each direction. They are **not independent replications**. For a cross-language run the question comes from the alternate file, while all passages, dates and labels come from the source-language file.

[LifeBench v2](https://huggingface.co/datasets/C1754955896/Lifebenchv2.0) offers a separate Chinese diagnostic. Ten simulated people have 3,380 questions, much of the supporting material outside user–agent chats. We kept the 67 whose references all identify `agent_chat` records. We read the participant's side only, strip the question's time prefix, exclude the entire day of the question and all later passages, and use opaque session numbers. We counted 8,177 chat sources, 16,870 participant turns and 16,650 admitted turns. All required sources had at least one admitted turn. The previous method found 45 of 67 in five results, local search found 47. The first result fell from 40 to 36. This filtered subset is far too small for a claim about the entire benchmark.

| Source test | Supported | Previous All@5 | Local All@5 | E5 All@5 | Fitted All@5 | Optional cross-language search |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Chinese question, Chinese translation | 342 | 279 | 295 | 302 | 316 | — |
| English question, Chinese translation | 342 | 48 | 52 | 86 | 88 | 260 |
| Chinese question, English history | 342 | 47 | 37 | 89 | 92 | 248 |
| LifeBench chat subset | 67 | 45 | 47 | 47 | 51 | — |

### A separate experiment after seeing a failure

The initial results of 88 and 92 led to a follow-up experiment. We kept the original figures. To reduce the penalty for different wording across languages, we tried the Cartesian product of four minimum similarities (0.8, 0.775, 0.75 and 0.7) and five multipliers for the three lexical weights (0, 0.125, 0.25, 0.5 and 1). The variant with a 0.7 admission threshold and half the lexical weight recovered all sources for 74 and 72 of 99 supported development questions in each direction. Across the variants with the highest combined All@5 it also had the highest combined Turn@5. Pass `EXPLORE_LANG_ONLY_DEV=1` to both paired commands below, replacing `holdout` with `dev`, to reproduce the sweep. The script refuses this option outside the development split.

The follow-up is exploratory because we had already seen the original aggregate holdout results. This setting returned candidates on **every** unsupported question in the paired tests. The previous 0.82 setting had yielded no leads for 13 and 9 of 22. Use the explicit `crossLanguageSearch` options for source discovery only. In the local demo the question about the name of a music teacher produces a quote about playing cello that gives no teacher name. Only a candidate confirmed by the operator can be selected, and by default none are confirmed. Search never qualifies a user fact on its own.

## Reproduce the public diagnostics

Use the source checkout, Node.js 24, Python 3.11, a separate environment and the pinned files below. The SDK package has no model dependencies. No benchmark text or model binaries ship in it.

| Input | Source and revision | Files |
| --- | --- | --- |
| English | [LongMemEval cleaned](https://huggingface.co/datasets/xiaowu0162/longmemeval-cleaned/tree/98d7416c24c778c2fee6e6f3006e7a073259d48f) | `longmemeval_s_cleaned.json` |
| Chinese translation | [memory-eval-zh](https://huggingface.co/datasets/justis-xu/memory-eval-zh/tree/e209267490c686980b29c1bd9571a01edcde1877) | `longmemeval-s/longmemeval_s_cleaned_zh.json` |
| Chinese chat subset | [LifeBench](https://huggingface.co/datasets/C1754955896/Lifebenchv2.0/tree/3d06052d5ef2d94d9042bd2845787bfd37ba925d) | `locomo_format/lifebench_locomo_conversation_format_v2.0_3380QA.json` |
| Encoder | [intfloat multilingual E5 small](https://huggingface.co/intfloat/multilingual-e5-small), [Xenova conversion](https://huggingface.co/Xenova/multilingual-e5-small/tree/761b726dd34fb83930e26aab4e9ac3899aa1fa78) | `tokenizer.json` and `onnx/model_quantized.onnx` |
| Optional reader | [deepset MiniLM SQuAD2](https://huggingface.co/deepset/minilm-uncased-squad2/tree/934656cdda79824eabf503ed56e15c01ddbdbe3f), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Original tokenizer, config and safetensors weights. Used unchanged. |

Set `EN`, `ZH` and `LIFE` to those data files and `E5` to the encoder directory. `RUN` must be a new scratch directory outside this repository. The optional E5 pass uses the CPU ONNX runtime, 256-token truncation, query/passage prefixes, masked mean pooling and normalized similarity. It admits semantic-only candidates at 0.82. The quantized encoder can vary with hardware and batch composition. The scripts check the dataset and encoder file digests. Never use the public vector cache with private utterances.

```sh
npm ci --ignore-scripts
npm run build
node scripts/eval/longmemeval.mjs "$EN" holdout
node scripts/eval/lifebench.mjs "$LIFE"

python3 -m pip install numpy==1.26.4 onnxruntime==1.16.3 tokenizers==0.23.1
python3 -B scripts/eval/embed_longmemeval.py "$EN" "$E5" "$RUN/en"
python3 -B scripts/eval/embed_longmemeval.py "$ZH" "$E5" "$RUN/zh" --zh
python3 -B scripts/eval/cross_language.py "$EN" "$ZH" "$RUN/en" "$RUN/zh" "$RUN/pair"
FIT_SEARCH=1 node scripts/eval/longmemeval.mjs "$EN" dev "$RUN/en" > "$RUN/weights.json"
W=examples/local-search/weights.json
node scripts/eval/longmemeval.mjs "$EN" holdout "$RUN/en" "$W"
node scripts/eval/longmemeval.mjs "$ZH" holdout "$RUN/zh" "$W"
PAIRED_QUESTIONS="$EN" node scripts/eval/longmemeval.mjs "$ZH" holdout "$RUN/pair/zh-passages" "$W"
PAIRED_QUESTIONS="$ZH" node scripts/eval/longmemeval.mjs "$EN" holdout "$RUN/pair/en-passages" "$W"
python3 -B scripts/eval/embed_lifebench.py "$LIFE" "$E5" "$RUN/life.json"
node scripts/eval/lifebench.mjs "$LIFE" "$RUN/life.json"
```

The optional English reader uses a separate environment with `transformers==4.57.6` and `torch==2.11.0`. Set `LOCAL_PYTHON` to its Python executable and `LOCAL_QA_DIR` to the downloaded reader directory for the English run above. The reviewer selects indices by positive answer-span margin over the null span. It cannot write text into a citation. The same reader cannot be assumed to work for Chinese. Run `node examples/local-search/demo.mjs "$E5"` with the encoder environment to try the SDK directly.

The project [aggregation script](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/codex/initial-release/scripts/eval/aggregate.mjs) accepts a directory of summary JSON files. It expects `en-dev` and `en-holdout` with the optional reader, `zh-dev` and `zh-holdout` without it, `zh-passages-en` and `en-passages-zh` for the paired holdout runs plus their `-dev` equivalents. Supply `life-enriched` for LifeBench, `final-fast` for indexed SQLite and `final-scan` for the scan control. Add `.json` to each name. Validation checks denominators and paired counts before publishing. Keep raw model caches outside this directory.

## Longevity and storage cost

A second test uses encrypted SQLite, synthetic data and three approved apps. Each checkpoint closes and reopens the database, recalls five host-assigned topics with a 12-excerpt budget, checks the first turn and recent revisions, verifies every original text offset and excludes a second account. A text-only topic discovery query also has to find both ends of one history. Erasing the topic invalidates an earlier receipt and a queued write. Separate runs compare the optional in-memory index to a full scan.

| User turns | First indexed read | Subsequent indexed median | Scan median | Free-text query with index enabled |
| ---: | ---: | ---: | ---: | ---: |
| 1,000 | 271.80 ms | 1.90 ms | 15.50 ms | 262.98 ms |
| 5,000 | 172.60 ms | 1.18 ms | 70.02 ms | 360.63 ms |
| 20,000 | 1,398.06 ms | 0.84 ms | 305.08 ms | 812.22 ms |
| 100,000 | 4,861.31 ms | 1.09 ms | 1,885.39 ms | 5,401.19 ms |

Local Node 24.14.0 runs on a shared development machine. The medians use seven consecutive reads of the same five topics in the same view. Cold and free-text timings are single observations. Reopening or changing views can cost seconds at large sizes. A workload with many alternating accounts can be much slower. The figures exclude network and generation. They are not a service latency guarantee.

```sh
REPEATS=7 node scripts/benchmark-timeline.mjs --extended
REPEATS=7 node scripts/benchmark-timeline.mjs --extended --scan
```
