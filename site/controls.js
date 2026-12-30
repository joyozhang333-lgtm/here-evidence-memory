for(const costPanel of document.querySelectorAll("#token-comparison,#source-budget")){
  const field=costPanel.querySelector("fieldset");
  const update=()=>{
    const cap=field.querySelector("input:checked").value;
    for(const row of costPanel.querySelectorAll("[data-cap]"))row.hidden=row.dataset.cap!==cap;
  };
  field.addEventListener("change",update);
  field.disabled=false;
  field.hidden=false;
  update();
}

const zh=document.documentElement.lang==="zh-Hans";
const t=(z,en)=>zh?z:en;
const $=id=>document.getElementById(id);
for (const button of document.querySelectorAll("[data-copy],[data-share]")) {
  if (!navigator.clipboard?.writeText) break;
  button.hidden=false;
  const initial=button.textContent;
  let timer;
  button.addEventListener("click",async()=>{
    try {
      const text=button.hasAttribute("data-share")?document.querySelector('link[rel="canonical"]').href:$(button.dataset.copy).textContent;
      await navigator.clipboard.writeText(text);
      button.textContent=t("已复制","Copied");
    } catch {
      button.textContent=t("请手动复制","Copy manually");
    }
    clearTimeout(timer);
    timer=setTimeout(()=>{button.textContent=initial;},2000);
  });
}
