import test from "node:test";
import assert from "node:assert/strict";
import { rankMemories } from "../dist/agent.js";

const turn = (at, text, extra = {}) => Object.freeze({
  at, text, product: "a", sessionId: "sample", turnId: String(at), ...extra,
});

test("snapshots replace facts before lexical, date and semantic matching across products", () => {
  const past = turn(1, "My favorite tea was oolong on 2024-05-03.", { factKey: "tea" });
  const current = turn(2, "I now prefer green tea.", { product: "b", factKey: "tea" });
  const future = turn(3, "I prefer black tea.", { factKey: "tea" });
  const records = Object.freeze([current, future, past]);
  const visited = [];
  assert.deepEqual(rankMemories(records, "oolong", {
    asOf: 2, semanticScore: row => { visited.push(row); return row === past ? 1 : 0; },
  }), []);
  assert.deepEqual(visited, [current]);
  assert.deepEqual(rankMemories(records, "2024年5月3日", { asOf: 2 }), []);
  assert.deepEqual(rankMemories(records, "tea", { asOf: 2 }), [current]);
  assert.deepEqual(rankMemories(records, "tea", { asOf: 1 }), [past]);
  assert.deepEqual(rankMemories(records, "tea", { asOf: 2, history: true }), [current, past]);
});

test("same-time updates and ranking ties do not depend on input order", () => {
  const a = turn(1, "tulip pink", { factKey: "flower" });
  const b = turn(1, "tulip yellow", { factKey: "flower", turnId: "2" });
  const c = turn(1, "tulip garden", { sessionId: "z" });
  for (const rows of [[a, b, c], [c, b, a], [b, a, c]])
    assert.deepEqual(rankMemories(rows, "tulip"), [c, b]);
});

test("colloquial bilingual lookup, whole words and literal multi-word aliases", () => {
  const records = [
    turn(1, "妈妈喜欢看木偶戏。"), turn(2, "My bicycle is silver."),
    turn(3, "We had a birthday party."), turn(4, "The archive label is 海盐计划。"),
  ];
  assert.deepEqual(rankMemories(records, "Do you remember what I said about my mom?"), [records[0]]);
  assert.deepEqual(rankMemories(records, "你还记得我之前提到的单车吗？"), [records[1]]);
  assert.deepEqual(rankMemories(records, "What about art?"), []);
  assert.deepEqual(rankMemories(records, "Do you remember Project Brine?", {
    aliases: [["海盐计划", "project brine"]],
  }), [records[3]]);
  assert.deepEqual(rankMemories(records, "Project Brine"), []);
  assert.deepEqual(rankMemories(records, "还记得我上回说的松子吗？"), []);
  assert.deepEqual(rankMemories(records, "上次说过什么？"), []);
});

test("a single Han noun can distinguish two preferences", () => {
  const tea = turn(1, "我最喜欢的茶是普洱。");
  const color = turn(2, "我最喜欢的颜色是绿色。");
  assert.deepEqual(rankMemories([tea, color], "我最爱的茶"), [tea]);
});

test("only direct self-introductions and moves replace unkeyed names and homes", () => {
  const records = [
    turn(1, "我叫小林。"), turn(2, "I live in Boston."), turn(3, "请叫我小秋。"),
    turn(4, "更正一下，我现在住在苏州。"), turn(5, "我叫了一辆出租车。"),
    turn(6, "如果我搬到广州。"), turn(7, "What if I moved to Paris?"),
    turn(8, "Call me tomorrow."), turn(9, "我以前住在南京。"),
    turn(10, "我叫了车。"), turn(11, "Call me a taxi."), turn(12, "我叫网约车。"),
    turn(13, "小狗跑到田里了。"),
  ];
  assert.deepEqual(rankMemories(records, "请问我叫什么名字呀？"), [records[2]]);
  assert.deepEqual(rankMemories(records, "What's my name?"), [records[2]]);
  assert.deepEqual(rankMemories(records, "我现在住在哪儿？"), [records[3]]);
  assert.deepEqual(rankMemories(records, "我搬到哪里了？"), [records[3]]);
  assert.deepEqual(rankMemories(records, "Where do I live?", {history: true}), [records[3], records[1]]);
  assert.deepEqual(rankMemories(records, "Boston"), []);
  assert.deepEqual(rankMemories(records, "Boston", {history: true}), [records[1]]);
  assert.deepEqual(rankMemories(records, "出租车"), [records[4]]);
});

test("dates use UTC or an explicit date mention and do not broaden a topic query", () => {
  const first = turn(Date.parse("2024-02-29T23:59:59Z"), "We watched a play.");
  const next = turn(first.at + 1000, "More theater.");
  const mentioned = turn(next.at + 1000, "我在2024年2月29日买了面包。");
  const records = [first, next, mentioned];
  assert.deepEqual(rankMemories(records, "2024/2/29"), [mentioned, first]);
  assert.deepEqual(rankMemories(records, "2024年2月29日我说了什么？"), [mentioned, first]);
  assert.deepEqual(rankMemories(records, "2024-02-29 面包"), [mentioned]);
  assert.deepEqual(rankMemories(records, "2024年3月1日 theater"), [next]);
  assert.deepEqual(rankMemories(records, "2024-02-30 play"), []);
  assert.deepEqual(rankMemories(records, "2024-03-01 play"), []);
});

test("strong semantic-only hits, weak corroboration and invalid scores", () => {
  const records = [turn(1, "午后散步"), turn(2, "Drizzle"), turn(3, "Rain"), turn(4, "Hail")];
  assert.deepEqual(rankMemories(records, "weather", {
    semanticScore: (r, query) => {
      assert.equal(query, "weather");
      return [0, NaN, 0.75, 0.74, Infinity][r.at];
    },
  }), [records[1]]);
  assert.deepEqual(rankMemories(records, "rain drizzle", {
    semanticScore: r => r === records[1] ? 0.3 : 0, limit: 1,
  }), [records[1]]);
});

test("duplicate context, empty queries, invalid times and limits", () => {
  const latest = turn(2, "ＣＯＦＦＥＥ  beans!");
  const records = [turn(1, "Coffee beans."), latest, turn(NaN, "Coffee"), turn(Date.now() + 86400000, "Coffee")];
  assert.deepEqual(rankMemories(records, "coffee"), [latest]);
  assert.deepEqual(rankMemories(records, "  ", {semanticScore: () => 1}), []);
  for (const options of [{limit: 0}, {limit: NaN}, {asOf: NaN}])
    assert.deepEqual(rankMemories(records, "coffee", options), []);
});

for (const count of [1000, 5000]) {
  test("rare early and middle turns survive " + count + " noisy cross-session turns", () => {
    const records = Array.from({ length: count }, (_, index) => turn(index, "工作日志 meeting notes " + index, {
      sessionId: String(Math.floor(index / 7)), product: ["a", "b", "c"][index % 3],
    }));
    const earliest = records[0] = turn(0, "纸鸢档案夹在书柜底部。");
    const middle = records[count / 2] = turn(count / 2, "The codename is Moonstone.");
    assert.deepEqual(rankMemories(records, "之前工作日志里提过的纸鸢档案呢？"), [earliest]);
    assert.deepEqual(rankMemories(records, "What did I say about Moonstone in my meeting notes?"), [middle]);
    assert.deepEqual(rankMemories(records, "还记得我上次说的草莓吗？"), []);
    assert.deepEqual(rankMemories(records, "Any meeting notes about opals?"), []);
  });
}
