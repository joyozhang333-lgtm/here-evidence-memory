# Show me what I actually said

[0.7.0-rc.3 · 逐条写入、找回下一句 / Incremental writes and the next quote](growth.md)

[Try the example](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/#originals) · [中文演示](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/benchmarks/#originals) · [18 local measurements](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/originals.json)

[0.7.0-rc.2 · 试试点开全部原话](compact-zh.md) · If the owner taps a known story, `originals(topic,{which:"all",maxReads:8})` includes its middle, subject to current access. If dates tie or limits would drop a message, it returns no quotes. The default remains the first and latest. A direct view is for the person. It does not approve a model answer.

**中文**　用户点开“查看原话”时，应用可以直接展示时间、来源产品和完整原文。主题必须事先由业务或本人确认。例如某一份练习计划、某一个订单、某一场活动。本人问“我为什么停了这么久”，要另查经过。年初和年底都说“周三晚上留给我练琴”，也可能中途停过。请标注“目前允许查看的最早和最近两次”。不把一次经历变成人格标签，也不把一次打算写成已经发生的事。

三个入口要分清。点开本人原话用 `conversation.originals`。不知道是哪件事时，用 `findSessions` 找候选，让本人核对。需要回顾过程时，按授权范围用 `trace` 查看多个日期。首尾相同也要保留各自的日期。不要把第一次回忆起某件事的时间，当作事情发生的时间。

In 0.6.3 a signed-in account holder can open a **known** topic and see the earliest and latest available messages. The app can render them without generating prose or spending model tokens. Both endpoints can say the same thing even when the person changed their mind twice.

## Wire a button to the account holder’s own records

Run this with Node.js 22.13+ and the installed package. This self-contained demonstration uses a temporary in-memory SQLite database and three fictional apps. A real installation needs a persistent path and a stable protected key. See [storage](sqlite.md) and [identity](agent.md).

```js
import {randomBytes} from "node:crypto";
import {openSQLiteStore} from "here-evidence-memory/sqlite";
import {createAgentMemory} from "here-evidence-memory/agent";

const store = openSQLiteStore({filename:":memory:",layout:"compact",key:randomBytes(32)});
try {
  const memory = createAgentMemory({store,clock:()=>Date.UTC(2026,11,10)});
  const app = product => memory.forProduct({
    tenantId:"fiction",userId:"musician",space:"personal",product
  });
  const planner=app("planner"), journal=app("journal"), companion=app("companion");
  // Fixture only. In production, obtain permission separately in each app.
  for(const p of [planner,journal,companion]) p.grant();
  const topic="practice-slot";
  const words="Keep Wednesday evenings free for violin practice.";
  for(const [product,month,text] of [
    [planner,0,words],
    [journal,4,"I need Wednesdays to take Mum to rehab. Practice is on hold."],
    [companion,10,words]
  ]) {
    product.remember({sessionId:"demo",turnId:String(month),at:Date.UTC(2026,month,4),factKey:topic,text});
  }

  let signedIn=true; // replace with a server check for this exact account and login
  const chat=planner.conversation(()=>signedIn);
  const view=chat.originals(topic,{which:"both",maxReads:8});
  if(view.action==="show") {
    const rows=view.read();
    if(rows) console.log(rows.map(row=>new Date(row.at).toISOString().slice(0,10)));
  }
  journal.revoke();
  console.log(view.read()===null); // the previously issued view is no longer live
  signedIn=false;
  chat.close();
} finally {store.close();}
```

- Bind the tenant, user, space and product on the server. Resolve a UI selection to a topic key the user is entitled to inspect. Keep identifiers outside model input. A shared phone suffix, cookie display name or generated guess is insufficient. Use a trusted link or [confirm one after checking both sources](agent.md).
- Call `chat.originals` only for an explicit view. One conversation handle belongs to one live account session. A new click or `receive` supersedes an outstanding result. Call `view.read()` immediately before sending to the same authenticated UI. After asynchronous work, check again. If it returns `null`, discard the response. Use private, non-cacheable transport and plain text rendering. Clear any existing display on a grant change, new turn or logout. Returning `null` cannot remove bytes already sent to a client.
- A failed login check closes the conversation even if the check throws. A failed delivery check retires the pending view or answer. Treat exceptions as no delivery, clear the display and revalidate the session before trying a new request. Use a synchronous, side-effect-free login check for this login generation and audience. It can run more than once. Sign-out, user switch and access changes must invalidate the host session even when the same account later logs in again.
- Call `receive` for regular conversation, including a refusal or correction. Avoid opening this viewer automatically on new messages. It takes an authorized topic, with no natural-language question or privacy flags to interpret. A private conversation should disable the control.
- The view provides `{product,at,text}` only. The date refers to the source message. `first` and `latest` are relative to available, authorized records in the requested products. A removal can reveal an earlier remaining statement. This control supplies no instruction to act and no claim that the latest words remain true.
- `which` defaults to `both`. Use `first` or `latest` for a single selection. If only one row exists, it appears once. A tie at a requested endpoint gives `clarify`. A tie at an unrequested date need not block a unique source. `products` can only restrict the approved set.
- `maxReads` defaults to 32 source reservations and `maxChars` to 2,400 UTF-16 code units of complete original text across the selection. A budget miss gives `refine` and no replacement quote. Narrow the scope or choose an appropriate budget. Missing evidence gives `empty`. Sign-out, a disabled product or a stale read gives `unavailable` or a null display. An invalid directory can throw. Stop and rebuild from authorized data after checking storage integrity.
- Do not use a view to authorise an action, supply a model prompt or infer consent. For an account timeline or a question about what changed, use [the full history flow](agent.md) with appropriate review and scope controls.

## Optional compact SQLite index

For a heavily reused topic, run `writer.indexHistory({endpoints:true})` on each **approved writer** separately after importing or adding many rows. This is a local rebuild of that product’s search directory. It costs time, storage and access to each permitted source during the build. A return of zero means no new directory was installed. Set `followUps:true` in the same call to retain follow-up indexing. Rebuilding without an option drops its acceleration. No database schema migration is needed.

For up to 128 frequent keys per product with at least four rows, the sealed directory includes keyed topic references, row pointers and dates, including witnesses for ties. No new copy of each message is made. Reading compares authorized dates across products, opens the selected originals and verifies their source binding. This uses the account’s existing grant checks and the encrypted directory’s existing trust assumptions. See [what the storage layer exposes](sqlite.md).

New rows on that topic are still scanned under the same budget. A newly appended message might predate everything previously seen. Deletion and relinking invalidate affected directories. Short or unindexed topics, clock rollback, custom filters, disabled indexes and older stores can require a bounded scan. In-memory and classic adapters support the viewer through their existing scan paths. An unsupported store cannot promise a hard read budget. Page-cache data, policy reads, metadata, work to build the index and time spent inside the host’s callbacks are outside the source counter.

## Reproduce

From the [0.6.3 source tree](https://github.com/joyozhang333-lgtm/here-evidence-memory/tree/v0.6.3), run

```sh
npm ci
npm run build
node --test test/originals.test.mjs test/originals-sqlite.test.mjs
node scripts/benchmark-originals.mjs --extended --repeat > originals.json
```

Three independent database files per condition on one Apple M2. Node.js 24.14.0 and SQLite 3.51.2. One or three products alternate writes of 1,000, 5,000 or 100,000 short synthetic Chinese practice notes. All have **one known topic**. Session IDs change every 25 turns. Each file is closed and reopened after building a normal search index and again after rebuilding with date pointers. Timings cover the SDK call and immediate display check. The authenticated session predicate is local. No model or network call takes place. These are local timings with an uncontrolled OS file cache, not disk-cold or production latency.

| Three writers | Before, warm p50 | First after reopen | With dates, warm p50 | With dates, warm p95 | Source reads |
|---:|---:|---:|---:|---:|---:|
| 1,000 | 5.662–5.970 ms | 0.302–0.467 ms | 0.164–0.192 ms | 0.170–0.270 ms | 1,000 → 2 |
| 5,000 | 27.213–29.401 ms | 0.390–0.494 ms | 0.171–0.181 ms | 0.188–0.205 ms | 5,000 → 2 |
| 100,000 | 572.366–622.189 ms | 2.081–4.961 ms | 0.181–0.190 ms | 0.202–0.212 ms | 100,000 → 2 |

The baseline raises `maxReads` to the full row count and times seven warm samples. At the same eight-read ceiling as the indexed view, it asks to refine. The indexed view is timed over 101 warm samples per run. The script checks the actual original dates, products and bodies on every read. A single latest lookup used one source in the indexed runs.

At 100,000 rows across three writers the full indexed rebuild took 1.570–1.799 seconds, separately from initial import. The sealed directory grew by 281–282 bytes, while file allocation grew by 4 KiB. Total files were 32.25–32.29 MB including encrypted bodies, the search directory and SQLite structures. Different messages, number of topics, session density, update patterns and page allocation change these results.

**Scope.** The model received zero tokens because the viewer made no inference call. Source rows still take storage, local time and bytes to display. Questions about causes, emotions or personal decisions need other evidence. For a different task see [retrieval quality](longmemeval.md) and [the model’s answer errors](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.2/docs/answer-checks.md).
