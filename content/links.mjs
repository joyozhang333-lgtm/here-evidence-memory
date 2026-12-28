export function illustrateLinks(t){
  return `<p>${t("四月，她提到“制图室”。七月，她只说了自己的决定。她后来换了应用，两句话也没有相同的标签。","She mentioned the drafting studio in April. In July she made a decision in another app without repeating the name.")}</p>
  <div class="link-story">
    <div><small>${t("四月二日 · 日记","2 April · Journal")}</small><p id="first-visit">${t("我在考虑换工作，离开制图室。","I might leave the drafting studio.")}</p></div>
    <div><small>${t("七月十六日 · 陪伴对话","16 July · Companion")}</small><p id="next-visit">${t("我决定留下来，和伙伴们继续画地图。","I decided to stay and work on maps with my team.")}</p></div>
  </div>
  <p>${t("如果她确认这两次讲的是同一件事，就可以把它们关联起来。再搜“制图室”，会得到什么？","If she confirms these visits concern the same decision, she can link them. What does a search for “drafting studio” return then?")}</p>
  <button type="button" class="try" id="confirm-thread" hidden></button>
  <div class="link-output" aria-live="polite" aria-atomic="true">
    <strong id="link-count"></strong><ol id="link-results"></ol>
  </div>
  <p class="caption">${t("虚构示例。关联和解除只改变检索关系，原话、日期和出处都保留。","Fictional example. Linking changes what search can follow. It preserves the original words, dates and sources.")}</p>`;
}
