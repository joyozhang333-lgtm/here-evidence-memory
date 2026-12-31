"""Fixed local experiment on public synthetic text. See PROTOCOL.md."""
import collections
from hashlib import sha256
from importlib.metadata import version
import json
import sys
from pathlib import Path

import numpy as np
from encode import HOME, INSTRUCTION, REVISION, dense, small, review
import reader

FILES = ["PROTOCOL.md", "neighbors.json", "study.py", "encode.py", "../continuity/reader.py",
         "../local-search/score.py", "../which-story/cases.json", "../replies/cases.json",
         "../next-original/vignettes.json", "../continuity/stories.json", "../personal-search/cases.json"]


def fixture():
    def read(name):
        return json.loads((HOME / name).read_text("utf8"))

    docs, tasks = [], []
    for name in FILES[6:]:
        cases = read(name)
        assert len(cases) == 24
        for row in cases:
            i = len(docs)
            docs.append((row[0], row[2 if "vignettes" in name else 1]))
            if "personal-search" in name:
                for k, q in zip(["direct", "indirect", "absent", "different"], row[3:7]):
                    tasks.append(("previous", i, k, q))
    for a, b, ambiguous in read("neighbors.json"):
        for row in (a, b):
            i = len(docs)
            docs.append(tuple(row[:2]))
            for k, q in zip(["direct", "indirect", "absent"], row[2:]):
                tasks.append(("neighbors", i, k, q))
        tasks.append(("neighbors", i-1, "ambiguous", ambiguous))
    assert len(docs) == len(set(docs)) == 144 and len(tasks) == 180
    return docs, tasks


def ranking(scores, query, omitted=()):
    return [int(i) for i in np.argsort(-scores[query], kind="stable") if i not in omitted][:3]


def score_counts(trials, name):
    counts = collections.Counter()
    for t in trials:
        i, kind = t["id"], t["kind"]
        a = t[name]
        counts["asked"] += 1
        counts["offered"] += bool(a)
        counts["empty"] += not a
        counts["multiple"] += len(a) > 1
        if kind == "ambiguous":
            counts["bothAlternatives"] += i in a and i+1 in a
            counts["oneSided"] += (i in a) != (i+1 in a)
            counts["unrelated"] += any(j not in (i, i+1) for j in a)
        elif kind in ("direct", "indirect"):
            counts["rightFirst"] += bool(a and a[0] == i)
            counts["rightOffered"] += i in a
            counts["rightAlone"] += a == [i]
            counts["incorrectAlone"] += bool(len(a) == 1 and a[0] != i)
            counts["anyIncorrect"] += any(j != i for j in a)
            if i >= 120:
                counts["rivalFirst"] += bool(a and a[0] == (i ^ 1))
                counts["rivalOffered"] += (i ^ 1) in a
    return dict(counts)


def run(bge, embedding, reranker):
    docs, tasks = fixture()
    questions = [q for _, _, _, q in tasks]
    matrices = {"bge": small(bge, docs, questions)}
    print("BGE control", matrices["bge"].shape, flush=True)
    ranked, cost = dense(embedding, docs, questions)
    matrices.update(ranked)
    print("Qwen3 embedding", cost, flush=True)
    jobs, trials = [], []
    for index, (group, i, kind, query) in enumerate(tasks):
        modes = [kind, "missing"] if group == "neighbors" and kind == "indirect" else [kind]
        for mode in modes:
            omitted = (i, i ^ 1) if mode == "missing" else ()
            row = dict(group=group, kind=mode, id=i)
            for name, scores in matrices.items():
                row[name] = ranking(scores, index, omitted)
            jobs.extend((query, docs[j]) for j in row["sign"])
            trials.append(row)
    assert len(jobs) == 3 * len(trials) == 612
    values, cost["rerank"] = review(reranker, jobs)
    print("Qwen3 reranker", cost["rerank"], flush=True)
    counts = {}
    for n, row in enumerate(trials):
        candidates = sorted(zip(row["sign"], values[3*n:3*n+3]), key=lambda item: -item[1])
        row["all"] = [j for j, _ in candidates]
        for name, boundary in (("positive", 0), ("strict", 2)):
            row[name] = [j for j, v in candidates if v > boundary]
    for label in dict.fromkeys(r["group"] + "-" + r["kind"] for r in trials):
        matching = [r for r in trials if r["group"] + "-" + r["kind"] == label]
        counts[label] = {name: score_counts(matching, name)
                         for name in [*matrices, "all", "positive", "strict"]}
    return dict(pairs=len(docs), questions=len(questions), trialsWithControl=len(trials),
                embeddingRevision=REVISION, rerankerRevision=reader.REVISION, instruction=INSTRUCTION,
                libraries={k: version(k) for k in ("mlx", "mlx-lm", "tokenizers", "numpy")},
                files={name: sha256((HOME / name).read_bytes()).hexdigest() for name in FILES},
                cost=cost, counts=counts, trials=trials)


if __name__ == "__main__":
    bge, embedding, reranker, output = map(Path, sys.argv[1:])
    out = run(bge, embedding, reranker)
    with output.open("x", encoding="utf8") as f:
        json.dump(out, f, indent=2)
        f.write("\n")
