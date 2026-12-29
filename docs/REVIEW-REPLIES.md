# Direct replies across sessions · review

Reviewed against `a534f8c` on 29 December 2026 UTC. [Integration and results](../examples/replies/README.md) · [Chinese example](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/tonight/#replies) · [English example](https://joyozhang333-lgtm.github.io/here-evidence-memory/tonight/#replies)

## Decisions

- A real Reply gesture can connect a short response to the original words months later. The same gesture can also introduce someone else's news. Make the connection useful for a human looking back, without turning it into a fact, a personality trait, an answer or permission to act. No permanent link is written to the SDK.
- This is a host-side example for 0.7.0-rc.3. Its two-file quickstart uses public APIs. No package contents, versions, default ranking, access controls or release assets were changed. A historical export may lack trustworthy reply information. Decline the lookup if ownership, time or direction cannot be verified.
- The pure-text reranking alternative was slower and did not carry across backgrounds. The mixed background lost two pairs while gaining one. Keep it in the experimental harness. A false reply condition added the other person's story on nine more mixed-background questions, despite having the right account and a real link in the simulation.

## Verification

- Ran 404 tests, including 15 new checks, and four MCP tests on Node 24.14.0. Type checking, ESM, CJS, TS, bundled browser, SQLite, package allowlist, audit and offline package checks passed. Confirmed the same 0.7.0-rc.3 archive and SDK digests. No new runtime dependency.
- Reviewed conflicting conversation keys, asymmetric links, future timestamps, re-entrancy, permission changes during expansion, switched devices simulated as fresh handles, collisions between two users, tenants and spaces, login expiry and encrypted SQLite restarts. The host remains responsible for source identity, edits and a live version. Old text copied by a caller cannot be erased by invalidating a view.
- A first implementation opened a target even if it was on screen. Use a position to refer to an already visible message. In a second issue, recursive receipt validation caused many redundant policy reads. Use synchronous session checks in callbacks and verify SDK receipts before display and around changes. A diagnostic full two-message view with a fresh handle fell from 258 to 26 policy calls and 43 to 10 counts. Both paths read two original messages. This is one local storage path, not an API round-trip count.
- Replayed 24 new Chinese stories with 72 questions per background. The 48 paired questions, withheld cases, reads and unsupported questions are reported separately. After reducing metadata calls, every scored count and read total stayed unchanged. Three encrypted-store replays used 12 restarts each. See [the frozen protocol](../examples/replies/PROTOCOL.md) and [raw aggregates](../examples/replies/observed.json).
- A first version of the demo reused a pre-withdrawal timestamp for a new message and was correctly rejected by the SDK. The new event now has a later timestamp. The other person's branch no longer has a headline that implies the user turned down a solo. Verified two languages, multiple answer choices and withdrawn states. Checked all 32 static pages, links, the two-language dataset metadata and browser examples. The choir example also ran in Chromium, WebKit and Firefox at widths 320, 390, 821 and 1,280. No physical handset, SMS or third-party login was used.

## Can people find the answer?

The two sets below were edited against, including the second set after the initial diagnostic. They measure local lookup of known questions. The first comparison uses the published predecessor. The second starts with the new choir example present, before the wording changes. The third column is a blend of local text and E5 ranks. Scores count top-three sections matching all expected terms. These checks do not measure public search ranking, traffic, citations or model answer accuracy.

| 24 bilingual questions per row | Lexical | E5 | Combined |
| --- | ---: | ---: | ---: |
| `field` in the published predecessor | 10 | 13 | 15 |
| `field` with revised explanations | 23 | 21 | 24 |
| `owners` before wording changes | 8 | 13 | 14 |
| `owners` with revised explanations | 17 | 18 | 20 |

Older checks across 180 questions passed after restoring clear wording about paginated imports. The blended method still missed four questions on the second set, including an interruption while importing and a short response in another app. Further product decisions need independently collected language. To reproduce the final lookup, point `PYTHON` and `E5` at the [local environment](local-finder.md).

```sh
node scripts/check-discovery.mjs --field --e5 "$E5"
node scripts/check-discovery.mjs --owners --e5 "$E5"
```
