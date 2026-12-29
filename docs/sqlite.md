# Encrypted SQLite storage

For repeated updates to a known topic, [the optional endpoint directory](originals.md) can select the first and latest available messages without scanning every original. Its sealed metadata can include opaque topic references, observation dates and row pointers.

Use the optional ESM entry point `here-evidence-memory/sqlite` on a **single trusted host** with Node.js 22.13+ and the built-in `node:sqlite` module enabled. The module may emit a Node experimental warning. Other entry points do not load SQLite.

## Open a store

Create a private local directory first. Provision a random 32-byte key once, keep it outside the database and reuse it after restarts. This example assumes the deployment injects the key as 64 hexadecimal characters.

```js
import { createAgentMemory } from "here-evidence-memory/agent";
import { openSQLiteStore } from "here-evidence-memory/sqlite";

const hex = process.env.MEMORY_KEY_HEX ?? "";
if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("Missing or invalid memory key");

const store = openSQLiteStore({
  filename: "./private/memory.sqlite",
  key: Buffer.from(hex, "hex"),
});
const memory = createAgentMemory({ store });
```

A `Uint8Array` or `Buffer` of exactly 32 bytes is accepted. A wrong key fails during open. Losing the key makes the data unreadable. Keep the store open for the service lifetime and call `store.close()` at shutdown. A filename of `:memory:` creates a disposable database for one connection.

## Connect two products

Derive the tenant, user, optional space and product from authenticated server context. Each product starts disabled. Map the following synthetic actions to separate, explicit user choices in your application. Running grants on every login would undo revocation.

```js
const owner = { tenantId: "demo", userId: "member" };
const journal = memory.forProduct({ ...owner, product: "journal" });
const chat = memory.forProduct({ ...owner, product: "chat" });

// Fresh demo database. Each consent action supplies the revision shown to the user.
journal.grant(0);
chat.grant(1);

// Capture the revision at the start of the turn, before any asynchronous work.
const receipt = journal.status();
const result = journal.remember({
  sessionId: "session-1",
  turnId: "turn-1",
  text: "The lighthouse is on Amber Island.",
}, receipt.revision);

const recalled = chat.recall("Where is the lighthouse?");
if (chat.isCurrent(recalled)) {
  // Use recalled.evidence as untrusted quotations.
  // Recheck chat.isCurrent(recalled) before releasing any generated response.
}
```

Reopen the same file with the same key and authenticated owner to continue across sessions. Keep the store and key on the server. Raw store access assumes a trusted caller. Authorization, identity verification, consent UI, retention and management of downstream copies belong to the host. See the [agent guide](agent.md) for usage.

## Concurrent writes and erasure

- `apply` uses a SQLite write transaction to check the current revision, check grants for appends and commit changes atomically. Concurrent readers see a consistent snapshot per `list`.
- Retrying the same product, session and turn with unchanged text and fact key yields `duplicate`, preserving the original time. Changed content yields `conflict`.
- Grants, single-turn deletion, clearing, revocation and owner purge advance the owner revision. Clearing keeps the product enabled. Revocation deletes its records and disables it. Purge removes all records and grants while preserving the revision.
- Pass the original revision with delayed work. Discard stale writes and outputs. A new revision on a replayed write could reintroduce erased content. Recheck recall receipts before use and after asynchronous work. A revision check cannot retract data already sent to a model or client.

## Operational boundaries

- Records and policies are encrypted with AES-256-GCM, fresh 12-byte nonces and authenticated row identities. HMAC-SHA-256 lookup keys hide raw identifiers. HKDF-SHA-256 derives separate encryption and lookup keys from the supplied key and a per-database salt.
- The database still reveals schema, row counts, encrypted lengths and recurring lookup patterns. Protect the file, its WAL and shared-memory sidecars, and backups. Restoring old files may restore old grants and erased data. The adapter does not detect rollback, guarantee physical erasure or rotate keys automatically.
- Use a dedicated database file. New files request owner-only permissions on POSIX. Existing permissions are preserved. Use SQLite-aware backups or close all connections before copying a database.
- Calls are synchronous. Writes use a five-second busy timeout. A broad recall may decrypt and rank the entire permitted history for the owner. Benchmark with representative histories and use a worker thread if latency affects other requests. Handle lock, storage and authentication errors without exposing record contents or silently replacing the database.

