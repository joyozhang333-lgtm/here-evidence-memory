"""Aggregate only counts, times and sizes. Output is suitable for the static site."""
import json
from pathlib import Path
import sys
import tiktoken

base = Path(sys.argv[1])
codec = tiktoken.get_encoding("o200k_base")


def extent(values):
    entries = list(values)
    return [min(entries), max(entries)]


def read(label):
    return json.loads((base / (label + ".json")).read_text(encoding="utf-8"))


def stats(rows, fields):
    return {name: extent(item[name] for item in rows) for name in fields}


timing = read("synthetic-final")
report = {
    "system": {name: timing[name] for name in ("cpu", "node", "sqlite", "platform")},
    "notes": "Retrieval in a load fixture. No generated answers or model calls. Ranges across three independent stores, not confidence intervals. Identical queries on all three.",
    "tokenizer": "tiktoken " + tiktoken.__version__ + " / " + codec.name,
    "methods": "https://github.com/joyozhang333-lgtm/here-evidence-memory/blob/v0.6.4/docs/quotes.md",
    "synthetic": {
        "method": "Repeated filler. One turn with both clues and an adjacent reply by the same person, checked against fixture order. Query, review, packet and citation locally. Count the optional history payload only.",
        "languages": {},
    },
    "distinct": {
        "method": "Pinned LongMemEval-S text, deduplicated user turns. Synthetic timestamps, sessions and owners. Sample 128 messages with two exact fragments. Show five newest. No use of question or answer labels.",
        "two": "Two phrases, 64 reads",
        "more": "Same phrases, 256 reads",
        "third": "First additional distinct fragment where possible, 64 reads",
        "languages": {},
    },
}
assert len(timing["runs"]) == 18 and timing["modelCalls"] == 0
for language in ("zh", "en"):
    display = report["synthetic"]["languages"][language] = []
    distinct = report["distinct"]["languages"][language] = []
    for size in (1000, 5000, 100000):
        group = [x for x in timing["runs"] if x["n"] == size and x["language"] == language]
        assert {x["run"] for x in group} == {1, 2, 3}
        records = [x["indexed"] for x in group]
        assert all(r["reads"] == [1, 2] and r["n"] == 101 for r in records)
        text, = {r["text"] for r in records}
        display.append({
            "n": size, "reads": [1, 2], "tokens": len(codec.encode_ordinary(text)),
            "bytes": len(text.encode()), "scanP50Ms": extent(r["scan"]["p50Ms"] for r in group),
            **stats(records, ("firstMs", "p50Ms", "p95Ms")),
            **stats([x["plus"] for x in group], ("fileBytes", "indexBytes", "ms"))
        })
    runs = [read(f"diverse-final-{language}-{i}") for i in range(1, 4)]
    for file in runs:
        assert file["language"] == language and all(file[k] == timing[k] for k in ["cpu", "node", "sqlite"])
    for size in (1000, 5000, 50000):
        group = [next(r for r in file["runs"] if r["n"] == size) for file in runs]
        assert all(x["normal"]["built"] == size for x in group)
        row = {field: group[0][field] for field in ["n", "eligible", "unambiguous", "available", "withThird", "availableThree"]}
        assert all(all(item[k] == v for k, v in row.items()) for item in group)
        row.update({
            "turns": 128,
            "beforeBytes": extent(r["before"]["fileBytes"] for r in group),
            "scanP50Ms": extent(r["scan"]["p50Ms"] for r in group),
            "indexed": stats([x["normal"] for x in group], ("ms", "fileBytes", "indexBytes", "bodyBytes"))
        })
        for key, mode in [("two", "bounded"), ("more", "generous"), ("third", "three")]:
            values = [x[mode] for x in group]
            assert all(x["total"] == 128 and x["found"] <= x["checked"] and
                       set(x["states"]) <= {"ok", "refine"} for x in values)
            row[key] = stats(values, ["checked", "found", "top", "unique", "p50Reads", "p95Reads",
                                      "p50Ms", "p95Ms", "completedP50Ms", "completedP95Ms"])
        distinct.append(row)
print(json.dumps(report, indent=2, ensure_ascii=False))
