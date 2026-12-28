"""Compute offline passage scores for one public benchmark. No network or model code.

Inputs are pinned so the scratch cache can never be used with private transcripts.
Only floating point similarities, indexed by test row, session and turn, are exported.
"""
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import sys
import time

os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

data_sha = "d6f21ea9d60a0d56f34a05b609c79c88a451d2ae03597821ea3d5a9678c3a442"
zh_sha = "94bfa0a214aa86ca901e364b8e67c327e833914a197a1012a2e1cee186b14af3"
model_sha = "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193"
tok_sha = "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39"


def verify(file, sha):
    with file.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != sha:
            raise ValueError("Unexpected benchmark or model version")


def dev(question_id):
    return int(hashlib.sha256(("hem/" + question_id).encode()).hexdigest()[:8], 16) % 5 == 0


def passages(case):
    for s, session in enumerate(case["haystack_sessions"]):
        for t, turn in enumerate(session):
            if turn["role"] == "user":
                yield s, t, "passage: " + turn["content"]


def vector_id(value):
    return hashlib.sha256(value.encode()).digest()


def start_model(directory):
    global tokenizer, model
    verify(directory / "tokenizer.json", tok_sha)
    verify(directory / "onnx/model_quantized.onnx", model_sha)
    tokenizer = Tokenizer.from_file(str(directory / "tokenizer.json"))
    tokenizer.enable_padding(pad_id=tokenizer.token_to_id("<pad>"), pad_token="<pad>")
    tokenizer.enable_truncation(max_length=256)
    config = ort.SessionOptions()
    config.intra_op_num_threads = 2
    config.inter_op_num_threads = 1
    config.add_session_config_entry("session.intra_op.allow_spinning", "0")
    model = ort.InferenceSession(str(directory / "onnx/model_quantized.onnx"), config, providers=["CPUExecutionProvider"])


def embed(values):
    encoded = tokenizer.encode_batch(values)
    feed = {}
    for key, attr in [("input_ids", "ids"), ("token_type_ids", "type_ids"), ("attention_mask", "attention_mask")]:
        feed[key] = np.array([getattr(v, attr) for v in encoded], dtype=np.int64)
    outputs = model.run(["last_hidden_state"], feed)[0]
    mask = feed["attention_mask"][:, :, None].astype("float32")
    pooled = (outputs * mask).sum(axis=1) / mask.sum(axis=1).clip(min=1)
    return pooled / np.linalg.norm(pooled, axis=1, keepdims=True).clip(min=1e-8)


def fill(cases):
    values = {}
    for _, case in cases:
        question = "query: " + case["question"]
        values[vector_id(question)] = question
        for _, _, passage in passages(case):
            values[vector_id(passage)] = passage
    # Sort on length only. The inputs to the encoder never contain source labels.
    items = sorted(values.items(), key=lambda pair: len(pair[1]))
    done = 0
    started = time.monotonic()
    while done < len(items):
        size = 32 if len(items[done][1]) < 260 else 12
        batch = items[done:done+size]
        if not all(k in ready for k, _ in batch):
            vectors = embed([v for k, v in batch])
            with db:
                for (k, _), vec in zip(batch, vectors):
                    if k not in ready:
                        db.execute("INSERT INTO v VALUES (?,?)", (k, vec.astype("<f4").tobytes()))
                        ready.add(k)
        done += len(batch)
        if done % 1024 < size or done == len(items):
            print(f"{done}/{len(items)}  {time.monotonic()-started:.1f}s", flush=True)


def get(value):
    row = db.execute("SELECT embedding FROM v WHERE key=?", (vector_id(value),)).fetchone()
    return np.frombuffer(row[0], dtype="<f4")


if __name__ == "__main__":
    zh = len(sys.argv) == 5 and sys.argv[-1] == "--zh"
    if len(sys.argv) != 4 and not zh:
        raise SystemExit("Usage: python3 embed_longmemeval.py DATASET_JSON MODEL_DIRECTORY SCRATCH_DIRECTORY [--zh]")
    data, directory, out = map(Path, sys.argv[1:4])
    verify(data, zh_sha if zh else data_sha)
    start_model(directory)
    out.mkdir(exist_ok=True, parents=True)
    db = sqlite3.connect(out / "public-e5-v1.sqlite")
    db.execute("CREATE TABLE IF NOT EXISTS v(key BLOB PRIMARY KEY,embedding BLOB NOT NULL) WITHOUT ROWID")
    ready = {r[0] for r in db.execute("SELECT key FROM v")}
    cases = json.loads(data.read_bytes())
    for name in ["dev", "holdout"]:
        subset = [(i, c) for i, c in enumerate(cases) if dev(c["question_id"]) == (name == "dev")]
        print(name, len(subset), flush=True)
        fill(subset)
        scores = {}
        for i, case in subset:
            q = get("query: " + case["question"])
            scores[i] = {f"{s}:{t}": round(float(q @ get(p)), 7) for s, t, p in passages(case)}
        (out / f"{name}.json").write_text(json.dumps(scores, separators=(",", ":")))
    db.close()
