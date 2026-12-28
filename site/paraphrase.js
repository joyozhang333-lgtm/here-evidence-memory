// Replay one known miss from the boundary fixture. The example-specific alias
// changes only this lookup. The benchmark runs separately with no custom aliases.
const samples = {
  zh: {
    product: "counseling",
    text: "我更习惯自己决定谈话方向。",
    query: "由谁来选话题？",
    terms: ["选话题", "决定谈话方向"],
  },
  en: {
    product: "companion",
    text: "I hum a tune while the kettle boils.",
    query: "What is my tea ritual?",
    terms: ["tea ritual", "kettle boils"],
  },
};

export async function mountParaphrase(page = document, load = () => import("./agent.js")) {
  const section = page.getElementById("paraphrase");
  const button = section?.querySelector("#alias-try");
  const output = section?.querySelector("#alias-output");
  if (!button || !output) return;

  const zh = page.documentElement.lang === "zh-Hans";
  const sample = zh ? samples.zh : samples.en;
  button.disabled = true;
  function unavailable() {
    button.disabled = true;
    output.textContent = zh ? "暂时无法运行示例，请刷新后重试。" : "Demo unavailable. Reload to retry.";
  }
  try {
    const { createAgentMemory } = await load();
    const memory = createAgentMemory();
    const owner = { tenantId: "example", userId: sample.product + (zh ? "-zh" : "-en") };
    const writer = memory.forProduct({ ...owner, product: "notebook" });
    const reader = memory.forProduct({ ...owner, product: sample.product });
    writer.grant();
    reader.grant();
    if (writer.remember({ sessionId: "s4", turnId: "t7", text: sample.text }) !== "ok") return unavailable();

    let enabled = false;
    function render() {
      const receipt = reader.recall(sample.query, { aliases: enabled ? [sample.terms] : [], limit: 3 });
      if (!reader.isCurrent(receipt) || receipt.scanned !== 1) return unavailable();
      const [quote] = receipt.evidence;
      const mode = zh ? (enabled ? "补上词表后，" : "未设置词表，") : (enabled ? "Alias added. " : "No aliases. ");
      output.textContent = mode + (zh
        ? (quote ? "找到原话「" + quote.text + "」" : "未找到原话。")
        : (quote ? "Found “" + quote.text + "”" : "No matching quote."));
      button.textContent = zh
        ? (enabled ? "移除词表再试" : "补上词表再试")
        : (enabled ? "Remove the alias and retry" : "Add an alias and retry");
      button.disabled = false;
    }
    button.onclick = () => {
      enabled = !enabled;
      try { render(); } catch { unavailable(); }
    };
    render();
  } catch {
    unavailable();
  }
}
