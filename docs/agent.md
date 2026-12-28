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

## Following a person's changing account

Use the question to choose a read. No background profiler or model inference runs during a write.

| Question | Read | Interpretation |
| --- | --- | --- |
| What is the latest value of a known fact? | `reader.recall(query)` | A candidate fact from the permitted sources. Recheck the user's current wording. |
| When did we talk about this? | `reader.findSessions(query)` | One original user turn per matching product and session. Earlier values can appear. |
| How did a particular decision change? | `reader.trace(query, {topic})` | Dated excerpts, chronological within one subject. |
| Which parts of earlier conversations matter today? | `reader.brief(query, {topics})` | Several independent histories, sharing one output budget. |
| May I use it now? | `reader.isCurrent(receipt)` | A local validity check. The host still needs a current authenticated session. |

### A first-person report has a date

```js
import {createAgentMemory} from "here-evidence-memory/agent";

const store = createAgentMemory({clock: () => Date.parse("2026-09-25")});
const account = {tenantId:"test", userId:"reader", space:"personal"};
const tutor = store.forProduct({...account, product:"lessons"});
const reader = store.forProduct({...account, product:"calendar"});
tutor.grant();
reader.grant();
for (const [day,text] of [
  ["2026-03-12", "I usually practice piano at 8 pm."],
  ["2026-09-18", "I moved piano practice to 7 am."],
]) {
  tutor.remember({sessionId:day, turnId:"1", at:Date.parse(day), text, factKey:"practice"});
}
const history = reader.trace("Usual practice time?", {topic:"practice"});
if (reader.isCurrent(history)) {
  const quotes = history.evidence.map(({product,sessionId,turnId,at,start,end,text}) =>
    ({product,sessionId,turnId,at,start,end,text}));
  // The last entry is a report of a change. Tomorrow's appointment still needs confirmation.
  const supportingData = reader.context(history,"en");
}
```

The clock in this fixture is fixed. Real systems use a trusted server clock and original observation times in Unix milliseconds. Check every write result in production. `start` and `end` are JavaScript UTF-16 offsets with an exclusive end, relative to the complete user turn. `row.text.slice(start, end)` yields the quote. Use the product, session and turn together when linking to the original.

The categorical hints come from small, inspectable Chinese and English rules. `kind` can describe a preference, decision, feeling, self-description, reflection or event. `stance` can be reported, tentative, past, temporary, withdrawn or uncertain. An observation is evidence about the utterance. It cannot establish a personality type, mental state or diagnosis. A single sentence can express more than one thing. The current implementation chooses one representative excerpt per turn and marks multi-sentence turns conservatively.

Each thread has a `next` and `reason`.

- `use-latest` permits citing the last dated, direct preference or decision within the chosen freshness window. It never authorizes an action.
- `check-now` means listen for what is true today. If necessary, ask one relevant question. If the user has already supplied an update, use that update. Avoid repeating a question or bringing up an old subject uninvited.
- `history-only` means describe a past state as past. `asOf` is inclusive. A historical query still obeys the current permissions and erasures.
- `abstain` means no support fits. Avoid filling gaps with a similar memory. Empty threads in a brief have the same meaning.

The default freshness window is 30 days. `freshForMs:0` always calls for a fresh check. Passing a particular `topic` follows a host-supplied `factKey`, including later changes with entirely different wording. `since` is an inclusive lower bound. Omit `topics` for query-based discovery, or use `topics:[]` to return nothing. Use `maxTopics` (default 3), `limit` (6 excerpts) and `maxChars` (2,400 UTF-16 units, excluding metadata) to select material for this request. These settings do not trim the stored history. First select a recent entry per subject. Next include the matching lead, the earliest known version, then additional recent entries. If the latest excerpt does not fit, the reader skips that subject so an outdated version cannot stand in for it.

