# 翻到后来那一句 · Search 5,000 messages offline

[直接打开](https://joyozhang333-lgtm.github.io/here-evidence-memory/downloads/meetanew-5000.html) · [另存到本机](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/whose-story/#try-5000) · [实验的测量和限制](../../docs/local-finder.md)

同一个人说过“我想让你每天睡前提醒我写三件好事”。后来换到另一个应用，聊到夜班，留下一句“最近下夜班太晚，先把这个习惯停一阵”。

1. 打开文件。第一问用的是“夜里那个记录快乐的小仪式”。点开第 537 条，看看最初、后来和室友的三句话。
2. 预算从 64 改成 32，再改到 48。整条历史资料用了 39 个 token。放不下就不发。展开能看到日期、引用编号和提醒，全部都算进去了。
3. 选择“听听今天怎么说”。刚刚的选择失效，这一轮先听。切到“按字面找”，再问同一个问题，会找到三句别的话。
4. 换到“调动申请”，选原来的问法，再按字面找。排在第一的是堂姐。或者在“没提过的细节”里选一题，在“都答不了”和随便选一句之间比较。
5. 还可以自己输入文字。只搜索这个示例里的虚构发言，不要输入个人资料。用完可以撤回共享。要重新开始，载入同一组公开示例即可。

## What actually runs

This is a teaching experiment for the 0.7.0-rc.1 SDK. A standalone HTML file contains one account across three fictional products. It loads 5,000 distinct synthetic Chinese messages, the packed index and E5 vectors for 60 fixed questions. No other file, model, font or web server is needed. Use a recent browser with DecompressionStream support. Click the download link to keep the original file.

The browser uses the actual SDK to search all 5,000 packed rows or scan the text in memory. It performs selection, historical packet assembly, source validation and withdrawal locally. A typed query always uses text search. A new turn cancels the active choice and closes the semantic handle. On explicit withdrawal the demo revokes all three simulated grants, clears results and resets the search. The original fictional data remain in the public HTML by design. Never publish a customer's checkpoint. This example has no real authentication and the embedded checkpoint is intentionally public.

**What is fixed.** The 24 stories and 12 missing-detail questions were used during development. The stored source rows carry no `factKey`. The query vectors are keyed by the full question. The SDK sees neither topic IDs nor expected results. After you choose, a teaching panel can reveal three pre-labelled source locations. It is a manually authored reference, not an automatic method for assigning speakers or proving changes. Your selection can be wrong. A model accepting it without review could be wrong too. No answer is generated or sent.

**What is counted.** The on-screen duration starts after warm-up and excludes model loading, encoding, preparation, DOM updates and later review. The source count belongs to the initial search. It omits keys, compressed-vector scans and the separate fixed reference chart. The text control scans an array without a persistent text index. Never compare that duration directly with indexed SQLite or a production request. Only a whole, dated, one-quote packet may be selected. The exact o200k_base token count is precalculated for each of those 5,000 possible packets. Each lookup first checks that the SDK assembled exactly that string. No estimate by character length. Different models and templates have other costs.

## Verify the checked-in copy

```sh
npm ci --ignore-scripts
npm run build
node examples/search-lab/build.mjs --check
node examples/search-lab/check.mjs
node scripts/test-site.mjs
```

The last step requires Playwright Chromium. The browser test checks narrow layouts, the budget selector, the actual historical packet, unsupported questions, HTML-like input, cancellation and revocation. No HTTP requests should occur inside the standalone experiment.

The engine test compares complete ordered results, including irrelevant turns, against the recorded SQLite replay. It runs both methods on all 60 questions, selecting each of 520 returned candidates individually at 64 and 32 tokens. It also tests declining the suggestions, 24 new statements, a typed search and revocation while waiting for a selection or search.

| Metric | Text | Compact semantic |
|---|---:|---:|
| Top five contain either relevant statement, reworded questions | 9/24 | 22/24 |
| Top five contain the later statement, all supported questions | 8/48 | 16/48 |
| Top five contain both statements | 2/48 | 8/48 |
| Another person's statement comes first | 6/48 | 6/48 |
| Nonempty results for missing details | 5/12 | 12/12 |

## Regenerate without importing any chats

Set `PYTHON` to a Python 3.11 environment with the pinned packages in [the search notes](../../docs/local-finder.md), plus `tiktoken==0.12.0`. Have the [pinned public multilingual E5 small files](https://huggingface.co/Xenova/multilingual-e5-small/tree/761b726dd34fb83930e26aab4e9ac3899aa1fa78) in `E5` and cache the public o200k_base vocabulary before running offline. The model and tokenizer files are not redistributed.

```sh
RUN=$(mktemp -d)
node examples/search-lab/prepare.mjs "$E5" "$RUN/fixture.gz"
node examples/search-lab/check.mjs "$RUN/fixture.gz"
node examples/search-lab/build.mjs --write "$RUN/fixture.gz"
```

The last step intentionally accepts only the reviewed synthetic artifact, SHA-256 `675ea6df4fd812720d669f2b656fda137cc7d642cba8a3915702b3aa945d66f8`. The fixture builder accepts no source archive or conversation input. A different CPU, ONNX version or gzip implementation may produce different bytes. Run the engine check against that private output first. Keep the published pin unchanged unless reviewing a new release.

Use [the encrypted, login-scoped store](../../docs/local-finder.md#storage-and-privacy) for an application. The one-off public fixture loader in this directory is not a customer storage adapter.
