# Review of personal history retrieval and the learning page

Reviewed 30 December 2026 UTC against `04f6be7`. [Protocol](../examples/my-story/PROTOCOL.md) · [Setup and trade-offs](../examples/my-story/README.md) · [Numeric detail](../examples/my-story/observed.json)

## Product decision

- Retain the default search. A 512-byte shift trained entirely on fictional examples found six new pairs and lost one on the mixed test. The two other backgrounds finished level or one pair ahead. A public regression on previously seen translated questions lost 13 and gained three for full coverage of the required sessions in the top five. Personal mode can hide a later change even on an explicitly personal question.
- Leave the adjustment inside the research example. It never classifies whose experience a person is asking about. It cannot authorize an account, change a preference, or supply an answer. There is no new app feature flag, service integration, SDK export, package or default. The prerelease is independently available on [GitHub](https://github.com/joyozhang333-lgtm/here-evidence-memory/releases/tag/v0.7.0-rc.3).
- The [Chinese](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/learning/#mine) and [English](https://joyozhang333-lgtm.github.io/here-evidence-memory/learning/#mine) pages show one gain and one loss in the very same routine background. Ranks refer to actual runs on Chinese fictional material. They are static and explicitly translated for the English page. The site does not run an encoder on visitor text.

## Engineering checks

- Compared the frozen protocol, implementation, story and parameter digests with a repeat calibration and replay. Both diagnostic runs and both translated public regressions produced identical counts and per-question ranks where recorded. Checked four statements in four sessions for each story, all admission decisions, read limits, both positive and negative controls, query positions, sample numbers and the pairing of each statement with its own product and session.
- A question was initially assumed to make it past the filter in the timing program. It did not. The corrected program includes this miss in the denominator, verifies no reads or encoder use for it, and times admitted calls separately. The model, questions, privacy checks and ranking remained unchanged. Three fresh encrypted stores, two restore cycles each, two modes on a single checkpoint, result order stable on repeated queries, no new original reads on restore. Checked checkpoint deletion and invalidation of previously returned views.
- Reviewed user, tenant and space separation, source grants, time bounds, private records, invalid vectors, concurrent calls, re-entrance during login checks, discarded results after sign-out and immutable display objects. Only trusted host code receives source positions. The host must bind the exact login, prevent unauthorized tool calls, cancel drafts, clear old displays and protect the local process and keys. Data copied outside these objects cannot be recovered on revocation.
- Node 24.14.0 passed 415 tests including 11 new checks, plus four MCP tests. Type checking, package checks, offline distribution builds and the production dependency audit passed. The 0.7.0-rc.3 SDK and import kit still match the published SHA-256 digests. No new dependency. Separately downloaded the GitHub assets and repeated the split archive, linking, logout, revocation and adjacency exercises with an empty npm cache and offline installation.
- Checked 32 pages, anchors, generated alternates, source links, JSON-LD and the new public results file. Fixed short in-page navigation targets that were narrower than 44 CSS pixels. Tested home, guide, and both examples in Chinese and English in Chromium, WebKit and Firefox at 320, 390, 821, 1,280 and 1,440 CSS pixels with light and dark samples. Checked keyboard expansion, local links, narrow layouts and numeric evidence. A preview requested a bundle mid-rebuild and a local server initially omitted the JSON MIME type. Repeated after the build with the corrected server. No physical handset, personal history, real SMS or external service login was exercised by those tests.

## Search checks

A first edit dropped two previously covered queries. After clarifying provenance, reading linked messages without a chat model, the cost of an index, resuming an import and withdrawal, the 11 earlier lists passed all 180 top-three checks. The two further edited question sets each have 12 Chinese and 12 English items.

| Known questions | Lexical | E5 | Combined |
| --- | ---: | ---: | ---: |
| `--field` | 24 | 22 | 24 |
| `--owners` | 24 | 20 | 24 |

The team used these questions when editing. They are local regression checks over visible HTML. They measure neither public search results nor answer quality. Run `node scripts/check-discovery.mjs --field --e5 "$E5"` and `node scripts/check-discovery.mjs --owners --e5 "$E5"` with the [local setup](local-finder.md).
