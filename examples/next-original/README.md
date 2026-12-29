# Look one message further

[中文说明与复测步骤 · Methods, measurements and limits](../../docs/growth.md) · [See the story](https://joyozhang333-lgtm.github.io/here-evidence-memory/import/) · [Aggregates](observed.json)

From the project root, run `npm ci --ignore-scripts`, `npm run build`, then `node examples/import/next-demo.mjs` for a synthetic conversation. No models or logins are needed. Try `node --test test/next-original.test.mjs test/streaming.test.mjs` for the permission, recovery and ranking checks.

- `growth.mjs` compares per-message and bulk indexing in original ingestion order with identical passage encoder settings. It closes and reopens encrypted SQLite at 22 points in each incremental run. It reads each original once to prepare the index, then reopens only the permitted candidate messages on each query.
- `buffers.mjs` samples Node ArrayBuffer usage with a fixed vector and forced collection. It never reads any conversation files.
- `comparison.mjs` moves a crucial sentence into a different conversation while preserving the set of source messages per product. Neither the search nor the encoder sees the relevance labels.
- `summarize.mjs` checks counts, hashes, read limits and group membership before producing the published totals. The public subsets had already been inspected. See the linked instructions for model versions and required public files.

The two synthetic exercises have different questions and cutoffs. A candidate is only a lead. Human confirmation, account recovery and answer generation must be evaluated separately.
