# Can the agent find the right conversation and the right sentence?

[中文交互版](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/compare/#same-history) · [English comparison](https://joyozhang333-lgtm.github.io/here-evidence-memory/compare/#same-history) · [Aggregate JSON](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/source-comparison.json) · [Protocol before this run](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/a9e1a0b2437773a91e483d232b3d3e8bffca066d/scripts/eval/compare/PROTOCOL.md)

Three open implementations look up the same user turns. In each test a method may suggest five conversations. One may contain both “I am moving in June” and “I called it off.” Finding that conversation is easier than returning the words that resolve the question. A model can still misread those words. See the [separate answer experiment](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.2/docs/answer-checks.md).

## What went in

Use the [pinned LongMemEval-S fixtures, split and embeddings](longmemeval.md#reproduce-the-public-diagnostics). These are previously inspected test splits. The Chinese questions translate a subset of the English questions. Never add these denominators together as independent evidence. The [original paper](https://arxiv.org/abs/2410.10813) evaluates more than retrieval. These are local source diagnostics by the MeetAnew project.

- Each question gets new stores. Only user messages that passed the same SDK admission filter are included. No assistant answers. The common filter can favor the SDK and can exclude useful passages. Timestamps are available to its existing search, while the other two rank on text only. All three get the same original strings. Numeric IDs support grouping. The external runners receive no relevance labels.
- [LangGraph](https://docs.langchain.com/oss/python/langgraph/add-memory) uses `InMemoryStore` from `langgraph-checkpoint` 4.4.2 with the `text` field and 384 dimensions. We call `put` separately for each turn to preserve repeated identical utterances. The harness checks every cosine score and its order.
- [Mem0 OSS](https://github.com/mem0ai/mem0/blob/main/mem0/memory/main.py) 2.2.1 uses `Memory.add(infer=False)` and `search(filters={"user_id":"case"}, threshold=0.1)` with the [Qdrant adapter](https://github.com/mem0ai/mem0/blob/main/mem0/vector_stores/qdrant.py), qdrant-client 1.21.0 in memory and [Qdrant/bm25](https://huggingface.co/Qdrant/bm25/tree/22b8d2af71a76161e18dd432d2cee0eefa66e412) via FastEmbed 0.10.0. The optional spaCy models are absent. FastEmbed defaults to English stemming. No Chinese word segmenter was added. We check every write against the original and count actual positive keyword results. This setup does not test Mem0's extraction, managed service, or a tuned deployment.
- MeetAnew runs `findSessions` with lexical ranking alone, lexical plus E5 with its default weights, or the [four weights](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.3/examples/local-search/weights.json) fitted previously on English development examples only. The learned method has a task-specific advantage. Local lexical search needs no encoder. Every other method uses the same frozen multilingual E5 small vectors, with the same prefixes and pooling. No ranking model or generator receives the answers. External models and telemetry are disabled.
- We request up to the full number of passages before grouping the two external rankings by session, preserving the first hit from each. The SDK searches up to five distinct sessions directly. We compare the five leads, without reranking the competitors. Each method keeps its own tie behavior. Float rounding, engine versions and tie order can change close calls. There is no throughput, cost of embedding, or storage contest here.

## Two different tests

**All@5** counts supported questions where all required conversations appeared. **Turn@5** counts questions with at least one labeled user utterance where at least one such utterance appeared. It does not require all supporting turns. If the only answer is in an assistant reply, a conversation can count for All@5 without being eligible for Turn@5.

**Turn@128** applies the same second test after a common 128-token limit. In rank order append each whole `["session:turn","original text"]` and a newline if the combined string still fits. No truncation. Token means include unsupported questions and empty results. We use tiktoken 0.12.0 `o200k_base` and include escaping, the ordinal key and delimiters. This hypothetical payload omits dates, system instructions, the question, delivery controls and generation. A latest correction might not fit. Use [review and delivery checks](agent.md#send-only-what-fits) in an application. The [real packet experiment](longmemeval.md#what-would-actually-reach-a-model) has different requirements and denominators.

### English

Of 95,078 user turns, 94,485 entered each system. The Mem0 keyword search had at least one positive match on 388 of 388 questions. Every admitted passage appeared in its initial returned list before grouping.

| Method | First /365 | Any@5 /365 | All@5 /365 | Turn@5 /321 | No lead /23 unsupported |
| --- | ---: | ---: | ---: | ---: | ---: |
| LangGraph cosine | 317 | 354 | 330 | 251 | 0 |
| Mem0 raw | 320 | 348 | 306 | 260 | 0 |
| MeetAnew lexical | 324 | 351 | 317 | 250 | 0 |
| MeetAnew hybrid | 323 | 353 | 320 | 256 | 0 |
| MeetAnew fitted | 333 | 356 | 337 | 265 | 0 |

| Method | Turn@64 /321 | Turn@128 /321 | Turn@256 /321 | Mean tokens at 128 | Mean tokens uncapped |
| --- | ---: | ---: | ---: | ---: | ---: |
| LangGraph cosine | 111 | 210 | 243 | 111.2 | 325.1 |
| Mem0 raw | 126 | 225 | 248 | 107.3 | 537.7 |
| MeetAnew lexical | 112 | 217 | 244 | 106.5 | 348.1 |
| MeetAnew hybrid | 115 | 216 | 247 | 107.8 | 362.9 |
| MeetAnew fitted | 122 | 227 | 258 | 107.6 | 391.6 |

| Paired with fitted MeetAnew | Metric | Both | Only fitted | Only other | Neither |
| --- | --- | ---: | ---: | ---: | ---: |
| LangGraph cosine | All@5 | 321 | 16 | 9 | 19 |
| LangGraph cosine | Turn@128 | 201 | 26 | 9 | 85 |
| Mem0 raw | All@5 | 306 | 31 | 0 | 28 |
| Mem0 raw | Turn@128 | 212 | 15 | 13 | 81 |

### Chinese translation

Of 87,166 user turns, 86,152 entered each system. The Mem0 keyword search had at least one positive match on 48 of 364 questions. Every admitted passage appeared in its initial returned list before grouping.

| Method | First /342 | Any@5 /342 | All@5 /342 | Turn@5 /301 | No lead /22 unsupported |
| --- | ---: | ---: | ---: | ---: | ---: |
| LangGraph cosine | 300 | 335 | 310 | 222 | 0 |
| Mem0 raw | 299 | 334 | 308 | 223 | 0 |
| MeetAnew lexical | 297 | 330 | 295 | 241 | 1 |
| MeetAnew hybrid | 300 | 333 | 302 | 245 | 0 |
| MeetAnew fitted | 314 | 336 | 316 | 245 | 0 |

| Method | Turn@64 /301 | Turn@128 /301 | Turn@256 /301 | Mean tokens at 128 | Mean tokens uncapped |
| --- | ---: | ---: | ---: | ---: | ---: |
| LangGraph cosine | 81 | 185 | 217 | 111.6 | 309.4 |
| Mem0 raw | 81 | 184 | 218 | 111.6 | 318.9 |
| MeetAnew lexical | 81 | 202 | 230 | 104.0 | 375.6 |
| MeetAnew hybrid | 83 | 203 | 235 | 108.9 | 359.5 |
| MeetAnew fitted | 88 | 204 | 239 | 109.7 | 330.2 |

| Paired with fitted MeetAnew | Metric | Both | Only fitted | Only other | Neither |
| --- | --- | ---: | ---: | ---: | ---: |
| LangGraph cosine | All@5 | 305 | 11 | 5 | 21 |
| LangGraph cosine | Turn@128 | 166 | 38 | 19 | 78 |
| Mem0 raw | All@5 | 303 | 13 | 5 | 21 |
| Mem0 raw | Turn@128 | 165 | 39 | 19 | 78 |

## What to take away

The fitted option found all the sessions on more questions in these two splits, but individual misses differ. On English preference questions LangGraph found all required sessions on 21/23 against 19/23 for fitted MeetAnew. On English time questions the same counts were 75/95 and 83/95. At 64 tokens Mem0 kept a labeled user quote for 126 English questions against 122 for fitted MeetAnew. At 128 tokens the difference reversed by two. Treat small differences as a reason to test your own workload.

On the translated questions, lexical MeetAnew kept a labeled quote at 128 tokens for 202/301, compared with 204/301 for its fitted version. Extra compute can buy little on a particular task. It mattered more when the goal was to cover all sessions. Default sparse processing had few Chinese matches. A different tokenizer or a tuned competitor could change the results.

Every configuration suggested something on every unsupported English question. Only one unsupported translated question received an empty result from lexical MeetAnew. Returning related passages is not a safe decision to answer. Require support for the precise claim, including any correction, and let the user say what applies today.

### 中文解读

同一道题可能找对了那次会谈，却没把后来改变主意的那句话带回来。上表分别看两件事。第一件是最多看五次聊天时，能否找齐相关的会话。第二件是只装入完整的用户原话，限制到 64、128 或 256 个 token，能否带回至少一句标注的原话。两项分母不同。公开题已有模型和方法看过，中文来自英文题的翻译。这里没有验证临床效果，也不能由此评出全球第一。

在英文 128 个 token 这一项里，知今调权重的版本和 Mem0 共同命中 212 题，各自单独命中 15 和 13 题，还有 81 题两者都没拿到标注原话。个人助手还要回答另一个问题。原话说的是当时的打算、后来的行动，还是今天仍然成立的选择？有疑问就核对，不能用相似度替用户作决定。

## Reproduce

Use the 0.6.3 source tree, Node 24, Python 3.11 and an empty scratch directory outside this repository. Build the SDK and generate `$RUN/en` and `$RUN/zh` as in [the pinned encoder procedure](longmemeval.md#reproduce-the-public-diagnostics) first, in its own environment. Point `EN` and `ZH` to the pinned source files. Use another virtual environment for these implementations. No paid key or remote inference is needed. The setup phase downloads packages and tokenizer resources. Keep the scratch files outside the project. They contain public dataset text and vectors, subject to the original data terms.

```sh
(
  set -eu
  umask 077
  export HOME="$RUN/comparison-home" FASTEMBED_CACHE_PATH="$RUN/sparse"
  export MEM0_TELEMETRY=False DO_NOT_TRACK=1 HF_HUB_DISABLE_TELEMETRY=1
  export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
  mkdir -p "$HOME" "$FASTEMBED_CACHE_PATH"
  python3.11 -m venv "$RUN/compare-venv"
  PY="$RUN/compare-venv/bin/python"
  D=scripts/eval/compare
  "$PY" -m pip install -r "$D/requirements.txt"
  "$PY" - <<'PY'
import os, tiktoken
from pathlib import Path
from huggingface_hub import snapshot_download
revision = "22b8d2af71a76161e18dd432d2cee0eefa66e412"
cache = Path(os.environ["FASTEMBED_CACHE_PATH"])
snapshot_download("Qdrant/bm25", revision=revision, cache_dir=cache,
                  allow_patterns=["*.txt", "config.json"])
ref = cache / "models--Qdrant--bm25" / "refs" / "main"
ref.parent.mkdir(parents=True, exist_ok=True)
ref.write_text(revision)
tiktoken.get_encoding("o200k_base")
PY
  export HF_HUB_OFFLINE=1
  for lang in en zh; do
    file="$EN"
    if [ "$lang" = zh ]; then file="$ZH"; fi
    node "$D/export.mjs" "$file" holdout "$RUN/$lang" "$RUN/test-$lang"
    "$PY" "$D/compare.py" "$RUN/$lang" "$RUN/test-$lang"
  done
  "$PY" "$D/score.py" "$RUN/test-en" "$RUN/test-zh" > "$RUN/comparison.json"
  diff -u site/benchmarks/source-comparison.json "$RUN/comparison.json"
)
```

The export step refuses to overwrite an input or label file. An interrupted external comparison can resume from its own completed rows with the same command. For another setup or split, use a fresh directory. Avoid uploading logs, transcripts, cached labels or vectors. The scoring stage checks case digests, unique identifiers, split sizes, membership and the number of leads. Only aggregates are published.
