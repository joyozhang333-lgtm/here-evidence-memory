"""Optional local multilingual E5 scorer. No network, files written or generated text."""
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
            raise ValueError("Unexpected E5 asset version")
    return str(path)


directory = Path(sys.argv[1])
tokenizer = Tokenizer.from_file(pinned(directory / "tokenizer.json",
    "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39"))
tokenizer.enable_padding(pad_id=tokenizer.token_to_id("<pad>"), pad_token="<pad>")
tokenizer.enable_truncation(max_length=256)
config = ort.SessionOptions()
config.intra_op_num_threads = 2
config.inter_op_num_threads = 1
config.add_session_config_entry("session.intra_op.allow_spinning", "0")
model = ort.InferenceSession(pinned(directory / "onnx/model_quantized.onnx",
    "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193"),
    config, providers=["CPUExecutionProvider"])


def score(request):
    if len(request["passages"]) > 32:
        raise ValueError("Use batches of up to 32 texts")
    values = ["query: " + request["question"]] + ["passage: " + p for p in request["passages"]]
    encoded = tokenizer.encode_batch(values)
    feed = {}
    for key, attr in [("input_ids", "ids"), ("token_type_ids", "type_ids"), ("attention_mask", "attention_mask")]:
        feed[key] = np.array([getattr(v, attr) for v in encoded], dtype=np.int64)
    hidden = model.run(["last_hidden_state"], feed)[0]
    mask = feed["attention_mask"][:, :, None].astype("float32")
    pooled = (hidden * mask).sum(axis=1) / mask.sum(axis=1).clip(min=1)
    normalized = pooled / np.linalg.norm(pooled, axis=1, keepdims=True).clip(min=1e-8)
    return [round(float(np.clip(item @ normalized[0], 0, 1)), 7) for item in normalized[1:]]


for line in sys.stdin:
    try:
        print(json.dumps(score(json.loads(line)), allow_nan=False), flush=True)
    except Exception:
        print("null", flush=True)
