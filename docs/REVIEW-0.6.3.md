# 0.6.3 release review

Reviewed on 29 December 2026 before the public pull request.

## Retrieval and ownership

- `conversation.originals` needs an explicit trusted topic selection. The caller still owns the account and topic mapping. The viewer returns only product, source time and original message. It cannot indicate what happened between the two dates or whether a statement is true now.
- Endpoints are optional metadata inside the existing encrypted compact SQLite directory. One or three permitted writers, imports with old dates, duplicate times, overwritten grants, purges, filters, missing data, corrupted metadata and clock changes were checked. A tie returns a request to clarify. The reader never substitutes a smaller message for an endpoint that did not fit.
- Existing databases continue to work. Custom filters and unindexed topics can require more reads. Reading over budget asks to narrow the scope. Search and history links still need separate access checks. This is a functional review, not a security certification.

## Issues found and resolved

Three regression tests initially failed. A login check exception could leave the old handle usable. A host filter could observe sign-out during delivery. A transient filter exception could allow a retry on an old view. The implementation now closes an unverified handle, checks login again after external review, and permanently discards a view or pending answer that failed validation. Further checks cover re-entry, failed answer delivery and successful fresh requests.

Applications must invalidate the exact login generation, maintain access controls, cancel streams and clear displays they already rendered. No SDK can retract a response the recipient already received. A single synchronous check cannot guarantee authorization throughout a later network request.

## Checks run

- Node 24.14.0, package type check, 244 SDK tests and four MCP tests passed. Public package review checked 42 permitted files, declarations, ESM, CommonJS and browser bundles. The clean install ran the documentation example and the account, citation, import and interruption scripts.
- Account examples simulate three apps, two persons and distinct spaces. A 5,000-turn import retried 250 messages, reopened through another product and withdrew the source. No private transcripts or production credentials were used.
- Extended SQLite fixture runs including 20,000 turns and the [18-file direct viewer test](originals.md) passed. Measurements were rerun after the validation changes. [Comparing raw sources](source-comparison.md) used previously inspected public splits. A second environment using the same saved E5 vectors reproduced the aggregate and external source rankings. The study excludes hosted services, full generation and clinical evaluation.
- The 28 static pages passed local link, language, canonical, interactive and width checks in Chromium, WebKit and Firefox. New tables were checked against [the aggregates](../site/benchmarks/source-comparison.json), including the reverse language order. The [local discovery test](discovery.md) measures section matches only.
- The CLI examples use separate temporary configurations. Codex invoked the example memory tool on synthetic data. Claude Code confirmed connectivity. Neither test implies automatic access to a user's previous chats.
- The release includes a separate Chinese handout, example captions, offline import previews, a brand kit and benchmark methods. The 15-page handout was checked for overflow and QR destinations. Release files have a separate checksum manifest.
