import {readFileSync} from "node:fs";
import assert from "node:assert/strict";

export const cost=JSON.parse(readFileSync("site/benchmarks/cost.json","utf8"));
const {runs,replay,stories,tokens,machine}=cost;
const median=n=>n.slice().sort((a,b)=>a-b)[1];
const range=(n,d=2)=>Math.min(...n).toFixed(d)+"–"+Math.max(...n).toFixed(d);
const at=(i,fn)=>runs.map(run=>fn(run[i].compact,run[i].classic));
const mb=n=>(n/1e6).toFixed(2);
const counts=entries=>entries.reduce((n,r)=>n+r.cases,0);
const all=r=>at(3,r);
const built=replay.reduce((n,r)=>n+r.indexBuilt,0);
const used=replay.reduce((n,r)=>n+r.usedIndex,0);
const fallback=counts(replay)-used;
export const memoryCost={
  p50:range(all(c=>c.freeRead.p50)),
  p95:range(all(c=>c.freeRead.p95)),
  cold:range(all(c=>c.indexedFirstMs)),
  before:mb(median(all((_c,a)=>a.bytes))),after:mb(median(all(c=>c.indexedBytes))),
  common:range(all(c=>c.commonMs),0),
  limited:range(all(c=>c.broadBudget.p50)),
  saved:(100*(1-median(all(c=>c.indexedBytes))/median(all((_c,a)=>a.bytes)))).toFixed(1),
  build:range(all(c=>c.indexMs/1000),1),
};
assert.equal(cost.sdk,"0.6.0");
assert.equal(counts(replay),970);
assert(replay.every(r=>r.cases===r.exactRankings&&r.usedIndex<=r.indexBuilt&&r.indexBuilt<=r.cases));
assert.deepEqual(stories.map(s=>s.revokedSources),[0,0,0]);
assert.deepEqual([stories[0].first.matched,stories[0].ambiguous],[3,"ask-which"]);
assert.equal(tokens.encoder,"o200k_base");

