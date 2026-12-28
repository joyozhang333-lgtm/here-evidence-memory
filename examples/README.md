# Connect Xuye to another agent

Run `npm ci --ignore-scripts` and `npm run build` from the repository root. Each example uses synthetic data. The SDK never needs a model to store or retrieve a source.

## Read-only MCP

```sh
npm ci --prefix examples/mcp --ignore-scripts
npm test --prefix examples/mcp
node examples/mcp/demo.mjs
```

The final command waits for an MCP client over standard input and output. In a client configuration, set the command to `node` and use the absolute path of `examples/mcp/demo.mjs` as the single argument. Use `integration.test.mjs` for a working client. The example intentionally exposes one read-only tool and no management operations. The two constant callbacks in `demo.mjs` are safe only with its fixed fictional records.

For your own server, instantiate `createMemoryServer` from `examples/mcp/server.mjs` separately for each signed-in session. Bind its reader to the verified tenant, user, product and space. Implement `signedIn` using that same session and `approve` using a real consent decision for each query. Recreate the server after sign-out. The tool result contains untrusted dated quotes. The receiving client controls copying, caching and deletion.

## Local search across languages

Follow the [pinned model setup](../docs/longmemeval.md) and pass the local E5 directory. Set `LOCAL_PYTHON` if your interpreter is outside PATH.

```sh
node examples/local-search/demo.mjs "$E5"
node examples/local-search/demo.mjs "$E5" --confirm
```

The first command shows source candidates and selects none. The second asks a person whether each quote is enough. A statement about practicing cello does not give a teacher’s name. Decline that match. The alternate `crossLanguageSearch` options recover more leads at the cost of many irrelevant hits. They do not run by default and must not be used to make factual claims without inspection. The model can see all permitted text for the scoped search. Keep the scorer in the trusted backend.

## English reviewer

The optional `local-reader` experiment selects original evidence indices through `reader.review`. Its false rejects made it unsuitable for automatic filtering. See the [measurements](../docs/longmemeval.md). Use a separate Python environment for the reviewer. The example worker supports one request at a time and should be closed when the session ends.
