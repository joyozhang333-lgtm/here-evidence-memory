"""Run unchanged search implementations on the raw passages exported by export.mjs.
No labels, answers, other users, remote calls, networked models, or assistant text.
Use an isolated venv and temporary HOME as described in docs/source-comparison.md.
"""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import sqlite3
import sys
import time

os.environ.update(HF_HUB_OFFLINE="1", MEM0_TELEMETRY="False", HF_HUB_DISABLE_TELEMETRY="1",
                  LANGSMITH_TRACING="false", OTEL_SDK_DISABLED="true", DO_NOT_TRACK="1")
for name in ("OPENAI_API_KEY", "MEM0_API_KEY", "LANGCHAIN_API_KEY", "LANGSMITH_API_KEY"):
    os.environ.pop(name, None)
if importlib.util.find_spec("spacy") is not None:
    raise RuntimeError("Use a fresh virtual environment without the optional spaCy models")
attempts = []


def check_network(event, args):
    if event == "socket.connect":
        attempts.append(event)
        raise RuntimeError("Network disabled")


sys.addaudithook(check_network)
import numpy as np
from langchain_core.embeddings import Embeddings
from langgraph.store.memory import InMemoryStore
from mem0 import Memory
from qdrant_client import QdrantClient


class FrozenVectors(Embeddings):
    """Same query and passage prefixes, vectors and dimensions as the SDK experiment."""
    def __init__(self, db):
        self.db = db
        self.queries = 0
        self.passages = 0
        self.vectors = {}

    def embed(self, text, memory_action):
        if memory_action == "search":
            return self.embed_query(text)
        if memory_action != "add":
            raise ValueError(memory_action)
        return self.embed_documents([text])[0]

    def get(self, prefix, text):
        key = hashlib.sha256((prefix + text).encode()).digest()
        if key not in self.vectors:
            row = self.db.execute("SELECT embedding FROM v WHERE key=?", (key,)).fetchone()
            if row is None:
                raise RuntimeError("Missing frozen vector")
            vector = np.frombuffer(row[0], dtype="<f4")
            if len(vector) != 384 or abs(float(np.linalg.norm(vector)) - 1) > 1e-4:
                raise ValueError("Unexpected vector")
            self.vectors[key] = vector.tolist()
        return self.vectors[key]

    def embed_documents(self, texts):
        self.passages += len(texts)
        return [self.get("passage: ", t) for t in texts]

    def embed_query(self, text):
        self.queries += 1
        return self.get("query: ", text)


def compact(keys):
    seen = set()
    leads = []
    for key in keys:
        session, _ = key.split(":")
        if session not in seen:
            seen.add(session)
            leads.append(key)
            if len(leads) == 5:
                break
    return leads


def langgraph(encoder, q, rows):
    namespace = ("one-account",)
    store = InMemoryStore(index={"embed": encoder, "dims": 384, "fields": ["text"]})
    # Separate writes preserve repeated utterances with distinct IDs.
    for key, text in rows:
        store.put(namespace, key, {"text": text})
    items = store.search(namespace, query=q, limit=len(rows))
    if len(items) != len(rows) or {x.key for x in items} != {key for key, _ in rows}:
        raise ValueError("LangGraph candidate count changed")
    if encoder.queries != 1 or encoder.passages != len(rows):
        raise ValueError("Unexpected LangGraph encoding")
    # Independently verify every similarity, including its direction.
    query = np.array(encoder.get("query: ", q))
    prior = 2
    for item in items:
        score = query @ encoder.get("passage: ", item.value["text"])
        if abs(score - item.score) > 1e-5 or score > prior + 1e-5:
            raise ValueError("LangGraph cosine order")
        prior = score
    return compact(x.key for x in items)


def no_generation(*args, **kwargs):
    attempts.append("generation")
    raise RuntimeError("Generative models disabled")


def mem0(encoder, q, rows):
    # Fresh local client for every question. The inactive providers only satisfy
    # Mem0's configuration schema. Replace its embedder before adding any data.
    client = QdrantClient(":memory:")
    memory = Memory.from_config({
        "vector_store": {"provider": "qdrant", "config": {
            "client": client, "path": ":memory:", "collection_name": "passages",
            "embedding_model_dims": 384}},
        "history_db_path": ":memory:",
        "llm": {"provider": "openai", "config": {"api_key": "unused-offline"}},
        "embedder": {"provider": "openai", "config": {
            "api_key": "unused-offline", "embedding_dims": 384}},
    })
    try:
        memory.embedding_model = encoder
        memory.llm.generate_response = no_generation
        messages = [{"role": "user", "content": text} for _, text in rows]
        items = memory.add(messages, user_id="case", infer=False)["results"]
        if len(items) != len(rows) or any(x["memory"] != r[1] for x, r in zip(items, rows)):
            raise ValueError("Mem0 did not store the exact passages")
        keys = {x["id"]: r[0] for x, r in zip(items, rows)}
        if len(keys) != len(rows) or not memory.vector_store._has_bm25_slot or not memory.vector_store._bm25_encoder:
            raise RuntimeError("Expected raw passage IDs and Qdrant/bm25")
        # Count actual keyword hits; do not substitute our own ranking function.
        original = memory.vector_store.keyword_search
        hits = []

        def audited_keywords(*args, **kwargs):
            result = original(*args, **kwargs)
            if result is not None:
                hits.append(sum(x.score > 0 for x in result))
            return result

        memory.vector_store.keyword_search = audited_keywords
        result = memory.search(q, filters={"user_id": "case"}, top_k=len(rows), threshold=0.1)["results"]
        if encoder.queries != 1 or encoder.passages != len(rows) or len(hits) != 1:
            raise ValueError("Unexpected Mem0 encoding or keyword search")
        return compact(keys[x["id"]] for x in result), hits[0], len(result)
    finally:
        memory.close()
        client.close()


def main(cache, scratch):
    bm25 = Path(os.environ["FASTEMBED_CACHE_PATH"]) / "models--Qdrant--bm25" / "refs" / "main"
    if bm25.read_text().strip() != "22b8d2af71a76161e18dd432d2cee0eefa66e412":
        raise RuntimeError("Use the pinned Qdrant/bm25 resources")
    uri = (cache / "public-e5-v1.sqlite").resolve().as_uri() + "?mode=ro"
    db = sqlite3.connect(uri, uri=True, check_same_thread=False)
    start = time.monotonic()
    out = scratch / "other.jsonl"
    done = set()
    if out.exists():
        done = {json.loads(line)["digest"] for line in out.read_bytes().splitlines()}
    with (scratch / "input.jsonl").open("rb") as data, out.open("a", encoding="utf-8") as target:
        for i, line in enumerate(data, start=1):
            digest = hashlib.sha256(line).hexdigest()
            if digest in done:
                continue
            case = json.loads(line)
            q, rows = case["question"], case["rows"]
            n = case["n"]
            if not rows:
                raise ValueError("No passages")
            lg = langgraph(FrozenVectors(db), q, rows)
            mem, hits, count = mem0(FrozenVectors(db), q, rows)
            if attempts:
                raise RuntimeError("External call or generation attempted")
            print(json.dumps(dict(n=n, digest=digest, systems=dict(langgraph=lg, mem0=mem),
                                  keywordHits=hits, mem0Candidates=count)), file=target, flush=True)
            if i <= 3 or i % 25 == 0:
                print(i, "questions", round(time.monotonic()-start, 2), "s", flush=True)
    db.close()


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("compare.py CACHE_DIR SCRATCH_DIR")
    main(*map(Path, sys.argv[1:]))