export function costChapter({lang,t,section,github,link}){
  const c=memoryCost;
  const data=link((lang==="zh"?"../../":"../")+"benchmarks/cost.json",t("三次原始测量 JSON","All three runs · JSON"));
  const how=link(github+"/blob/v0.6.0/docs/cost.md",t("测量方法和脚本","Reproduction guide"));
  const columns=[t("用户发言","Turns"),t("原存储","Classic"),t("紧凑存储","Compact"),t("含索引","Indexed"),t("重复查找","Warm p50")];
  const sample=tokens.cases[lang];
  const s=stories[1];
  const englishExample=s.first.reason==="ask-which"&&s.clarified.matched===3&&s.clarified.extra===0;
  return section("cost",t("v0.6.0　成本与速度","v0.6.0　Time and space"),
    t("查三句旧话，要付出多少？","What does it cost to recall three lines?"),
    t("三款模拟应用用同一账号。只有第一句说了「修表铺」，后两句讲的是同一个人的决定和后来的事。写入时已确认三句属于同一件事，查找时只输入店名。",
      "Three apps, one account. Only the first message mentions the repair shop. All three share a confirmed topic at write time. At search time we supply just the words for the shop."),
    `<h3>${t("发给模型的内容","What reaches the model")}</h3>
    <p>${t("同样三条中文原话，连同日期和使用提示，从 "+sample.previous+" 个 token 减到 "+sample.compact+" 个。只带最新一句要 "+sample.tight+" 个。没找到依据时，不附加任何记忆。原话太长放不下，就不截断它。","The same three English turns, dates and instructions fit in "+sample.compact+" tokens, down from "+sample.previous+". The latest alone takes "+sample.tight+". No match adds zero memory tokens. A turn that won’t fit is omitted whole.")}</p>
    <p class="caption">${t("用 o200k_base 实数这段文字。只算附加的记忆，不含对话本身、模型回复和消息封装。","Counted with o200k_base. Only the extra context is measured. Chat framing, the conversation and model output are excluded.")}</p>
    <h3>${t("十万轮短消息，查一条旧记忆要多少时间和磁盘空间？","How much space does encrypted SQLite use for 100,000 turns?")}</h3>
    <p>${t("在这组重复较多的短句里，按「修表铺」查一件旧事，预热后的中位数为 "+c.p50+" 毫秒。加密 SQLite 文件从 "+c.before+" MB 降到 "+c.after+" MB。含检索索引，少占约 "+c.saved+"%。","A hundred thousand short, repetitive user messages take "+c.after+" MB including the search index. That is about "+c.saved+"% less space than the "+c.before+" MB classic file.")}</p>
    <div class="table-wrap" tabindex="0" role="region" aria-label="${t("文件大小与读取时间","File size and retrieval times")}"><table><caption>${t("文件大小为 MB，最后一列为毫秒","File sizes in MB, final column in ms")}</caption>
      <thead><tr>${columns.map(x=>`<th scope="col">${x}</th>`).join("")}</tr></thead>
      <tbody>${runs[0].map(({total},i)=>`<tr><th scope="row">${total.toLocaleString("en-US")}</th>${[
        mb(median(at(i,(_c,b)=>b.bytes))),mb(median(at(i,c=>c.bytes))),mb(median(at(i,c=>c.indexedBytes))),range(at(i,c=>c.freeRead.p50))
      ].map(x=>`<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <h3>${t("查「修表铺」和查「图书馆」","A rare clue and a common word")}</h3>
    <p>${t("十万条时，预建索引用了 "+c.build+" 秒。重新打开后，第一次查「修表铺」用了 "+c.cold+" 毫秒。之后每组查 31 次，中位数为 "+c.p50+" 毫秒，第 95 百分位为 "+c.p95+" 毫秒。",
      "At 100,000 turns the index took "+c.build+" seconds to build. The first shop query after reopening took "+c.cold+" ms. Each run then repeated it 31 times. Median latency was "+c.p50+" ms, with p95 of "+c.p95+" ms.")}</p>
    <p>${t("「图书馆」出现了几千次。放开读取限制，单次要 "+c.common+" 毫秒。把读取上限设为 64 条时，系统会请人缩小范围，重复查询中位数为 "+c.limited+" 毫秒。这时不会交出一份不完整的回忆。",
      "The word for library appears thousands of times. An uncapped search took "+c.common+" ms. With a 64-record limit, it asked for a narrower question in "+c.limited+" ms (median) and returned no partial evidence.")}</p>
    <p class="caption">${t("本机 "+machine.cpu+"，Node "+machine.node+"，三次独立测量。文件取中位数，耗时给出范围。未计网络和模型推理。机器忙时会更慢。较早的开发版曾测到“图书馆”单次超过半秒。","Local "+machine.cpu+", Node "+machine.node+". Three separate runs under variable load. Median file size and ranges of timings. No network or model latency. On a busier machine a prior development build took over half a second for a library query.")}</p>
    <h3>${t("没有预先标注呢？","What if nobody linked the messages?")}</h3>
    <p>${t("另一次测试把三句没有话题编号的原话，放进 4,997 条干扰发言。先用「钥匙」找到六月的原话，再沿着「修表铺」和「工作台」找到前后两句。","In a different test, we mixed three untagged messages with 4,997 distractors. “Keys” found the June message. Shared phrases for the shop and the workbench led to the earlier and later messages.")}</p>
    ${englishExample?`<p>${t("把干扰内容换成公开开发集的英文发言时，出现了多把钥匙。第一次只建议追问。补上「修表铺」以后才找齐三句。","With English distractors from a public development set, there was more than one set of keys. The first search asked for clarification. Adding “repair shop” brought back all three.")}</p>`:""}
    <p class="caution">${t("在 LongMemEval-S 的 970 次中英文对照中，"+built+" 次建成了索引，"+used+" 次实际使用了索引，"+fallback+" 次回到全量检索。全部结果的前五条来源和顺序与全量检索一致。中英文题有重叠，原来的漏检仍然存在。",
      "Across 970 overlapping English and translated LongMemEval-S cases, "+built+" indexes were built, "+used+" reads used one and "+fallback+" fell back to a scan. Top-five source IDs and order matched a full scan, misses included.")}</p>
    <div class="sources">${how}${data}${link("#public-sources",t("查看漏检情况","See retrieval misses"))}</div>`);
}
