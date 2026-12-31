"""Optional local retrieval diagnostic. Not a reader for production decisions.

Usage on Apple silicon: python3 reader.py <model-directory> <fixture-prefix> <new-output.json>
Requires Qwen/Qwen3-Reranker-0.6B, MLX, mlx-lm, numpy and tokenizers.
Reads only the two local fixtures from replay.mjs. Writes aggregate counts.
"""
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
from statistics import median
from importlib.metadata import version
import json
import os
import sys

MODEL = "Qwen/Qwen3-Reranker-0.6B"
REVISION = "e61197ed45024b0ed8a2d74b80b4d909f1255473"
FILES = {
    "config.json": "d479c427a9ca5295218063d4f9aca4f297ab4ac27487cca7af42c84643d51ef0",
    "tokenizer.json": "aeb13307a71acd8fe81861d94ad54ab689df773318809eed3cbe794b4492dae4",
    "model.safetensors": "27cd75a405b9c1b46b59abfd88aaa209e6fed2a1972cde9b70e7659537c5e65b",
    "tokenizer_config.json": "253153d0738ceb4c668d2eff957714dd2bea0b56de772a9fdccd96cbf517e6a0",
}
# Use the model's published binary scoring format. The five task instructions
# below are experimental controls. No free-form output is generated.
PRE = '<|im_start|>system\nJudge whether the Document meets the requirements based on the Query and the Instruct provided. Note that the answer can only be "yes" or "no".<|im_end|>\n<|im_start|>user\n'
POST = "<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n"
GROUP = {
    "topical": "Given a question about past conversations, find notes that are relevant to the question.",
    "proof": "Check whether the notes contain direct evidence to answer the question about the right person, not merely related information. If the answer is missing, uncertain or about someone else, return no.",
    "pair": "Look for two explicit statements from the questioner on the same issue: an initial position and a later development. Only return yes if both are present in the stated history and concern the person in the question. A plan is not an outcome. A relative is a different person."
}
SINGLE = {
    "own": "Given a question about past conversations, retrieve original user statements about the person and event in the question, including later changes. Distinguish their own experience from stories about other people.",
    "answer": "Given a question about a conversation, find an original user statement with direct evidence for the answer about the right person, event, and time. Related subjects alone are insufficient."
}

