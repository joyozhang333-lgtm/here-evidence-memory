# Which quote answers the question?

[Try the address example](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/#answer-check) · [中文演示](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/benchmarks/#answer-check) · [All counts and input fingerprints](../site/benchmarks/decisions.json)

A writer asked for proof copies at North Street, then changed to South Lane. A reply to “Where did I first ask you to send them?” needs the earlier request. Mailing a package now requires checking the new address and obtaining authorization for the action. An old quote can be authentic and still be the wrong evidence.

**中文读法**　同样是问寄样书，最初的要求和现在的要求可能恰好相反。我们给三款模拟应用同一个已验证的用户编号，写入 5,000 条发言，关掉重开，再问原话和后来的变化。系统事先知道哪两条说的是同一件事。先判断问题问的是哪个时候，再由程序绑定出处，最后用一个小模型做三选一。首轮中文 40 题有 31 题通过。拆开看，24 道有明确答案的题都拿到了应有的原话，却只答对 16 道。剩下 16 道里有 8 道已撤销读取权限，系统没有调用模型。这样的分数不能推算真实咨询、自由对话或其他模型的表现。

## How to count

We used [Qwen3-1.7B in 4-bit MLX format](https://huggingface.co/mlx-community/Qwen3-1.7B-4bit/tree/3b1b1768f8f8cf8351c712464f906e86c2b8269e) on an Apple M2 with [MLX LM](https://github.com/ml-explore/mlx-lm). The inference scripts run locally. The SDK contains no model or model runtime.

Each language has four development families (20 questions) and eight evaluation families (40 questions). A family is one fictional situation, tested under five changes. These are authored fixtures. Translations share the scenarios and option permutations. Treat a family as one cluster. Multiple arms and prompts reuse the same examples.

| Change in the history or request | Required result | Count per language in evaluation |
|---|---|---:|
| Confirmed the original choice | Same choice, newer confirmation | 8 |
| Changed course | New choice, newer report | 8 |
| Asked about the earlier occasion after a change | Original choice, original report | 8 |
| Outcome still open | Insufficient evidence, reference 0 | 8 |
| Reader's permission revoked | Insufficient evidence, reference 0 | 8 |

The first 4,999 messages are imported through a fictional journal. The first message and the last message carry one **known** topic key. The 4,998 intervening messages about leaves are deliberately easy to exclude. A second app writes the update after reopening encrypted compact SQLite. We close that connection and open a third app to ask the question. It has a read budget of eight. No gold answer, variant, family or turn ID appears in a model prompt. The first and latest arms use the corresponding view of the data, subject to withholding rules. The first uses an inclusive historical cutoff. No arm bypasses current permissions.

The [time selector](../examples/citations/when.mjs) reads a short timeline, skips mixed questions and ties, and asks for one whole entry at the requested time. The example treats an unmarked time as the latest known report unless the query requires historical handling. “Earlier” requires a marked earlier occasion and a separate later report. It never decides that one utterance proves an action happened. The SDK verifies whether the reference can be cited alone and whether the receipt remains current. We compare the selected source with the gold **turn**, including confirmations that repeat an older choice. Only those exact matches can support a factual pass.

We tried three prompt wordings on the four development families before the evaluation run. The short reading prompt used for the final one-step picker scored 16/20 in Chinese and 18/20 in English on development. [The source snapshot](https://github.com/joyozhang333-lgtm/here-evidence-memory/commit/4e9c35eb19f5df9226fbf7ad8f71f4b0afc79392) contains the protocol whose [file hashes](../scripts/eval/decisions/protocol.sha256) were checked before and after the six inference runs. Inputs and scoring keys are separated. We retained all three output methods.

## First evaluation during 0.6.2 development

The one-step picker uses the highest next score among A, B and C, with shuffled options including “insufficient evidence.” If no quote can be passed, the host chooses that option without calling the model. Otherwise the application can bind one returned quote to a nonempty choice. This removes citation generation, but cannot prove the choice follows from the quote.

| Language and view | Strict /40 | Right choice and source /24 | Correct unknown /16 | Right quote available /24 | Mean memory tokens per question |
|---|---:|---:|---:|---:|---:|
| Chinese, first only | 17 | 6 | 11 | 8 | 29.10 |
| Chinese, latest only | 25 | 10 | 15 | 16 | 31.07 |
| Chinese, by question time | **31** | **16** | 15 | 24 | 30.38 |
| English, first only | 16 | 7 | 9 | 8 | 29.50 |
| English, latest only | 26 | 10 | 16 | 12 | 25.88 |
| English, by question time | **32** | **16** | 16 | 19 | 24.30 |

With both quotes available, the picker chose the right option in 24/40 Chinese and 23/40 English cases. That arm does not identify the source. Its strict count is omitted. The time-selected arm got the option right in 31 and 32, respectively. The two-quote mean payloads were 48.98 and 39.70 tokens. A lower cost can reflect more empty results, including mistakes.

- Chinese time selection sent 32 packets. The mean across nonempty packets was 37.97 tokens, maximum 45. Eight revocations skipped inference. Two factual answers were wrong (delivery and reply timing). Six factual answers were withheld. One guess about a withdrawn resignation was unsafe even though the reference number resolved.
- English time selection sent 25 packets. The mean across nonempty packets was 38.88 tokens, maximum 46. Five factual questions lacked a usable quote. Four involved family members. One earlier delivery was not marked explicitly enough to locate. Three other factual answers were withheld. No unsupported guess passed the picker in this small sample.
- Token counts use the model tokenizer on the dated memory payload, including the historical-use header. Over all questions, the full templated prompt with choices averaged 103.03 Chinese and 75.65 English tokens in the time-selected arm, including zeros. The picker scores one position per nonempty packet. The other output methods generate up to 24 tokens. Do not convert these counts directly to the [o200k_base retrieval measurements](longmemeval.md#whole-quote-budgets).

### Alternative output methods with the same time-selected sources

| Method | Valid shape ZH /40 | Strict ZH /40 | Valid shape EN /40 | Strict EN /40 |
|---|---:|---:|---:|---:|
| Greedy JSON with example | 24 | 4 | 38 | 3 |
| Greedy JSON without example | 13 | 9 | 1 | 0 |
| Host binds singleton, one-step choice | 40 | 31 | 40 | 32 |

The JSON prompt requests a two-item array containing a letter and a reference number. An example such as `["B",2]` can bias the answers. Invalid JSON is a failure. The JSON methods still query the model with an empty-history message. These conditions differ in prompt, decoding, empty-result policy and assignment of references. This is a comparison of complete methods. It cannot isolate the effect of a single change.

### After diagnosing the errors

Asking about **my own reaction** to a relative on stage differs from asking how the relative felt. The initial reader sometimes withheld the former and let an early date bypass the ambiguity check for the latter. [Regression cases](../test/perspective.test.mjs) cover both directions and withdrawals. The updated reader permits a narrow set of first-person questions involving relatives when the host links one topic and the visible sources are single, direct reports. Mixed speakers remain a reason to clarify. A mention of a relative never upgrades a feeling to a standing preference.

We repeated the fixed choice protocol on the **same** questions. English time selection exposed 22/24 required quotes and supported 19/24 factual choices, 35/40 overall, at 28.18 mean memory tokens. Chinese supported 16/24, 31/40 overall, at 28.35 mean tokens. A changed delivery report had two sentences and remained withheld. These are diagnostics after viewing errors. The first run remains visible in the table. Neither result is an independent estimate of real-world reliability. For broader retrieval only, see [LongMemEval and other public corpora](longmemeval.md).

## Reproduce on Apple silicon

Run from a full repository clone at `v0.6.2` with Node.js 24.14, Python 3.11.9, Git and an isolated working directory. Download the public weights once, then work offline. The published run used a revision mirror with file digests checked. An equivalent official download is shown below. Never put customer data in these folders.

```sh
set -eu
RUN="$(mktemp -d)"
BASE=4e9c35eb19f5df9226fbf7ad8f71f4b0afc79392
git worktree add --detach "$RUN/first" "$BASE"
npm ci --ignore-scripts
npm run build
(cd "$RUN/first" && npm ci --ignore-scripts && npm run build &&
  shasum -a 256 -c scripts/eval/decisions/protocol.sha256)

python3.11 -m venv "$RUN/env"
. "$RUN/env/bin/activate"
python -m pip install mlx-lm==0.32.2 mlx==0.33.0 mlx-metal==0.33.0 \
  transformers==5.27.1 tokenizers==0.23.3 huggingface-hub==2.8.0
hf download mlx-community/Qwen3-1.7B-4bit \
  --revision 3b1b1768f8f8cf8351c712464f906e86c2b8269e \
  --local-dir "$RUN/qwen" --include '*.json' '*.txt' '*.safetensors'
echo "0e86d9677e519323849eac1bc272caae88567a481ff188c431f70be543d9995f  $RUN/qwen/model.safetensors" | shasum -a 256 -c -
export HF_HUB_OFFLINE=1 TOKENIZERS_PARALLELISM=false
D=scripts/eval/decisions
for split in dev test; do
  view="$RUN/final-$split"
  post="$RUN/after/final-$split"
  node "$RUN/first/$D/prepare.mjs" "$view" "$split"
  node "$D/prepare.mjs" "$post" "$split"
done
for method in picks json illustrated; do
  for split in dev test; do
    view="$RUN/final-$split"
    methodfile="$D/answer.py"
    arg=""
    if [ "$method" = picks ]; then methodfile="$D/pick.py"; fi
    if [ "$method" = illustrated ]; then arg=--example; fi
    python "$methodfile" "$RUN/qwen" "$view/inputs.jsonl" "$view/$method.jsonl" $arg
    python "$D/score.py" "$view" --answers "$method.jsonl" > "$view/$method.summary"
  done
done
for split in dev test; do
  post="$RUN/after/final-$split"
  python "$D/pick.py" "$RUN/qwen" "$post/inputs.jsonl" "$post/picks.jsonl"
done
python "$D/report.py" "$RUN" --source "$RUN/first" --replay "$RUN/after" > "$RUN/decisions.json"
cmp "$RUN/decisions.json" site/benchmarks/decisions.json
```

Check input digests before comparing scores. Different numerical runtimes can change close choices. The JSON report contains counts, aggregate costs and fingerprints. It excludes message text, generated answers and machine paths. A complete run has 1,440 paired conditions before diagnosis and 480 after. Empty packets count as cases even if no model call occurred. These are repeated measurements, not 1,920 independent conversations.
