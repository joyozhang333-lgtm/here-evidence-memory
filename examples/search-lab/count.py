"""Precount complete fictional one-quote packets with an already cached vocabulary."""
import json
import sys
import tiktoken

if tiktoken.__version__ != "0.12.0":
    raise ValueError("Install tiktoken 0.12.0")
strings = json.load(sys.stdin)
if len(strings) != 5000 or not all(isinstance(v, str) for v in strings):
    raise ValueError("Unexpected fixture")
encoding = tiktoken.get_encoding("o200k_base")
print(json.dumps([len(encoding.encode_ordinary(s)) for s in strings]))
