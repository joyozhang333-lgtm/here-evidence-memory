const zh = document.documentElement.lang === "zh-Hans";
const select = (en, cn) => zh ? cn : en;
const $ = (id) => document.getElementById(id);

for (const button of document.querySelectorAll("[data-copy]")) {
  if (!navigator.clipboard?.writeText) break;
  button.hidden = false;
  const label = button.querySelector("span");
  const initial = label.textContent;
  let reset;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($(button.dataset.copy).textContent);
      label.textContent = select("Copied", "已复制");
    } catch {
      label.textContent = select("Select text to copy", "请选中代码复制");
    }
    clearTimeout(reset);
    reset = setTimeout(() => { label.textContent = initial; }, 2000);
  });
}

// Every tab starts with the same synthetic fixture. No networked store, model or browser storage.
function runScenario(createAgentMemory, scenario) {
  const clock = Date.UTC(2026, 1, 1);
  const memory = createAgentMemory({ clock: () => clock });
  const owner = { tenantId: "demo", userId: "u1" };
  const planner = memory.forProduct({ ...owner, product: "planner" });
  const another = scenario === "other";
  const tutor = memory.forProduct({ ...owner, userId: another ? "u2" : "u1", product: "tutor" });
  planner.grant();
  tutor.grant();
  const original = select("I moved to Hangzhou.", "我搬到了杭州。");
  const update = select("I moved to Chengdu.", "我搬到了成都。");
  planner.remember({ sessionId: "01", turnId: "1", text: original, factKey: "home", at: Date.UTC(2026, 0, 1) });
  if (scenario === "update") {
    planner.remember({ sessionId: "02", turnId: "2", text: update, factKey: "home", at: Date.UTC(2026, 0, 15) });
  }
  if (scenario === "revoke") planner.revoke();
  const receipt = tutor.recall($("question").textContent);
  if (!tutor.isCurrent(receipt)) throw new Error("Stale demo");
  const [record] = receipt.evidence;
  $("writer").textContent = scenario === "update" ? select("Updated in a later session", "另一次对话中更正") : select("First session", "第一次对话");
  $("statement").textContent = scenario === "update" ? original + " → " + update : original;
  $("reader").textContent = another ? select("Another account", "另一个账号") : select("Next session", "另一次对话");
  $("evidence-label").textContent = record ? select("Retrieved evidence", "检索到的原话") : select("No matching evidence", "没有返回记录");
  $("evidence").textContent = record ? record.text : another
    ? select("This tutor belongs to a different user.", "这位学习助手属于另一个用户。")
    : select("The planner’s records were removed.", "日程助手已撤销共享，来源记录已删除。");
  $("source").textContent = record
    ? select(`Source · ${record.product} / session ${record.sessionId} / turn ${record.turnId}`, `来源 · 日程助手 / 会话 ${record.sessionId} / 第 ${record.turnId} 轮`)
    : select(`${receipt.scanned} records scanned`, `扫描了 ${receipt.scanned} 条记录`);
}

async function start() {
  const { createAgentMemory } = await import("./agent.js");
  const render = () => runScenario(createAgentMemory, document.querySelector("[name=scenario]:checked").value);
  render();
  $("scenarios").addEventListener("change", render);
  $("scenarios").disabled = false;
  $("demo-state").textContent = select("Runs locally", "本地运行");
}
start().catch(() => {
  $("scenarios").hidden = true;
  $("demo-state").textContent = select("Static example", "静态示例");
});
