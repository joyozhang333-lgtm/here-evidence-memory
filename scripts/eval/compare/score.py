"""Only this stage joins the external ranks and the labels. Print aggregates only."""
from pathlib import Path
import hashlib
import json
import sys
import collections
import tiktoken

enc = tiktoken.get_encoding("o200k_base")
names = ("langgraph", "mem0", "local", "hybrid", "fitted")
caps = (64, 128, 256)
expected = {"en": {"holdout": 388, "dev": 112}, "zh": {"holdout": 364, "dev": 106}}


def pack(ids, text, cap=None):
    payload, emitted, used = "", [], 0
    for key in ids:
        line = json.dumps([key, text[key]], ensure_ascii=False, separators=(",", ":")) + "\n"
        length = len(enc.encode_ordinary(payload + line))
        if cap is None or length <= cap:
            emitted.append(key)
            payload += line
            used = length
    return emitted, used


def metrics(ids, target, gold, abs_, text):
    sessions = [key.split(":")[0] for key in ids]
    if len(set(sessions)) != len(sessions) or len(ids) > 5:
        raise ValueError("Each candidate must come from a distinct session")
    row = {
        "top1": bool(not abs_ and ids and sessions[0] in target),
        "any5": bool(not abs_ and target.intersection(sessions)),
        "all5": bool(not abs_ and target.issubset(sessions)),
        "turn5": bool(not abs_ and gold.intersection(ids)),
        "noLeadUnsupported": abs_ and not ids,
        "noLeadSupported": not abs_ and not ids,
        "tokens": pack(ids, text)[1],
    }
    for cap in caps:
        kept, used = pack(ids, text, cap)
        key = str(cap)
        row["tokens" + key] = used
        row["turn" + key] = bool(not abs_ and gold.intersection(kept))
        row["all" + key] = not abs_ and target.issubset(x.split(":")[0] for x in kept)
        row["noLeadUnsupported" + key] = abs_ and not kept
        row["noLeadSupported" + key] = not abs_ and not kept
    return row


def summarize(directory):
    def get(name):
        return (directory / (name + ".jsonl")).read_bytes().splitlines(keepends=True)
    labels, data, other = map(get, ("labels", "input", "other"))
    n_seen = set()
    alt = {}
    for raw in other:
        entry = json.loads(raw)
        alt[entry["digest"]] = entry
    if not len(labels) == len(data) == len(other) == len(alt):
        raise ValueError("Missing or repeated experiment results")
    by_type = {}
    paired = {}
    totals = collections.Counter()
    systems = {name: collections.Counter() for name in names}
    lang, split = None, None
    for label, raw in zip(labels, data):
        c, example = json.loads(label), json.loads(raw)
        run = alt[hashlib.sha256(raw).hexdigest()]
        if c["n"] in n_seen or not run["n"] == c["n"] == example["n"]:
            raise ValueError("Mismatched question")
        n_seen.add(c["n"])
        if not lang:
            lang, split = c["lang"], c["split"]
        if (lang, split) != (c["lang"], c["split"]):
            raise ValueError("Mixed splits")
        text = dict(example["rows"])
        if len(text) != len(example["rows"]):
            raise ValueError("Duplicated ID")
        abs_, target, gold = c["abs"], set(c["target"]), set(c["gold"])
        totals.update(dict(questions=1, supported=int(not abs_), unsupported=int(abs_),
                           labeledTurns=int(not abs_ and bool(gold)), userTurns=c["total"],
                           admitted=len(text), mem0Candidates=run["mem0Candidates"],
                           queriesWithKeywordHit=int(run["keywordHits"] > 0)))
        methods = {**run["systems"], **c["systems"]}
        if set(methods) != set(names):
            raise ValueError("Missing method")
        row = {name: metrics(methods[name], target, gold, abs_, text) for name in names}
        for name in names:
            systems[name].update(row[name])
        if abs_:
            continue
        counts = by_type.setdefault(c["kind"], collections.Counter())
        counts["supported"] += 1
        counts["labeledTurns"] += bool(gold)
        for name in names:
            counts[name + "All5"] += row[name]["all5"]
            counts[name + "Turn5"] += row[name]["turn5"]
        for primary in ("local", "hybrid", "fitted"):
            for ref in ("langgraph", "mem0"):
                for metric in ("all5", "turn5", "turn128"):
                    if metric != "all5" and not gold:
                        continue
                    a, b = row[primary][metric], row[ref][metric]
                    bucket = paired.setdefault(primary + "-" + ref + "-" + metric,
                                               dict(both=0, onlyFirst=0, onlySecond=0, neither=0))
                    key = ("both" if b else "onlyFirst") if a else ("onlySecond" if b else "neither")
                    bucket[key] += 1
    if totals["questions"] != expected[lang][split]:
        raise ValueError("Incomplete split")
    return dict(language=lang, split=split, **totals, systems=systems, byType=by_type, paired=paired)


if __name__ == "__main__":
    results = [summarize(Path(p)) for p in sys.argv[1:]]
    if [x["language"] for x in results] != ["en", "zh"] or results[0]["split"] != results[1]["split"]:
        raise SystemExit("score.py EN_SCRATCH_DIR ZH_SCRATCH_DIR")
    print(json.dumps(dict(study="source-comparison-v1", limits=list(caps), results=results),
                     ensure_ascii=False, indent=2))
