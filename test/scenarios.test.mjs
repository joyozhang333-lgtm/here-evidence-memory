import test from "node:test";
import assert from "node:assert/strict";
import { createAgentMemory } from "../dist/agent.js";
import { scenarios } from "../site/scenarios.js";

// Questions a reader might ask in a later session about each of the shorter examples.
const followUps = {
  counseling: {
    zh: ["我喜欢一次问几个问题？", "我说卡住了是什么意思？"],
    en: ["How many questions at a time feel right?", "What did I mean by “I froze”?"]
  },
  companion: {
    zh: ["我的小说读到第四章了吗？", "窗台上的薄荷取了什么名字？"],
    en: ["How far did I read in the lighthouse story?", "What did I name the mint on my windowsill?"]
  },
  listening: {
    zh: ["我说完烦心事后想听建议吗？", "我说今天到这儿吧，要怎么回？"],
    en: ["How do I like to be offered advice?", "How do I like to end the chat when I’ve had enough for today?"]
  },
  "personal-agent": {
    zh: ["带大箱子换火车，留多久合适？", "读书会练习题的答案怎么排版？"],
    en: ["How much time should I leave between trains with a suitcase?", "Where do the answers go for the book club quizzes?"]
  }
};

function products(story) {
  const memory = createAgentMemory({clock: () => 3});
  const app = (product, userId = "one") => memory.forProduct({tenantId: "demo", userId, product});
  return { source: app(story.source), reader: app(story.reader), other: app(story.reader, "two") };
}

test("the site has four bilingual scenarios with distinct, stable preference keys", () => {
  assert.deepEqual(scenarios.map(({id}) => id), Object.keys(followUps));
  assert.equal(new Set(scenarios.map(({en}) => en.factKey)).size, scenarios.length);
  for (const {en, zh} of scenarios) {
    assert.equal(en.factKey, zh.factKey);
    assert.match(en.factKey, /^[a-z][a-z_]*$/);
    for (const story of [en, zh]) {
      for (const key of ["name", "headline", "lead", "source", "reader", "first", "updated", "query", "why", "limit"]) {
        assert.ok(story[key]?.trim(), key);
      }
      assert.notEqual(story.source, story.reader);
      assert.notEqual(story.first, story.updated);
      assert.equal(story.more.length, 2);
      for (const example of story.more) {
        for (const key of ["title", "before", "after", "guard"]) assert.ok(example[key]?.trim(), key);
      }
    }
  }
});

for (const scenario of scenarios) {
  for (const lang of ["zh", "en"]) {
    const story = scenario[lang];
    const label = scenario.id + " / " + lang;
    test(label + " — only the latest authorized words cross sessions and products", () => {
      const {source, reader, other} = products(story);
      const first = {sessionId: "first", turnId: "1", at: 1, text: story.first, factKey: story.factKey};
      const update = {sessionId: "later", turnId: "2", at: 2, text: story.updated, factKey: story.factKey};
      assert.equal(source.remember(first), "disabled");
      source.grant();
      assert.equal(source.remember(first), "ok");
      assert.equal(reader.recall(story.query).state, "disabled");
      reader.grant();
      const original = reader.recall(story.query);
      assert.deepEqual(original.evidence, [{...first, product: story.source}]);
      assert.ok(reader.isCurrent(original));

      assert.equal(source.remember(update), "ok");
      assert.equal(reader.isCurrent(original), false);
      const latest = reader.recall(story.query);
      assert.deepEqual(latest.evidence, [{...update, product: story.source}]);
      assert.ok(reader.isCurrent(latest));

      other.grant();
      assert.deepEqual(other.recall(story.query).evidence, []);
      assert.ok(reader.isCurrent(latest));
      source.revoke();
      assert.equal(reader.isCurrent(latest), false);
      assert.deepEqual(reader.recall(story.query).evidence, []);
      source.grant();
      assert.deepEqual(reader.recall(story.query, {history: true}).evidence, []);
    });

    test(label + " — short examples retrieve the relevant user quote", () => {
      const {source, reader} = products(story);
      source.grant();
      reader.grant();
      for (const [i, {before}] of story.more.entries()) {
        assert.equal(source.remember({sessionId: "examples", turnId: String(i), text: before}), "ok");
      }
      for (const [i, query] of followUps[scenario.id][lang].entries()) {
        assert.equal(reader.recall(query).evidence[0]?.text, story.more[i].before, query);
      }
    });
  }
}

test("listening — the host marks the story private and shares only the selected preference", () => {
  const listening = scenarios.find(({id}) => id === "listening");
  for (const [story, detail] of [[listening.zh, "我在站台上等了好久。"], [listening.en, "I waited on the platform for ages."]]) {
    const {source, reader} = products(story);
    source.grant();
    reader.grant();
    assert.equal(source.remember({sessionId: "talk", turnId: "1", text: detail, private: true}), "skipped");
    assert.equal(source.remember({sessionId: "talk", turnId: "2", text: story.first, factKey: story.factKey}), "ok");
    assert.deepEqual(reader.recall(detail).evidence, []);
    const preference = reader.recall(story.query);
    assert.equal(preference.scanned, 1);
    assert.equal(preference.evidence[0]?.text, story.first);
  }
});

test("a new grant can see existing quotes in this space and revoking a correction may reveal a prior source", () => {
  const memory = createAgentMemory({clock:()=>3});
  const app = (product,space="personal") => memory.forProduct({tenantId:"test",userId:"user",space,product});
  const original=app("notes"), revision=app("planner"), later=app("companion"), work=app("companion","work");
  const entry={sessionId:"A",turnId:"1",factKey:"home",at:1,text:"I moved to London."};
  original.grant();
  revision.grant();
  assert.equal(original.remember(entry),"ok");
  assert.equal(revision.remember({...entry,at:2,text:"I moved to Paris."}),"ok");
  const read=client=>client.recall("Where did I move?");
  assert.equal(read(later).state,"disabled");
  later.grant();
  work.grant();
  assert.deepEqual(read(work).evidence,[]);
  const current=read(later);
  assert.deepEqual(current.evidence.map(x=>x.text),["I moved to Paris."]);
  revision.revoke();
  assert.equal(later.isCurrent(current),false);
  assert.deepEqual(read(later).evidence.map(x=>x.text),[entry.text]);
  const pending=original.beginTurn();
  original.clear();
  assert.equal(pending.commit(entry),"stale");
  assert.deepEqual(read(later).evidence,[]);
});
