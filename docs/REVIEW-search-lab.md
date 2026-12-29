# Offline retrieval lab · Review

The homepage now links to a complete offline example. The import link remains in the main navigation and in the migration section. The offline file has no indexable page of its own. Both languages have a plain HTML explanation, link and download in the story guide. The fixed exercise is in Chinese.

## Scope and limitations

The lab runs on the released source candidate without changing the SDK. All 5,000 user messages and the reference scenarios are authored fixtures. No actual accounts, API keys, database, conversation uploads, hosted models or user tracking. The single HTML file contains compressed synthetic features and counts, no model weights or third-party conversation text. Asset generation accepts a pinned local encoder and a new output path. The default SDK and production integrations do not load this public checkpoint.

Nothing here establishes the relevance of a new question automatically. The reference chart is separate from retrieval and appears after the selection. A reviewer can pick an unsupported quote. The preview demonstrates that cost and risk. Only the predefined prompts have semantic vectors. The open text field scans the synthetic originals locally. Closing the page or withdrawing invalidates results and a new example creates a new in-memory store. A public file of synthetic cases remains on disk until its owner removes it.

## Checked before review

- Verified the full order of returned candidate identifiers against the separate SQLite run for 60 prompts and two search methods. The default rephrased reminder has three text candidates but no update. The semantic result for the update is message 537. Its complete historical packet costs 39 o200k_base tokens.
- Exercised all 520 candidate selections at two limits, a declined choice on each question, free text, 24 interrupted turns, withdrawal during retrieval and review, stale receipts and rebuilding the fixture. Checked compact search against 12 reads and memory text scans against 5,000 each.
- Tested the HTML from disk with Chromium, WebKit and Firefox in light and dark modes at ten widths from 320 to 1440. Confirmed no external resource requests, working keyboard disclosure, untrusted HTML-like text rendered as text, budget changes, cancellation, withdrawal and reload. Verified the intended touch dimensions in the opening and selection states. Browser emulation does not substitute for a physical phone.
- The website test includes the offline lab. Checked static links, language alternatives, anchors and regenerated files. The same seven HTML discovery sets still meet their prior expectations (120 author-known queries). This does not imply any external search ranking or citation.
- The synthetic checkpoint, including its compressed inputs, is pinned in [build.mjs](../examples/search-lab/build.mjs). Repeating that build yields a single HTML file of 1,570,744 bytes with SHA-256 `76fc45f426a909a7925dab9f3c1b1ac7903d9977391e68826d1e052733501342`.

For the exact commands, timings excluded from the display, and the measured misses see the [reproduction guide](../examples/search-lab/README.md).