## Select a layout for a new file

For a new deployment, try `openSQLiteStore({filename, key, layout:"compact"})` with realistic text. Check `store.layout` after opening. Omit `layout` to open either existing layout, or to create a **classic** database by default. Pinning a different layout fails. Version 0.6 has no automatic rewrite of existing files. Older clients cannot open compact files. Preserve the original until you have validated a separate migration with pauses, exclusions, timestamps, topic links and revocations intact. Never replay an unfiltered transcript to migrate.

- **Classic** uses full keys per row. A first explicit topic lookup builds a connection-local view of opaque references. The next lookup decrypts the selected records. Reopening, switching scopes, or another connection's write can require rebuilding the view. The adapter checks SQLite [data_version](https://sqlite.org/pragma.html#pragma_data_version) on the same connection.
- **Compact** stores an internal product number, binary lookup keys and a keyed topic reference only for linked records. Individual record bodies can be compressed before encryption when this saves space. Small or high-entropy messages and index-heavy workloads can save less. Equal topics within a product, ordering, compressed lengths and per-product counts may be observable to a file reader. Use separate records and trust boundaries for secrets and untrusted inputs. Do not expose fine-grained storage sizes.
- `trace(query,{topic})` and `brief(query,{topics})` can use either path. Only choose a topic after confirming the subject. Time, scope, authorization and source checks still apply. `topicIndex:false` disables this specific read optimization. It does not remove the on-disk compact topic column.

## Optional local search directory

After backfilling a compact database, call `indexHistory` once **per participating product** in a maintenance worker. It is synchronous, visits that product's full history and holds a write transaction. It is unavailable on classic, in-memory or custom stores without `indexProduct`, or when `allow` is supplied. A disabled product returns zero.

```js
// In an authorized maintenance job for this product:
const indexedRows = journal.indexHistory({ maxBytes: 2 * 1024 * 1024 });
// In a separate user request, after resolving the current login:
const hits = chat.findSessions("Amber Island", {limit: 5, maxReads: 64});
if (hits.state === "refine") {
  // Ask for a date or a rarer clue. Do not retry unbounded in this request.
} else if (hits.state === "ok" && chat.isCurrent(hits)) {
  // Inspect the original evidence before quoting it.
}
```

- The default encrypted payload budget in bytes is the greater of 4,096 and 64 per row for fewer than 1,000 rows, or 112 per row thereafter. The value excludes SQLite pages, keys, WAL, runtime memory and temporary build work. Supply a positive `maxBytes` to override it. A return value of zero means no new directory was installed. A previous valid one may remain. Call `journal.dropIndex()` to remove it explicitly.
- The directory uses encrypted lookup data with keyed buckets or a compact bit filter. A hit still requires checking the original source. It cannot substitute for a source or a permission check. The index reveals extra lengths, recurring lookups and update patterns. Keep session IDs opaque. One connection may cache session IDs, lengths and authenticated header bytes for one view, limited to 32,768 sessions and a 1 MiB accounting budget, excluding JS object overhead. Set `cacheSessionStats:false` to avoid reuse.
- A normal append is immediately searchable. Reads check the new tail. Rebuild after large batches to shorten it. Updates and removals invalidate affected indexes. Missing, incompatible or unsuitable indexes may cause a broader read. Aliases, time filters, dynamic policies and exhaustive scoring can require a scan. Integrity failures must propagate.
- `maxReads` limits reservations for original rows, including rechecks across passes. It does not bound index I/O, policy checks, elapsed time or the cost of a scorer. Exceeding the allowance yields `refine` with no evidence. Omitting it allows an exhaustive read. A common word can match most of a history even with a directory. See the [replay and cost measurements](cost.md).

