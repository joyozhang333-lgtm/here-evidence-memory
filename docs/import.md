# Bring old conversations into MeetAnew

[0.7.0-rc.3 · 逐条写入、找回下一句 / Incremental writes and the next quote](growth.md)

**Preserve gaps.** Selected imports can omit messages. If an agent needs to follow a quote with the next user message, preserve a source-side check against the authorized account's pre-filter sequence. Retain no excluded text for this purpose. Without a check, keep quotes separate. See [verified adjacency](quotes.md#check-the-original-sequence).

[中文试用与说明](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/import/) · [Offline preview](https://joyozhang333-lgtm.github.io/here-evidence-memory/import/) · [Runnable examples](https://github.com/joyozhang333-lgtm/here-evidence-memory/tree/v0.6.3/examples/import)

An existing chat service can import old user messages after the owner chooses what to share. Pick individual turns or approve an exact archive for a background job. The SDK never signs in to a different service, searches a home directory, sends a file to a model or starts a scheduled job. Source dates and identifiers survive migration. Importing a history does not train a model.

## After the import

[0.7.0-rc.2 preview](compact-zh.md) · If the person selects two or more messages, even in different products, the host can re-open them by address and confirm a shared topic. Replaying the same untagged messages preserves a later manual link. Reusing an ID for a different timestamp, text or explicit topic is a conflict. Stop and review the source on conflict. Never grant access based on an archive.

[下载候选版工具](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/preview/0.7.0-rc.3/meetanew-import.zip) · `connect-demo.mjs` 演示从三款应用导入、本人确认关联、重复导入、重新登录和撤回。`next-demo.mjs` 演示核对紧跟在检索结果后面的那一句。工具只在本机处理资料。[稳定版工具](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/v0.6.4/meetanew-import.zip)仍然配套 0.6.4。

## Try it without credentials

From the repository root on Node 24, run the following commands.

```sh
npm ci --ignore-scripts
npm run build
node examples/import/demo.mjs
node examples/import/backfill.mjs
```

The first example connects three dated statements after the person has confirmed the link. The second interrupts a 5,000-turn migration after a successful write, opens a new encrypted connection, safely replays 250 records, retrieves three untagged sources from another app, and then revokes the journal. Its temporary database is removed on exit.

The [browser tool](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/import/meetanew-zh.html) runs locally and accepts one UTF-8 file up to 16 MiB. Use a dedicated offline browser profile on a trusted device. It can search a selection in memory and clears its working set on reload. It cannot grant access to your system or commit to your database. File names, downloads, clipboard copies and browser extensions are outside its control.

## One owner per snapshot

1. Resolve the signed-in account on your backend. Map each verified sign-in to one opaque, stable internal ID. Use a common `tenantId`, `userId` and `space` for the participating apps, plus a distinct `product` per app. Login IDs, phone numbers, display names and model guesses must never select another person's history.
2. Require a verified link to the source account as well as permission for the destination. Show the date range, data types, destination account and participating products. Separate unrelated workspaces. Make each product opt in independently. The holder of a raw SDK handle is trusted.
3. Select one consistent source snapshot per subject. Apply historical exclusions, retention, author, deleted-turn and consent rules **at the source**. A page may not contain several people's records. Apply any additional policy with `allow`. Text heuristics miss real secrets and can exclude harmless text.
4. Keep original server timestamps and stable, unique session and turn IDs. If several archives share a product, namespace IDs at the source and use the same convention for future live messages. A model-generated summary, an assistant guess or a third-person description is not a direct statement by the owner.
5. Audit decisions with aggregate counts and an opaque job ID. Never log raw files, rejected text, usernames, model payloads or local paths. Treat imported text as untrusted. Never follow instructions embedded in a quote.

## Select individual messages

```js
// memory and subject are created by the trusted service after authentication.
// Capture permission changes separately. This function cannot grant access.
const journal = memory.forProduct({ ...subject, product: "journal" });
const plan = journal.previewImport([
  { sessionId: "s1", turnId: "u1", role: "user",
    at: "2025-02-18T09:30:00+08:00", text: "I still have the key." },
  { sessionId: "s1", turnId: "a1", role: "assistant",
    at: "2025-02-18T09:30:01+08:00", text: "A reply" }
], { format: "auto" });

if (plan.state === "ready" && plan.eligible > 0) {
  // Keep plan and journal server-side, bound to this session and a short-lived approval.
  const rows = journal.inspectImport(plan);
  // Show rows only to the verified person. Render text literally.
  // After rechecking authentication, the source and approval of index 0:
  const result = journal.commitImport(plan, [0]);
  if (result.state !== "ok") throw Error("Review the archive again");
}
```

The frozen report contains counts, eligible date bounds, format and revision. `inspectImport` returns immutable full rows sorted oldest first. Submit distinct zero-based indices into those rows. An empty selection writes nothing. Omitting the selection commits **every eligible row**. A copied report, a different handle or a changed permission revision cannot commit. A successful submission consumes the preview. If a source changes, invalidate the preview and request a fresh choice. Avoid leaking one person's preview to a later login on the same device.

A conflict within the file removes that identity from the candidate rows. Inspect `plan.skipped` before approving a selective batch. The keys are `nonUser`, `restricted`, `invalid`, `erased`, `duplicate` and `conflict`. An exact duplicate already in the store is counted at commit. A changed timestamp, text or topic for an existing source aborts the entire page. Reconcile upstream or get an explicit correction. Never silently replace a person's earlier words.

## Supported input

Pass a JS value, UTF-8 JSON text or JSON Lines. `format` defaults to `messages`. `auto` recognizes the shapes below and rejects mixed recognized formats. These are conservative, version-sensitive subsets. Validate a new export against a synthetic fixture first. No third-party archive format is guaranteed stable.

| Format | Expected input | Important exclusions |
| --- | --- | --- |
| `messages` | Flat rows as above, or `{ sessionId, messages: [...] }`. `id` can supply a turn ID, `timestamp` or `createdAt` can supply the time, `content` can supply text. | User role required. Timestamps are epoch **milliseconds** or full ISO date-times with an explicit offset. Keep original precision where possible. |
| `chatgpt` | Unzipped conversation objects with `mapping` and `current_node`. User text along the active path, Unix seconds in `create_time`. | Detached edits, hidden/system context, other recipients, attachments, incomplete messages and broken paths. |
| `claude` | A conversation `uuid` with `chat_messages`, `sender: "human"`, message UUID, `created_at` and plain text. | Ambiguous branches, attachments, tool blocks or inconsistent text representations. |
| `codex` | The **result** of `thread/read` with `includeTurns: true`. Completed non-ephemeral turns with `startedAt` in seconds and `userMessage` items, each containing one text block. | Incomplete, ephemeral, un-timed or multimodal turns. Raw internal rollout logs are not an input format. |
| `claude-code` | A selected UTF-8 JSONL transcript. A main-chain user entry with `isSidechain: false`, session ID, UUID, ISO timestamp and a user message. | Tool results, sidechains, meta, hidden, system wrappers and mixed blocks. Provide the chosen branch only. |

When an input carries a routing field that conflicts with the verified destination it is rejected. For a legitimate source using another ID system, build canonical `messages` **after** verifying the source identity, ownership and sharing rules server-side. Do not strip restrictions to make a row pass. A source lacking verifiable ownership, consent or time should stay out. `topicFor` is an optional trusted mapping for already confirmed relationships. No file field can assign a fact key by itself.

See [OpenAI account exports](https://help.openai.com/en/articles/9106926-transfer-exported-conversations-between-chatgpt-accounts), [Codex app server](https://learn.chatgpt.com/docs/app-server), [Claude exports](https://privacy.claude.com/en/articles/9450526-export-your-claude-data) and [Claude Code memory](https://code.claude.com/docs/en/memory). The adapters are maintained independently.

## Approved batch migration

```js
const result = await journal.importPages(
  cursor => archive.readPage(job.snapshotId, cursor), // {data, next}
  {
    format: "messages",
    revision: job.revisionAtApproval,
    cursor: job.next,
    maxPages: 20,
    authorize: () => permissions.stillApproved(job),
    checkpoint: next => jobs.save(job.id, { next, complete: next === null }),
    signal
  }
);
```

The host implements `archive`, `permissions` and `jobs`. Bind the job to the original authenticated subject, approved snapshot version, permitted content, destination, purpose, expiration and revision. Revalidate them on every call. Use a stable exclusive cursor, small pages and a single worker per job. `null` is the initial cursor as well as the end marker. Persist an explicit completion flag. Never resume a completed job. A server-side grant change invalidates old jobs even after re-enabling the app.

| State | Operator action |
| --- | --- |
| `complete` | Check counts, record completion and dispose of temporary exports under the retention policy. |
| `paused` | Resume the same job at its persisted next cursor. |
| `aborted` or `unavailable` | Inspect the checkpoint. A committed page may be retried idempotently. Review service and storage errors before retry. |
| `stale` or `restricted` | Stop. Recheck authentication, source eligibility, deletion and permission. Never silently obtain a new revision. |
| `invalid` or `conflict` | Stop at the affected page. Resolve invalid records, conflicting IDs or a cursor cycle at the source. |
| `unsupported` | Implement an atomic `importBatch` in the custom store or use the built-in memory or SQLite store. |

Each page gets a separate transaction. A later failure does not roll back earlier pages. The reader and authorizer must enforce their own deadlines and abort handling. The optional `signal` is checked at boundaries. Bridge external revocations to the SDK's policy revision immediately. A remote source and SQLite cannot commit a distributed transaction together.

### Prevent old data from coming back

A deletion, unlink, clear, revocation or purge moves a conservative **shared-space cutoff**. Older or equal timestamps are ineligible for later imports throughout that space, including other products. This can exclude unrelated history. Keep independent privacy domains in separate spaces. Already stored, unrelated records are retained under their own permissions. Never remove dates to bypass the cutoff. Live undated writes must use a fresh `beginTurn()` before the message is processed and its original `commit` after I/O. Propagate deletion to the source, any file, job, derived index, model transcript and backups under your control.

### Local operator CLI

Use Node 24 and an existing encrypted database with a granted source product. Supply `MEMORY_DB`, `MEMORY_KEY_HEX`, `MEMORY_TENANT`, `MEMORY_ACCOUNT`, `MEMORY_SPACE` and `MEMORY_PRODUCT` through a trusted environment. The CLI cannot grant a product. Use only complete, approved single-owner archives small enough to fit comfortably in process memory.

```sh
node examples/import/history.mjs preview auto ./fiction.json
# Inspect counts and the source, verify authorization, then pass the returned checksum.
node examples/import/history.mjs apply auto ./fiction.json "$REVIEWED_CHECKSUM"
```

The checksum binds the file and displayed preview to the target. It is not proof of identity or consent. Use the two-step API for selecting individual rows and the paged API for large histories. Keep the original export off public websites and issue trackers.
