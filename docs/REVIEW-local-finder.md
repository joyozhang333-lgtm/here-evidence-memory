# 0.7.0-rc.1 · Local search review

Reviewed on 2026-12-29 from the 0.6.4-compatible site at commit `5aec206`. This is an opt-in SDK candidate. No data was collected from a running application. The stable download, offline self-check, translations and existing topic and text search contracts remain available.

## Release decision

Expose a candidate finder to hosts that can operate a trusted local encoder and an authenticated evidence picker. Keep it off in existing applications. More matches for reworded questions are useful for discovery. They can also put the wrong speaker at the top or return five plausible records for a missing detail. The [report](local-finder.md) contains the full denominators, including poorer native Chinese results. The method does not decide if a user has changed, whether a plan came true or whether a claim is supported.

## What was checked

- Inspected subject keys, source grants, pointer ownership, append-only assumptions, date windows, login liveness and receipt propagation. A fixed set of products is explicit. An arbitrary `allow` callback is incompatible. Invalid and expired sessions cannot restore an old receipt. The finder rechecks access after reading the clock, asynchronous encoding, opening originals and a review. A rejected async login probe fails closed. No passage is embedded in a library encoding error.
- Both live and restored paths charge each opened original. Insufficient budgets reject the refresh without returning a partial result. An append invalidates an old receipt, and a refresh encodes only new rows. Logout, grant change, erasure, relink and account switch require retirement. A subsequent query cancels the previous receipt. The login callback must identify the same authenticated session, and the application must close the worker on logout or cancellation.
- Checked small, partial-block and centered 384-dimensional indexes. Compared heap results against an independent reconstruction. Confirmed candidate integrity and order across SQLite reopen, a fresh process and three runs at both 1,000 and 5,000 fictional messages. A separate login recheck during final review did not change recall. New scores and all data in the JSON are numeric aggregates or positions of fictional messages.
- Checked snapshot opt-in, bounds, variant separation, damaged ciphertext, caller identity, cross-connection changes and erasure. The versioned identifier must describe the actual model and preprocessing. The SDK cannot inspect a callback's weights. Verified a real 0.6.4 writer before upgrade, append by the older writer after save, revocation from the older writer, atomic snapshot removal and regrant with no old data. No claim of physical sanitization.
- Reviewed browser disclosure text, keyboard behavior, the separate listening choice, common narrow widths, dark theme, the static link graph, offline import previews and a new install without access to an npm registry. The browser uses three story quotes for the replay and no customer data. The 5,000-message ranking is a measurement made offline. No hosted inference or answer-generation service is part of this page.

## Local results

| Check | Result |
|---|---|
| Node 20.20.2 | 230 passed, 11 skipped, SQLite-only groups excluded |
| Node 22.13.1 and 24.14.0 | 303 passed on each, zero failures or skips |
| MCP example | 4 passed on Node 24 |
| Packed SDK | 48 allowlisted files, no runtime dependencies, offline ESM, CommonJS, both TS formats, bundler and Chromium verified |
| Reproducible package | 236,831 bytes on all three Node versions, SHA-256 `bf6932f44dff7d4dbde571babc81f394316f9b0876265e8728d009c49aad44d8` |
| Examples and checks | Import, backfill, accounts, citations, adjacency, storage, time, corrections, context, boundaries, round trip and compatibility passed |
| Website | 30 pages. The letter replay ran in Chromium, WebKit and Firefox in both languages and color schemes, ten widths each |
| Existing downloads | Stable SDK, self-check archive and Chinese manual checksums unchanged. Self-check passed offline with an empty package cache |
| Public measurements | Repeated both LongMemEval-S holdouts, LifeBench chat subset and new change stories. Counts agree. No background text or vectors in published files |

A warm query still scores all packed rows. A new login without a saved checkpoint can require an expensive full build. Opening a checkpoint does not load the model. The measured cold total includes that first model load. Do not equate raw rows opened with tokens, or retrieval coverage with answer accuracy. The site probe is a local regression test, with further details in [discovery.md](discovery.md).

The tests covered controlled local fixtures and public benchmarks. They do not establish clinical safety, real-device behavior, concurrent production latency, indexing by external search engines, or universal retrieval quality.
