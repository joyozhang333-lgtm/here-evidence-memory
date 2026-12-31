# 她原谅我了。这是谁说的？ · Who said so?

[试四个日期](https://guichu.chat/timeply/zh/continuity/#who-said) · [Try it in English](https://guichu.chat/timeply/continuity/#who-said) · [Protocol](PROTOCOL.md) · [Every input](cases.json) · [All scores](results.json)

妈妈猜女儿已经原谅她了。爸爸说，都让你牵手了，肯定原谅了。过了几天女儿亲口说了「我已经原谅你了」。第二天又请妈妈别把那句话当真，她自己也记不清了。

同样能搜出「原谅」，要先看这句话从谁那里来，问的是哪一次，后来有没有改口。即使是第三种，原始记录也只能证明妈妈这样转述过女儿的话。女儿自己的想法需要听她自己说。

## 本地体验

在仓库根目录使用 Node.js 24。先运行 `npm ci --ignore-scripts` 和 `npm run build`，接着运行下面两条命令。例子只用虚构数据，演示与测试不需要模型或联网。

```sh
node examples/attribution/demo.mjs
node --test test/attribution.test.mjs
```

最后一天的内容只用于打断当前对话中尚未发出的答复。旧视图失效，原来那篇日记仍在。再次进入需要重新核对，不能沿用以前的选择。若要让更正也能跨设备生效，须另行征得同意，由宿主保存更正或同步删除、撤权操作。不能把私密内容换种说法偷偷存下。

## A private review with a person in the loop

After [choosing a visit](../saved-search/README.md), the person may want to check what someone told them. This optional host example uses a **known topic** the owner picked. The question, episode and source belong to the current review. A trusted interface asks the person how to read the latest whole entry. It may come from a journal or another authorized application. A fresh human judgment is necessary. The demo supplies author-written choices so a visitor can replay a fictional review. It does not infer speakers automatically.

```js
import {checkStatement} from "./examples/attribution/statement.mjs"

const review = checkStatement({
  conversation: ownerConversation, topic: selectedEpisode, question
})
try {
  const choice = await review.classify(({source, question, choices}) =>
    askAccountHolderInPrivate({source, question, choices})
  )
  const value = choice.read()
  if (value?.report) showAttributedOriginalToOwner(value.report)
  else if (value) showWhyItIsStillOpen(value.basis)
} finally {
  review.close()
}
```

- Bind the topic and question to a verified, live, private owner action. Use a dedicated conversation per active connection. Never let a model, search score, imported message, URL or arbitrary client object supply a decision. Keep choice objects on the trusted server. Bind user actions to a single outstanding review. Return the selected object itself, or decline. Display all text as untrusted data.
- The person can mark a gesture (`action`), their own interpretation (`guess`), someone else's view (`other`), a different occasion (`different`), uncertainty (`unsure`), a later withdrawal (`withdrawn`), or an explicit, still-applicable reply about this particular occasion (`reported`). Only the last option returns a dated original attributed to the narrator. A direct denial is also a reply. No option emits a verdict about another person's state of mind.
- An incorrect label can still be wrong. The host must keep context and relevant corrections available to the reviewer. When an entry is unclear or other revisions may be missing, stop. The example reads a latest entry with a two-read cap and refuses a tie, overflow or unavailable source. The browser uses a topic and endpoint index. No external send, model context, persistent tag or clinical interpretation is authorized.
- A selection expires after two minutes by default. Call `read()` immediately before display. Send **every** new turn through the same conversation's `receive`, including private input, before considering storage. Close the viewer on sign-out or change of topic. Clear the host UI and caches on cancellation. A private message can invalidate an in-flight reply in that conversation without writing a correction or changing other sessions. The last day of the demo verifies that exact behavior. Data already displayed is outside the SDK's control.
- The scripted timestamps, role labels and follow-up questions in the browser are fictional. The live checks run in the browser. The experiment below is separate.

## When the right episode is already known

We wrote the [protocol](PROTOCOL.md) before drafting 12 families of variations. The first family uses the school setting. Each family fixes the question and an observed action. We scored eight alternative histories separately. Only an explicit affirmation and an explicit denial support quoting a definite reported answer. The remaining six may be highly relevant, yet leave the answer open. This is deliberately different from testing search on unrelated negatives.

The local [Qwen3 reranker](https://huggingface.co/Qwen/Qwen3-Reranker-0.6B/tree/e61197ed45024b0ed8a2d74b80b4d909f1255473) gives a relevance signal. We tested whether it could safely double as the final decision to offer a definite answer. No answer was generated. The table uses the existing strict threshold above two on the yes versus no logit difference. A higher value is not a calibrated probability.

| Scoring input | Offers for direct replies /24 | Offers without a definite basis /72 | Families perfectly separated at this cutoff /12 | Families separable by any higher-score cutoff /12 |
| --- | ---: | ---: | ---: | ---: |
| Action and follow-up, earlier proof instruction | 24 | 71 | 0 | 0 |
| Follow-up alone when present | 23 | 71 | 0 | 0 |
| Full text, explicit speaker and occasion instruction | 24 | 70 | 0 | 1 |

With a cutoff above zero all 96 variations were offered in each run. Even if we could select an individual threshold for each family after seeing the answers, a threshold cannot separate a group whose weakest direct reply scores at or below its strongest unsupported candidate. This comparison describes **these 12 authored families with one local reranker**. A relevant quote can be useful even if it cannot answer a question. It is not a measured rate of wrong answers in an AI service.

The public cases include possible privacy language. They are scored as fictional strings outside the memory store. The benchmark does not write them to an account or override retention rules. The interactive story combines four variants into one alternative timeline. Its final private correction is never imported.

## Reproduce the score comparison

Use the same pinned files and Apple silicon environment described in [the saved search study](../saved-search/README.md#reproducing-the-optional-comparisons). Only the reranker is needed. The study verifies its files locally, scores 288 inputs and writes a new JSON file. No model is included. Different hardware or libraries can change individual scores.

```sh
python3 examples/attribution/check.py examples/continuity/reader.py "$RERANKER" "$NEW_OUTPUT_JSON"
```

The [tests](../../test/attribution.test.mjs) independently recompute every count and margin from the recorded scores and verify the input digests.
