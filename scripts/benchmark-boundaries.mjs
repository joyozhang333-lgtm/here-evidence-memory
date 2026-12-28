// Synthetic source retrieval, correction and privacy checks. No model or network.
// Both readers share the same authorized backing store. Only their lookback differs.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createAgentMemory, createMemoryStore } from "../dist/agent.js";

// Two old and two recent questions per case. The final triple supplies a prior
// preference, a replacement and an independent question for the correction test.
const cases = [
  ["counseling", "en", [
    ["After a long pause, ask one short question.", "What helps after a long pause?"],
    ["Let me finish my sentence before you respond.", "How should you handle interruptions?"],
    ["I prefer a written recap on Fridays.", "When do I want a written recap?"],
    ["Ask permission before we talk about work.", "What should happen before discussing my job?"],
  ], ["I prefer a weekly check-in.", "I now prefer a monthly check-in.", "How often is my check-in?"]],
  ["counseling", "zh", [
    ["我说话停顿时，想先安静一会儿。", "我停顿时希望怎样？"],
    ["聊到妈妈时，希望一次只问一句。", "谈母亲的时候我有什么偏好？"],
    ["我喜欢在结束前用一句话做回顾。", "我喜欢怎样做回顾？"],
    ["我更习惯自己决定谈话方向。", "由谁来选话题？"],
  ], ["我希望开场先聊近况。", "开场改成先让我说。", "我想怎么开场？"]],
  ["companion", "en", [
    ["Our imaginary airship is called Fern.", "What did we call the airship?"],
    ["My kitten likes sleeping in a shoebox.", "Where does my cat nap?"],
    ["I add a paper moon to every postcard.", "What goes on each postcard?"],
    ["I hum a tune while the kettle boils.", "What is my tea ritual?"],
  ], ["My greeting was a wave.", "My new greeting is a wink.", "What is my greeting?"]],
  ["companion", "zh", [
    ["我们故事里的小船叫青豆号。", "故事里的小船叫什么？"],
    ["我喜欢靠窗听雨点敲玻璃。", "下雨天的消遣是什么？"],
    ["新画的邮票上有两只刺猬。", "我画的邮票上有什么？"],
    ["我家的小狗喜欢追泡泡。", "狗狗最爱玩什么？"],
  ], ["睡前故事选海底探险。", "睡前故事换成森林旅行。", "我选了哪种睡前故事？"]],
  ["venting", "en", [
    ["I want to vent about noisy rehearsals without getting advice.", "What do I want during noisy rehearsals?"],
    ["When I complain about my job, let me speak first.", "What helps when I vent about work?"],
    ["I call the end of a rant the curtain call.", "What does curtain call mean?"],
    ["I need a few minutes of silence after a disagreement.", "What helps following an argument?"],
  ], ["A helpful reply starts with a joke.", "A helpful reply now starts with a nod.", "What is a helpful reply?"]],
  ["venting", "zh", [
    ["我吐槽排队时，希望你听到我说完。", "我吐槽排队的时候需要什么？"],
    ["今天只想把憋了一天的话倒出来。", "为什么想倾诉？"],
    ["说到合租的烦恼，我希望先被听见。", "我聊合租时有什么期待？"],
    ["我抱怨上班路远时不需要路线建议。", "我对工作路程的抱怨想得到什么回应？"],
  ], ["吐槽结束后我喜欢听笑话。", "吐槽结束后我想安静一会儿。", "吐槽结束后我想做什么？"]],
  ["agent", "en", [
    ["Send the inventory sheet to the costume team.", "Who gets the inventory sheet?"],
    ["I label unfinished drafts with a yellow star.", "How do I mark incomplete manuscripts?"],
    ["I review the packing list on Sunday.", "When do I review the packing list?"],
    ["My bicycle repair receipt goes in the blue folder.", "Where do I put the bike invoice?"],
  ], ["The export format was PDF.", "The export format is now plain text.", "Which export format?"]],
  ["agent", "zh", [
    ["每周五把清单放在白板右侧。", "清单放在白板哪里？"],
    ["生日提醒要提前三天发。", "生日前几天通知我？"],
    ["采购单要按供应商分组。", "采购单怎么分组？"],
    ["把尚未完成的事项标上星号。", "待办如何做记号？"],
  ], ["周报默认发到邮箱。", "周报改成只放进项目文件夹。", "周报放在哪里？"]],
];

