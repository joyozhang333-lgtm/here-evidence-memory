# Agent memory API

[0.7.0-rc.4 preview · revisiting an agreement](continuity.md) covers `conversation.compare`, `guard`, `reconnect` and a space-wide on-request setting. Keep these owner actions outside model tools. Stable 0.6.4 does not export them.

An explicit view of a verified topic can use [`conversation.originals`](originals.md) to display complete dated messages to their owner. Use a separate trace to inspect intervening changes.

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
| When did we talk about this? | `reader.findSessions(query)` | One lead by default, or two with `turnsPerSession:2`. Earlier values can appear. |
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

### What moment did the person ask about?

In 0.6.2, `timeFocus(text)` returns a local Chinese or English wording hint of type `TimeFocus`. The values are `first`, `earlier`, `sequence`, `latest` or `unspecified`. It cannot establish event identity, convert relative dates, verify an event or prove that a plan happened. The [example selector](../examples/citations/when.mjs) assumes that a host has already established the same event and that a single quote is sufficient. For a series of changes, keep the dates and multiple sources together.

```js
import {timeFocus} from "here-evidence-memory/agent";
import {candidateAtTime} from "./examples/citations/when.mjs";

const question = "Where did I first ask you to send the proof copies?";
const focus = timeFocus(question); // first
const trace = reader.trace(question, {topic: verifiedEventKey, maxReads: 8, limit: 3});
const checked = await reader.review(trace, ({candidates}) =>
  candidateAtTime(question, trace, candidates));
const packet = reader.packet(checked, {language:"en", format:"history", maxBytes:512});
if (packet.evidence.length === 1 && reader.isCurrent(packet)) {
  const ref = reader.cite(packet, [1]);
  if (ref.reason === "resolved" && sameLogin() && reader.isCurrent(ref)) {
    // Display the original as a dated quote. Check the claim separately.
    renderSource(ref.evidence[0]);
  }
}
```

This example runs within a full repository checkout. The imported example file is optional host code. Keep the verified topic, login predicate and display handler in the host. If the trace is ambiguous, ask what or whom the person means without revealing candidate text. For a regular conversation, send each new turn through `conversation.receive` so a correction, pause or changed speaker can cancel a pending reply. Only use `asOf` for a historical view the host has explicitly chosen. A dated question about another person may still require clarification. Narrow first-person questions that mention family can use dated evidence on a single host-linked topic. References to mixed speakers or complex quotations can be withheld. These hints are intentionally incomplete. [See measured limits](answer-checks.md).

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

## Finding a thread without a tag

A person may ask "What happened to the keys?" when they have mentioned keys to two different places. `reader.trail(question, {limit:3, maxReads:96})` looks for a starting point, then distinctive phrases from the same turn across sessions. The second pass can reach an older quote even if the original question is missing from it. The two passes share the same read allowance.

1. If `state` is `refine`, ask for a narrower clue only when appropriate. A private turn, a disabled handle or a stale receipt yields no usable history.
2. On `reason === "ask-which"` let the person disambiguate. Never supply a sensitive name or topic from a guess. Otherwise inspect the original quotes, dates and `links`. Each link names the two evidence indices and a literal phrase. Similar words can refer to different people.
3. Only a confirmed association should become a topic. Use `confirmTopic` on selected whole turns, or `review` to approve a subset for this answer. Keep guesses out of the record. A current correction takes precedence. A request to leave a subject alone can require skipping the entire read, write and follow-up question. Implement this in the host even when the phrase filter misses it.

### Require evidence for the specific question

```js
const candidates = reader.findSessions("Who taught my father to repair watches?", {limit:5});
const check = reader.screen(candidates, {
  required:[["father","dad"], ["watch","watches"]],
  sameTurn:true
});
if (check.action === "review" && reader.isCurrent(check)) {
  // Show only these candidates to a trusted reviewer.
  // Reject them all if the teacher is never named.
}
```

Every group needs at least one alternative. `sameTurn:true` excludes a watch in one conversation and a father in another. `inferDetails:true` asks for an additional heuristic screen for some names, relationships and quoted titles. This can reject real paraphrases. `review` means inspect the quotes, never that they entail an answer. `withhold` means do not use them. See the [negative results](longmemeval.md) before choosing a policy.

