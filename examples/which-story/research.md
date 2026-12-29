# 换个问法，还能找到吗？ · Rephrased questions

题目在第一次运行产品前固定。看到文字检索的失误后，才做了下面的探索。所有方案都使用相同的 24 个中文改写问题。重复试过的题属于开发材料，不能当作独立验证。下面的参数没有替换 SDK 的默认排序。

## 同样的历史，不同的文字

原话“我决定去夜校学手语，因为想跟邻居聊天”。问“为了跟隔壁的人交流，我报名的班上到哪儿了？”只看“班”字可能混到其他课程。即使找到了报名的原话，也要再核对后来有没有开课。

使用 5,000 条不同的虚构用户消息，其中 72 条属于具体故事，其余是按固定规则组合的背景。只问在排名前五的不同会话代表句中，是否至少含目标事件的任一条原话。默认文字检索在 24 道保留线索的问题上是 24，在 24 道换了说法的问题上是 9。下表只看后一组。

| 单独用语义相似度检索 | 每条向量数据 | 5,000 条向量数据 | 普通余弦检索 | 调整后 |
| --- | ---: | ---: | ---: | ---: |
| 32 位浮点 | 1,536 B | 7.68 MB | 7 | 23 |
| 8 位 | 384 B | 1.92 MB | 7 | 23 |
| 4 位 | 192 B | 0.96 MB | 8 | 23 |
| 2 位 | 96 B | 0.48 MB | 5 | 20 |
| 1 位 | 48 B | 0.24 MB | 0 | 9 |

表中按十进制 MB 计算，只有向量字节。向量还要关联原文和授权。完整存储要另算原文、索引、元数据和本地模型。这里先压缩再还原为浮点数组做计算，没有测量压缩状态下的实时检索速度，也没有把它写成存储承诺。

向量来自本地 [multilingual E5 small](https://huggingface.co/intfloat/multilingual-e5-small) 的[固定 ONNX 转换版本](https://huggingface.co/Xenova/multilingual-e5-small/tree/761b726dd34fb83930e26aab4e9ac3899aa1fa78)。所有行都使用同一个量化推理模型，位数只描述向量怎么存。对每条消息和问题做带掩码的平均池化和单位长度归一化。按行编码，解码后重新归一化。

在同一次测试允许查看的所有消息中，计算平均向量 `μ`。用 `(q − αμ) · v` 排序。`q` 是问题，`v` 是一条原话。普通余弦取 `α = 0`，调整后取 `α = 1`，另测了 `0.5`。大量相似背景可能把许多重复的生活片段推到前面，扣掉一部分共有方向能改变这种排序。这里没有识别谁是当事人，也没有训练模型。每个会话只选得分最高的一条。

一台 Apple M2 的这次运行中，5,000 条原文的初次本地编码用时约 33.2 秒，60 个问题逐个编码的中位数约 5.95 毫秒。前者处理了 115,214 个编码器 token，问题共 1,042 个。查询编码时间不包括加载、搜索、展示或生成。没有调用对话模型。测试只用虚构或公开资料。向量可能包含敏感信息，真实系统必须按同一账号、产品、空间、授权和时间范围计算，撤回和删除也必须覆盖派生数据。

## 把容易得高分的条件拿掉

将 4,928 条模板背景替换成来自公开中文评测的三组互不重叠的发言，保留同样的故事、位置和问题。每组各有 24 问。公开文本只做干扰项，不使用它的问答标签。

| 向量 | 未调整 | 调整后 |
| --- | --- | --- |
| 32 位 | 17、15、16 | 16、18、18 |
| 4 位 | 15、14、14 | 17、18、17 |

换到按公开 [LongMemEval-S](https://arxiv.org/abs/2410.10813) 和[中文译本](https://huggingface.co/datasets/justis-xu/memory-eval-zh) 整理的原问题，重新按题建库。沿用[开源对照试验](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.4/docs/source-comparison.md)的筛选、向量和原始标注。考察前五是否包含所有标注会话，以及是否至少带回一句有标注的原话。这些是项目自测。

| 32 位向量 | 所有会话，未调整 → 调整 | 原话，未调整 → 调整 |
| --- | --- | --- |
| 中文 | 310 → 302 / 342 | 222 → 242 / 301 |
| 英文 | 330 → 281 / 365 | 251 → 240 / 321 |

中文原话指标提高的同时，找齐会话的题数下降。英文的两个指标都下降。以固定方式取前五时，即便问题没有依据，也总会给出候选。因此这项探索只适合测试找线索的不同方法。回答需要独立的证据检查和允许不回答的机制。

## 复现

基础自检只需要 Node。下面是单独的 Python 3.11 实验，使用 NumPy 1.26.4、onnxruntime 1.16.3 和 tokenizers 0.22.2。准备上述转换仓库的 `tokenizer.json` 和 `onnx/model_quantized.onnx`，路径由 `E5` 提供。代码会核对文件 SHA-256。测试在本机运行，脚本不下载模型。输出使用空的临时目录，避免覆盖已有文件。

```sh
OUT="$(mktemp -d)"
node export-synthetic.mjs | python3 encode.py "$E5" "$OUT/fiction.npz"
node export-synthetic.mjs | python3 compare.py "$OUT/fiction.npz" "$OUT/widths.json"
python3 centering.py synthetic "$OUT/fiction.npz" "$OUT/centered.json"
```

公共数据部分依赖[固定语料及缓存构建步骤](https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.4/docs/longmemeval.md#reproduce-the-public-diagnostics)。从项目根目录运行 `scripts/eval/compare/export.mjs`，使用 `holdout` 参数分别创建中英文的 `input.jsonl` 和 `labels.jsonl`。`ZH_CASES`、`EN_CASES` 指向两组临时文件的目录。`ZH_CACHE`、`EN_CACHE` 各自包含相应的 `public-e5-v1.sqlite`。回到本目录运行下列命令。不得将私人记录放入公共评测缓存。

```sh
python3 centering.py public "$ZH_CASES" "$ZH_CACHE" "$OUT/zh.json"
python3 centering.py public "$EN_CASES" "$EN_CACHE" "$OUT/en.json"
python3 background.py "$ZH_CASES" "$ZH_CACHE" "$OUT/fiction.npz" "$OUT/varied.json"
```

[汇总结果](semantics.json)的键依次表示行数、位数和 `α`。`variedBackground` 的第一个数字表示背景组。`en` 和 `zh` 的键为位数和 `α`。不同计算设备、运行库和分批顺序会影响接近的排名和计时。

**English summary.** This post-hoc experiment subtracts the average authorized passage direction from the query before ranking. On 24 rephrased fictional Chinese questions, full-vector top-five coverage rose from 7 to 23. Three different public-text backgrounds yielded 16, 18 and 18. On a separate set of English questions, full session coverage fell from 330 to 281 out of 365. The SDK’s default ranking is unchanged. The packed sizes exclude texts, keys, model files, metadata and memory used while scoring.
