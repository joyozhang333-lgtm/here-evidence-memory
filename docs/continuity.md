# 忆序 · 跟上一个人后来的变化 / Timeply continuity

**0.7.0-rc.4 preview** · [中文演示](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/continuity/) · [Interactive examples](https://joyozhang333-lgtm.github.io/here-evidence-memory/continuity/) · [Offline kit](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/preview/0.7.0-rc.4/timeply-continuity.zip)

一月，用户说“下次她再问，我一定要说一次「不」”。四月，她发现自己明明想去，也为了练习说了“不”。她把目标改成先想一想自己愿不愿意。十月，她查完课表，给妈妈回了一个“好”。

把年初的约定直接拿来评分会错过这段变化。应用需要知道当时为什么这么问，哪些依据后来更新了，哪些事仍需本人说明。就连“她答应去接弟弟”和“她后来真的接到了弟弟”，也需要分别核对。

## 接入边界 / Integration contract

- Bind `tenantId`, `userId`, `space` and the product to a verified server-side login. Map a user's logins to one account in your identity system. Never merge on a similar name, phone string, email fragment or model judgment. Each writing and reading product needs a grant. [Account walkthrough](https://github.com/joyozhang333-lgtm/here-evidence-memory/tree/codex/initial-release/examples/accounts)
- Keep independent subjects in different keys. Separate the speaker's goal, an observed choice, an outcome and other people's experiences. Use keys from trusted app records or explicit owner decisions. The SDK cannot infer a correct identity or affiliation from arbitrary text.
- Keep confirmed bookmarks beside the task in trusted, confidential storage. They carry identifiers and timestamps. They are neither signed credentials nor proof that an action is permitted. Never accept a bookmark from a model, tool argument or untrusted client. Delete associated drafts, bookmarks and external indexes on removal.
- One `conversation` represents a live authenticated UI connection. Close it on logout or switching accounts. Any new request retires its prior view. Read immediately before display, check permission immediately before delivery, and cancel pending output on any intervening message. Route private review and automatic conversation through separate host actions. Do not let a model invoke owner actions.

## 1 · 核对当初的依据 / Check what changed

```ts
import { createAgentMemory, createMemoryStore } from "here-evidence-memory/agent"

const store = createMemoryStore({ topicIndex: true, endpointIndex: true })
const memory = createAgentMemory({ store })
const reader = memory.forProduct({ ...verifiedOwner, product: "review" })
const chat = reader.conversation(stillThisLogin)
const topics = ["goal", "choice"]

// The user explicitly asks to inspect both subjects.
const initial = chat.compare({ topics, maxReads: 4 }).read()
if (initial) renderForOwner(initial.entries)
// Only on affirmative approval, check the live view again before
// saving its mark with this user's task. Never cache a stale view.
```

`endpointIndex` is optional and in-memory. It keeps timestamp and source pointers, with binary search for the most recent visible date. It stores no second copy of the message. It has a memory cost for every tagged turn. Ordered appends are cheap. Backdated inserts and individual deletions can shift entries. Use a durable store across process restarts.

For an encrypted local database, use [SQLite](sqlite.md) and a separate, stable 32-byte key. Choose the compact layout when creating the file. On each source app, `indexHistory({ endpoints: true })` prepares a persistent index for eligible frequent subjects. Smaller topics, recent appends, date windows and custom filters can require additional reads. Budget before scanning. For long offline imports use [staged import and repeat-safe backfill](import.md). Assign topics only from the host's authenticated metadata. Check the counts of excluded records and conflicts.

### 让新发言立即可查 · Live updates

```ts
import { openSQLiteStore } from "here-evidence-memory/sqlite"
const store = openSQLiteStore({
  filename, key, layout: "compact", topicIndex: true,
  liveTopics: ["goal", "choice", "october-pickup"]
})
```

`liveTopics` lets an app maintain first and last dates for up to 32 host-defined subjects on each product in a compact database. New databases can use it from the first write, without a lexical build. A fresh reader can find both endpoints after 5,000 new messages with two original reads in [the multi-connection test](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/codex/initial-release/test/live-topics.test.mjs). For existing data, configure the same list on all connections and run `indexHistory({ endpoints: true })` on each source product to seed it. Inspect the return count before relying on a small read budget.

One encrypted header holds dates, opaque identifiers, row pointers and tie witnesses. The write transaction updates it once per affected product and batch. It adds a small storage and write cost. Rollbacks undo both the row and header change. Appending out of order uses event time. Two different latest rows on the same timestamp require clarification. New entries are authorized through the same grant and account rules as their sources.

An older writer or different configuration can leave a gap. The index never advances over an unexamined matching turn. A reader charges the remaining originals or declines when the budget runs out. Deletion, retagging and `dropIndex()` clear the affected product’s pointers. Rebuild after such changes to restore the fast path. Rotating more than 32 keys may evict earlier metadata without removing messages. A private space, earlier clock, historical window or custom filter can disable the shortcut. The adapter does not apply a fixed size cap to the underlying records.

给常用主题开通随写随更后，应用只保留日期、来源位置和并列记录的加密索引。旧客户端可能只写了正文，遇到这种缺口，应用要按预算补读。预算不够就暂缓，不可把更早的一句当成最新决定。用户删除或改关联后需要重建受影响的索引。

```ts
const view = chat.compare({
  topics, from: trustedSavedMark, maxReads: 4, maxChars: 1200
})
const current = view.read()
if (current) {
  for (const { topic, previous, latest } of current.entries) {
    showToOwner(topic, previous, latest)
  }
}
```

`previous` is the source reviewed at the earlier approval. It can differ from the first ever or immediately preceding entry. `latest` is the most recent visible statement on that topic. A different source sets `changed` even when the words repeat. Ask the person what changed. Do not assign intent or emotional state from timestamps. Dates record the message time, which can differ from the event time.

Topics and their order, scope, reading product and policy revision must match. Ties that affect the latest endpoint yield `clarify`. A missing first view yields `empty`. An invalidated earlier mark yields `unavailable`. Character or source limits yield `refine`. A null read stops the whole comparison. The view does not silently drop a required topic. `maxChars` counts UTF-16 units. It does not estimate token count.

## 2 · 拦住过期的提醒 / Check a draft

```ts
const check = chat.guard({
  topics, from: trustedSavedMark,
  maxAgeMs: reviewIntervalChosenByHost, maxReads: 2
})
if (!check.isCurrent()) discardDraft()
```

Check each dependency against its approved reference. The first change stops the check before opening the old source. An elapsed review interval also stops it. `guard` exposes no quotes and cannot renew an approval. `action` is `unchanged`, `recheck` or `unavailable`. Revalidate with `isCurrent()` immediately before an already-authorized send. Missing consent, missing evidence, changed basis, budget exhaustion, logout, denial or an expired check must block the old draft. External actions still need authorization and concurrency control in the host. A message already delivered cannot be retracted by invalidating this view.

A guard only checks the supplied subjects. A host asking whether a pickup happened needs an approved completion source. A promise cannot fill that slot. The SDK does not parse arbitrary tasks to discover every dependency.

## 3 · 从一句找回后半句 / Rediscover a linked thread

```ts
const leads = await finder.find(question, {
  maxReads: 8, limit: 5, diversify: true, preferSpeaker: true
})
const view = chat.reconnect(leads, { maxReads: 12, maxTopics: 2 })
const suggestions = view.read()
if (suggestions) showSourcePairsForReview(suggestions)
```

Use the same product handle for the finder and conversation. A fresh metered `findQuotes` or `findSessions` receipt also works. Previously linked topics are discovered in the order of the hits. A pair contains `match`, the zero-based seed position, and the exact `first` and `latest` sources in the original authorized window. It does not guarantee that either endpoint answers the question. A selected lead can be an intermediate statement. No free text, inferred causal link or permission to act is generated.

The total budget includes reads already spent on the input receipt. It cannot undo past reads. Reserve enough of the total before searching. The character cap applies separately to returned pairs and cannot exceed the search cap. A stale handle, an ambiguous date or an incomplete required pair withholds the entire result. Closing or reusing the finder can retire earlier views.

A user who finds two related turns can confirm them once with [`confirmConnection`](agent.md#linking-earlier-conversations-after-the-person-confirms). Keep a correction route through `confirmTopic(..., null)`. Rebuild any affected finder after a policy change. A detached source stays available as an independent statement. Do not interpret a detached link as erasure.

`diversify` is an optional heuristic for a [streaming local finder](local-finder.md). On sufficiently repetitive inputs it discounts dense neighborhoods in the first 192 compact candidates. It does not change the file layout, add passage encodings or open more originals. It uses temporary scratch memory and costs CPU time. `preferSpeaker` is optional for questions about the speaker. It reorders the already selected set using a short list of Chinese and English sentence openings about others. It is a ranking hint, never speaker verification. Leave it off for questions about other people.

## 4 · 保留，但由本人打开 / Keep an archive quiet

```ts
// In the owner's authenticated settings, after a deliberate choice.
memory.setRecallMode(verifiedOwner, "on-request", expectedRevision)
// A distinct owner UI, after another deliberate user action.
const requested = chat.originals(ownerChosenTopic, { maxReads: 4 }).read()
if (requested) renderOnlyInPrivateViewer(requested)
```

The setting covers all authorized apps in a space. Use a separate space for a single private archive. It persists across grants, revocation, deletion and reopening in the supported store. It still permits approved writes, imports, maintenance indexing and deliberate owner views (`originals` and `compare`). Automatic search returns `private` before reading history. Background guards stop and local finders are invalidated. A normal search turn falls back to listening. One-turn `listenOnly` and explicit no-write boundaries remain separate.

On-request mode is an application-level recall boundary. A host with direct database access can still read data. It is the host's responsibility to protect the owner UI and keep its output out of prompts, telemetry, unrelated logs and exports. For a request to forget, delete the appropriate source and handle external copies according to the retention policy.

**Upgrade all readers and writers together before enabling it.** New SDKs can open ordinary existing policies. The protected form deliberately rejects older readers. Back up before upgrading. To resume automatic recall the owner must explicitly select `"automatic"` with the current revision. Never switch it off as part of a rollback. Stores without `supportsRecallMode: true` reject the setter. A custom store must atomically preserve the setting on every mutation and require `policy(scope, "on-request-v1")` before returning protected grants.

## 实测 / Reproduce

See [the protocol and scripts](https://github.com/joyozhang333-lgtm/here-evidence-memory/tree/codex/initial-release/examples/continuity) and [the results](https://joyozhang333-lgtm.github.io/here-evidence-memory/continuity/#results). Measurements on confirmed topics, free retrieval and following approved links answer different questions. The examples use fictional histories and a public benchmark background. No clinical claim or production accuracy guarantee follows from them.
