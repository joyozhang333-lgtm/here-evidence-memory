# Who changed their mind?

Locked before writing the new stories. These are internal development and stress tests, not independent research or clinical evaluations.

## Fixed intervention

A separate owner-facing search mode in `personal.mjs`. Its 512 signed bytes have SHA-256 `1ca5849b8b9bd2d3295c3d12eef16a811ede56de9449c011234788486269a68c`. Trained with `calibrate.mjs` using only three previously published sets of invented statements, plus generated everyday distractors. No evaluation history, production data, public corpus, model output, question-specific label, response link or topic ID is available to the trained rule at inference. The rule receives one query embedding. It is constant across accounts and topics. It may have learned the authors' writing habits. All lists are examples, not verified facts. No retrieval threshold or user profile.

Development used the existing 24 stories in each of `which-story`, `next-original` and `replies` with two backgrounds each. We explored many directions, sampling methods and strengths on these diagnostics, including exploratory fits with public distractors that do not enter this final rule. The final training data, fixed step, comparison weights, byte precision and magnitude were chosen after seeing development results. Do not cite those results as an independent gain. No training with private conversations.

## New diagnostic

Write 36 fictional Chinese cases in three equal sections. Each row has eight fields. The first four are separate user turns P (earlier position), C (later statement), O (another person's similar experience), D (a different point about a related topic). The remaining four are two questions that need both P and C, one asking about O, and a final question with no designated answer. First section covers everyday decisions. Second uses indirect language, ellipses and short updates. Third stresses speaker confusion, temporary exceptions and emotional experiences. A statement may appear in a quote or start with a first-person pronoun but still concern someone else.

One account, three approved apps, 500 sessions of ten user turns. No event labels, speaker annotations or links in the indexed text. Place the four statements in four distinct sessions, with P, C and O in different products. Place C after P and distribute the other two across time without regard to what they say. Do not vary statement positions between backgrounds. Each background has 5,000 inputs. Report admission failures, include all questions in the denominator, and never bypass a refusal.

- `routine` uses the earlier fictional daily activity generator, replacing only the selected slots. Keep the old confusing stories as distractors.
- `mixed` replaces all remaining 4,856 turns by Chinese translations from the previously inspected, public LongMemEval-S cache, SHA-256 ordered with offset 50,512. This is an artificial mixed history, not a real user trial or an official score on that benchmark. Do not publish that text or its vectors.
- `nearby` uses an additional independently generated set of short, first-person status updates about similar subjects. This challenges a rule that only distinguishes diaries from questions and repetitive prose. All background statements are distractors by construction. Some may be plausible leads. Report them as such.

## Predictions and checks

Run frozen local BGE-small-zh-v1.5 (ONNX q8, first token, plain, truncated at 256) and the same SDK 0.7.0-rc.3 index with 2-bit streaming packing. One passage at a time except pre-existing public cache entries. No hints to the ranker about the desired answer. Use the same filter, at most eight raw reads per query, at most one slot per session, no answer generation. Use a large character allowance in the diagnostic to isolate the read limit. All methods return candidates only to the simulated owner.

1. Primary comparison on the first two questions. Plain search versus the fixed personal adjustment. Count P and C both visible out of 72. Also report P, C, either, O or D visible, O first, gains, regressions and first hits for the right topic. Include a plain prompt control prefixed with “我自己的事情。” using the same admission check on the original question. No second query or extra reads. The two questions are paired and repeated between backgrounds. Do not pool them as independent samples.
2. Negative control on the 36 questions about others. Deliberately use the personal mode even when inappropriate and measure losses in O first and O visible. Standard search must remain the default. No automatic switching. For 36 missing-detail probes report any returned leads separately. There is no ground truth for abstention from candidate search.
3. Check the cost of a fresh encrypted store and a restored checkpoint when possible. Count the original reads separately from setup, local encoder work, scoring, and permission checks. Report query preparation and time on the test machine. Check pauses, expired views and consent on both modes. Run the previously measured public translated source benchmark as an additional regression, including deliberate misuse across all questions. Never publish private records.

General-purpose deployment would require stronger evidence. A handpicked illustration must not hide declines, mixed outcomes, score uncertainty or the separate risk of sending another person's words to a model.
