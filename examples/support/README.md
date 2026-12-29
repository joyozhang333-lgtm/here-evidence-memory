# When should the agent withhold a lead?

This offline experiment asks whether five search leads contain **any** labeled supporting session. It cannot prove that a sentence answers a question. The SDK leaves the classifier off. It is especially risky for inferring a current feeling, identity or action.

## What happened

| Held-out set | Search alone, all sessions found | Cautious, all found | Unsupported questions left empty | Supported questions left empty |
| --- | ---: | ---: | ---: | ---: |
| English | 317/365 | 264/365 | 8/23 | 78/365 |
| Chinese translation | 295/342 | 269/342 | 8/22 | 42/342 |

The cautious model also withheld 306/365 English lists when every labeled session was artificially removed. This much easier experiment would seriously overstate performance on the original unsupported questions. Returning leads does not necessarily mean an agent would have used one in a final answer. The translation overlaps English.

## Reproduce

Follow [the pinned fixture instructions](../../docs/longmemeval.md). After building the SDK, use a private scratch directory `RUN` outside the repository.

```sh
mkdir -p "$RUN/support"
node scripts/eval/withhold.mjs "$EN" fit > "$RUN/weights-en.json"
node scripts/eval/withhold.mjs "$ZH" fit > "$RUN/weights-zh.json"
cmp "$RUN/weights-en.json" examples/support/weights-en.json
cmp "$RUN/weights-zh.json" examples/support/weights-zh.json
for split in dev holdout; do
  node scripts/eval/withhold.mjs "$EN" "$split" > "$RUN/support/en-$split.json"
  node scripts/eval/withhold.mjs "$ZH" "$split" > "$RUN/support/zh-$split.json"
done
```

The model receives eight overlap statistics computed from the question and at most five user quotes. It records neither identifiers nor text. The fitting script uses regularized logistic loss. For each supported development question we also create a negative by removing the labeled sessions. We keep naturally unsupported questions as a separate category. The English development split has 105 supported, 7 unsupported and 105 modified examples. The translated split has 99, 7 and 99. Chinese uses its own fit because an English cutoff transferred poorly on the development examples.

The cutoffs are the 5th, 15th and 30th percentiles of the original supported development examples. The included weights and thresholds are fixed before running the test command. These public test questions have been evaluated before. Treat this as exploratory, especially with only 23 and 22 unsupported examples.

The `checkLeads` helper returns `review`, `ask` or `stale`. Review means inspect each source. An apparent match never authorizes a factual assertion or tool action. Avoid asking if the person has declined the topic. See the [published aggregates](https://joyozhang333-lgtm.github.io/here-evidence-memory/benchmarks/verification.json).