## Bound the work at three points

| Resource | Example | Scope |
| --- | --- | --- |
| Source reads | `maxReads:64` | Row reservations, including retries in a multi-pass lookup. An unsupported store or insufficient allowance produces `state:"refine"` without a partial answer. |
| Local scoring | `findSessionsAsync(q,score,{limit:5,rerankLimit:16,batchSize:8})` | Up to 16 lexical hits in total, at most three per product and session pair. `batchSize` only controls each callback. |
| Model input | `packet(trace,{maxBytes:512,maxQuotes:3})` | Whole original turns plus instructions in the formatted string. IDs remain on the server. |

With metering, `readCount` reports successful reservations, `scanned` counts eligible rows processed and `scored` reports the bounded scorer's input count on success. Metadata, the query, tool wrappers, inference and model output have separate costs. The bounded semantic path can miss paraphrases without word overlap. Omit `rerankLimit` for semantic discovery across the entire allowed collection. A host can also omit the scorer altogether. Read the [cost study](cost.md) and [SQLite guide](sqlite.md) before setting limits.

### Send only what fits

```js
// Host callback. encodeLocally must use the target model's tokenizer.
const trace = reader.trace(question, {topic:"practice", maxReads:64});
const packet = reader.packet(trace, {
  language:"en", maxQuotes:3, maxBytes:512,
  maxTokens:128, countTokens:text => encodeLocally(text).length
});
if (packet.reason === "ready" && sameAuthenticatedSession() && reader.isCurrent(packet)) {
  const answer = await generateAnswer(question, packet.text);
  if (!sameAuthenticatedSession() || !reader.isCurrent(packet)) return discardResponse();
  // Validate citation numbers against packet.evidence and display dates and sources
  // only to an authorized reader. Apply the same checks before any later lookup.
  return answer;
}
```

The formatter accepts a trace, brief or selected review from **this handle**. It prefers the newest whole quote within each thread. If the newest will not fit, it does not fall back to an older value for that thread. Ambiguous, erased or weak matches cannot be promoted. Multiple unlinked leads need an explicit review. A detected fresh disclosure can suppress the entire packet. No fitting evidence means empty text. A token limit needs a synchronous local tokenizer. The returned byte and token totals apply only to `packet.text`. Only this text is intended as quoted data for a model. Keep `packet.evidence`, internal IDs, source links and review controls in the authenticated application.

## Upgrade and import

Use the [import guide](import.md) for preview, selection, automatic pagination and retries. The built-in stores reject backfill through the owner-space erasure watermark, including explicitly dated writes. Delayed work must keep its original revision. New undated writes are for live turns only.

A custom storage backend can implement `importBatch` for atomic import. Check scope, grant, revision and watermark and detect duplicate or conflicting source identities before committing any rows. Implement `count` over the same authorization scope as `list` before opting into `supportsReadBudget:true`. Charge before decoding any source and propagate the meter exception unchanged across all read paths. A count and optional index must be consistent with the complete authorized history. Omit optional optimizations if these invariants cannot be met.

## Handle a correction while an answer is being written

Use one `conversation` per authenticated connection and chat. Call `receive` for **every** incoming message, even a private one. A new message invalidates pending replies from the same conversation before any lookup. Closing the chat or observing a failed login check closes this instance. Other chats keep their own lifetimes.

For a turn where the person only wants to be heard, set `listenOnly:true`. This retires the last turn and returns `listen` without reading the memory store, even when the message resembles a question. Private mode and a detected privacy boundary still take priority and return `pause`. Neither option saves the message or authorizes a later write. Enforce the chosen boundary in every other part of your agent, including tools and logging. A later explicit search needs a new turn. Local language cues are fallible, particularly for mixed questions and updates.

```js
// Capture this session's immutable login identity. This check must be synchronous.
const chat = reader.conversation(() => isSameLiveSession(originalLogin));
async function reply(text, privateMode) {
  const turn = chat.receive(text, {
    private:privateMode,
    trace:{maxReads:64},
    packet:{language:"en",maxBytes:512}
  });
  if (!turn.isCurrent()) return;
  // The host chooses the response style. "clarify" calls for disambiguation.
  // "pause" leaves the subject alone and must not trigger another memory tool.
  const answer = await draftWithoutTools(text, turn.action, turn.packet?.text ?? "");
  if (turn.isCurrent()) deliver(answer);
}
// On sign-out or switching accounts, spaces or conversations:
chat.close();
```

