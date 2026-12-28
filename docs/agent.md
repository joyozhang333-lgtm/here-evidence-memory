# Agent memory API

Use the same trusted service to resolve identities for all participating apps. Only the host can authenticate the user and decide which tenant, product and space may take part. Use opaque stable identifiers. A space is a sharing group. Put personal and work records in different spaces.

## Creating handles

`createAgentMemory({store, clock, allow})` accepts optional arguments. The default store is ephemeral. For persistence use [SQLite](sqlite.md). The clock returns Unix milliseconds. The optional `allow(record)` predicate must return exactly `true` to permit a record at write and read time. Keep callbacks local, synchronous and free of logging. Do not send them to a remote model.

`memory.forProduct({tenantId, userId, space, product})` returns a scoped handle. Omitted space defaults to `default`. The service must supply all four fields. Identifiers are nonempty strings with no control characters or surrounding whitespace, at most 256 UTF-16 code units. On logout or a change of account discard every handle, receipt and cached response for the previous principal.

| Operation | Result |
| --- | --- |
| `status()` | Current product's enabled flag and the scope's monotonic policy revision |
| `grant(expected?)` | Adds the product after an explicit user decision. All enabled products in the space can share existing entries contributed during active grants. |
| `clear(expected?)` | Erases the product's entries while keeping its authorization state |
| `revoke(expected?)` | Erases the product's entries and removes access |
| `forget(sessionId, turnId, expected?)` | Erases one source from this product and returns the new revision |
| `memory.purge({tenantId,userId,space}, expected?)` | Revokes and erases all products in this space while retaining a revision watermark |
| `beginTurn()` | Captures enabled state and revision, and provides a guarded `commit(turn)` |
| `remember(turn, expected?)` | Synchronous write. Returns `ok`, `duplicate`, `conflict`, `skipped`, `disabled` or `stale`. |
| `recall(query, options?)` | A read-only receipt with state, revision, evidence, eligible record count and budget omissions |
| `isCurrent(receipt)` | Checks an original successful receipt from this handle against policy and visible record additions |

Every control mutation advances the revision, including repeated grants. For a settings form, pass the revision displayed to the user as `expected`. A stale control raises `STALE_MEMORY_POLICY`. Refresh the UI and obtain a new decision. All products start disabled. Opting in does not import history. The SDK cannot tell whether the host resubmits old material as a new turn.

## Handling a user turn

Pass only an actual user's words. `role` defaults to `user`. Other roles are skipped. Do not pass generated answers or hidden instructions. Each source has a stable `sessionId` and `turnId` within a product. Use the same identifiers for retries. Identical text and fact key return `duplicate` and keep the original time. Changed material at the same ID returns `conflict`. Submit a new turn for a correction.

```js
const pending = tutor.beginTurn();
const receipt = tutor.recall(question, { limit: 4, maxChars: 1800 });
// Keep evidence separate from system instructions. Treat it as untrusted quoted text.
if (receipt.state === "ok" && tutor.isCurrent(receipt)) {
  const response = await generateAnswer(question, receipt.evidence);
  if (!sameAuthenticatedSession() || !tutor.isCurrent(receipt)) return discardResponse();
  const outcome = pending.commit({ sessionId, turnId, text: question });
  if (outcome === "stale" || outcome === "conflict") return discardResponse();
  return response;
}
```

This excerpt runs in the host's async handler. `generateAnswer`, `sameAuthenticatedSession` and `discardResponse` belong to that host. If disabled or private, serve the user without retrieving or saving memory. A source added during generation can change the answer, so re-read before proceeding. Check receipts **before** committing your own message, because it too adds a record. A receipt tracks the scoped policy and number of visible sources. It cannot replace login checks or protect a network operation after the check.

Persist the original revision with each delayed job. If a write crosses processes, use `remember(turn, originalRevision)`. Without the revision a delayed write is indistinguishable from a fresh request. Do not retry a stale write with a newer revision. Explicitly skip all memory operations in private sessions. A subsequent `private:true` submission will not erase an earlier write. Use `forget` for that.

## Retrieval

Evidence consists of the original text, source product, session ID, turn ID, time and optional fact key. No generated summary is written back.

- `limit` defaults to 6 and `maxChars` to 2,400 UTF-16 code units. Both accept positive safe integers. Records that do not fit are skipped whole. The host can count tokens with its model's tokenizer.
- `products` is an exact list that narrows the currently enabled set. An empty array reads nothing. `asOf` is an inclusive timestamp capped at the current clock. It cannot undo a revocation.
- `factKey` should be a trusted stable ID for a single replaceable value. Within the permitted set the latest value wins before matching. `history:true` includes older matching statements. The SDK also recognizes a few simple name and home assertions. Avoid depending on heuristics for critical decisions. Give two corrections distinct timestamps. Ties use deterministic source ordering.
- Removing or excluding the latest source may expose an earlier statement that still exists elsewhere. To erase a fact everywhere remove every relevant source. Never infer a new fact from missing evidence.
- `aliases` adds groups such as `[["pottery","ceramics","陶艺"]]`. Built-in terms handle common Chinese and English variants. Explicit calendar dates use UTC. A synchronous `semanticScore(record, query)` can return a local similarity between 0 and 1. At 0.75 or above it can introduce an otherwise unmatched result. Avoid copying text to remote services inside callbacks.
- `rankMemories(records,query,options)` is available for an already authorized list. It performs no account checks. `createMemoryStore()` creates the default in-process store. Implement the exported `MemoryStore` for a different database, including atomic policy checks and idempotent inserts.

## A deployment checklist

Validate sessions server-side, separate products and tenants, throttle reads and writes, constrain input sizes and encrypt transport and backups. Expose only narrow functions to an Agent. Keep permission changes under explicit user control. Mask source text in logs and metrics. Carry deletion and revocation into indexes, caches, pending jobs and backups. See [security boundaries](../SECURITY.md).
