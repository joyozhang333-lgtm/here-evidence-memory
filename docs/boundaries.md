# What should an agent remember or forget?

A small, bilingual benchmark of source retrieval and privacy controls in Here Evidence Memory 0.4.0. **Full history found the exact source in the first three results on 24 of 32 questions. The same SDK with a 20-record window found 12 of 32.** All 12 additional hits came from older records. Both readers missed four recent questions.

These are fixed synthetic conversations about AI counseling preferences, companionship, venting and personal agents. The benchmark measures retrieved evidence and host decisions. It makes no model calls and provides no evidence about answer quality, clinical safety or therapeutic benefit.

## Reproduce the results

From a source checkout containing the [fixture](../scripts/benchmark-boundaries.mjs), run the following commands. The first two prepare a clean checkout. The optional SQLite run requires Node.js 22.13+ with `node:sqlite` enabled.

```sh
npm ci --ignore-scripts
npm run build
node scripts/benchmark-boundaries.mjs
node scripts/benchmark-boundaries.mjs --sqlite
node --test test/boundaries.test.mjs
```

Each benchmark command prints one JSON object. The `ranks` arrays give the exact source rank for turns 1, 7, 25 and 31 in that order. A `null` means the expected quote was absent from the top three. The `misses` list identifies the question, case and target turn. The tests compare both stores when SQLite is available.

## Controlled comparison

Each of eight synthetic users contributes 32 visible statements in four eight-turn sessions. The source is a notebook and a different product asks each question. Every case includes four target statements, two versions of a preference and 26 everyday distractors. The baseline is a read-only adapter over the same SDK. **This comparison includes no competing product.** The adapter keeps the newest 20 authorized records by observation time before ranking. This is a record window, independent of model token limits.

Both readers use the same consent checks, account scope, correctable fact keys, clock, ranker, built-in vocabulary, character budget and three-result limit. There are no custom aliases, embeddings or per-question scoring hints. A hit requires the original product, session ID, turn ID, timestamp and verbatim text. Session-local turn IDs repeat, so a turn ID alone cannot score a hit.

### Retrieval on Node.js 24.14.0

In-memory and reopened encrypted SQLite returned identical ranks. Each case contributes two questions about older turns and two about recent turns.

| Target turns | Questions | Last 20, top 3 | Full history, top 3 |
| --- | ---: | ---: | ---: |
| 1 and 7 | 16 | 0 | 12 |
| 25 and 31 | 16 | 12 | 12 |
| All | 32 | 12 | 24 |

At rank one the counts were 12 and 23 respectively. The share of early questions is deliberately 50%. A deployment that rarely needs older evidence should expect a different comparison. This fixture does not estimate typical traffic, the precision of all returned quotes or performance at high volume. See the [long-history benchmark](benchmark.md) for larger synthetic histories.

### Where retrieval fails

Every application has an English and a Chinese case. Each case has four questions. Full history missed one in each case. Examples include the following original statements and queries.

| Application | Synthetic statement | Missed query |
| --- | --- | --- |
| AI counseling preference | Let me finish my sentence before you respond. | How should you handle interruptions? |
| AI companion | I hum a tune while the kettle boils. | What is my tea ritual? |
| Venting | 今天只想把憋了一天的话倒出来。 | 为什么想倾诉？ |
| Personal agent | 把尚未完成的事项标上星号。 | 待办如何做记号？ |

With little shared wording, the lexical ranker can miss a relevant sentence even when it has the full history. Some common aliases work. For example, “Where does my cat nap?” found “My kitten likes sleeping in a shoebox.” when the older source was visible.

## Privacy and correction checks

Both readers share one writer. The following checks are paired controls on eight scenarios. Counts across columns overlap and should not be pooled.

| Check | Last 20 | Full history |
| --- | ---: | ---: |
| Failed exclusion checks | 0 / 56 | 0 / 56 |
| Recreated client finds the same user's recent quote | 8 / 8 | 8 / 8 |
| Two accounts retrieve only their own version of a matching quote | 8 / 8 | 8 / 8 |
| Pending response blocked after revocation and still blocked after regrant | 8 / 8 | 8 / 8 |
| Latest keyed preference first, prior preference absent | 8 / 8 | 8 / 8 |
| Prior preference still visible without a key | 8 / 8 | 8 / 8 |

The seven exclusion checks per case cover a disabled reader, a host-marked private turn, a verbal opt-out, a private query, a product outside the query scope, a forgotten turn and a revoked source after regrant. Both write refusals require a skipped write and an empty lookup. Public versions of the two clues must be searchable in a separate space. Refusal examples are “Please keep this between us.” and “请只留在这个应用。” These fixed phrases do not exhaust natural expressions of privacy.

The harness recreates handles over a shared store and also closes and reopens the SQLite file. The second account has matching source IDs and a different quote. Authentication remains a host responsibility. For an in-flight response, the harness confirms the receipt is valid, revokes the source, then checks `isCurrent` before the simulated release and again after granting access. Hosts must perform that check themselves. Already delivered text cannot be retracted.

Both revisions of each preference fall inside the last 20 records. With a shared host-assigned `factKey`, the prior value remains available through explicit history mode and disappears from ordinary recall. With the key omitted, all eight pairs returned both versions. Applications should define which preferences replace earlier values and preserve their keys across products.