This is an example handler. Register it on entry to the chat and call `close` at exit. The host supplies the login check, draft and delivery functions. When a login, policy or data check fails, `unavailable` has no valid memory response. Handle a normal memory-disabled chat separately. A `refine` result exhausted the read budget. `empty` has no fitting source. Only `recall` has a packet. `listen` prioritizes the current disclosure, `clarify` covers some wrong-subject corrections and ambiguous searches, and `pause` leaves the subject alone. Text cues are fallible in both directions. Implement explicit controls. Allow a user to inspect and correct a mistaken link.

This read-only helper never persists a message, edits a link or deletes a record. Manage writes and revocations separately. `turn.isCurrent()` includes the live chat check. `reader.isCurrent(packet)` alone cannot detect a correction that made no database change. A process-local guard cannot see messages on a second server. For several devices or replicas, use a shared conversation version and invalidate old jobs across them. Do not stream memory-derived text before checking delivery. A guard cannot recall text already sent to a provider or client.

The [account demo](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.2/examples/accounts/demo.mjs) exercises three products, separate work and personal spaces, a restart, an interrupted answer and a revocation.

In 0.6.3 the login check may run again after a host filter. Make it a read-only check of the same login generation, not just the account ID. If verification throws, the conversation is closed. If a delivery check returns false or throws, discard that pending answer or view permanently. Previously sent text cannot be taken back by the SDK. Clear private displays and cancel streams on access changes.

## Check the source behind a reference

