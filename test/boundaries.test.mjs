import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { isBuiltin } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/benchmark-boundaries.mjs", import.meta.url));
function run(...args) {
  return JSON.parse(execFileSync(process.execPath, [script, ...args], { encoding: "utf8" }));
}
const summary = run();

test("matched lookbacks cover both languages, all four use cases and both ages", () => {
  assert.equal(summary.store, "memory");
  assert.equal(summary.cases, 8);
  assert.equal(summary.recordsPerCase, 32);
  assert.equal(summary.windowSize, 20);
  assert.equal(summary.limit, 3);
  for (const metrics of [summary.last20, summary.full]) {
    const ranks = [];
    for (const domain of ["counseling", "companion", "venting", "agent"]) {
      for (const lang of ["en", "zh"]) {
        const values = metrics.ranks[domain + "-" + lang];
        assert.equal(values.length, 4);
        assert.ok(values.every(r => [null, 1, 2, 3].includes(r)));
        ranks.push(...values);
      }
    }
    assert.equal(metrics.questions, 32);
    assert.equal(ranks.filter(r => r === 1).length, metrics.first);
    assert.equal(ranks.filter(Boolean).length, metrics.top3);
    assert.equal(metrics.older + metrics.recent, metrics.top3);
    assert.equal(metrics.misses.length + metrics.top3, metrics.questions);
  }
  assert.equal(summary.last20.older, 0);
  assert.ok(summary.last20.recent >= 12);
  assert.ok(summary.full.first >= 23);
  assert.ok(summary.full.older >= 12 && summary.full.recent >= 12);
});

test("both readers enforce withdrawal, isolation and current keyed preferences", () => {
  for (const metrics of [summary.last20, summary.full]) {
    assert.equal(metrics.forbiddenChecks, 56);
    assert.deepEqual(metrics.forbiddenFailures, []);
    assert.equal(metrics.login, 8);
    assert.equal(metrics.isolated, 8);
    assert.equal(metrics.corrected, 8);
    assert.equal(metrics.blockedInFlight, 8);
    // Without an explicit preference key, both statements are still in history.
    assert.equal(metrics.priorVisibleWithoutKey, 8);
  }
});

test("reopening encrypted SQLite reproduces every source rank and boundary result",
  { skip: !isBuiltin("node:sqlite") && "requires node:sqlite (Node.js 22.13+)" }, () => {
    const sqlite = run("--sqlite");
    assert.deepEqual(sqlite, { ...summary, store: "sqlite" });
  });
