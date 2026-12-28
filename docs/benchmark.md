# Long-term agent memory retrieval benchmark

Run the [synthetic fixture](../scripts/benchmark.mjs) locally from the repository root. The SQLite run needs Node.js 22.13+ with SQLite enabled. It creates a new temporary database with a random test key and removes it at the end.

```sh
npm ci --ignore-scripts
npm run benchmark -- --extended
npm run benchmark -- --sqlite --extended
```

## Results with version 0.4.0

Both the in-process and encrypted SQLite stores returned the following results on a local Node.js 24.14 run. Every question asks a different product from the source app. A hit requires the original turn ID.

| User turns | Sessions | Questions | Expected source at rank 1 | Within first 3 | Correctly empty |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 50 | 9 | 9 | 9 | 3 / 3 |
| 5,000 | 250 | 14 | 14 | 14 | 3 / 3 |
| 20,000 | 1,000 | 14 | 14 | 14 | 3 / 3 |

The fixture writes a turn at a time to three products. A session spans 20 user turns. At each checkpoint it creates fresh handles and, for SQLite, closes and reopens the database. Example questions cover a notebook in the first turn, two cities with the same fact key, a historical time cut, Chinese family terms, and a custom alias for a pottery class. A second account contains a misleading record. A separate check revokes the first turn's source, invalidates a pending receipt and verifies the record is absent after reopening.

The 20,000-turn run keeps the same 14 questions as the 5,000-turn run and adds 15,000 distractors. Filler sentences use repeated templates. These tests detect regressions on known questions and include engineered aliases. They cannot establish the accuracy of open-ended semantic retrieval or generated responses. Median and maximum timings are printed for each local run. They vary by storage, hardware, message lengths and system load. The synchronous SQLite store reads permitted rows on each query, so cost increases with history size.

CI repeats the short in-memory run and the extended SQLite run. Add representative questions and hard negatives for your applications before deployment. Never submit real private messages to a public test fixture.
