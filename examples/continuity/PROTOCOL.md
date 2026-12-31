# A changed mind, another person, and a long history

Frozen before writing the additional stories or running the final comparisons. The first three sets are development data. No claim of external validation. Published aggregates contain no customer records.

## Candidate retrieval

A comparable run uses the same 2-bit streaming BGE-small-zh-v1.5 index, 512 coordinates, one message per encoding feed, 12 original reads, five displayed leads, one lead per product-session. Use the old default and then the new options individually and in combination on the **same** index. Only question text goes to the encoder. Remove every topic key, supply no links, and withhold all position, story and speaker labels. Opt in to speaker preference for questions about the writer's own history. The timestamp is the time of speech.

Measure whether BOTH the initial statement and its later update are in the first five. Count complete pairs, pairs gained and lost, stories with both wordings recovered, the other person's version ranked first or anywhere in five, leads for unsupported questions, read counts and query time. Include every case, including skipped turns. Count an unsupported query that produced candidates as such. It is not a correct abstention. Never send these leads directly to a model.

- Development uses the original 24 stories from which-story, the 24 new conversations in replies and the separated control in next-original. Use its initial statement and the later response. Its intermediate clue is not an update. Use the original repeated backgrounds. Replay replies against the same 4,928 diverse background lines as the original experiment.
- A further 24 stories are written after freezing the ranking code. Score them with two different backgrounds, including a disjoint slice of public background lines. These are internal challenges. Each pair has one wording with an explicit cue and another with a paraphrase. Results on correlated wordings must be counted separately. Each case also has an unsupported question. Subject-contrast queries about a relative deliberately use default subject handling.
- The data from the new stories are only used for measurement. Never add their vocabulary or their IDs to the algorithm. If the method loses on a background, publish it separately.

Frozen algorithm sources, before the extra stories, SHA-256

    c4b9a7cdad9499d887665bcc4e2954d2590860a89c230189203a9ca5e31fceb4  src/packing.ts
    e5b42ad73dafbaead2a8b6a8a371f0c2130156411df0dae9a96df1171dc0d189  src/finder.ts

## Confirmed sources

This is a different task. The host knows exactly which approved subject is under discussion. Record how many originals a comparison reads when accounts, products and sessions change. Check adjacent days, delayed writes, ties, consent withdrawal, deletion, account changes, policy drift, a newer user message, stale views, out-of-order history and under-budget queries. Do not combine these results with automatic retrieval scores. No generated response or therapy outcome is graded.

## Change log after freezing

Two engineering changes follow the original checkpoint. The first replaces dense pairwise products with a lookup over signed byte codes. The second skips density adjustment when the packed mean has squared length at least 0.99. A constant-vector regression test exposed unstable ranking driven by quantization noise in that case. Both changes are general, independent of the story text. Recheck every ordered list across all arms against the original checkpoint. Keep these internal results separate from any future blind test.

## Discovery with source-side confirmation

This additional test asks whether a future question can recover two previously linked sources, with **no topic supplied in the question**. At ingestion, simulate the author having confirmed the original and update for each of 24 stories. Supply both with the same topic identifier. In a stress control put *every* background message in a section of eight adjacent records as well. These artificial sections are distractors, never evidence of a real relationship. Avoid treating the confirmed-only run as a prediction of performance in the wild.

Use the same cached BGE encoder. Search with both options on and a maximum of eight original reads. Take up to five leads. Compare these raw results to reopening at most two distinct approved subjects in rank order. The latter step has up to four more reads from an in-memory date index. No additional passage generation, query expansion, recency preference, handpicked anchor, embedding or model call. This ledger counts source opens on a prepared index. It excludes initial ingestion, indexing and storage of topic pointers.

Report both-in-five before following links, either-in-five, right pair in first position, right pair anywhere, any unrelated pair, only unrelated pairs and how often unsupported questions still reach candidates. Return pairs to a person for review. Never grade these as automatic answers. Moving the observation-window bounds through the private finder receipt is a plumbing change after the frozen ranking checkpoint. Verify all 24 original ranking digests again.