def digest(data):
    return sha256(json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()

def load_examples(prefix):
    data = [json.loads(Path(prefix + "-" + str(n) + ".local").read_text("utf8")) for n in (5, 12)]
    assert len(data[0]) == len(data[1]) == 420
    for left, right in zip(*data):
        assert all(left[k] == right[k] for k in ["q", "i", "label", "description", "background"])
        assert set(left["ids"]).issubset(right["ids"])
    return data

def load_model(folder):
    os.environ.update(HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1", TOKENIZERS_PARALLELISM="false")
    import hashlib
    import mlx.core as mx
    import numpy as np
    from mlx_lm.utils import load_model as load
    from tokenizers import Tokenizer
    for name, expected in FILES.items():
        with (folder / name).open("rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != expected:
                raise ValueError("Unexpected local model file " + name)
    mx.set_cache_limit(128 * 1024 * 1024)
    mx.random.seed(0)
    model, config = load(folder.resolve())
    tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json"))
    tokenizer.no_padding()
    tokenizer.no_truncation()
    network = model.model
    words = mx.array([tokenizer.token_to_id(s) for s in ("yes", "no")])
    head = network.embed_tokens if config.get("tie_word_embeddings") else model.lm_head
    weight = head.weight[words].astype(mx.float32).T
    def ids(s):
        return tokenizer.encode(s, add_special_tokens=False).ids
    start, end = ids(PRE), ids(POST)
    def encode(instruction, q, doc):
        return start + ids("<Instruct>: " + instruction + "\n<Query>: " + q + "\n<Document>: " + doc) + end
    def score(sequences, batch, max_tokens):
        order = sorted(range(len(sequences)), key=lambda i: len(sequences[i]))
        slots = np.empty(len(order), dtype="f")
        i = 0
        while i < len(order):
            k = min(len(order), i + batch)
            while k-i > 1 and len(sequences[order[k-1]]) * (k-i) > max_tokens:
                k -= 1
            indexes = order[i:k]
            seq = [sequences[j] for j in indexes]
            size = len(seq[-1])
            x = mx.array([s + [151643] * (size-len(s)) for s in seq])
            out = network(x)[mx.arange(len(seq)), mx.array([len(s)-1 for s in seq]), :].astype(mx.float32)
            logits = out @ weight
            slots[indexes] = np.array(logits[:, 0] - logits[:, 1])
            i = k
        if not np.isfinite(slots).all():
            raise ValueError("Non-finite score")
        return slots.tolist()
    return encode, score

def evaluate(data, instruction, group, encode, score):
    sequences, indexes = [], []
    counts = [0] * len(data)
    for i, r in enumerate(data):
        texts = r["texts"]
        if group:
            texts = ["\n".join("[%d] %s" % (k+1, s)
                     for k, (_, s) in enumerate(sorted(zip(r["at"], texts))))]
        for j, doc in enumerate(texts):
            vector = encode(instruction, r["q"], doc)
            if doc and len(vector) <= (1024 if group else 512):
                sequences.append(vector)
                indexes.append((i, j))
                counts[i] += len(vector)
    scores = dict(zip(indexes, score(sequences, 3 if group else 6, 720 if group else 640)))
    return [(counts[i], [scores.get((i, j)) for j in range(1 if group else len(r["texts"]))]) for i, r in enumerate(data)]

def combine(data, scores):
    def label(r):
        group = r["label"]
        if group is None:
            return "unsupported"
        return "both" if all(x in r["ids"] for x in [group[0], group[-2]]) else "incomplete"
    def key(r):
        return r["description"] + "-" + r["background"]
    output = dict(model=MODEL, revision=REVISION, nodeFixtureDigests=list(map(digest, data)),
                  libraries={k:version(k) for k in ["mlx", "mlx-lm", "tokenizers", "numpy"]},
                  groups=dict(Counter(map(label, data[0]))), checks={}, ordering={})
    for task in GROUP:
        passed = Counter()
        for item, (_, verdict) in zip(data[0], scores[task], strict=True):
            if verdict[0] is not None and verdict[0] >= 0:
                passed[label(item)] += 1
        output["checks"][task] = {"passed":dict(passed), "tokens":sum(t for t, _ in scores[task])}
    for task in SINGLE:
        rows = defaultdict(list)
        for item, (count, values) in zip(data[1], scores[task], strict=True):
            if not item["label"]:
                continue
            ids = item["ids"]
            ranking = sorted(range(len(ids)), key=lambda j: values[j] if values[j] is not None else -10000, reverse=True)
            top = [ids[j] for j in ranking[:5]]
            g = item["label"]
            a, b, other = g[0], g[-2], g[-1]
            rows[key(item)].append([a in ids and b in ids, a in top and b in top, bool(top and top[0]==other), count])
        output["ordering"][task] = {k:dict(withinTwelve=sum(a), withinFive=sum(b), otherFirst=sum(c), medianTokens=median(d))
                                      for k, v in rows.items() for a,b,c,d in [zip(*v)]}
    return output

def save(data, scores, path):
    with Path(path).open("x") as f:
        json.dump(combine(data, scores), f, indent=2)
        f.write("\n")

if __name__ == "__main__":
    folder, prefix, output = sys.argv[1:]
    examples = load_examples(prefix)
    engine = load_model(Path(folder))
    all_scores = {}
    for mode, task in {**GROUP, **SINGLE}.items():
        print(mode, flush=True)
        all_scores[mode] = evaluate(examples[0 if mode in GROUP else 1], task, mode in GROUP, *engine)
    save(examples, all_scores, output)
