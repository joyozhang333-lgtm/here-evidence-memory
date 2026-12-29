import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const report=JSON.parse(readFileSync(new URL("../site/benchmarks/clues.json",import.meta.url)));
const rounds=JSON.parse(readFileSync(new URL("../site/benchmarks/rounds.json",import.meta.url)));
assert.deepEqual(rounds.results.map(r=>r.rounds),[1000,5000]);
for(const r of rounds.results){
  assert.equal(r.messages,r.rounds*2);
  assert.equal(r.visits,r.rounds/20);
  assert([r.recovered,r.excluded,r.duplicates,r.inserted].every(x=>x===r.rounds));
}
assert(rounds.withdrawal&&rounds.controls===3&&rounds.modelCalls===0);
const both=key=>["zh","en"].map(l=>report.distinct.languages[l].find(r=>r.n===50000)[key].found);
assert.deepEqual(both("two"),[[109,109],[66,66]]);
assert.deepEqual(both("more"),both("two"));
assert.deepEqual(both("third"),[[121,121],[98,98]]);
const range=([lo,hi])=>lo===hi?String(lo):lo+"–"+hi;
const local=(v,d)=>Number(v).toFixed(d);
export function cluesChapter({lang,t,go,section,link,github}){
  const title=t("多读一些，还是多想起一个词？","Read more or remember one more word?");
  const summary=t("5 万条不同的中文发言里，给两个原词，128 次找回 109 次。把读取上限从 64 条放宽到 256 条，结果没变。能再想起一个词时，找回了 121 次。",
    "With 50,000 distinct English messages, two exact clues found the target 66 times in 128 trials. Raising the read limit from 64 to 256 didn’t improve that. With a third clue where available, it appeared 98 times.");
  const table=[["zh",t("中文","Chinese")],["en",t("英文","English")]].map(([l,label])=>
    report.distinct.languages[l].filter(x=>x.n>1000).map(x=>`<tr>
      <th scope="row">${label} · ${x.n.toLocaleString("en-US")}</th>
      <td>${range(x.two.found)}</td><td>${range(x.more.found)}</td><td><strong>${range(x.third.found)}</strong></td>
      </tr>`).join("")).join("");
  const entry=report.distinct.languages[lang].at(-1);
  const pair=report.synthetic.languages[lang].at(-1);
  assert.equal(pair.tokens,44);
  assert.deepEqual(pair.reads,[1,2]);
  const mb=arr=>range(arr.map(v=>local(v/1e6,2)));
  const small=report.distinct.languages[lang].find(row=>row.n===5000);
  const time=range(pair.p50Ms.map(v=>local(v,3)));
  const tail=range(pair.p95Ms.map(v=>local(v,3)));
  return section("clues",t("按原词查找 · 0.6.4","Literal search · 0.6.4"),title,summary,
    `<table class="clue-table"><caption>${t("每组 128 次，目标原话出现在前五条的次数","How often was the right message in the top five? 128 searches per row")}</caption>
    <thead><tr><th scope="col">${t("语料 · 条数","Text · turns")}</th>
      <th scope="col">${t("两个词","2 clues")}<br>${t("读 ≤64","≤64")}</th><th scope="col">${t("两个词","2 clues")}<br>${t("读 ≤256","≤256")}</th>
      <th scope="col">${t("多一个词","Extra clue")}<br>${t("读 ≤64","≤64")}</th></tr></thead><tbody>${table}</tbody></table>
    <p>${t("从 LongMemEval-S 英文版和中文译本里分别取不重复的用户发言，重新编成测试记录。每次从目标句里按固定位置取词，能取到第三个时再加上。只算按原词查找，不测换说法、理解或最终回答。",
      "We deduplicated user messages from LongMemEval-S and its Chinese translation and rebuilt the test histories. The clues come from fixed positions in the target. We added another fragment when present. This measures exact lookup. Paraphrases and answer quality require different tests.")}</p>
    <p>${t("为什么没找全？5 万条中文里，两个词的 128 次查询有 6 次超过预算，另有 13 次排在第五条之后。用户只记得大意时，先问一个具体细节，也可以换用语义检索。",
      "Why the misses? In the 50,000-message English test, 31 lookups exceeded the 64-read limit. Another 31 targets ranked below fifth. If the person remembers only the idea, ask for a detail or switch to semantic search.")}</p>
    <h3>${t("加上索引，长期记忆占多大空间？","How much space does the search index add?")}</h3>
    <p>${t("这组 5,000 条中文发言，SQLite 主文件从 ","With 5,000 English messages, the SQLite file grew from ")}${mb(small.beforeBytes)} MB${t(" 增至 "," to ")}${mb(small.indexed.fileBytes)} MB${t("。5 万条时，从 "," with the index. For 50,000 messages it grew from ")}${mb(entry.beforeBytes)} MB${t(" 增至 "," to ")}${mb(entry.indexed.fileBytes)} MB${t("。",".")}</p>
    <p class="caution">${t("含加密原话、词语索引及文件分配空间。这里没开下一句索引，也没算备份、附件和原产品自己的聊天记录。","Includes encrypted originals, the lexical index and allocated space. Excludes the optional next-message index, backups, attachments and the source app’s own archive.")}</p>
    <h3>${t("找到以后，能不能再读下一句？","Can we check what came next?")}</h3>
    <p>${t("另一组测试用了 10 万条重复的虚构短句。两条线索只在一句里同时出现。先打开这条原话，再读两条核对前后关系。助手收到的记忆包括原话、日期、引用编号与提醒，共 44 个 token。",
      "A separate synthetic history held 100,000 short messages with repeated filler. One turn contained both clues. The SDK opened it, then read two records to verify the pair. Sending the two quotes, dates, references and instructions would cost 44 tokens.")}</p>
    <p>${t("在 Apple M2 上，三次建库后分别测量，中文本地查询中位数为 ","On an Apple M2, English local lookups across three separate builds had warm medians of ")}${time} ms${t("，第 95 百分位为 ",", with p95 of ")}${tail} ms${t("。使用 o200k_base 计数，不含聊天模板、网络和模型生成。没有可信的原始顺序时，不把两条记录当成前后句。",
      ". Counts use o200k_base and exclude chat templates. Timing excludes network and generation. Without reliable source order the app should withhold the pair.")}</p>
    <h3 id="rounds">${t("聊到第 5,000 轮，最早的原话还在吗？","Can I still find the first message after 5,000 exchanges?")}</h3>
    <p>${t("我们模拟了 250 次会话。每轮用户说一句，助手故意把“保留”说成“撤下”，或反过来。每次会话都重开数据库，同一批记录导入两遍。1 万条消息中，5,000 条用户原话各存一次，助手的 5,000 条错话没有存进去。",
      "In 250 simulated visits, a user named an exhibit to keep or remove. The assistant always said the opposite. We reopened the database and imported each visit twice. Of 10,000 messages, all 5,000 user entries were stored once. All 5,000 assistant replies were excluded.")}</p>
    <p>${t("再换到另一个产品，给出展厅号和展柜号。第 1,000 轮和第 5,000 轮分别逐条核对，文字、来源、会话、消息编号和时间都与原记录相符。两个编号合在一起恰好能定位一条。只说“上回那件展品”，结果就没有这个保证。",
      "From another product we supplied the room and case numbers. At 1,000 and 5,000 exchanges, every original matched its text, product, session, message ID and time. Each pair of numbers was unique. A question like “What about that exhibit?” is harder.")}</p>
    <div class="sources">${link(rounds.source,t("复跑 5,000 轮","Run 5,000 exchanges"))}${link((lang==="zh"?"../../":"../")+"benchmarks/rounds.json",t("核对结果 JSON","Round-trip counts · JSON"))}</div>
    <div class="sources">${link(github+"/blob/v0.6.4/docs/quotes.md",t("方法、局限与接入示例","Method, limitations and code"))}${link((lang==="zh"?"../../":"../")+"benchmarks/clues.json",t("原始统计 JSON","Aggregate data · JSON"))}</div>`,
    link(go("import/#desk"),t("试试给女儿做书桌的例子 →","Try the desk example →"),"inline"));
}