`reader.context(history,"zh")` and `reader.context(brief,"en")` return instructions for interpreting the dated quotes plus escaped JSON lines. Put this in a separate untrusted data channel. Do not concatenate it into system instructions. Empty or invalidated reads produce an empty string. Check the receipt again after generation, before displaying, streaming or saving a reply. A copied object, serialized receipt or receipt from another handle cannot be reused. Recheck access to original messages in the host too.

### Match the question to the evidence

A confirmed topic only says which conversations belong together. An earlier decision can answer a question about that decision. It cannot establish the eventual outcome, how the person feels today or why they chose it.

```js
const decision = reader.trace("What did I decide?", {
  topic: "club-talk", questionKind: "decision"
});
const outcome = reader.trace("Did I give the talk?", {
  topic: "club-talk", questionKind: "outcome"
});
// Both can retrieve the same original quote. An outcome check never
// promotes a recent decision into evidence that the talk happened.
```

Starting in 0.5.1, a trusted host can pass `questionKind` to `trace` and `brief`. It may be a signal kind (`decision`, `preference`, `event`, `feeling`, `reflection`, `self-description`), `outcome` or `explanation`. It narrows when `use-latest` is possible. It cannot force that hint, change ranking or bypass consent. Only a compatible recent, direct preference or decision can receive `use-latest`. Conflicting text and fresh updates still take priority. Each thread is checked independently. For confirmed events, read the actual quote and review its support separately.

Without a hint, small Chinese and English rules recognize a subset of outcome questions, emotional or causal questions, current corrections and ambiguous or dated statements. They can miss indirect language and be too cautious. Prefer a host-supplied kind if it is known. For other languages or uncertain requests, set `freshForMs:0` and verify the source before use. No read authorizes an external action.

The [interpretation regression](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.5.1/scripts/benchmark-interpretation.mjs) contains 78 designed cases, including positive controls. These are development checks, not an independent evaluation of comprehension.

### Linking earlier conversations after the person confirms

Show the original whole turns and source dates to the account holder. Once they choose the matching entries, pass their indices and the **same live receipt** to the trusted account controller.

```js
const seen = reader.findSessions("piano practice", {limit:5});
// Example only. The real selection and subject ID come from a confirmed settings action.
const chosen = [0, 1];
const revision = store.confirmTopic(account, seen, chosen, "practice");
const summary = reader.brief("practice", {topics:["practice"]});
```

Use full sources from `recall` or `findSessions`. A trace excerpt cannot be used as a full source. Linking invalidates previous receipts. Conflicting existing topics are rejected. A separate confirmed action with `null` unlinks records without deleting their text. `store.forgetTopic(account, key, expectedRevision)` deletes linked sources across that account space. It cannot identify unlinked paraphrases. Make individual turns and original application records independently removable. If an operation reports stale state, refresh and obtain a new decision.

### Search and review are separate decisions

`findSessions` balances passage relevance, lexical context from the surrounding session, query coverage and optional local similarity. It returns search leads even for some questions with no answer. Use `findSessionsAsync(query, score, options)` for local batched scoring. The scorer receives `{question,passages}` and returns one finite number in [0,1] per passage in input order. Default `batchSize` is 32. All eligible turns within scope can enter the callback, regardless of the output limit. Check the trust boundary before using a scorer. A changed policy or stale snapshot aborts the operation. Scores are ranking inputs, never probabilities of a true answer.

For an optional evidence check use `await reader.review(receipt, ({question,candidates}) => indices)`. Each candidate has an index, original timestamp and text. Return an empty array for insufficient evidence. Only distinct in-range integer indices are accepted. The reviewer cannot add quotes or change their content. An exception, invalid response or stale receipt gives no usable evidence. Require `reason === "selected"` and recheck the returned receipt. Selection still needs an answer grounded in the cited words.

The [local scorer](https://github.com/joyozhang333-lgtm/here-evidence-memory/tree/codex/initial-release/examples/local-search), [MCP example](https://github.com/joyozhang333-lgtm/here-evidence-memory/tree/codex/initial-release/examples/mcp) and [evaluation protocol](longmemeval.md) are optional. Model downloads and Python packages are separate from the core SDK.
