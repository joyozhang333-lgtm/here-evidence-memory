"""Pair the public English items with their translations, without re-training anything.

Usage: python3 scripts/eval/cross_language.py EN_JSON ZH_JSON EN_SCRATCH ZH_SCRATCH OUTPUT
Requires the completed public E5 runs for each language. Never reads app data.
"""
from pathlib import Path
import json
import sqlite3
import sys
import numpy as np
from embed_longmemeval import data_sha, zh_sha, verify, vector_id, dev, passages


def retrieve(file):
    db = sqlite3.connect(file.resolve().as_uri() + "?mode=ro", uri=True)

    def get(text):
        row = db.execute("SELECT embedding FROM v WHERE key=?", (vector_id(text),)).fetchone()
        if row is None:
            raise ValueError("Incomplete public vector cache")
        return np.frombuffer(row[0], dtype="<f4")
    return db, get


def compare(path, other, source, questions, dest):
    alternate = {c["question_id"]: c["question"] for c in json.loads(other.read_bytes())}
    db, passage = retrieve(source / "public-e5-v1.sqlite")
    qdb, query = retrieve(questions / "public-e5-v1.sqlite")
    dest.mkdir(parents=True, exist_ok=True)
    scores = {"dev": {}, "holdout": {}}
    for i, case in enumerate(json.loads(path.read_bytes())):
        key = case["question_id"]
        if key not in alternate:
            continue
        split = "dev" if dev(key) else "holdout"
        q = query("query: " + alternate[key])
        scores[split][i] = {f"{s}:{t}": round(float(q @ passage(p)), 7)
                            for s, t, p in passages(case)}
    for split, result in scores.items():
        if len(result) != (106 if split == "dev" else 364):
            raise ValueError("Unexpected paired split size")
        (dest / f"{split}.json").write_text(json.dumps(result, separators=(",", ":")))
    db.close()
    qdb.close()


if __name__ == "__main__":
    en, zh, en_dir, zh_dir, out = map(Path, sys.argv[1:])
    verify(en, data_sha)
    verify(zh, zh_sha)
    compare(en, zh, en_dir, zh_dir, out / "en-passages")
    compare(zh, en, zh_dir, en_dir, out / "zh-passages")
