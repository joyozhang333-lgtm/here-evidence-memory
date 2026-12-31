# 那次，我跟进去了吗？ · Which visit was it?

[中文互动案例](https://guichu.chat/timeply/zh/continuity/#school-door) · [English example](https://guichu.chat/timeply/continuity/#school-door) · [Storage and consent](../return-visit/README.md) · [Protocol](PROTOCOL.md)

九月，女儿想换座位。妈妈坐在走廊等。门开了，女儿伸出一只手，两个人一起走进办公室。这次是女儿自己说完了想坐哪儿。

三月，女儿不想再领读。路上还在请妈妈一定陪她进去。到了办公室门口，她松开了妈妈的手，让妈妈在外面坐一会儿。

只问「女儿找班主任那次，我跟进去了吗」，两段真实感很强的回忆能给出相反的答案。还要再分清一个问题。牵手这个动作，能不能证明女儿当时已经原谅了妈妈？这两段话里没有答案。

[下一步，辨认是谁说的](../attribution/README.md) · [Try a different ending](https://guichu.chat/timeply/continuity/#who-said)

## 先在自己的电脑上试

下列操作只用虚构数据。Node 24，从仓库根目录运行。前两步安装依赖并构建。后两步无需联网、模型或 API 密钥。

```sh
npm ci --ignore-scripts
npm run build
node examples/saved-search/demo.mjs
node --test test/saved-search.test.mjs
```

1. 脚本把 144 组虚构记录交给 SDK 预检。两组含保留范围限制，整组跳过。其余 142 组模拟本人分别同意，保存在临时加密 SQLite 文件里。关闭数据库后，从另一个获准的产品重新登录。
2. 另行同意在这批记录里搜索。查「班主任」返回两组日期。查「调座位」只剩九月，查「领读」只剩三月。查「已经原谅了」，没有这个字面片段。字面找不到也不能说明她没有原谅妈妈。
3. 先让本人选日期，再展示原话。即使只剩一次，程序也不替人点开。另一台设备解除关联后，旧的展示凭据立即失效。脚本会关闭工作区并清理临时数据库。

如果已知其中一句的来源地址，直接使用 [fromSource](../return-visit/README.md) 打开两条原话。下面的方法适用于本人想找旧事却想不起具体日期的情况。它需要先读入获准的范围，准备成本按组数增长。

## Integration with a private host

This is an optional Node example on the preview SDK. The subject of the data must be the person requesting the search. The host verifies identity, the live login, product grants, access to both messages and the exact set the person wants to review. The list of confidential slots comes from earlier, separate `keep` approvals on the [encrypted shelf](../return-visit/shelf.mjs). Keep those handles and subsequent choices server-side. The assistant, imported chats, URL parameters and model tools must never supply them.

```js
import {savedSearch} from "./examples/saved-search/search.mjs"

const search = savedSearch({shelf, session: verifiedLogin})
try {
  const result = await search.prepare(approvedSlots, {
    maxReads: 2 * approvedSlots.length,
    approve: askToReviewThisSet
  })
  if (result.state === "ready") {
    const options = await search.find({fragment: "班主任"})
    // Display both UTC dates and both source apps for each choice.
    // Return the chosen element from the fresh array, or null to stop.
    if (options.state === "options") {
      const selected = await search.choose(options, askWhichDates)
      const quotes = selected.read()
      if (quotes) renderForOwnerOnly(quotes)
    }
  }
} finally {
  search.close()
}
```

- `session` has the same trusted fields as `shelf.forLogin`. `isActive` must be synchronous, bound to this specific session and person, and check any additional host policies. Obtain explicit review permission for a fixed list and separately disclose whether a local encoder will see its contents. Do not feed ambient chat into this interface.
- The viewer accepts at most 192 pairs for up to five minutes by default, configurable up to fifteen. It holds authorized receipts in process, including the original words. A search stores no extra file, second history, generated label or permanent profile. A literal fragment of 2 or more characters must occur within one message. Spelling and case matter. When the exact filter gives no results, the viewer never falls back to an approximate match.
- `find` can return `none`, `refine`, `unavailable` or `options`. Only `options.read()` can produce the candidate dates and products. A result with indistinguishable UTC dates and origin apps or too many literal matches needs a narrower query. If the encoder returns a tie at the cutoff, the viewer also stops. A wider host list requires a separate explicit selection. Approval of the current selection does not authorize a search of newly saved items.
- Revalidate all selected receipts, including losing candidates, at display and choice boundaries. New source messages, login expiry, lost permissions and changes to an included link can retire the viewer. Avoid concurrent operations. Keep the host’s own deletion, distributed authorization and backup checks. Close on navigation, logout or revocation, clear any copies of text and dates already rendered, and stop unattended workers. A local check cannot recall a response already delivered or guarantee atomic cross-database reads.
- If `createEncoder` is supplied, the viewer uses one dedicated local [BGE worker](../compact-search/encoder.mjs). Pass `() => openEncoder({directory, python, model: "bge-zh"})`. This opt-in path accepts `{question}` or `{question, fragment}`, ranks eligible pairs by the normalized sum of two embeddings quantized to signed bytes, and offers up to three candidates. It cannot establish whether the question has an answer. Embeddings and timestamps are private data. Do not send them to another party.

## What changed in the measured example?

In the [142-pair SDK run](session.json), the lightweight local model put the requested episode first in **22 of 24** direct questions and **17 of 24** indirect ones. A top-three date list contained it in **24** and **19** cases. On 12 deliberately ambiguous questions the first two suggestions covered both alternatives 12 times. All 24 unsupported questions still got related suggestions. None of these metrics measure answer quality. The on-page example uses the literal search results. Its later update runs against a local synthetic SDK instance. All replies are written examples.

The [separate 144-pair offline experiment](observed.json) uses all public fictional texts as a mathematical ranking task, including the two skipped by the SDK. This optimistic control assumes correct prior pairing. Each of the 12 situations has two episodes. We compared [BGE](https://huggingface.co/BAAI/bge-small-zh-v1.5) with [Qwen3-Embedding](https://huggingface.co/Qwen/Qwen3-Embedding-0.6B/tree/97b0c614be4d77ee51c0cef4e5f07c00f9eb65b3) and [Qwen3-Reranker](https://huggingface.co/Qwen/Qwen3-Reranker-0.6B/tree/e61197ed45024b0ed8a2d74b80b4d909f1255473). This is a small local test on synthetic Chinese stories developed by the same author. It does not rank vendors.

| Method on new episodes | Direct, correct first / offered | Indirect, correct first / offered | Both possible events offered out of 12 | Any offer when detail absent out of 24 | Any offer with both events removed out of 24 |
| --- | ---: | ---: | ---: | ---: | ---: |
| BGE mean | 22 / 24 | 17 / 19 | 12 | 24 | 24 |
| Qwen joined pair | 22 / 24 | 19 / 22 | 11 | 24 | 24 |
| Qwen signs | 22 / 24 | 18 / 21 | 11 | 24 | 24 |
| Rerank the three sign candidates | 24 / 24 | 16 / 21 | 11 | 24 | 24 |
| Keep positive differences | 24 / 24 | 13 / 14 | 11 | 8 | 3 |
| Require a difference over two | 24 / 24 | 11 / 12 | 11 | 7 | 0 |

The first two columns show two counts each, both out of 24. A correct offer can coexist with another episode. Even strict filtering offered a rival or unrelated suggestion in some cases. The strict test dropped every suggestion on missing-source controls but still suggested something seven times when an associated episode existed and the specific detail was missing. That distinction matters in a conversation. The SDK example keeps selection with the owner. Neither Qwen model is part of its runtime.

The Qwen sign matrix alone used 18,432 bytes versus 589,824 for 32-bit numbers. The separate verifier processed 612 question-pair inputs totaling 97,306 local tokens. This cost and lost indirect matches informed the lighter example. The full report also includes the prior 24 topics, questions about another episode, ordering, thresholds and omitted-source controls. An initial implementation accidentally omitted the embedding tokenizer's terminal marker. The adapter now requires the pinned model's end marker. Only corrected runs appear in the table.

## Time and space

[Local samples](timing.json) on Apple M2 and Node 24.15.0. Preparing 142 selected pairs opened 284 original statements. A single literal setup took 88 ms. An independent setup with the local encoder took 1.55 s, encoding each short statement once. Its packed vectors used 72,704 bytes plus scales, runtime objects, receipts and the model. No weights or index are embedded in this repository.

After preparation we ran 21 repetitions of a single fictional owner search per mode. The median time to the date list was 24.8 ms for an exact fragment and 40.8 ms for a semantic question. Choosing and validating the originals took a further 36.9 and 36.6 ms respectively. Checks reuse in-process receipts and access the underlying stores for validity. The measurements exclude initial seeding, human interaction, network, real authentication, rendering and response generation. Literal search calls no model. Encoded search makes one local query embedding. These small search measurements are distinct from [reopening an already known pair](../return-visit/README.md).

## Reproducing the optional comparisons

Follow the [pinned BGE setup](../../docs/compact-zh.md#reproduce) for `BGE` and `BGE_PYTHON`. For the separate Qwen comparison on Apple silicon, point `EMBEDDING` and `RERANKER` at the pinned local directories linked above. Each needs its original config, tokenizer, tokenizer config and safetensors weights. The scripts verify the files locally. The measured Python 3.11 environment used MLX 0.33.0, mlx-lm 0.32.2, numpy 2.4.6 and tokenizers 0.23.3. The BGE interpreter is separate.

```sh
node examples/saved-search/demo.mjs --timing
PYTHON="$BGE_PYTHON" node examples/saved-search/demo.mjs "$BGE" --timing
export BGE_PYTHON
python3 examples/saved-search/study.py "$BGE" "$EMBEDDING" "$RERANKER" "$NEW_OUTPUT_JSON"
```

Use a new filename for the aggregate JSON. Compare `trials` and `counts` separately from timing. Exact numeric ranks may vary across hardware and batches. See the [protocol](PROTOCOL.md).
