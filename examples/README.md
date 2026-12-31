# Connect Timeply to another agent

Run `npm ci --ignore-scripts` and `npm run build` from the repository root. Each example uses synthetic data. The SDK never needs a model to store or retrieve a source.

Try `node examples/citations/adjacent.mjs` (Node 22.13+). It imports 5,000 fictional user messages across three products, closes SQLite, finds a phrase, verifies original order and tests what happens after a gap, withdrawal or sign-out. [Guide](../docs/quotes.md).

See the [two sides of a personal history search](my-story/README.md). It helped on one background and lost useful sources on other questions. This research example is separate from default retrieval.

[Can the same person remember two different occasions?](personal-search/README.md) Revisit a question with one optional detail. Keep the original leads visible, compare the dated quotes and let the person decline a connection. Includes the two [interactive stories](https://joyozhang333-lgtm.github.io/here-evidence-memory/continuity/#crosscheck) and a reproducible Chinese study.

[What happens on the next visit?](return-visit/README.md) On Node 24, run `node examples/return-visit/start.mjs`. Keeping a pair for next time requires a separate choice. Try the [three sharing options](https://joyozhang333-lgtm.github.io/here-evidence-memory/continuity/#return-visit), open either original from a second app, and remove the connection while the first viewer is still open.

[Which visit was it?](saved-search/README.md) On Node 24 run `node examples/saved-search/demo.mjs`. Search previously approved pairs with a phrase and choose a date before seeing any text. See [two visits to school](https://guichu.chat/timeply/continuity/#school-door) · [同一扇门，两次等待](https://guichu.chat/timeply/zh/continuity/#school-door).

[Who said it?](attribution/README.md) A mother’s guess, a father’s view, a direct reply and a private correction. Try [the four dates](https://guichu.chat/timeply/continuity/#who-said) · [这句话是谁说的？](https://guichu.chat/timeply/zh/continuity/#who-said) Run `node examples/attribution/demo.mjs` to stop a pending reply without storing the private follow-up.

## Connect one account across three products

Run `node examples/accounts/demo.mjs` on Node 24. It uses a temporary encrypted store and **simulated results** from a login service. Three different sign-ins resolve to a single verified internal ID. One private workspace and one work space stay separate. The example checks opt-in after a restart, exclusion of a different user, a new message canceling a pending reply and one app revoking its data. No account is actually linked. See [live corrections](../docs/agent.md#handle-a-correction-while-an-answer-is-being-written).

## Bring an existing archive

After building, run `node examples/import/demo.mjs` for a selective import and a trace with a user-confirmed topic. Run `node examples/import/backfill.mjs` on Node 24 for 5,000 unlabeled messages, an interrupted checkpoint, a fresh login and cross-product revocation on encrypted SQLite. Both demos use fictional inputs. The [import guide](../docs/import.md) describes the file tool, server permissions and resume rules.

## Read-only MCP

```sh
npm ci --prefix examples/mcp --ignore-scripts
npm test --prefix examples/mcp
node examples/mcp/demo.mjs
```

The final command waits for an MCP client over standard input and output. In a client configuration, set the command to `node` and use the absolute path of `examples/mcp/demo.mjs` as the single argument. Use `integration.test.mjs` for a working client. The example intentionally exposes one read-only tool and no management operations. The two constant callbacks in `demo.mjs` are safe only with its fixed fictional records.

For your own server, instantiate `createMemoryServer` from `examples/mcp/server.mjs` separately for each signed-in session. Bind its reader to the verified tenant, user, product and space. Implement `signedIn` using that same session and `approve` using a real consent decision for each query. Recreate the server after sign-out. The tool result contains untrusted dated quotes. The receiving client controls copying, caching and deletion.

The default tool response is a small text packet with numbered quotes. Stable identifiers remain on the host. Use `onSources(packet)` for a permission-checked citation view, `packetOptions` for a local tokenizer and byte budget, and `maxReads` for the row allowance (512 by default). The optional legacy `includeSourceIds:true` output exposes raw identifiers and more text. Only enable it for an authorized client.

## Local search across languages

Follow the [pinned model setup](../docs/longmemeval.md) and pass the local E5 directory. Set `LOCAL_PYTHON` if your interpreter is outside PATH.

```sh
node examples/local-search/demo.mjs "$E5"
node examples/local-search/demo.mjs "$E5" --confirm
```

The first command shows source candidates and selects none. The second asks a person whether each quote is enough. A statement about practicing cello does not give a teacher’s name. Decline that match. The alternate `crossLanguageSearch` options recover more leads at the cost of many irrelevant hits. They do not run by default and must not be used to make factual claims without inspection. The model can see all permitted text for the scoped search. Keep the scorer in the trusted backend. To score only the strongest lexical leads, pass `rerankLimit:16` to `findSessionsAsync`. This can miss paraphrases. See the [support experiment](support/README.md) for a separate test of when to withhold a result.

## English reviewer

The optional `local-reader` experiment selects original evidence indices through `reader.review`. Its false rejects made it unsuitable for automatic filtering. See the [measurements](../docs/longmemeval.md). Use a separate Python environment for the reviewer. The example worker supports one request at a time and should be closed when the session ends.
