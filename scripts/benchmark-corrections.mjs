// Synthetic Chinese queries sharing either a city or a class, often both.
// Run after npm run build on Node 22.13+ with built-in SQLite.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { createAgentMemory } from "../dist/agent.js";
import { openSQLiteStore } from "../adapters/sqlite.mjs";

const places = "苏州 杭州 扬州 成都 北京 泉州 昆明 长沙 洛阳 桂林".split(" ");
const topics = "陶艺 木刻 评弹 舞蹈 古琴 书法 围棋 水彩 摄影 织布".split(" ");
const events = places.flatMap(city => topics.map(topic => ({ city, topic })));
const apps = ["planner", "guide", "tutor", "journal"];
const start = Date.UTC(2025, 0, 1);
const subject = { tenantId: "club", userId: "participant" };
const dir = mkdtempSync(join(tmpdir(), "hem-corrections-"));
const info = { filename: join(dir, "test.db"), key: randomBytes(32) };
let store;
function login() {
  store?.close();
  store = openSQLiteStore(info);
  const memory = createAgentMemory({ store, clock: () => start + 6e8 });
  return apps.map(product => memory.forProduct({ ...subject, product }));
}

try {
  let handles = login();
  for (const handle of handles) handle.grant();
  const expected = new Map();
  let retries = 0;
  for (let i = 0; i < 5000; i++) {
    const round = Math.floor(i / 100);
    // 37 and 100 are coprime. Visit each city/class pair once per 100 turns.
    const item = (i * 37) % 100;
    const { city, topic } = events[item];
    const source = (i + round) % apps.length;
    const gate = (round * 19 + item * 23) % 99 + 1;
    const replace = round === 0 || round === 1 + (item * 11) % 46;
    const text = replace
      ? `我去${city}参加${topic}课，集合点改为${gate}号门。`
      : round % 2
        ? `去${city}看展，公交线路第${i % 37 + 1}路。`
        : `在家练习${topic}，这次用了${i % 33 + 1}分钟。`;
    const turn = {
      sessionId: "session-" + Math.floor(i / 20), turnId: "turn-" + i,
      at: start + i * 60000, text, ...(replace ? { factKey: city + ":" + topic } : {}),
    };
    if (replace) expected.set(item, { id: turn.turnId, source, text });
    assert.equal(handles[source].beginTurn().commit(turn), "ok");
    if (i % 25 === 0) {
      assert.equal(handles[source].remember(turn), "duplicate");
      retries++;
    }
  }
  handles = login();
  const probes = ["去CITY上TOPIC课在哪个门集合？", "TOPIC，CITY那次约的是几号门？", "CITY的TOPIC是在哪碰头来着？"];
  let first = 0, stale = 0;
  const latency = [];
  for (const template of probes) {
    for (const [n, {city, topic}] of events.entries()) {
      const {id, source, text} = expected.get(n);
      const reader = handles[(source + 1) % apps.length];
      const t = performance.now();
      const receipt = reader.recall(template.replace("CITY", city).replace("TOPIC", topic), {limit:3});
      latency.push(performance.now() - t);
      const top = receipt.evidence[0];
      if (top?.turnId === id && top.product === apps[source] && top.text === text) first++;
      if (receipt.evidence.some(e => e.factKey === city + ":" + topic && e.turnId !== id)) stale++;
      assert.equal(receipt.scanned, 5000);
      assert(reader.isCurrent(receipt));
    }
  }
  latency.sort((a,b) => a-b);
  console.log(JSON.stringify({turns:5000, products:apps.length, topics:events.length, retries,
    questions:latency.length, first, stale, medianMs:Math.round(latency[149]), p95Ms:Math.round(latency[284])}));
  assert.equal(stale, 0);
  assert.equal(first, probes.length * events.length);
} finally {
  store?.close();
  rmSync(dir, {recursive:true, force:true});
}
