<a href="https://joyozhang333-lgtm.github.io/here-evidence-memory/"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://joyozhang333-lgtm.github.io/here-evidence-memory/brand/reverse.svg">
  <img src="https://joyozhang333-lgtm.github.io/here-evidence-memory/brand/xuye.svg" width="192" alt="续页 Xuye">
</picture></a>

# Xuye 续页 · Long-term memory for AI agents

A person moves piano practice from 8 pm to 7 am. A week later, another agent hears “The usual time tomorrow?” Xuye retrieves both conversations with sources. The agent can ask, “Still 7 am?” Both apps need permission from the same person.

[Try the live demo](https://joyozhang333-lgtm.github.io/here-evidence-memory/) · [简体中文](README.zh-CN.md) · [Agent API](docs/agent.md) · [Encrypted SQLite](docs/sqlite.md) · [Benchmark](docs/benchmark.md) · [MIT](LICENSE) · [Brand kit](https://joyozhang333-lgtm.github.io/here-evidence-memory/brand/)

The SDK runs locally with zero runtime dependencies. English and Chinese retrieval work without an API key, a vector database or an LLM. Supply a local similarity score to combine semantic and lexical matches. The library never makes a network request.

## Try a correction, account switch or withdrawal

[AI counseling](https://joyozhang333-lgtm.github.io/here-evidence-memory/use-cases/counseling/) · [Companionship](https://joyozhang333-lgtm.github.io/here-evidence-memory/use-cases/companion/) · [Venting](https://joyozhang333-lgtm.github.io/here-evidence-memory/use-cases/listening/) · [Personal agents](https://joyozhang333-lgtm.github.io/here-evidence-memory/use-cases/personal-agent/)

Explore 12 fictional examples. [Compare six alternatives](https://joyozhang333-lgtm.github.io/here-evidence-memory/compare/) for source retrieval, fact extraction and temporal graphs.

[Replay a miss](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/#paraphrase). On 32 bilingual questions, the same SDK found the intended quote in the top three 12 times with a 20-record window and 24 times with all authorized history. Eight questions still missed. This measures retrieval on synthetic data.

An enabled app can read existing authorized entries in its space by default. Separate spaces by audience, write only what the person chose and verify login and consent when switching accounts.

## Install

Use Node.js 20+ for the SDK. The optional SQLite adapter needs Node.js 22.13+ with built-in SQLite. The GitHub release includes an installable package and checksums.

```sh
npm install https://github.com/joyozhang333-lgtm/here-evidence-memory/releases/download/v0.5.1/here-evidence-memory-0.5.1.tgz
```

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

## Choose an entry point

| Import | What it does |
| --- | --- |
| `here-evidence-memory/agent` | Cross-session recall, opt-in sharing, corrections, source deletion and generation checks. ESM or CommonJS. |
| `here-evidence-memory/sqlite` | Optional single-host adapter with encrypted records and transactional permission checks. ESM. |
| `here-evidence-memory` | Existing stateless retrieval, session adapters, quote verification and claim verification corpus. [Original API guide in Chinese](docs/evidence.zh-CN.md). |
| `here-evidence-memory/browser` | Standalone IIFE for the original evidence API. The agent ESM bundle also runs in the browser. |

## Keep a decision separate from its outcome

[Ask three questions about the same conversation](https://joyozhang333-lgtm.github.io/here-evidence-memory/#timeline). With v0.5.1, `trace` and `brief` accept `questionKind` to restrict how a report can be used. Ask for `"outcome"` when checking whether someone followed through. A fresh decision alone cannot establish that.

“I decided to give a talk next month” establishes a plan. Only the person can say whether they went or how it felt.

- Use `findSessions` to locate earlier conversations. Search returns leads that an agent still needs to verify.
- Use `trace` for a single subject and `brief` for several. Each excerpt retains its date and exact location. Feelings and self-descriptions remain dated observations.
- Recheck the login and the receipt before and after generation. An owner can link or unlink earlier turns, delete one source or erase linked records about a subject. Skip both reads and writes in private sessions.

```js
// Continuing the example above. The tutor still has permission.
tutor.remember({sessionId:"a", turnId:"1", at:Date.parse("2026-03-12"),
  factKey:"stage", text:"I get nervous on stage. I'll skip this talk."});
tutor.remember({sessionId:"b", turnId:"2", at:Date.parse("2026-09-18"),
  factKey:"stage", text:"I decided to give a ten-minute talk next month."});
const timeline = tutor.trace("speaking", {topic:"stage", freshForMs:0});
if (tutor.isCurrent(timeline)) {
  const data = tutor.context(timeline, "en"); // untrusted evidence
}
```

[Follow an earlier conversation](https://joyozhang333-lgtm.github.io/here-evidence-memory/how-it-works/) · [Connect another agent over MCP](https://joyozhang333-lgtm.github.io/here-evidence-memory/mcp/) · [How the ranker learns](https://joyozhang333-lgtm.github.io/here-evidence-memory/learning/)

The npm package identifier and repository remain `here-evidence-memory`. Install the release tarball above.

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