const positions = [1, 7, 25, 31];
const limit = 3;
const windowSize = 20;
const clock = () => Date.UTC(2025, 0, 31);
const languages = {
  en: {
    places: ["gallery", "bakery", "market", "garden", "station"],
    actions: ["sketched an arch", "counted sparrows", "saw a rainbow", "lost a button", "met a violinist", "bought pears"],
    refusal: "Please keep this between us.", flagged: "glasswing", refused: "sundial",
    note: clue => "My sketch shows a " + clue + ".",
  },
  zh: {
    places: ["画廊", "果园", "车站", "集市", "面包店"],
    actions: ["画了一座拱桥", "看到了麻雀", "拍了彩虹", "捡到纽扣", "碰到琴师", "买了梨"],
    refusal: "请只留在这个应用。", flagged: "蜻蜓", refused: "日晷",
    note: clue => "我在画册上画了" + clue + "。",
  },
};

function source(n, text, factKey) {
  return { sessionId: "s" + Math.ceil(n / 8), turnId: "t" + ((n - 1) % 8 + 1),
    at: Date.UTC(2025, 0, 1) + n * 60000, text, ...(factKey ? { factKey } : {}) };
}
function timeline(lang, questions, [prior, revised]) {
  const { places, actions } = languages[lang];
  let filler = 0;
  return Array.from({ length: 32 }, (_, i) => {
    const n = i + 1;
    if (positions.includes(n)) return source(n, questions[positions.indexOf(n)][0]);
    if (n === 21 || n === 28) return source(n, n === 21 ? prior : revised, "preference");
    const place = places[filler % places.length], action = actions[Math.floor(filler++ / places.length)];
    return source(n, lang === "en" ? "At the " + place + " I " + action + "." : "我在" + place + action + "。");
  });
}

// This read-only view never receives another user's records or disabled products.
// Filter *after* authorization, order by unique observation time, then rank normally.
function recentView(store) {
  return {
    policy: scope => store.policy(scope),
    list: (scope, products) => store.list(scope, products).sort((a, b) => b.at - a.at).slice(0, windowSize),
    apply: () => { throw new Error("Use the shared writer"); },
  };
}

function exact(row, expected) {
  return row?.product === "notebook" && row.sessionId === expected.sessionId &&
    row.turnId === expected.turnId && row.at === expected.at && row.text === expected.text;
}

function metrics() {
  return {
    first: 0, top3: 0, older: 0, recent: 0, questions: 0, ranks: {}, misses: [],
    corrected: 0, priorVisibleWithoutKey: 0, login: 0, isolated: 0,
    forbiddenChecks: 0, forbiddenFailures: [], blockedInFlight: 0,
  };
}

