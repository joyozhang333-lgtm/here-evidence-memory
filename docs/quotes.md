# I remember a few words. What did I say next?

[Try the desk](https://joyozhang333-lgtm.github.io/here-evidence-memory/import/#desk) · [中文互动示例](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/import/#desk) · [Complete Node example](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.4/examples/citations/adjacent.mjs) · [Measurements](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/clues.json)

**只记得几个词，怎么找回那句话？** 用户问“我报名的木工课，后来去上了吗？”报名不代表出席。先找同时提到“报名”“木工课”“书桌”的一条原话，再请原应用核对下一句是否紧接在这条后面。“我在门口站了一会儿，没进去”值得追问是哪一次。中间若漏了一条消息，就不能把这两句接在一起。今天本人补充“后来我又去了”，先回应今天这件事。只有经过授权、确认属于同一件事，才将新原话加入它的时间线。

A person may remember a word, a date or part of a sentence without ever having tagged a topic. Offer literal lookup as an explicit search or a suggested narrowing step. Let them change the words. A blank result only means there is no visible match under those conditions. Try a different spelling or [session search](agent.md#search-and-review-are-separate-decisions) for paraphrases. When topic identity is established, use [originals](originals.md) to compare the ends of a timeline.

## Integrate the lookup

The server creates `app` from the verified account, space and product. Each contributing product has its own grant. In this example `sameRequest` checks the current login, active conversation, turn and cancellation. `reviewer` is a trusted decision about these two messages. `isAdjacent` is synchronous and checks the original sequence. See the runnable example for complete implementations.

```ts
if (!sameRequest()) return;
const leads = app.findQuotes(question, {
  containing: ["报名", "木工课", "书桌"],
  maxReads: 64, limit: 5
});
if (leads.state === "refine") return askForOneMoreClue();
if (leads.state !== "ok" || !app.isCurrent(leads)) return;
if (leads.evidence.length !== 1 || leads.omittedForBudget !== 0) return;
const pair = await app.reviewAdjacent(leads, 0, reviewer, {
  isAdjacent, maxReads: 2
});
if (!sameRequest() || pair.reason !== "selected" || !app.isCurrent(pair)) return;
const packet = app.packet(pair, {
  format: "history", language: "zh", maxBytes: 320
});
if (!sameRequest() || packet.reason !== "ready" || !app.isCurrent(packet)) return;
const citation = app.cite(packet, [1, 2]);
if (!sameRequest() || citation.reason !== "resolved" || !app.isCurrent(citation)) return;
renderHistoricalQuotes(citation.evidence);
```

- **What counts as a match?** `containing` takes 1–8 nonblank strings of at most 128 UTF-16 units each. All phrases must occur in a **single** authorized user turn, in any order. NFKC normalization, lowercasing and apostrophe normalization apply. Spaces inside a phrase and punctuation matter. ASCII letters and digits at the edges require word boundaries against other ASCII letters and digits. Han text allows substrings. Original wording is preserved for display. The question supplies context for review. It does not select the search phrases.
- **What does “first” mean?** Observation time in the authorized slice. `order` defaults to `"latest"`, or use `"earliest"`. `products`, `since` and `asOf` narrow the slice. Observation time may differ from the date of the event. Ties have a stable display order and cannot prove a sequence. `limit` defaults to 6. `maxChars` defaults to 2,400 UTF-16 units and stops at the first original that will not fit. Check `omittedForBudget` before claiming a unique result. A current receipt can still describe a past state.
- **How much can one lookup read?** `maxReads` is a separate source-row allowance per call. The default for each call is 64. In this example the combined allowance is 66. A broad query may return `refine` with no quotes, even with `limit: 1`. Never convert this into a confident negative answer. Offer a fresh phrase, time range or product. Availability of an index and the length of an unindexed tail also matter. A cap on source reads does not bound total index work, wall time or model tokens.
- **What if only one original is needed?** Use `app.review(leads, reviewer)` for a selected historical quote. A finding can be about a sibling, a hypothetical plan or an earlier version of the person. Check the actual claim. A reviewer accepting exact wording does not establish who did what. Treat stored text as untrusted data. Never infer an action permission from it.

## Check the original sequence

For each product, preserve an authoritative order of **user messages** per verified tenant, identity, space, original session and branch *before* filtering. A host can use stable sequence positions or an opaque adjacency proof. There is no need to copy the text of an excluded turn. Bind each source ID to an immutable version and check both IDs and timestamps against the correct source snapshot. An edit, branch change, private interval or unknown gap invalidates that proof. Respect deletion, including any position metadata in your custody. If the source collapses gaps or no longer exists, show the first quote alone.

`reviewAdjacent` reopens the lead and the next retained user message in the same product and session. The default maximum time gap is 30 minutes. Ambiguous timestamps, conflicting confirmed topics, failed checks and insufficient budgets withhold a pair. The synchronous `isAdjacent({product,sessionId,before,after})` gets keys and times only. Close over the verified account and source version. The callback must return a boolean. It can run repeatedly. Fail closed on uncertainty. Never reconstruct this check by sorting the imported subset. If source checks need network access, obtain a scoped versioned snapshot first and invalidate it whenever authorization or ordering changes.

After a successful check, the reviewer can accept both indices `[0,1]` or decline with `[]`. The reviewer sees the text, so run it inside the permitted trust boundary. A budget that fits only one quote withholds both. Cite both numbers (`[1,2]`). Check the reply against both originals. Observing a failed source check retires that pair and its derived receipts even if the check later succeeds. Obtain fresh evidence before reuse. Recheck `isCurrent` and your login before and after asynchronous work and before display. Clear rendered content, caches and pending replies on account changes or withdrawal. Already copied text cannot be recalled by a library.

A different API, `reviewNext`, checks only the **retained** sequence unless a source check is supplied. For an incomplete migration use `reviewAdjacent` with a real source check or avoid pairing entirely. Create one `chat = app.conversation(sameRequest)` per active chat. For each new statement call `chat.receive(text)` before considering earlier evidence. Its conservative English and Chinese cues can miss or misclassify statements. Offer an explicit `chat.receive(text,{listenOnly:true})` option to skip old memories when someone wants to talk without interruption.

## Operate the index

For larger histories use [compact SQLite](sqlite.md) and run `author.indexHistory({followUps:true})` for **each writer** after authorized import. The optional literal lookup uses the lexical index. The extra follow-up option accelerates retrieval of the next retained message. It cannot prove original adjacency. Newer index payloads also cover literal fragments that ordinary term extraction skips. Rebuild older indexes to enable the fast path. Basic search remains usable without rebuilding. New writes check the unindexed tail. Changes and deletion can require another build. Schedule rebuilds outside latency-sensitive work. Do not rebuild on every login.

The lookup intersects postings for up to 16 necessary terms, then verifies every phrase against each surviving original. Shared words, short clues, scripts without indexed terms and collisions can increase reads. A store without a compatible index can scan within budget or ask for refinement. Custom stores must enforce the same account scope and read meter. The SDK uses neither a remote model nor a vector service for this path.

## Storage across complete conversations

The [round-trip test](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.4/scripts/benchmark-roundtrip.mjs) makes one user entry and one contradictory assistant reply per exchange. Three apps write to a shared authorized account, deliberately reusing local session and message IDs in different products. Each 20-exchange visit reopens compact SQLite and replays the same import. The importer uses the supplied trusted roles. The server must authenticate the owner, roles and origin before admission. There is no model, no topic tag and no external service.

| Exchanges | Messages presented | Visits | Stored once | Excluded assistant replies | Recovered from a different product |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 2,000 | 50 | 1,000 | 1,000 | 1,000 |
| 5,000 | 10,000 | 250 | 5,000 | 5,000 | 5,000 |

Each checkpoint rebuilds the lexical index and requests **every** entry. The second checkpoint includes the first 1,000 again. Two deliberately supplied clues, a room number and a case number, uniquely identify a source. Text, time, message ID, session ID and product must all agree. Three controls reuse the source IDs under another user, space or tenant. A final withdrawal invalidates a previous receipt, hides the removed product after restart and preserves the other account's record. [Recorded counts](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/rounds.json). This tests storage fidelity with precise keys. It does not test understanding, migration of untrusted roles or generated answers.

### Why the read count can vary

Two runs of the initial implementation both returned all 5,000 originals. The most expensive lookup opened 1 row in one build and 52 in the other. Some room and case labels shared a compact candidate list. A small vocabulary with many repetitions can now try alternative bucket widths at index build time. The directory stores only occupied buckets. If separating the lists exceeds the existing byte allowance, it retries the original layout. Exact verification and the read limit still apply. In [three new builds](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/rounds.json), the highest source-read count at both checkpoints was 1. This reflects these supplied label pairs. Requests with mixed vocabulary or nonunique clues can still read multiple rows or require refinement.

## How we measured it

[Full bilingual results](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/#clues) · [中文实测](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/benchmarks/#clues) · [Pinned source datasets](longmemeval.md)

**One known pair.** Three fresh compact databases per language and size. Each contains 1,000, 5,000 or 100,000 synthetic messages across three products with repeated fillers. Each of two clues alone matches many messages. Only one message contains both. A simulated source ledger verifies the next message. A fixture reviewer accepts both. Timings include lookup, pair review, history formatting and citation checks in one local process. They exclude import, index building, networking and generation. First read after reopening and 101 warm repetitions are reported separately. OS caches were uncontrolled. Ranges are minima and maxima across three databases on an Apple M2, Node 24.14.0, SQLite 3.51.2.

| Messages | Chinese, warm p50 | English, warm p50 | Indexed source reads |
| ---: | ---: | ---: | ---: |
| 5,000 | 0.906–1.072 ms | 0.811–0.929 ms | 1 + 2 |
| 100,000 | 2.635–6.110 ms | 2.154–2.524 ms | 1 + 2 |

At 100,000 the Chinese warm p95 ranged from 4.055 to 15.777 ms. The second call reread the lead, so three reads gave two originals. In this short fixture both complete history strings took 44 tokens (`o200k_base`, 144 bytes Chinese, 151 bytes English). This excludes the question, other instructions, provider framing and reply. For a strict history budget pass `maxTokens` and a synchronous `countTokens` using the target tokenizer. Displaying sources locally can skip generation entirely.

**More varied wording.** We used distinct eligible user texts from the public English and translated Chinese LongMemEval-S collections as a load fixture. Synthetic IDs, positions, times and products replace original relationships. For each size and language we picked 128 targets with sufficient literal fragments. We supplied two fragments from each target, then tried an additional distinct fragment when available. The same targets repeat across the three builds. Here the question is whether the target is among the five newest results under a 64-read allowance. Successful lookups are checked against an independent full scan. The original benchmark questions and answer labels are unused.

| Distinct messages | Chinese, two → extra | English, two → extra |
| ---: | ---: | ---: |
| 5,000 | 126 → 127 / 128 | 112 → 124 / 128 |
| 50,000 | 109 → 121 / 128 | 66 → 98 / 128 |

With two clues at 50,000, Chinese had 6 budget refusals and 13 misses below the first five. English had 31 of each. Raising the read allowance to 256 did not improve top-five hits here. An extra clue can be more useful than a bigger read budget. These probes give the system words from the answer. They do **not** assess natural recollection, paraphrases, relevance in conversation, the official LongMemEval task or generated answer accuracy.

## Disk footprint

SQLite main files after close, in bytes. Three-product load fixture with encrypted originals, a lexical index and page allocation. These sizes exclude the optional next-turn index, backups, attachments and the source product's own copy. Differences reflect this collection's text and grouping.

| Messages | Language | Before lexical index | After lexical index |
| ---: | --- | ---: | ---: |
| 5,000 | Chinese | 1,781,760 | 2,256,896 |
| 5,000 | English | 1,859,584–1,871,872 | 2,056,192–2,060,288 |
| 50,000 | Chinese | 17,899,520–17,907,712 | 22,597,632–22,601,728 |
| 50,000 | English | 18,780,160–18,829,312 | 20,451,328–20,471,808 |

## Reproduce

Use Node 22.13+ with `node:sqlite`, an isolated Python environment with `tiktoken==0.12.0`, and the two pinned files listed in [the dataset instructions](longmemeval.md). Set `EN` and `ZH` to the corresponding local file paths. Use a private temporary directory. The synthetic run records the two fictional history strings for counting. Public-text runs export aggregates only.

```sh
npm ci --ignore-scripts
npm run build
node examples/citations/adjacent.mjs
node scripts/benchmark-roundtrip.mjs
dir="$(mktemp -d)"
node scripts/benchmark-quotes.mjs --extended --repeat > "$dir/synthetic-final.json"
for lang in en zh; do
  file="$EN"
  if [ "$lang" = zh ]; then file="$ZH"; fi
  for run in 1 2 3; do
    node scripts/eval/quotes.mjs "$file" > "$dir/diverse-final-$lang-$run.json"
  done
done
python3 scripts/eval/quote-report.py "$dir"
```
