# Encrypted SQLite storage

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
- Calls are synchronous. Writes use a five-second busy timeout. Each recall decrypts and ranks the permitted records for the owner. Benchmark with representative histories and use a worker thread if latency affects other requests. Handle lock, storage and authentication errors without exposing record contents or silently replacing the database.

## When the host knows the topic

An explicit `trace(query, {topic})` or `brief(query, {topics})` can avoid decrypting all unrelated conversations on every use. In 0.5, this adapter remembers one owner and product view per open store, in process memory. The view maps keyed topic digests to opaque record references. It contains no quote text or decoded topics. The adapter decrypts the selected records afresh and applies scope, current time, host filtering and receipt checks. This optimization does not change the database schema.

The first read still traverses the permitted records. Reopening the store, switching views or observing a write from another connection can incur that cost again. SQLite [data_version](https://sqlite.org/pragma.html#pragma_data_version) is compared on the same connection. Local writes update or drop the view after commit. Clearing a product, withdrawing consent, deleting records and relinking subjects invalidate reads. Use `topicIndex:false` to opt out. Free-text discovery still scans permitted history. Read the [scale measurements](longmemeval.md) before deciding whether to use this on a foreground request.
