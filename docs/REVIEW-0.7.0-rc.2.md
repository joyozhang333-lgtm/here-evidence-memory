# 0.7.0-rc.2 review

Base `ca58609`. Reviewed on 2026-12-29 UTC. Only fictional fixtures and the public evaluation sets described in [the methods](compact-zh.md) were used. No client conversations, model files or raw public evaluation records belong in this release.

## Product decision

Keep 0.6.4 as the stable download. Offer a separate SDK and matching offline preview for an owner who wants to connect old messages and see how their account changes over time. Free search, manual linking, a known-topic read and a model answer have different success criteria. Publish the failures next to the measurements.

## Findings and fixes

- A sentence about putting a habit on hold fit in 39 tokens yet lacked its antecedent. Added whole-group delivery and citation checks. Exercise one-token, one-byte and one-quote shortfalls, a hidden middle and a policy change during tokenization. Prototype getters must not silently remove the budget. The new setting does not widen a reader's selection.
- Combining two globally plausible hits could link different people's stories. Restricted the operation to whole turns on one live reader, with owner approval, revision, position, count and login checks. Repeated untagged imports preserve edits. Stale requests, foreign scopes, unrelated handles, duplicate targets and conflicts fail. Authentication, proof of ownership and approval UI remain host responsibilities.
- A fresh package consumer hit a read limit on a two-message story surrounded by noise. Added an optional topic directory for the ephemeral store. In a 5,000-message case only the two selected originals are opened. Checked mixed edits and removals against a full scan after each of 640 operations. No extra copy of the source text.
- A legacy index could include a stop request now excluded from search. Bumped both formats, checked the lexical adjacency barrier and tested temporary databases populated by 0.6.4 and rc.1. The current-turn boundary is separate from an erasure request. A privately held original in another system cannot be deleted by this SDK.
- Confirmed 2-bit and 4-bit snapshot separation, odd batch lengths, constant residuals, independent numeric checks, explicit encoder versions, access revocation, close, stale snapshots and rejected over-budget refreshes. Preserved prior defaults. Cold worker startup is measured separately. Neither synthetic timing nor a previously inspected evaluation justifies a production SLA.
- A new preview paired with the stable binary would advertise methods absent from the download. Kept stable files byte-identical and built the preview from the exact checkout. Matched the package file list and contents, verified checksums, fresh installs, archive replay and revocation.
- Reviewed keyboard focus, wrapping and dark contrast in the two-language story. Both source choices, refusal to link, two present choices, withdrawal and reset use the in-page SDK. This is a scripted fiction with simulated logins. The demo sets no reminders.

## Local checks

- Node 24.14.0, TypeScript, 360 core tests and four MCP tests. Packed ESM, CJS, renamed CJS, TypeScript consumers, SQLite and browser paths. Dependency audit for runtime packages reported no known issues.
- All 32 bilingual routes, alternates, metadata, links, examples and mobile widths. Additional Chromium and WebKit checks in both languages across 320, 390, 821 and 1280 pixels. Offline lab and both offline kits. The migration fixture contains 10,000 messages and 5,000 eligible user turns.
- Ran the account, import, citation, compatibility and legacy admission examples. Rebuilt the offline lab and checked aggregate inputs and exact packet costs. Ran the extended SQLite, storage, quote, continuation, timeline, interpretation and correction checks.

## Limits to preserve

On the synthetic Chinese questions, only 13/48 returned both sides in five candidates, and every unsupported question drew suggestions. All 24 already confirmed pairs can be opened directly. Seven of 48 prompts on known stories were still withheld by conservative speaker checks. A human reading two original messages can also be unable to answer. Passing citation validation checks origin and coverage only. No clinical validation, competitive ranking, real account login, cloud migration or guaranteed user outcome is implied.
