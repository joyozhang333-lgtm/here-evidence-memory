"""Local similarity cache for the pinned LifeBench v2 agent conversations only."""
import json
import re
import sys
from pathlib import Path
import numpy as np
from embed_longmemeval import verify, start_model, embed

data, model_dir, output = map(Path, sys.argv[1:4])
# Optional, private scratch for the same public data. Never publish derived vectors.
scratch = Path(sys.argv[4]) if len(sys.argv) == 5 else None
verify(data, "67eb8678fe36953de18c0aa97908259599023827de543c17a4b20c42b08ca4ee")
start_model(model_dir)
if scratch is not None:
    scratch.mkdir(mode=0o700, exist_ok=False)
scores = {}
for person, case in enumerate(json.loads(data.read_bytes())):
    c = case["conversation"]
    questions = [
        (i, "query: " + re.sub(r"^（提问时间：\d{4}-\d{2}-\d{2}）\s*", "", q["question"]))
        for i, q in enumerate(case["qa"])
        if q["evidence"] and all(re.fullmatch(r"agent_chat\d+", key) for key in q["evidence"])
    ]
    passages = [
        "passage: " + row["text"]
        for name, session in c.items() if re.fullmatch(r"session_\d+", name)
        for row in session if row["speaker"] == c["speaker_a"]
        and re.fullmatch(r"\d{4}-\d{2}-\d{2}_agent_chat\d+", row["dia_id"])
    ]
    # Embed phrases independently. The SDK filters by date and consent before reading a score.
    def encode(values):
        ix = sorted(range(len(values)), key=lambda j: len(values[j]))
        arrays = [embed([values[i] for i in ix[start:start+24]]) for start in range(0, len(ix), 24)]
        return np.concatenate(arrays, axis=0)[np.argsort(ix)]
    query_vectors = encode([q for _, q in questions])
    passage_vectors = encode(passages)
    if scratch is not None:
        np.vstack([query_vectors, passage_vectors]).astype("<f4").tofile(scratch / f"{person}.bin")
    for (i, _), q in zip(questions, query_vectors):
        scores[f"{person}:{i}"] = [round(float(min(1, max(0, x))), 7) for x in passage_vectors @ q]
    print(person + 1, len(passages), len(questions), flush=True)
assert len(scores) == 67
output.write_text(json.dumps(scores, separators=(",", ":")))
