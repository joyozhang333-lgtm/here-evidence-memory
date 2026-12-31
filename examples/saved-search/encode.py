"""Optional local lab adapters. Only for the fixed, public fictional fixture."""
import base64
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time

import numpy as np

HOME = Path(__file__).resolve().parent
sys.path.insert(0, str(HOME.parent / "continuity"))
from reader import GROUP, load_model

REVISION = "97b0c614be4d77ee51c0cef4e5f07c00f9eb65b3"
FILES = {
    "config.json": "b5bf1f51fc45be473a54718cef92448d90a1be001bf9b9a44b8c7f10a19feaa9",
    "tokenizer.json": "def76fb086971c7867b829c23a26261e38d9d74e02139253b38aeb9df8b4b50a",
    "model.safetensors": "0437e45c94563b09e13cb7a64478fc406947a93cb34a7e05870fc8dcd48e23fd",
    "tokenizer_config.json": "253153d0738ceb4c668d2eff957714dd2bea0b56de772a9fdccd96cbf517e6a0",
}
INSTRUCTION = ("Given a question about past conversations, retrieve original user statements "
               "about the person and event in the question, including later changes. "
               "Distinguish their own experience from stories about other people.")


def unit(matrix):
    size = np.linalg.norm(matrix, axis=1, keepdims=True)
    if np.any(size <= 1e-6) or not np.isfinite(size).all():
        raise ValueError("Invalid local vector")
    return matrix / size


def small(directory, pairs, questions):
    script = HOME.parent / "local-search/score.py"
    # One text per inference. Quantized outputs depend on batch neighbours.
    request = [("passage", t) for pair in pairs for t in pair] + [("query", q) for q in questions]
    lines = "".join(json.dumps({"kind": k, "texts": [t]}) + "\n" for k, t in request)
    worker = subprocess.run(
        [os.environ["BGE_PYTHON"], str(script), str(directory), "--vectors", "--bge-zh"],
        input=lines, text=True, stdout=subprocess.PIPE, timeout=240, check=True)
    rows = np.stack([np.frombuffer(base64.b64decode(json.loads(s)[0], validate=True), "<f4")
                     for s in worker.stdout.splitlines()])
    if rows.shape != (len(request), 512):
        raise ValueError("Verify the BGE worker")
    n = len(pairs) * 2
    return unit(rows[n:]) @ unit(rows[:n:2] + rows[1:n:2]).T


def load_encoder(directory):
    os.environ.update(HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1", TOKENIZERS_PARALLELISM="false")
    import mlx.core as mx
    from mlx_lm.models.qwen3 import Qwen3Model, ModelArgs
    from tokenizers import Tokenizer
    for name, expected in FILES.items():
        with (directory / name).open("rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != expected:
                raise ValueError("Unexpected Qwen embedding file " + name)
    mx.set_cache_limit(128 * 1024 * 1024)
    mx.random.seed(0)
    config = json.loads((directory / "config.json").read_text())
    net = Qwen3Model(ModelArgs.from_dict(config))
    net.load_weights(str(directory / "model.safetensors"), strict=True)
    net.eval()
    mx.eval(net.parameters())
    tokenizer = Tokenizer.from_file(str(directory / "tokenizer.json"))
    tokenizer.no_padding()
    tokenizer.no_truncation()

    def embed(texts):
        start = time.perf_counter()
        # This model pools the tokenizer-added end marker, not the last word.
        seq = [tokenizer.encode(s, add_special_tokens=True).ids for s in texts]
        if any(not ids or ids[-1] != 151643 or ids.count(151643) != 1 for ids in seq):
            raise ValueError("Expected exactly one terminal token")
        if not seq or not all(0 < len(s) <= 512 for s in seq):
            raise ValueError("Out of fixture range")
        order = sorted(range(len(seq)), key=lambda k: len(seq[k]))
        vectors = np.empty((len(order), 1024), dtype="f")
        i = 0
        while i < len(order):
            j = min(i + 12, len(order))
            while (j-i) * len(seq[order[j-1]]) > 720:
                j -= 1
            group = order[i:j]
            width = len(seq[group[-1]])
            ids = mx.array([seq[k] + [151643] * (width-len(seq[k])) for k in group])
            last = mx.array([len(seq[k])-1 for k in group])
            state = net(ids)[mx.arange(len(group)), last, :].astype(mx.float32)
            vectors[group] = np.array(state / mx.linalg.norm(state, axis=1, keepdims=True))
            i = j
        if not np.isfinite(vectors).all() or not np.allclose(np.linalg.norm(vectors, axis=1), 1., atol=1e-4):
            raise ValueError("Unexpected encoder output")
        info = dict(items=len(seq), tokens=sum(map(len, seq)), seconds=round(time.perf_counter()-start, 3))
        return vectors, info

    return embed


def dense(directory, pairs, questions):
    embed = load_encoder(directory)
    d, build = embed(["\n".join(row) for row in pairs])
    q, lookup = embed(["Instruct: " + INSTRUCTION + "\nQuery:" + t for t in questions])
    bits = np.packbits(d >= 0, axis=1, bitorder="little")
    signed = np.unpackbits(bits, axis=1, bitorder="little").astype("f") * 2 - 1
    return {"float": q @ d.T, "sign": q @ (signed / 32).T}, dict(
        build=build, queries=lookup, floatBytes=d.nbytes, packedBytes=bits.nbytes)


def review(directory, jobs):
    encode, score = load_model(directory)
    sequences = [encode(GROUP["proof"], question, "[1] " + a + "\n[2] " + b)
                 for question, (a, b) in jobs]
    if not all(len(s) <= 512 for s in sequences):
        raise ValueError("Unexpected long input")
    start = time.perf_counter()
    values = score(sequences, 4, 720)
    return values, dict(items=len(jobs), tokens=sum(map(len, sequences)), seconds=round(time.perf_counter()-start, 3))