[Runnable example](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.2/examples/citations/demo.mjs) · [Exact-quote measurements](longmemeval.md#whole-quote-budgets)

From 0.6.1, `findSessions` and `findSessionsAsync` accept `turnsPerSession:2`. The default keeps one lead per product and session. When looking for a detail in a long exchange, a second lead can contain the actual answer. Another conversation may lose a slot. Try the default for broad history. Both modes spend the same global `limit` on individual turns. The second mode protects two distinct leading conversations when available before applying the character limit. For later positions it discounts a repeat by one quarter of the score range among the top sixteen ranked hits. No neighboring user or assistant text is added automatically.

Use a trusted index of confirmed topics to check for revisions. A keyword search can miss a correction written in different words. An optional second lead alone cannot establish that two turns describe the same event or person.

```js
// The host has already verified the account and the link to this topic.
const trace = app.trace(question, {topic:"workshop", maxReads:64});
if (trace.state !== "ok" || !app.isCurrent(trace)) return;
const reviewed = await app.review(trace, checkCompleteMessages);
if (reviewed.reason !== "selected" || !app.isCurrent(reviewed)) return;
const packet = app.packet(reviewed, {
  language:"en", format:"history", requireFirst:true,
  maxBytes:4096, maxTokens:256, countTokens:text => tokenizer.encode(text).length
});
if (!packet.text || !signedIn() || !activeTurn() || !app.isCurrent(packet)) return;
const reply = await askForStructuredReferences(question, packet.text);
const sources = app.cite(packet, reply.refs);
if (sources.reason !== "resolved" || !app.isCurrent(sources)) return;
if (!await verifyClaims(reply, sources.evidence)) return;
if (!signedIn() || !activeTurn() || !app.isCurrent(sources)) return;
return displayEscaped(reply, sources.evidence);
```

These callbacks belong to the host. An empty result should lead to a fresh check, a narrow clarification or a response that makes no claim about unavailable history. Respect an explicit pause. Never take an external action based solely on a source reference.

- `review` takes a live receipt. For a trace or brief it restores complete turns in receipt order before exposing the index, UTC timestamp and text. The character ceiling of the original search still applies. Increase it explicitly on a new authorized read when a complete turn cannot fit. The longer `context` renderer also uses whole turns, with offsets relative to the original text.
- A fresh disclosure, erased update, ambiguous or weak trace cannot be upgraded by a subsequent review. When a selection would leave out the latest visible revision of a selected topic from the original receipt, the review withholds it. An explicit historical trace can still inspect a permitted earlier statement. This check protects only known links and visible records within the receipt. A bare session search cannot represent an entire revision history.
- `screen` requirements are copied on entry. They must remain true after review, packing and citation resolution. If an indispensable detail is dropped, no partial result is released. A lexical match alone cannot verify a claim.
- `format:"history"` gives the model a single caution followed by JSON lines `[ref,"YYYYMMDD",wholeText]`. Dates are UTC. Extended years use ISO dates. All turns have `use:"historical"`. The default `"labeled"` retains individual usage labels. Neither format transmits internal source identifiers. Both include the notice and punctuation in the measured limit.
- `requireFirst:true` returns an empty packet if the leading source cannot fit. This is useful for unlinked results when a lower-ranked substitute could be misleading. Within each explicitly linked topic the formatter always prioritizes the newest selected turn. A group whose newest turn cannot fit is omitted.
- `cite(packet, refs)` receives a nonempty array of distinct, positive, one-based integers. Keep the original packet in the trusted service. Never reconstruct it from a client request. Only `reason:"resolved"` permits use. `invalid` rejects invented or repeated numbers, `incomplete` means a required detail or newer version is missing, and `stale` rejects the wrong handle, fabricated objects and obsolete reads. The returned frozen evidence comes directly from this packet. Only display titles, dates and source links the viewer is still authorized to open.
- Resolution checks identity of quotes. It cannot validate an answer's interpretation, identify omitted events outside the search or prove which packet a model saw. Bind each packet to one in-flight interaction, check the account, current chat and receipt separately, and discard an invalidated answer.

## Follow a lead without repeating keywords

**Importing a selected subset?** Use [`findQuotes` and `reviewAdjacent`](quotes.md) with a check against the original stream. The basic example below follows the retained messages. A missing row may change the meaning of a pair.

A person says “I want to get my sister a birthday present.” The next message says “I picked one. A red umbrella.” A search can find the first message and miss the second entirely, even with two matching leads allowed. The pair supports **picked**, but does not establish a purchase. Read the [example](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.2/examples/citations/demo.mjs) or [try changing the second turn](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/#gift).

```ts
// In your trusted service. The reviewer can select [0,1] or decline with [].
// Use your own verified session and cancellation checks around every await.
const leads = app.findSessions(question, { limit: 3, maxReads: 32 });
if (!leads.evidence.length || !app.isCurrent(leads)) return;
const pair = await app.reviewNext(leads, 0, localReviewer, { maxReads: 8 });
if (pair.reason !== "selected" || !app.isCurrent(pair)) return;
const text = app.packet(pair, { format: "history", maxBytes: 512 });
if (text.reason !== "ready" || !app.isCurrent(text)) return;
// Ask the model to cite both. Resolve its reference numbers using app.cite.
// Check permission, the active conversation and the actual claim before display.
```

- `reviewNext` accepts an original result from `findQuotes`, `findSessions` or `findSessionsAsync` on this exact handle. Supply a zero-based result index. A copied, stale, filtered or previously reviewed receipt cannot be used to extend the search. The two sources are the original lead and the next retained user turn in the same product and session. Both must be eligible at the original cutoff, fit together under the search's character limit, have clear timestamps and pass the host filter. The default maximum gap is 30 minutes. Supply a positive `maxGapMs` to change it.
- If both sources have different confirmed topic keys, no pair is offered. Topics are never created by this read. A missing, private or erased message may leave a gap in the stored conversation. A nearby turn could refer to a different person. The host must evaluate the relationship and the exact claim. Decline on uncertainty. Use a specific follow-up question when appropriate.
- Selecting just one line, cutting the pair to one quote, or citing only one number withholds the pair. An approval authorizes historical evidence for review. A later change outside this search may still supersede it. Check a linked topic's revisions separately when answering about the present.
- The extra read has its own `maxReads` allowance, default 64. Add both requests' reservations for a per-turn limit. `state:"refine"` asks for a narrower approach or index maintenance. Unsupported stores also return this state. See [optional SQLite indexing and cost](sqlite.md#following-a-source).
