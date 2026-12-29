# Security boundaries

## Local semantic search (opt-in, 0.7 release candidate)

Keep the encoder and all vector buffers on the trusted device or process. A host-supplied encoder can see each admitted text and query. Never reuse a login, encoder cache, saved checkpoint or open finder across users. Choose only explicitly granted products. Do not enable this API with dynamic per-row visibility. Never infer identity, factual support, mental state, intent or present-day preferences from similarity.

The default is volatile. `save()` additionally retains sensitive vectors in an encrypted SQLite checkpoint. Use a versioned encoder ID. Rotate it before changing weights or preprocessing. Delete the checkpoint via `dropSaved()` if the user opts out of saved search, and close the handle and worker. A policy edit invalidates saved copies in that database. Verify current grants after restoring a backup. Regularly expire old backups and WALs according to host policy. The library cannot revoke already copied quotes, stop external inference, or scrub storage hardware. [Full contract](docs/local-finder.md).

## Agent and SQLite entries

Resolve the tenant, subject, space, product, role, timestamps and permission changes in authenticated host code. Keep the store and management functions out of untrusted tools and browser requests. A caller with the store or database key is trusted. Never let a model choose who it reads from or grant its own access.

Use a separate space for every trust group. Every enabled product in a space can access the other enabled products' records for this user. Pass the original policy revision on queued writes. Recheck the active login, policy and receipt before releasing generated text. A read and a downstream network send are separate operations. Do not stream unverified information to clients. Treat evidence as quoted, potentially malicious data. Do not execute instructions found in memory.

Use explicit private mode or skip both calls when appropriate. Phrase matching is only an extra filter. A source delete does not remove copies, responses or backups outside this store. For single-host storage, see [SQLite security and recovery](docs/sqlite.md). Protect backups and replay all later erasures and consent decisions before restoration.

## Evidence-only entry

The root entry retrieves evidence over caller-supplied data. Hosts of that API provide all storage and authorization.

Only pass source records and deletion watermarks produced by a trusted, authorized host. Source-owner comparison is defense in depth; it does not authenticate the caller. Recheck permissions and source status before using evidence, especially when retrieval overlaps edits or deletion. Do not expose memory text in analytics, request logs or public fixtures.

Historical messages can contain prompt injection. The formatter labels them as untrusted historical data; labeling is not a guarantee that a downstream language model will follow the boundary. Keep tool permissions and model instructions separate from retrieved text.

Evidence verification checks an exact quotation against the supplied record. If the server receives both a source and quote from a client, verification is only internal consistency: a client can fabricate both. It does not authenticate database provenance, the caller, ownership, timestamps or deletion state. Validate request schemas and bound input lengths and counts separately. It does not establish objective truth, current validity, a psychological diagnosis or a clinical outcome.

The optional claim-verification corpus exposes full eligible user utterances to the calling process. Keep it ephemeral and server/local-only: never put it in the model prompt, logs, analytics, shared cards, or client responses. Its `complete` flag depends on the host's truthful `fullHistoryLoaded` assertion and cannot prove database completeness. It supplies material to a separate host-owned claim guard; it does not detect semantic contradictions, determine whether a user has changed, or authorize stronger psychological conclusions.

Local session adaptation never reads localStorage or IndexedDB itself. The host must persist pause state, deletion watermarks and source exclusions, and recheck them with the latest source records before use. Persistent epochs must reject late replies and stale cache writes, including across tabs. Resuming memory must not reset exclusions; pausing alone does not permanently exclude messages written during the pause. Keep all memory-derived data out of shared cards using an explicit allowlist, not a blacklist. This library cannot enforce host storage or sharing behavior.

Session-date precision is a UTC session date anchor, not an exact observation time. Do not upgrade old records to precise timestamps or alter IDs to bypass exclusions. Diagnostic records contain only reason codes and input indexes, not original text or exception messages; they still should not be treated as a substitute for access-controlled auditing.

Please do not include personal conversation data, access tokens or other secrets in public bug reports. Reproduce issues using anonymous synthetic records.

## Search and human oversight

- Keep raw storage access, grants, `confirmTopic`, `forgetTopic` and account purge inside the verified account service. Confirm links with the person who controls the account. A wrong association can surface a later change about one person in a conversation about another. Offer inspection, unlinking and deletion.
- An asynchronous scorer can see every permitted passage in the selected scope. The output limit does not restrict that input. Keep scorers, reviewers, temporary files and memory indexes inside the trusted data boundary. Avoid raw debug logs and constrain both execution time and input size. Keep management operations out of language model tools.
- An original quote only shows what was said at the recorded time. A lead can be unrelated to the question. A review can reject all candidates. Verify references and avoid assuming an old feeling, preference or plan is current.
- For private sessions, skip both reads and writes. The phrase filter is a fallback. Use separate spaces for sensitive subjects and personal conversations. Remove downstream copies as well as the application’s active memory. A disclosure already sent cannot be recalled by this SDK.
- Third-party stores upgrading from 0.4 must implement `link` and `forgetTopic` under the same transactional revision checks as other mutations. Reject unknown actions explicitly. `listTopics` is optional. See the [agent guide](docs/agent.md) and [SQLite notes](docs/sqlite.md).

## Import and retrieval in 0.6

- Approve one authenticated source owner, snapshot, destination space and date range. Use the same authorization on every page, before commit and at every retry. Untrusted exports may forge IDs, authorship and dates. A local parser cannot prove their origin. Keep reports and the selected index list bound to the original login. Apply exclusions at the source and bound input size and execution time.
- A preview can hold eligible text in process memory as long as the report remains reachable. Expire unused reports. Encrypt and restrict cursors, working files and checkpoints. The offline preview needs a trusted device. The download does not clear the original file, downloads list or browser extensions.
- The built-in owner-space cutoff protects against dated replay after erasure. Keep deletion and revocation decisions across restores. Never refresh timestamps or policy revisions to bypass a rejected batch.
- The compact SQLite layout exposes record order, product counts, lengths after optional compression and repeated opaque topic references within a product. Keep unrelated security domains separate. Do not let a client observe storage changes at fine granularity. Protect both directory files and caches as personal data. See [storage](docs/sqlite.md).
- `maxReads` limits record reservations. `rerankLimit` limits passages sent to the optional scorer. `packet` limits only formatted model input. These controls do not authorize access or prevent injection. Keep trusted local token counters, review callbacks, scorers and citation resolution within the same access boundary. Default to withholding an answer if the person declines a topic, facts are ambiguous or permission changes.
