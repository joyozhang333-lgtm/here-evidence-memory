"""Optional English passage reviewer using deepset/minilm-uncased-squad2, offline.

Pass a local model directory as the first argument. The response consists of
source indexes only. Scores and answer spans are never presented as quotes.
"""
import json
import math
import os
import sys

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
os.environ["TOKENIZERS_PARALLELISM"] = "false"
import torch
from transformers import AutoModelForQuestionAnswering, AutoTokenizer
from transformers.utils import logging

logging.set_verbosity_error()
torch.set_num_threads(1)
directory = sys.argv[1]
tokenizer = AutoTokenizer.from_pretrained(directory, local_files_only=True, trust_remote_code=False)
model = AutoModelForQuestionAnswering.from_pretrained(
    directory, local_files_only=True, trust_remote_code=False, use_safetensors=True
).eval()
threshold = float(sys.argv[2]) if len(sys.argv) > 2 else 0.0
if not math.isfinite(threshold):
    raise ValueError("Expected finite threshold")


@torch.inference_mode()
def review(request):
    question = request["question"]
    candidates = request["candidates"]
    if not candidates or len(candidates) > 12 or len(tokenizer.encode(question)) > 96:
        return []
    batch = tokenizer(
        [question] * len(candidates), [x["text"] for x in candidates],
        padding=True, truncation="only_second", max_length=384, return_tensors="pt"
    )
    out = model(**batch)
    chosen = []
    length = batch["input_ids"].size(1)
    pos = torch.arange(length)
    # Compare the best span of up to 32 tokens to the model's no-answer (CLS) score.
    spans = (pos[None, :] >= pos[:, None]) & (pos[None, :] < pos[:, None]+32)
    for i, candidate in enumerate(candidates):
        valid = torch.tensor([segment == 1 for segment in batch.sequence_ids(i)])
        mask = valid[:, None] & valid[None, :] & spans
        scores = out.start_logits[i, :, None] + out.end_logits[i, None, :]
        margin = scores.masked_fill(~mask, -torch.inf).max() - scores[0, 0]
        if float(margin) > threshold:
            chosen.append(candidate["index"])
    return chosen


for line in sys.stdin:
    try:
        print(json.dumps(review(json.loads(line))), flush=True)
    except Exception:
        print("null", flush=True)
