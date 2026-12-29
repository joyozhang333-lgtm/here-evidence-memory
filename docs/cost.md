# What one memory lookup costs

[Showing a person their own words](originals.md) can bypass generation entirely. The time and source counts there measure a direct UI lookup on one known topic, separate from the question-answering costs below.

[Whole quote budgets in 0.6.1](longmemeval.md#whole-quote-budgets) compare 128 to 512 actual memory tokens, with and without a second lead from the same chat. The lower-cost `format:"history"` treats every quote as past. For protected first results set `requireFirst:true`. The synthetic SQLite and short-story timings below were recorded on 0.6.0.

[中文实测](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/benchmarks/#cost) · [Measurements](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/cost.json) · [Index and encryption](sqlite.md)

A user shouldn't have to repeat a story. An agent shouldn't have to send the entire story on every turn. Measure three costs independently. How much of the store is opened? What reaches the model? How much space is needed to preserve the original records?

## Send only relevant, complete quotations

```js
// Verified account, approved source apps, correct date range and private mode checked by the host.
const proof = reader.trace(question, { maxReads: 64, maxChars: 1200, limit: 4 });
if (proof.state === "refine") {
  // Ask which project, person or time they meant, when appropriate. No partial sources.
} else if (reader.isCurrent(proof)) {
  const packet = reader.packet(proof, {
    language: "zh",
    maxBytes: 512,
    maxQuotes: 3,
    maxTokens: 128,
    countTokens: text => localTokenizer.encode(text).length
  });
  if (packet.text && sameAuthenticatedSession() && reader.isCurrent(packet)) {
    // The host wraps packet.text as untrusted data. It keeps packet.evidence locally.
    const reply = await generateWithUntrustedQuotes(question, packet.text);
    if (sameAuthenticatedSession() && reader.isCurrent(packet)) {
      // Check the answer against the complete sources, including any correction.
      await reviewAndDeliver(reply, packet.evidence);
    }
  }
}
```

These host functions are illustrative. Recheck permissions at the actual handoff if a review takes time. Never send unreviewed private conversations to a third party. A model may still misread real words or follow instructions hidden in them. Validate references and the meaning of each claim in the application.

- `maxReads` is optional for search, trace and trail, with no default ceiling for those operations. A separate `reviewNext` call has its own default of 64. It counts reserved **source records** across both passes, including candidate collisions and repeated source reads, before decryption. It does not meter metadata, index chunks, tokenization, disk pages, model work or elapsed time. An unaffordable group is rejected before it is read. `readCount` may therefore be zero on refusal. `scanned` counts records passed to the ranker after filters. These are different measurements.
- With an explicit budget, `state: "refine"` returns no incomplete evidence. Ask for a more specific clue or use an already confirmed topic. A custom store must implement `count` and enforce the charge callback with `supportsReadBudget: true` to participate. The MCP example defaults to 512 source reads.
- `maxChars` limits displayed snippets, measured in JavaScript UTF-16 units. `packet` reopens the complete turns already bound to the live receipt. It applies the UTF-8 byte limit and the optional token limit to the **entire rendered string**, including dates, reference numbers, labels and instructions. Count with a local deterministic tokenizer for the actual model. Byte counts cannot substitute for token counts.
- Only `packet.text` goes into context. Use `packet.evidence` to resolve local reference numbers to product, session and turn. If a recent correction is too large, that topic does not fall back to an older version. A missing, withdrawn or unusable source adds an empty string. An independent `review` may select exact original sources for verification. It cannot write new quotes.
- `trace` and `brief` check the current question. In particular, don't answer a present-tense question about feelings or actions with an earlier intention. `findSessions` and `trail` are leads for inspection. Never treat their order or term overlap as proof.

### Tokens in a three-message example

Measured with Python tiktoken 0.12.0 and `o200k_base`, including the text added by the formatter. Both three-quote versions contain each complete source in the fixture. The one-quote option deliberately loses the earlier context.

| Language | Previous context | Compact packet | Latest only | No usable source |
| --- | ---: | ---: | ---: | ---: |
| Chinese | 309 | 124 | 55 | 0 |
| English | 262 | 99 | 43 | 0 |

This is one short story translated into two languages. The figures do not include the host prompt, role delimiters, tools, retrieval model work, the current user message or generated output. Long turns can exceed both budgets, in which case return no quote or obtain permission to show the original directly. Adjust by task and language.

## Three independent runs with 1,000 to 100,000 user turns

SDK 0.6.0 on one Apple M2, arm64, Node v24.14.0. Each checkpoint starts from fresh files and independent random keys. Three approved apps share a single synthetic owner. The short distractors repeat. Three statements have the same **confirmed topic assigned at write time**. Only the first contains the Chinese phrase for repair shop. The free query supplies the phrase but no topic key. Each read must find all three complete messages in order.

The file columns show medians of three closed SQLite files in decimal MB, excluding backups, transient files, raw input, RAM and optional model weights. Timings are ranges across runs, in milliseconds. The first read comes after reopening an already built directory. Each warm series contains 31 reads. Each scan is timed once per run.

| Turns | Classic | Compact | Compact + directory | First read | Warm p50 | Warm p95 | Scan without directory |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 0.44 | 0.31 | 0.34 | 2.50–2.85 | 0.54–0.56 | 1.00–1.73 | 20.42–21.48 |
| 5,000 | 2.13 | 1.35 | 1.46 | 1.12–1.19 | 0.46–0.51 | 0.51–0.72 | 64.42–66.04 |
| 20,000 | 8.74 | 5.30 | 5.45 | 1.60–1.64 | 0.49–0.53 | 0.61–0.72 | 259.99–265.05 |
| 100,000 | 43.59 | 26.62 | 27.23 | 3.22–3.34 | 0.50–0.54 | 0.55–0.63 | 1,290–1,317 |

At 100,000 turns, building the optional directory took **3.2–3.4 seconds** separately. The compact indexed file was 37.5% smaller than classic storage for these short messages. In all three runs the 64-record budget returned the three sources and charged four reads. When a trusted application already knows the topic key, a direct warm trace took 0.185–0.194 ms. This is a different operation.

The frequent Chinese word for library occurred thousands of times. An uncapped search took **171–181 ms**. The same broad request with `maxReads:64` returned `refine` without evidence in 0.35–0.37 ms (median of 21 repeats per run). A refusal is not a successful lookup. Earlier development runs under heavier machine load took 191–530 ms for the broad query and 0.52–1.13 ms for repeated shop lookups. None of these values is an SLA. Allow for network, user authentication, application checks, concurrent writes and model time. Re-measure in your own service.

## No topic keys, 5,000 turns

A separate `trail` experiment placed three untagged lines in 4,997 distractors. We ran the same search in another app across a restart, changed the authorization and verified that the revoked app supplied zero sources. The first query says the speaker returned the keys. The second adds the shop. The local ranking is literal and can miss a paraphrase or find the wrong person.

| Distractors | First result | After adding the shop | First read, ms | Repeated p50 / p95, ms |
| --- | --- | --- | ---: | ---: |
| Repeated Chinese templates | Three sources | Three sources | 4.05 | 1.23 / 1.49 |
| English public development turns | Asked which keys | Three sources | 29.92 | 26.26 / 27.29 |
| Translated Chinese development turns | Three sources | Three sources | 4.88 | 1.63 / 2.36 |

These are constructed stress tests. Each median is over 21 repetitions of the first question. The English timing measures a request for clarification. Unrelated public turns from different benchmark conversations are not a coherent user history. A web demo includes browser loading and import, so it should show different timings.

## Does the directory change which messages win?

We compared the five best source identifiers and their order against a classic scan for each question in two pinned, overlapping versions of LongMemEval-S. Each question used an independent database with only approved user utterances. Query time includes normal fallback. An index was built for every fixture, **814 of 970 searches used it** and 156 scanned instead. All 970 rankings matched. A broad term, date, missing character class or custom filter may require scanning. The shorter histories can be slower with an index.

| Split | Cases | Used directory | Same top five | Full scan p50 | Adaptive p50 | Adaptive p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| English development | 112 | 112 | 112 | 8.34 | 6.07 | 11.91 |
| English evaluation | 388 | 386 | 388 | 9.05 | 6.64 | 14.72 |
| Translated development | 106 | 76 | 106 | 5.90 | 4.79 | 9.52 |
| Translated evaluation | 364 | 240 | 364 | 5.83 | 5.98 | 9.68 |

These measurements cover retrieval equivalence. The English evaluation still found every required session in 317 of 365 supported cases and offered at least one lead on every unsupported case. [The grading protocol and the trade-off in withholding sources](longmemeval.md) explain why a hit alone never establishes that an answer is known.

## Reproduction

From the repository root, use Node 24 and the [two pinned datasets](longmemeval.md). Set `EN` and `ZH` to the local files. Use a private scratch directory. Token counting requires `python3 -m pip install tiktoken==0.12.0` in an isolated environment. Cache `o200k_base` locally before going offline. Omit `--tokens` to run an individual benchmark without Python.

```sh
npm ci --ignore-scripts
npm run build
RUN="$(mktemp -d)"
for n in 1 2 3
do
  node scripts/benchmark-footprint.mjs --extended --tokens > "$RUN/cost-$n.json"
done
for split in dev holdout
do
  node scripts/eval/indexed-replay.mjs "$EN" "$split" > "$RUN/EN-$split.json"
  node scripts/eval/indexed-replay.mjs "$ZH" "$split" > "$RUN/ZH-$split.json"
done
node scripts/eval/mixed-history.mjs > "$RUN/mixed-synthetic.json"
node scripts/eval/mixed-history.mjs "$EN" > "$RUN/mixed-EN.json"
node scripts/eval/mixed-history.mjs "$ZH" > "$RUN/mixed-ZH.json"
node scripts/eval/cost-report.mjs "$RUN" > "$RUN/aggregates.json"
```

Fresh random keys alter candidate collisions and SQLite packing. Exact sizes and times vary. No raw chats are included in these aggregates.
