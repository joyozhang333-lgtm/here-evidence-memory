<a href="https://joyozhang333-lgtm.github.io/here-evidence-memory/"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://joyozhang333-lgtm.github.io/here-evidence-memory/brand/reverse.svg">
  <img src="https://joyozhang333-lgtm.github.io/here-evidence-memory/brand/timeply.svg" width="192" alt="忆序 Timeply">
</picture></a>

# Timeply 忆序 · Long-term memory for AI agents

**Give your agent long-term memory.** “I handed back the keys today.” In February the user said that keeping the repair shop open made Dad feel close. In June came a decision to let the lease expire. By October the workbench was home. The user and their daughter had fixed their first alarm clock together.

Timeply retrieves the original words, dates and sources. Only the person can say whether handing over those keys felt like loss, relief or both. Try this fictional story across two approved sources and a third assistant.

**[“I said yes again. Did I waste a year?”](https://joyozhang333-lgtm.github.io/here-evidence-memory/continuity/)** In January she wanted to say no. In April she asked for time to choose. By October she said yes again, after checking her calendar. What would a coach ask today?

[**Was that the time I went in with her?**](https://guichu.chat/timeply/continuity/#school-door) · [两次谈话，同一扇门](https://guichu.chat/timeply/zh/continuity/#school-door) · [Run the owner-only search example](examples/saved-search/README.md)

**[0.7.0-rc.4 preview](docs/continuity.md)** · [Offline kit](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/preview/0.7.0-rc.4/timeply-continuity.zip) · [Reproduce the measurements](examples/continuity/README.md)

- Follow a connection the account holder confirmed earlier. In one synthetic Chinese set, 17/48 searches found both statements in five leads. With confirmed links, 42/48 recovered the pair. Ten of 24 unsupported questions still surfaced candidates. Show candidates for review.
- Check the sources behind an earlier plan before sending a draft. A changed source, new message or revoked grant can stop the check.
- Give a private archive its own space. With on-request recall, everyday messages leave it closed. The user can still open the original.

[Try the demo offline](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/timeply-en.html) · Save the single HTML file and open it in a desktop browser. Search 5,000 fictional messages, withdraw the October quote, then check what the agent can still say. No registration or model key.

[I agreed to host the party. Did I get on stage?](https://joyozhang333-lgtm.github.io/here-evidence-memory/import/) Pick the first three lines. Search for “party”. Open the other selection in the same chat to see what the search missed. [Download 0.7.0-rc.3 and replay 5,000 incremental writes](docs/growth.md)

[**Which habit did I pause?**](https://joyozhang333-lgtm.github.io/here-evidence-memory/tonight/) Choose an original message, sign back into a different app, then revoke one source. On 48 questions about fictional Chinese messages, local search put both sides of a change in the first five 13 times. Opening a correctly linked story retrieved all 24 pairs. [Try the candidate SDK, see input costs and reproduce the misses](docs/compact-zh.md).

[Whose transfer was approved?](https://joyozhang333-lgtm.github.io/here-evidence-memory/whose-story/) A cousin came first in a real search of fictional messages. [Run the offline check and try a read-only picker](https://github.com/joyozhang333-lgtm/here-evidence-memory/tree/codex/initial-release/examples/which-story).

[Try one account across three apps](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.4/examples/accounts/demo.mjs) · [Stop an unfinished reply](docs/agent.md#handle-a-correction-while-an-answer-is-being-written)

[Run the 5,000-turn story](https://joyozhang333-lgtm.github.io/here-evidence-memory/#sources) · [Import past chats](docs/import.md) · [Bound time, space and tokens](docs/cost.md)

[Try the live demo](https://joyozhang333-lgtm.github.io/here-evidence-memory/) · [简体中文](README.zh-CN.md) · [Agent API](docs/agent.md) · [Encrypted SQLite](docs/sqlite.md) · [Benchmark](docs/benchmark.md) · [MIT](LICENSE) · [Brand kit](https://joyozhang333-lgtm.github.io/here-evidence-memory/brand/)

The SDK runs locally with zero runtime dependencies. English and Chinese retrieval work without an API key, a vector database or an LLM. Supply a local similarity score to combine semantic and lexical matches. The library never makes a network request.

[Two letters, in opposite directions](https://joyozhang333-lgtm.github.io/here-evidence-memory/whose-story/#letters) · [Try the optional local finder](docs/local-finder.md). The 0.7.0-rc.3 source includes a bounded local semantic search. It helped some paraphrases but returned unsupported leads and lost coverage in a native Chinese benchmark. The stable archive remains 0.6.4.

[![Try a 5,000-turn search in your browser](https://joyozhang333-lgtm.github.io/here-evidence-memory/brand/axis.webp)](https://joyozhang333-lgtm.github.io/here-evidence-memory/)

## Open the original words without a model

[What happened between two Wednesdays?](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/#originals) The same sentence in January and November hides a break in May. A signed-in person can open a known topic, check both dates and withdraw a journal’s access. To ask what happened in between, open the intervening history.

With 100,000 short messages on one confirmed topic across three fictional apps, the optional SQLite date index selected **two originals**, or **one** for the latest alone. The direct viewer made no model request. First lookup after reopen took 2.08–4.96 ms on an Apple M2, excluding index construction. [Code, costs and limits](docs/originals.md).

## “Did I go to the woodwork class I signed up for?”

You mentioned making a desk for your daughter. The next message said “I stood outside the door for a while that day. I never went in.” [Find the desk in 5,000 messages](https://joyozhang333-lgtm.github.io/here-evidence-memory/import/#desk). Try removing a message, then add “I did go back.” Watch which words the agent can use each time.

`findQuotes` looks for a few words together in one original. `reviewAdjacent` checks the source order before offering two messages together. If the search is too broad, ask for one more detail. [Run the example](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.4/examples/citations/adjacent.mjs) · [Integrate it](docs/quotes.md) · [See where lookup still misses](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/#clues)

## Try a correction, account switch or withdrawal

[AI counseling](https://joyozhang333-lgtm.github.io/here-evidence-memory/use-cases/counseling/) · [Companionship](https://joyozhang333-lgtm.github.io/here-evidence-memory/use-cases/companion/) · [Venting](https://joyozhang333-lgtm.github.io/here-evidence-memory/use-cases/listening/) · [Personal agents](https://joyozhang333-lgtm.github.io/here-evidence-memory/use-cases/personal-agent/)

Explore 12 fictional examples. [Compare six alternatives](https://joyozhang333-lgtm.github.io/here-evidence-memory/compare/) for source retrieval, fact extraction and temporal graphs.

[Compare the same messages at 64, 128 and 256 tokens](https://joyozhang333-lgtm.github.io/here-evidence-memory/compare/#same-history). Fitted Timeply found all required conversations on 337/365 English questions. At 64 tokens Mem0 kept a labeled quote on 126/321 and fitted Timeply on 122/321. All five setups returned leads for all 23 unsupported English questions. [Method, limits and paired results](docs/source-comparison.md).

[Replay a miss](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/#paraphrase). On 32 bilingual questions, the same SDK found the intended quote in the top three 12 times with a 20-record window and 24 times with all authorized history. Eight questions still missed. This measures retrieval on synthetic data.

An enabled app can read existing authorized entries in its space by default. Separate spaces by audience, write only what the person chose and verify login and consent when switching accounts.

## “Is Saturday’s class still on?”

“I signed up.” Days later came another message. “I wanted to go on Saturday. The class was canceled today.” A reminder based on the first sentence alone would send the person to a canceled class.

Use `turnsPerSession:2` to look for another matching lead from the same chat. Check the entire message with `review`. If the next message shares no words, [review the pair](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/#gift) with `reviewNext`. Resolve numbered references on the host with `cite(packet, [1])`. If a linked update cannot fit, the earlier decision cannot take its place. Confirm the meaning separately.

[Run the class example](examples/citations/demo.mjs) · [Compare 128–512 tokens](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/#quote-budget) · [Verify references](docs/agent.md#check-the-source-behind-a-reference)

## Install

Previously MeetAnew (知今). The repository, package name `here-evidence-memory` and existing releases are unchanged.

Use Node.js 20+ for the SDK. The optional SQLite adapter needs Node.js 22.13+ with built-in SQLite. The GitHub release includes an installable package and checksums.

```sh
npm install https://github.com/joyozhang333-lgtm/here-evidence-memory/releases/download/v0.6.4/here-evidence-memory-0.6.4.tgz
```

[Alternative installation URL](https://joyozhang333-lgtm.github.io/here-evidence-memory/guide/#alternate) · [Timeply integration guide (8-page PDF)](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/timeply-en.pdf) · [SHA-256](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/timeply-start.sha256)

[Download the starter ZIP](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/timeply-start.zip). Extract it, enter `timeply-start` and run `node start.mjs --en` on Node.js 24. Import 5,000 fictional messages, close SQLite, sign into a third app and withdraw October. Identity and approval use simulated decisions. [Measurements and limits](https://github.com/joyozhang333-lgtm/here-evidence-memory/tree/codex/initial-release/examples/quickstart)

## Share memory across apps

This example uses an in-memory store and fictional users. In an application, derive identity from verified sessions and call each grant only in response to the user's choice in that product.

```js
import { createAgentMemory } from "here-evidence-memory/agent";

const memory = createAgentMemory();
const user = { tenantId: "demo", userId: "member-42", space: "personal" };
const planner = memory.forProduct({ ...user, product: "planner" });
const tutor = memory.forProduct({ ...user, product: "tutor" });
planner.grant();
tutor.grant();

const turn = planner.beginTurn();
turn.commit({
  sessionId: "spring", turnId: "first",
  text: "I moved to Hangzhou.", factKey: "home",
});
const result = tutor.recall("Where do I live now?");
const quote = tutor.isCurrent(result) ? result.evidence[0]?.text : undefined; // I moved to Hangzhou.

planner.revoke();
console.log(tutor.isCurrent(result)); // false
console.log(tutor.recall("Where do I live now?").evidence.length); // 0
```

**For continuity across logins and restarts**, run the SDK in a trusted service and [open an encrypted SQLite store](docs/sqlite.md). Reuse the same tenant, user and space when creating fresh handles. Login and account linking belong to your application. Keep the store, owner-level erasure and permission controls out of the model's tool list.

A person can ask the agent to just listen. `chat.receive(text, {listenOnly:true})` retires any pending reply and skips storage reads for that turn. Private mode still takes precedence. The host controls storage, logs and other tools.

## Choose an entry point

| Import | What it does |
| --- | --- |
| `here-evidence-memory/agent` | Cross-session recall, opt-in sharing, corrections, source deletion and generation checks. ESM or CommonJS. |
| `here-evidence-memory/sqlite` | Optional single-host adapter with encrypted records and transactional permission checks. ESM. |
| `here-evidence-memory` | Existing stateless retrieval, session adapters, quote verification and claim verification corpus. [Original API guide in Chinese](docs/evidence.zh-CN.md). |
| `here-evidence-memory/browser` | Standalone IIFE for the original evidence API. The agent ESM bundle also runs in the browser. |

## Keep a decision separate from its outcome

[Ask three questions about the same conversation](https://joyozhang333-lgtm.github.io/here-evidence-memory/#timeline). With v0.6.4, `trace` and `brief` accept `questionKind` to restrict how a report can be used. Ask for `"outcome"` when checking whether someone followed through. A fresh decision alone cannot establish that.

“I decided to give a talk next month” establishes a plan. Only the person can say whether they went or how it felt.

- Use `findSessions` to locate earlier conversations. Search returns leads that an agent still needs to verify.
- Use `trace` for a single subject and `brief` for several. Each excerpt retains its date and exact location. Feelings and self-descriptions remain dated observations.
- Recheck the login and the receipt before and after generation. An owner can link or unlink earlier turns, delete one source or erase linked records about a subject. Skip both reads and writes in private sessions.

```js
// A separate fictional space, using the memory instance above.
const book = memory.forProduct({ ...user, space: "club", product: "tutor" });
book.grant();
const preview = book.previewImport([
  {sessionId:"a", turnId:"1", role:"user", at:"2025-03-12T01:00:00Z",
   text:"I get nervous on stage. I will skip this talk."},
  {sessionId:"b", turnId:"2", role:"user", at:"2025-09-18T03:00:00Z",
   text:"I decided to give a ten-minute talk next month."}
], {topicFor: () => "stage"}); // The person confirmed these belong together.
book.commitImport(preview, [0, 1]);
const timeline = book.trace("speaking", {topic:"stage", freshForMs:0});
const packet = book.packet(timeline, {language:"en", maxBytes:512});
if (book.isCurrent(packet)) console.log(packet.text);
```

[Follow an earlier conversation](https://joyozhang333-lgtm.github.io/here-evidence-memory/how-it-works/) · [Connect another agent over MCP](https://joyozhang333-lgtm.github.io/here-evidence-memory/mcp/) · [How the ranker learns](https://joyozhang333-lgtm.github.io/here-evidence-memory/learning/)

The npm package identifier and repository remain `here-evidence-memory`. Install the release tarball above.

## Migrate history and connect other agents

- Review messages or use `importPages` for an approved snapshot. Adapters accept selected JSON / JSONL, ChatGPT, Claude, Codex and Claude Code text formats. [Try the offline preview](https://joyozhang333-lgtm.github.io/here-evidence-memory/import/).
- `trail` follows distinctive phrases without a topic key. When several keys fit, ask which one. `screen` can require important details in a single source. Matching words alone cannot prove an event occurred.
- [Try Codex or Claude Code](https://joyozhang333-lgtm.github.io/here-evidence-memory/mcp/). The MCP example sends one compact text payload by default. Identity and origin IDs stay in the application.
- [Measurements and conditions](docs/cost.md) include 100,000 short synthetic turns in 27.23 MB with encrypted compact SQLite and an index. Three dated English quotes with instructions went from 262 tokens to 99 in one example. Broad searches and additional verification can take longer.

## Ask for the right moment

A writer first asked for proof copies at North Street and later switched to South Lane. Ask “Where did I **first** want them?” and the answer needs the original request. For “Where do I want them **now**?” it needs the correction. If the writer is still choosing a replacement, ask before acting.

[Try all four states](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/#answer-check) · [Select a dated quote](examples/citations/when.mjs) · [Reproduce the local reading test](docs/answer-checks.md)

In a 5,000-turn fictional reading test with a known topic, a local 1.7B model chose the correct answer with the required source for 16 of 24 answerable English questions on the first evaluation. The other 16 questions tested insufficient evidence or withdrawal. We publish the initial misses and the subsequent same-case replay separately.

## What the tests cover

On 365 supported English LongMemEval-S questions, previous retrieval found all supporting sessions in five results for 291. Local session search found 317 and the optional fitted E5 setup found 337. All three returned leads for all 23 unsupported questions. [Reproduce the tests, including a 100,000-turn restart](docs/longmemeval.md).

In a synthetic three-app fixture, the expected source ranked first for 9 of 9 questions at 1,000 turns and 14 of 14 at 5,000 and 20,000 turns. Three absent or superseded terms returned no results at each checkpoint. [Reproduce the experiment](docs/benchmark.md) to inspect the prompts, distractors and limits. This measures source retrieval on a small fixed set. It gives no guarantee about the factual accuracy of a model's reply.

## Build and verify

```sh
npm ci --ignore-scripts
npm run check
npm test
npm run benchmark -- --sqlite --extended
PLAYWRIGHT_BROWSERS_PATH="$PWD/node_modules/.cache/ms-playwright" npx playwright install --only-shell chromium
npm run test:package
npm run test:site
npm pack
```

The browser tests exercise the installed package and both live-demo languages locally. SQLite reads and ranks the authorized history synchronously. Consider a worker for long histories. Use a dedicated service with a reviewed storage implementation for distributed deployments. See [security boundaries](SECURITY.md) before using personal data. Report issues with synthetic examples only.
