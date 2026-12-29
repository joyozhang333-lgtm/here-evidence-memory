"""Optional local multilingual E5 scorer and Chinese BGE vector worker. No network, files written or generated text."""
import base64
import hashlib
import json
import os
from pathlib import Path
import sys

os.environ["TOKENIZERS_PARALLELISM"] = "false"
os.environ["OPENBLAS_NUM_THREADS"] = "1"
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer


def pinned(path, expected):
    with path.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != expected:
            raise ValueError("Unexpected local encoder asset version")
    return str(path)


directory = Path(sys.argv[1])
chinese = "--bge-zh" in sys.argv[2:]
if chinese and ("--vectors" not in sys.argv[2:] or "--by-length" in sys.argv[2:]):
    raise ValueError("Use Chinese BGE for fixed-batch vectors only")
files = (
    ("48cea5d44424912a6fd1ea647bf4fe50b55ab8b1e5879c3275f80e339e8fae26",
     "15b717c382bcb518ba457b93ea6850ede7f4f1cd8937454aa06972366cd19bcc", "[PAD]")
    if chinese else
    ("0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39",
     "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193", "<pad>")
)
tokenizer = Tokenizer.from_file(pinned(directory / "tokenizer.json", files[0]))
tokenizer.enable_padding(pad_id=tokenizer.token_to_id(files[2]), pad_token=files[2])
tokenizer.enable_truncation(max_length=256)
config = ort.SessionOptions()
config.intra_op_num_threads = 2
config.inter_op_num_threads = 1
config.add_session_config_entry("session.intra_op.allow_spinning", "0")
model = ort.InferenceSession(pinned(directory / "onnx/model_quantized.onnx", files[1]),
    config, providers=["CPUExecutionProvider"])


def partitions(lengths):
    """Minimize padded token slots plus a fixed dispatch cost per ONNX call.
    The batch has <=33 rows. Every segment covers consecutive sorted lengths.
    No extra truncation, vector cache or cross-request batching.
    """
    order = sorted(range(len(lengths)), key=lengths.__getitem__)
    costs, prev = [0], []
    for end, item in enumerate(order, start=1):
        cost, start = min((costs[start] + 48 + (end - start) * lengths[item], start)
                          for start in range(end))
        costs.append(cost)
        prev.append(start)
    end = len(order)
    while end:
        start = prev[end - 1]
        yield order[start:end]
        end = start


def encode(values):
    encoded = tokenizer.encode_batch(values)
    feed = {}
    for key, attr in [("input_ids", "ids"), ("token_type_ids", "type_ids"), ("attention_mask", "attention_mask")]:
        feed[key] = np.array([getattr(v, attr) for v in encoded], dtype=np.int64)
    lengths = feed["attention_mask"].sum(axis=1).tolist()
    groups = partitions(lengths) if "--by-length" in sys.argv[2:] else [list(range(len(values)))]
    results = [None] * len(values)
    for group in groups:
        width = max(lengths[i] for i in group)
        part = {key: arr[group, :width] for key, arr in feed.items()}
        hidden = model.run(["last_hidden_state"], part)[0]
        if chinese:
            vectors = hidden[:, 0, :]
        else:
            mask = part["attention_mask"][:, :, None].astype("float32")
            vectors = (hidden * mask).sum(axis=1) / mask.sum(axis=1).clip(min=1)
        for index, vector in zip(group, vectors):
            results[index] = vector
    pooled = np.stack(results)
    return pooled / np.linalg.norm(pooled, axis=1, keepdims=True).clip(min=1e-8)


def score(request):
    if "--vectors" in sys.argv[2:]:
        kind = request["kind"]
        texts = request["texts"]
        if kind not in ("query", "passage") or not 1 <= len(texts) <= (1 if kind == "query" else 32):
            raise ValueError("Invalid local encoding batch")
        vectors = encode(texts if chinese else [kind + ": " + s for s in texts])
        return [base64.b64encode(v.astype("<f4").tobytes()).decode("ascii") for v in vectors]
    if len(request["passages"]) > 32:
        raise ValueError("Use batches of up to 32 texts")
    normalized = encode(["query: " + request["question"]] + ["passage: " + p for p in request["passages"]])
    return [round(float(np.clip(item @ normalized[0], 0, 1)), 7) for item in normalized[1:]]


for line in sys.stdin:
    try:
        print(json.dumps(score(json.loads(line)), allow_nan=False), flush=True)
    except Exception:
        print("null", flush=True)
