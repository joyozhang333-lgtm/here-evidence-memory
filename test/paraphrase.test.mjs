import assert from "node:assert/strict";
import test from "node:test";
import { mountParaphrase } from "../site/paraphrase.js";
import { benchmarkBoundaries } from "../scripts/benchmark-boundaries.mjs";

function fixture(lang) {
  const button = { disabled: true, textContent: "" };
  const output = { textContent: "" };
  const section = { querySelector: selector => ({ "#alias-try": button, "#alias-output": output })[selector] };
  return {
    button, output,
    page: { documentElement: { lang }, getElementById: id => id === "paraphrase" ? section : null },
  };
}

const { full } = await benchmarkBoundaries();
for (const [lang, id, query, quote, before, after, add, remove] of [
  ["zh-Hans", "counseling-zh", "由谁来选话题？", "我更习惯自己决定谈话方向。",
    "未设置词表，未找到原话。", "补上词表后，找到原话「我更习惯自己决定谈话方向。」", "补上词表再试", "移除词表再试"],
  ["en", "companion-en", "What is my tea ritual?", "I hum a tune while the kettle boils.",
    "No aliases. No matching quote.", "Alias added. Found “I hum a tune while the kettle boils.”",
    "Add an alias and retry", "Remove the alias and retry"],
]) {
  test(lang + " replays a known miss with and without one explicit alias", async () => {
    assert(full.misses.some(m => m.id === id && m.turn === 31 && m.query === query));
    const { page, button, output } = fixture(lang);
    await mountParaphrase(page, () => import("../dist/agent.js"));
    assert.equal(button.disabled, false);
    assert.equal(output.textContent, before);
    assert.equal(button.textContent, add);
    button.onclick();
    assert.equal(button.textContent, remove);
    assert.equal(output.textContent, after);
    assert(output.textContent.includes(quote));
    button.onclick();
    assert.equal(button.textContent, add);
    assert.equal(output.textContent, before);
  });
}

test("an unavailable module cannot masquerade as a failed search", async () => {
  const { page, button, output } = fixture("en");
  await mountParaphrase(page, async () => { throw new Error("offline"); });
  assert.equal(button.disabled, true);
  assert.equal(output.textContent, "Demo unavailable. Reload to retry.");
});
