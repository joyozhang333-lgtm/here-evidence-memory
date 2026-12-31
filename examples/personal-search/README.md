# 两束花，怎么分清哪一束？ · When two occasions sound alike

[切换线索，回看五条原话](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/continuity/#crosscheck) · [Try the English replay](https://joyozhang333-lgtm.github.io/here-evidence-memory/continuity/#crosscheck) · [方法](PROTOCOL.md) · [复核流程](RECHECK.md) · [完整结果](observed.json) · [耗时和 token](cost.json)

她问，分开后第一个生日，还像以前那样给他送花了吗？

最先找到一句“我想照旧给他订一束白桔梗”。想送和送到了，差了一步。再想起一张空白的卡片，第三条结果里真的有他收到的那束白桔梗。细看才发现，那是结婚纪念日。

另一条线索是“我记得有个客户问起过”。这次第四条有了下文。

> 送达地址填到一半，我换成自己的办公室。那天下午客户问花是谁送的，我说我自己。

现在才有理由问她，改地址那次是他的生日吗？即便她确认是同一次，谁也不能替她解释那天的心情。第二个故事里，今年说起去年读完的信，也不能证明今年的信已经拆开。

## 一个重要的选择

一个人可能在今天纠正一段旧事，也可能只是给出一条记不太清的线索。在前一种情况下，新话应该打断待发送的回应。在后一种情况下，应用可以问“你还记得当时有谁在场，或者手边有件什么东西吗？”允许跳过。找回新句子时，让人看见它是怎么找到的。相似、重复出现、时间更近，都不能单独证明两段话说的是同一件事。

这份示例使用预览版 SDK 的公开接口。限定在用户主动查阅自己过往经历的场景。只读，不自动回答。它不改变默认排序，不训练个人画像，也不会持久记录这次选择。普通聊天、他人经历和跨产品权限需要分别处理。

[下一次登录](../return-visit/README.md) 的独立示例增加了第二次选择。经本人明确许可，才保留这两条来源的关联。只准日记回看时，个人助手不能通过它调取原话。

## Results on previously unlinked messages

An explicit review of one's own history. Each group contains 24 fictional situations, two questions per situation and 5,000 messages. Each lookup returns at most five leads, one per product session. A hit means **both** the earlier and later statement appeared. A clean hit also excludes the competing episode from all five results. The same stories appear twice with different backgrounds. Never add these samples together as independent observations.

| 48 questions per row | Original search | Adjusted search | Gained / lost | Clean before → after | Competing episode first before → after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Prior stories, repeated | 19 | 21 | 5 / 3 | 4 → 9 | 1 → 0 |
| Prior stories, mixed | 17 | 23 | 7 / 1 | 3 → 10 | 0 → 0 |
| Similar events, repeated | 16 | 15 | 1 / 2 | 1 → 2 | 6 → 3 |
| Similar events, mixed | 14 | 17 | 4 / 1 | 2 → 5 | 3 → 2 |

Original search uses `diversify` and `preferSpeaker` with 12 source reads. The prior stories reproduce the [earlier rankings](../continuity/observed.json) exactly. The two similar-event groups use [24 new situations](cases.json). Twelve contain another episode from the same person. Twelve include another actor. Each background also includes 24 unsupported questions. All 24 still produced leads in every group. A search result alone does not establish that the question is answerable. Incorrectly using the adjustment on questions about the competing episode reduced top-one retrieval from 23 to 22 in the new mixed group. Keep this control out of general search.

### A second look with a detail supplied by the person

The following experiments reuse the 24 new situations. Each row has 48 queries. The detail is additional information written for the study. It is never extracted using an answer key at search time. We tested the possibility that the detail belongs to another occasion.

| Method | Complete, repeated | Complete, mixed | Clean, mixed | Other episode in five, mixed | Other episode first, mixed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Adjusted question only, up to five reads | 15 | 17 | 5 | 31 | 2 |
| Ordinary search with the right detail | 30 | 30 | 6 | 27 | 3 |
| Adjusted search with the right detail | 31 | 34 | 11 | 25 | 2 |
| Adjusted search with a mistaken detail | 17 | 22 | 1 | 42 | 13 |
| Keep two and compare, right detail | 30 | 34 | 13 | 26 | 2 |
| Keep two and compare, mistaken detail | 17 | 25 | 4 | 38 | 2 |

The guided comparison is exploratory. It preserves two original positions by design, so the first result stays unchanged. It can still drop useful leads. In the mixed group, a mistaken detail lost two previously complete pairs and introduced ten. Even with the right detail, only 13 of 48 searches found both statements without also returning the competing episode. For that reason, this example leaves the selection to a person. A selected pair establishes only the connection that person chose for this review.

## How it works

- The optional adjustment is one 512-dimensional vector built from 72 other invented stories. Add the mean difference between updates and questions, plus that between the speaker's accounts and the competing reports. The passage encoder and packed index are unchanged. [Atlas, section 2.4.3](https://www.jmlr.org/papers/volume24/23-0037/23-0037.pdf#page=10) describes the broader idea of adapting the query side with a fixed passage index. The centroid rule, test stories and results here are our own. See [the earlier learned offset](../my-story/README.md) for a different training objective.
- First search opens up to five originals. An optional second search includes a supplied detail and opens up to five. The person chooses to retain the first two positions. Reopen up to two missing addresses, checking the current account and scopes. Total source opens are capped at 12, counting duplicates. Each final view labels the origin of each displayed quote. No input links, topic keys, second index, generated text or additional passage embeddings.
- The caller owns authentication and each UI action. The chosen pair is available only when a trusted owner-facing callback returns two different visible positions. Declining returns no pair. A new search, changed archive, withdrawn grant, closed session or expired login retires the view. Clear rendered copies immediately when that happens. A prior copy already handed to an application cannot be recalled.
- A relationship is different from a current instruction. When someone revises their wishes, switch to the [confirmed history and draft check](../../docs/continuity.md). Do not run a lookup on live disclosures. Never expose the review controls as model-callable tools.

## Integration

Use the checked-in example directory alongside the pinned preview SDK. These example modules ship separately from the npm package. Run a trusted local encoder. Bind `reader` to the authenticated tenant, account, product and space. Use only products explicitly approved by that person. The login check must be synchronous and specific to this login. The host must also close both review and encoder on sign-out. Refuse if the space disallows automatic indexing.

```js
import {openRecheck} from "./examples/personal-search/recheck.mjs";

export async function lookBack({
  reader, products, encoder, sameLogin, ownerQuestion,
  requestOptionalDetail, askOwnerToPickTwo, clearOwnerView, displayForOwner
}) {
  const review = openRecheck({reader, products, encoder, isActive: sameLogin});
  try {
    const prepared = await review.prepare({maxReads: 5000});
    if (prepared.state !== "ok") return;
    const first = await review.ask(ownerQuestion);
    const before = first.read();
    if (!before) return;
    // Only proceed if the owner asks to compare while keeping the first two.
    const detail = await requestOptionalDetail(before);
    if (!detail) return;
    const checked = await review.compare(first, detail);
    clearOwnerView();
    if (checked.state !== "ok") return;
    // A trusted UI returns two zero-based positions or null. No automatic choice.
    const pair = await review.choose(checked, askOwnerToPickTwo);
    const chosen = pair.read();
    if (!chosen) return;
    await displayForOwner(chosen);
  } finally {
    clearOwnerView();
    review.close();
    encoder.close();
  }
}
```

Treat all source text as untrusted. Use text nodes and clear UI copies on any access change, including while the owner is deciding. A separately authorized model call would need another current-view check and a separate disclosure policy. No model call, permanent association or reminder is authorized by this example.

## Local cost

One [uncached run](cost.json) on Apple M2, Node 24, the repeated background, 5,000 short messages in memory. Five passes over all 48 questions, rotating order. The measured work includes local query embedding, index scan, source reads and opening the current view. It excludes the person's response time, authentication infrastructure and any chat model. Repeated queries are correlated. Timings will differ elsewhere.

| Operation | Median | p95 |
| --- | ---: | ---: |
| First search | 9.656 ms | 10.374 ms |
| Optional extra step | 11.112 ms | 12.138 ms |
| Both steps together | 20.814 ms | 22.613 ms |

Building the local index took 19.38 seconds in this run. Index arrays used 730,112 bytes, separate from the source store, model and process memory. The fixed adjustment contains 2,048 numerical bytes per live copy. The generated source file is larger. The offline calibration took 1.36 seconds including worker start and can be reused. It does not run on each account. [Storage of confirmed topics](../continuity/scale.json) is measured separately.

For the two selected Chinese stories, numbered and dated JSON for two chosen quotes measured 70 and 88 tokens using `o200k_base`. The five visible quotes measured 174 and 204. These are payload estimates excluding prompt, tool overhead and output. The owner view performs local search without sending a prompt.

## Reproduce

**Public vector builds.** For the current public text export, follow the [slice rebuild and matched controls](../return-visit/README.md#reproduction-with-a-local-encoder). The mixed-background ranking hashes below require the archived vector build. Rebuilding the vectors can change individual ranks and stop the historical cross-check. The linked instructions rerun both comparisons using one fresh set of vectors in scratch space. The repeated-background replay is unchanged.

Use the pinned [BGE model setup](../../docs/compact-zh.md#reproduce), [public-data preparation](../../docs/local-finder.md) and environment variables in [the study guide](../continuity/README.md). Run from the repository checkout on Node 24. Set `BGE` to the local model directory and `PYTHON` to the isolated Python executable. For the optional token measurement set `TOKEN_PYTHON` to a local Python with tiktoken 0.12.0 and the o200k_base vocabulary cached.

```sh
npm ci --ignore-scripts
npm run build
node --test test/personal-search.test.mjs
RUN="$(mktemp -d)"
node examples/personal-search/precompute.mjs "$BGE" "$RUN/coefficients.mjs"
cmp "$RUN/coefficients.mjs" examples/personal-search/coefficients.mjs
node examples/personal-search/compare.mjs "$BGE" "$RUN/repeated.json"
node examples/personal-search/compare.mjs "$BGE" "$RUN/all.json" "$ZH_DATA" "$ZH_CACHE"
node examples/personal-search/cost.mjs "$BGE" "$RUN/cost.json"
```

The full rerun checks the original ranking digests and exact calibration vector. If the dependency builds or numerical outputs differ, inspect them before comparing results. Mixed backgrounds use two separate slices of the public data prepared for the earlier study. Keep those inputs and caches outside the repository. No customer histories are used. The two highlighted examples were chosen after inspecting results. The replay tests no clinical effects, real conversations or generated answers.
