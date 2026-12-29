# Can an agent find the right conversation?

The MeetAnew SDK returns evidence. A search hit means that the person can inspect a source. The tests here do not grade generated answers, diagnose people or establish how a real counseling session went. The SDK runs without an encoder. All models used in these diagnostics ran offline on public fixtures. No account, diary or product conversation was used.

[Report and data](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/#public-sources) · [Raw aggregate counts](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/evaluation.json) · [Scope and deletion probes](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/codex/initial-release/docs/boundaries.md)

A [separate comparison](source-comparison.md) uses the same admitted messages, frozen vectors and labels with LangGraph and Mem0 at several token limits.

## What was measured in 0.5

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

## Earlier longevity and storage test (0.5, classic layout)

For the 0.6 layout, untagged examples, read budget and token measurements, see [the new cost study](cost.md).

The earlier test uses encrypted SQLite, synthetic data and three approved apps. Each checkpoint closes and reopens the database, recalls five host-assigned topics with a 12-excerpt budget, checks the first turn and recent revisions, verifies every original text offset and excludes a second account. A text-only topic discovery query also has to find both ends of one history. Erasing the topic invalidates an earlier receipt and a queued write. Separate runs compare the optional in-memory index to a full scan.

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

## Version 0.6. Can we read less?

The current [machine-readable report](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/verification.json) adds two experiments using the same split. The aggregate 0.5 results on these questions were already public. This is exploratory evaluation, not a new blind benchmark.

### Limit semantic scoring

We tested several candidate counts on development questions and chose `rerankLimit:16`, up to three user turns per product-session pair. Local matching uses the original retrieval weights and complete authorized corpus statistics. E5 only receives the shortlisted passages. It can improve their order but cannot recover an unseen paraphrase. The algorithm shares no vector cache between users. The example uses a pinned local model. It is disabled by default.

| Held-out run | All@5 | Turn@5 | Added / lost All@5 vs lexical | Passage count | p50 / p95 in ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| English lexical | 317/365 | 250/321 | – | 0 | – |
| English exhaustive, cached | 337/365 | 265/321 | 21 / 1 | 94,485 | – |
| English bounded, CPU | 325/365 | 263/321 | 9 / 1 | 5,285 | 949.4 / 3,212.1 |
| English bounded, grouped CPU | 325/365 | 264/321 | 9 / 1 | 5,285 | 428.7 / 608.4 |
| Chinese lexical | 295/342 | 241/301 | – | 0 | – |
| Chinese exhaustive, cached | 316/342 | 245/301 | 21 / 0 | 86,152 | – |
| Chinese bounded, CPU | 305/342 | 241/301 | 10 / 0 | 4,406 | 736.7 / 2,618.2 |
| Chinese bounded, grouped CPU | 306/342 | 246/301 | 12 / 1 | 4,406 | 336.1 / 563.0 |

Passage counts include unsupported questions. The scorer read 1,801,676 of 22,505,348 English UTF-8 bytes and 1,415,892 of 17,348,926 Chinese bytes. These figures omit query text, prefixes and padding. They do not estimate token billing for the downstream chat agent. Caching here is solely for comparing methods over fixed public data. The exhaustive control scores all passages once offline. Reusing those scores for the bounded comparison yields 325 and 306 complete sets. Direct CPU inference can produce different similarities when quantization and batch composition change.

**Runtime protocol.** Apple M2, Node 24.14, two ONNX intra-op threads. Each timed call is `findSessionsAsync` on an already populated in-memory store, including ranking, local Python communication, tokenization and scoring. Inputs were visited once in dataset order. The first request, unsupported questions and any early exits are included. Times are from two separate runs on a shared machine. Load differed. They exclude importing conversations, SQLite access, remote APIs and generating a reply. Shortlist membership stayed fixed. The first requests with grouping took 1,218.9 ms and 1,276.6 ms. Some applications may be better served by local keyword retrieval alone.

The optional `openLocalSearch({directory,byLength:true})` groups similar lengths **within one request**. A small dynamic program minimizes padded slots plus 48 slots of overhead per model invocation. The 256-token encoder limit is unchanged. Reordered results go back to the original passage indices. The example writes no embedding store.

### Can the agent withhold a near miss?

“What watch did my father repair?” and “Who taught my father to repair watches?” need different evidence. The lexical search returned candidates on all 23 unsupported English questions. Requiring automatically recognized details with `screen` withheld 5 of 23 but reduced All@5 from 317 to 291. The separate cautious classifier withheld 8 of 23 and reduced All@5 to 264. In translation the corresponding results were 2 of 22 with 287 complete sets and 8 of 22 with 269 complete sets. The classifier is excluded from the SDK. A search lead can still be inspected by an authorized person. Do not cite it for a claim it cannot support.

The [support experiment](https://github.com/joyozhang333-lgtm/here-evidence-memory/tree/v0.6.0/examples/support) describes all thresholds, natural negatives and easier negatives made by removing labeled sessions. A question's gold label never enters the search or callback. Overlap features only measure term coverage. For a new domain keep evaluation users and histories separate. Check real unsupported questions, amended accounts, pauses and changes of mind, even if better ranking raises recall.

### Reproduce the additional tests

Use the pinned corpus files and E5 caches above. Run the support example's `fit` comparison and its `dev` and `holdout` commands first. Choose a fresh scratch path for the aggregate outputs. The CPU phase scores both development and held-out sets. Keep any source text and vector caches outside the public tree.

```sh
mkdir -p "$RUN/rerank"
for lang in en zh; do
  data="$EN"
  if [ "$lang" = zh ]; then data="$ZH"; fi
  for split in dev holdout; do
    node scripts/eval/rerank.mjs "$data" "$RUN/$lang" "$split" > "$RUN/rerank/$lang-$split.json"
  done
  node scripts/eval/rerank.mjs "$data" "$RUN/$lang" holdout "$E5" > "$RUN/rerank/$lang-cpu.json"
  GROUP_BY_LENGTH=1 node scripts/eval/rerank.mjs "$data" "$RUN/$lang" dev "$E5" > "$RUN/rerank/$lang-dev-grouped.json"
  GROUP_BY_LENGTH=1 node scripts/eval/rerank.mjs "$data" "$RUN/$lang" holdout "$E5" > "$RUN/rerank/$lang-grouped.json"
done
node scripts/eval/verification-report.mjs "$RUN" > "$RUN/verification.json"
```

Numbers can vary with hardware and batch order. The aggregator validates fixed split sizes, count relationships and cached controls. It exports only specified numerical fields plus public method metadata.

## Whole quote budgets

The [0.6.1 experiment](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/#quote-budget) measures what survives the last step before generation. [All aggregate results](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/budgets.json) include development and evaluation splits. No private conversations, generated answers or clinical outcomes enter this experiment.

Imagine a person mentions a birthday gift twice. The first message is a shopping list. The second says which item they chose. A session hit can still hand an agent the wrong sentence.

### Three different denominators

- **Sessions** measures whether every required session appears in the first five leads. The denominator is 365 English or 342 Chinese supported questions.
- **Complete user evidence** requires at least one annotated user turn from *each* required session. We can evaluate this only when every required session has a positive user-turn annotation. This gives 295 English and 277 translated questions. A positive label in an assistant reply cannot fill the gap. An annotated question stays in the denominator even when the eligibility filter correctly skips the labeled turn. A user annotation does not prove that a claim follows or that a particular sentence is the only valid answer.
- **Token cost** is the mean for the full held-out set, including empty packets and unsupported questions. Counts use tiktoken 0.12.0 and o200k_base on the entire formatted memory input, including punctuation, dates, instructions and reference numbers. The question, model template, tools, any local scorer and generated output are excluded. 388 English and 364 translated queries overlap and must not be added as independent evidence.

### Retrieval before context assembly

| Five leads | English sessions | English complete user evidence | Chinese sessions | Chinese complete user evidence |
| --- | ---: | ---: | ---: | ---: |
| Lexical, up to one turn per chat | 317/365 | 149/295 | 295/342 | 139/277 |
| Lexical, up to two | 309/365 | 204/295 | 287/342 | 177/277 |
| E5, bounded 16, one | 325/365 | 154/295 | 306/342 | 143/277 |
| E5, bounded 16, two | 318/365 | 210/295 | 302/342 | 184/277 |

The optional second lead helps the stricter metric but displaces other conversations. In 0.6.1 the default remains one. The semantic comparison replays cached scores from the pinned model. Its figures do not time a fresh model or guarantee equivalence to every CPU batch. A prior exploratory trial on the development questions compared hand-selected breadth cues, fitted passage features and simpler allocation rules. We chose the transparent repeat discount and two leading distinct chats on development data. The underlying public test sets and prior aggregate results were already known. This is exploratory, with no claim about a new customer population.

### What would actually reach a model?

For measurement only, the review callback selects all available leads, with the SDK's own restrictions remaining active. It cannot attach answer labels, fact keys, new words or IDs. This deliberately permissive callback would be inappropriate for providing factual answers. Each returned packet goes through `cite`. At a 256-token limit, even the two-turn lexical variant still supplied leads for all 23 unsupported English questions and 21 of 22 translated questions. A production review should reject irrelevant, insufficient or contradictory evidence.

| Lexical, up to two turns per chat | English complete /295 | English mean tokens | Chinese complete /277 | Chinese mean tokens |
| --- | ---: | ---: | ---: | ---: |
| 128 | 61 | 103.20 | 49 | 101.93 |
| 192 | 131 | 164.78 | 111 | 163.87 |
| 256 | 174 | 219.83 | 150 | 216.56 |
| 384 | 196 | 292.68 | 172 | 298.61 |
| 512 | 202 | 314.60 | 175 | 326.56 |
| Local breadth estimate, ceiling 384 | 190 | 255.78 | 166 | 243.53 |
| History format, generous limits | 203 | 369.03 | 177 | 387.16 |
| Labeled format, generous limits | 203 | 399.94 | 177 | 419.61 |

These are limits, not target lengths. For the five fixed limits, set `maxQuotes:5`, `format:"history"`, `requireFirst:true`, an effectively nonbinding byte limit and the corresponding hard token limit. If the lead cannot fit, return nothing. Recheck the original text and the latest statement for a known topic. The short history format treats every entry as historical. The higher-cost labeled mode supplies richer per-quote guidance.

The optional [breadth example](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.1/examples/citations/budget.mjs) looks at up to five already reviewed leads. It starts with room for two. It extends the prefix through the last substantial overlap, defined as a score at least one third as high as the best candidate’s positive score. The score is unigram coverage plus 0.3 times bigram coverage. Explicit topic keys disable this shortcut. It keeps an 8,192-byte ceiling and a 384-token ceiling. The demo cannot tell whether all needed evidence is present. On the test split it used fewer mean tokens than the 384-token option, while six fewer questions in each language retained all required annotated user turns. Do not silently discard a required quote when drawing a conclusion.

### Repeat

Use the pinned public files and the full cached E5 scores described earlier. Set `RUN` to a scratch directory with `en/dev.json`, `en/holdout.json`, `zh/dev.json` and `zh/holdout.json`. Install `tiktoken==0.12.0` into a separate environment. Fetch its public o200k_base vocabulary before offline evaluation. Set `TOKEN_PYTHON` to the Python executable if needed. The local counter sees at most 31 ordered subsets per question and recalculates the exact reference numbers. These diagnostic operations are outside the SDK.

```sh
npm ci --ignore-scripts
npm run build
D="$RUN/budgets"
mkdir -p "$D"
for split in dev holdout; do
  for method in lex e5; do
    for lang in en zh; do
      data="$EN"
      if [ "$lang" = zh ]; then data="$ZH"; fi
      scores=""
      if [ "$method" = e5 ]; then scores="$RUN/$lang"; fi
      for depth in 1 2; do
        node scripts/eval/packet-cost.mjs "$data" "$split" "$depth" "$scores" > "$D/$lang-$method-$depth-$split.json"
      done
    done
  done
done
node scripts/eval/packet-report.mjs "$D" > "$D/budgets.json"
cmp "$D/budgets.json" site/benchmarks/budgets.json
```