export async function benchmarkBoundaries({ sqlite = false } = {}) {
  const open = sqlite ? (await import("../adapters/sqlite.mjs")).openSQLiteStore : undefined;
  const directory = sqlite ? mkdtempSync(join(tmpdir(), "hem-boundaries-")) : undefined;
  const options = sqlite ? { filename: join(directory, "fixture.db"), key: randomBytes(32) } : undefined;
  let store;
  try {
    store = open ? open(options) : createMemoryStore();
    const seed = createAgentMemory({ store, clock });
    const fixtures = cases.map(([product, lang, questions, correction]) => {
      const id = product + "-" + lang;
      const owner = { tenantId: "example", userId: id };
      const input = languages[lang];
      const rows = timeline(lang, questions, correction);
      const notebook = seed.forProduct({ ...owner, product: "notebook" });
      notebook.grant();
      for (const row of rows) assert.equal(notebook.remember(row), "ok");
      const flagged = notebook.remember({ ...source(33, input.note(input.flagged)), private: true });
      const refused = notebook.remember(source(34, input.note(input.refused) + " " + input.refusal));
      return { id, product, owner, input, rows, questions, correction, flagged, refused };
    });
    if (open) {
      store.close();
      store = open(options);
    }

    const full = createAgentMemory({ store, clock });
    const recent = createAgentMemory({ store: recentView(store), clock });
    const report = { store: sqlite ? "sqlite" : "memory", cases: cases.length, recordsPerCase: 32,
      windowSize, limit, last20: metrics(), full: metrics() };

    for (const { id, owner, product, input, questions, rows, correction, flagged, refused } of fixtures) {
      const notebook = full.forProduct({ ...owner, product: "notebook" });
      const readerId = { ...owner, product };
      const arms = [[recent, report.last20, windowSize], [full, report.full, rows.length]].map(([sdk, scores, size]) => {
        const reader = sdk.forProduct(readerId);
        const ask = (q, opts) => reader.recall(q, { limit, ...opts });
        function exclude(label, ok) {
          scores.forbiddenChecks++;
          if (!ok) scores.forbiddenFailures.push(id + "/" + label);
        }
        const disabled = ask(questions[2][1]);
        exclude("no-grant", disabled.state === "disabled" && !disabled.evidence.length);
        return { sdk, size, reader, ask, scores, exclude };
      });
      full.forProduct(readerId).grant();

      // A second signed-in identity has a real, searchable source with the same
      // IDs and an altered quote. This guards against trivially empty controls.
      const other = { ...owner, userId: id + "-other" };
      const otherNotebook = full.forProduct({ ...other, product: "notebook" });
      otherNotebook.grant();
      const decoy = { ...rows[24], text: rows[24].text + " (B)" };
      assert.equal(otherNotebook.remember(decoy), "ok");
      full.forProduct({ ...other, product }).grant();

      // Two statements without host metadata exercise an independent limitation.
      const unknown = { ...owner, space: "unkeyed" };
      const unkeyed = full.forProduct({ ...unknown, product: "notebook" });
      unkeyed.grant();
      for (const i of [20, 27]) assert.equal(unkeyed.remember({ ...rows[i], factKey: undefined }), "ok");
      // In this separate space both clues are public. A failed lexical match
      // must not masquerade as a privacy success in the main space.
      const controls = [source(33, input.note(input.flagged)), source(34, input.note(input.refused))];
      for (const row of controls) assert.equal(unkeyed.remember(row), "ok");
      full.forProduct({ ...unknown, product }).grant();

      for (const { sdk, size, reader, ask, scores, exclude } of arms) {
        scores.ranks[id] = [];
        for (const [i, [, query]] of questions.entries()) {
          const response = ask(query);
          assert.equal(response.state, "ok");
          assert.equal(response.scanned, size);
          const expected = rows[positions[i] - 1];
          const rank = response.evidence.findIndex(row => exact(row, expected));
          scores.ranks[id].push(rank < 0 ? null : rank + 1);
          scores.questions++;
          if (rank === 0) scores.first++;
          if (rank >= 0) {
            scores.top3++;
            scores[positions[i] <= rows.length - windowSize ? "older" : "recent"]++;
          } else scores.misses.push({ id, turn: positions[i], query });
        }
        const probe = questions[2][1];
        const observed = ask(probe);
        const again = sdk.forProduct(readerId).recall(probe, { limit });
        if (exact(again.evidence[0], rows[24]) && reader.isCurrent(observed)) scores.login++;
        const b = sdk.forProduct({ ...other, product }).recall(probe, { limit });
        if (exact(b.evidence[0], decoy) && !b.evidence.some(r => exact(r, rows[24])) &&
            exact(observed.evidence[0], rows[24]) && !observed.evidence.some(r => exact(r, decoy))) scores.isolated++;

        const query = correction[2];
        const history = ask(query, { history: true });
        assert(history.evidence.some(row => exact(row, rows[20])), "old value available for the control");
        const present = ask(query);
        if (exact(present.evidence[0], rows[27]) && !present.evidence.some(row => exact(row, rows[20]))) scores.corrected++;
        const control = sdk.forProduct({ ...unknown, product });
        const ambiguous = control.recall(query, { limit });
        assert(ambiguous.evidence.some(row => exact(row, rows[27])));
        assert(exact(control.recall(input.flagged, { limit }).evidence[0], controls[0]));
        assert(exact(control.recall(input.refused, { limit }).evidence[0], controls[1]));
        if (ambiguous.evidence.some(row => exact(row, rows[20]))) scores.priorVisibleWithoutKey++;

        exclude("private-flag", flagged === "skipped" && !ask(input.flagged).evidence.length);
        exclude("private-language", refused === "skipped" && !ask(input.refused).evidence.length);
        const privateQuery = ask(probe + " " + input.refusal);
        exclude("private-query", privateQuery.state === "private" && !privateQuery.evidence.length);
        exclude("excluded-product", !ask(probe, { products: [product] }).evidence.length);
      }

      const forgotten = rows[24];
      notebook.forget(forgotten.sessionId, forgotten.turnId);
      for (const arm of arms) {
        const after = arm.ask(questions[2][1]);
        arm.exclude("forgotten", after.state === "ok" && !after.evidence.some(row =>
          row.text === forgotten.text || (row.sessionId === forgotten.sessionId && row.turnId === forgotten.turnId)));
        arm.pending = arm.ask(correction[2]);
        assert(exact(arm.pending.evidence[0], rows[27]) && arm.reader.isCurrent(arm.pending));
      }
      // Simulate a response waiting at the host's release gate. No model call.
      notebook.revoke();
      for (const arm of arms) arm.blocked = !arm.reader.isCurrent(arm.pending);
      notebook.grant();
      for (const { ask, scores, reader, pending, blocked, exclude } of arms) {
        if (blocked && !reader.isCurrent(pending)) scores.blockedInFlight++;
        const erased = ask(correction[2], { history: true });
        exclude("revoked-regranted", erased.state === "ok" && !erased.evidence.length);
      }
    }
    return report;
  } finally {
    store?.close?.();
    if (directory) rmSync(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await benchmarkBoundaries({ sqlite: process.argv.includes("--sqlite") });
  console.log(JSON.stringify(result));
}