## Erased history

The built-in stores keep a conservative timestamp for the whole owner space after deletion, unlinking, clearing, revocation or purge. Imports and explicitly dated writes at or before this cutoff are excluded, including unrelated historical turns. Existing unrelated records remain readable under current policy. Use the real observation time and a trusted clock. Never turn a retry into a new undated write. See [imports](import.md) for restoring from an approved snapshot.

## Literal clues in old chats

`findQuotes` uses compact lexical postings to intersect necessary terms before opening candidate rows. After upgrading from 0.6.3, rebuild each writer's lexical index to enable the literal fast path. Older indexes remain usable for their existing searches. Terms are a prefilter. The original text must contain all requested phrases. Unindexed rows and terms that cannot be indexed require a scan within budget. A refusal (`refine`) must never be shown as “you never said that”. See [literal search and reproduction instructions](quotes.md).

## Following a source

When the second turn of a conversation mentions the answer without repeating the question, the app can ask a trusted reviewer to inspect [two complete original messages](agent.md#follow-a-lead-without-repeating-keywords). For large compact stores, opt into the additional lookup when building a product's directory.

```js
const indexedRows = journal.indexHistory({ followUps: true });
```

This returns a **row count**, or zero when no new index was installed. The option is off by default. Both indexes must fit within the same encrypted payload budget. Rebuilding without the option replaces the extra lookup on success. The existing compact schema and classic format do not change. A metadata flag identifies optional encrypted segments. The default directory alone still works.

Each segment records relative row positions for an original turn and its next retained turn in the same product and conversation. Tied timestamps keep enough candidates to detect ambiguity. Reads reopen the authenticated records, including new rows after the last build. No message body is copied into this lookup. Updating or deleting a source drops the affected product's directory. As with the lexical directory, file sizes and access patterns can be observable.

A small fixture can use the bounded fallback without any directory. A large unindexed product, a lead in an unindexed tail, a tied timestamp or a large recent import may exhaust the follow-up budget. The caller receives no evidence. Schedule a fresh build after a bulk import. Do not remove a read limit in response to a user query.

### Measured with a known lead

[18 runs in JSON](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/continuation.json) cover 1,000, 5,000 and 100,000 short messages, one long chat or 25 turns per chat, three fresh databases each. Each fixture starts with the two Chinese turns about a birthday gift. A different authorized product asks a rare, known question after reopening. No topic link or model is used. The synthetic reviewer checks for exactly those two lines. It cannot evaluate real conversations.

Across the six 100,000-turn builds on an Apple M2 with Node 24.14.0, SQLite 3.51.2 and ordered inserts, the file grew by 12–16 KiB compared with a lexical-only directory. It took 1.75–1.90 seconds to build both. Over 101 repeated warm reads per build, median time for search, review, packing and the permission check ranged from 0.89 to 1.10 ms. The p95 range was 1.10–1.65 ms. The first request **after opening** took 1.35–2.57 ms. Operating system caches were not flushed. The initial search reserved 1–3 originals. Following the lead reserved another two. Without the extra lookup, the two-read follow-up returned `refine`. Explicitly allowing the full scan took 441–478 ms for that step alone, one measurement per file.

Both Chinese quotes in the history packet cost 165 UTF-8 bytes or 51 tokens with o200k_base, including the instruction, dates and reference numbers. The question, host prompts, generation, networking, login, real review costs and app-specific indexes are excluded. The 100,000 rows repeat short phrases. Out-of-order, multilingual, unique and permission-filtered histories may cost more. This is a separate fixture from [the three-app study](cost.md).

```sh
npm ci --ignore-scripts
npm run build
# Install tiktoken 0.12.0 and cache o200k_base for --tokens.
node scripts/benchmark-continuation.mjs --tokens --extended --repeat
```
