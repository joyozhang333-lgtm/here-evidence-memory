import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createAgentMemory,createMemoryStore} from "../dist/agent.js";
import {tonight} from "../site/tonight.js";
export const numbers=JSON.parse(readFileSync("examples/compact-search/zh-observed.json"));
export const paired=JSON.parse(readFileSync("examples/compact-search/paired-tokens.json"));
const {connections,examples,changes,translated,native}=numbers;
assert.deepEqual(paired.nightShift,{one:39,both:62});
assert.equal(paired.queries,48);
assert.deepEqual(paired.explicitOriginals,{withheld:7,reopened:7,modelTokens:0});
assert.deepEqual(paired.budgets.filter(q=>[48,64,72,80].includes(q.maxTokens)).map(
  q=>[q.both,q.one,q.noRoom,q.withheld]),[[0,0,41,7],[31,0,10,7],[39,0,2,7],[41,0,0,7]]);
const {oracle:o}=connections;
const zh5000=examples.bge[1],en5000=examples.e5[1];
assert.equal(numbers.version,"0.7.0-rc.2");
assert.deepEqual([o.bothInFive,o.eitherInFive,o.questions,o.unsupported,o.unsupportedWithCandidates,
  o.unsupportedWithOtherLinkedStories],[13,47,48,12,12,8]);
assert.deepEqual([connections.manuallyConfirmedPairs,connections.reopenedViews,connections.readsEach,
  connections.direct.selectionReads,connections.scan.selectionReads],[24,24,2,48,80000]);
assert.deepEqual([zh5000.n,zh5000.packedBytes,en5000.packedBytes],[5000,722096,1041584]);
assert.deepEqual([changes.bge.systems.text.changed.any5,changes.bge.systems.adaptive.changed.any5,
  changes.bge.systems.adaptiveText.changed.any5],[4,13,14]);
assert.deepEqual([translated.plain2.systems.adaptive.all5,translated.plain2.systems.fitted.all5,
  translated.plain2.supported,native.plain2.systems.adaptive.all5,native.plain2.systems.local.all5,
  native.plain2.eligible],[303,316,342,46,47,67]);
const range=(list,digits=2,scale=1)=>[...new Set(list.map(n=>(n/scale).toFixed(digits)))].join("–");
export function nightPage({lang,t,shell,prefix,go,link,e,github,base}){
  const inPage=settings=>createAgentMemory({...settings,store:createMemoryStore({topicIndex:true})});
  const trial=tonight(inPage,lang);
  const {rows}=trial.current();
  assert.equal(rows.length,3);
  trial.endSession();
  for(const selection of ["journal","read","unsure"]){
    for(const ending of ["alone","once"]){
      const example=tonight(inPage,lang);
      const result=example.act(selection);
      if(selection==="unsure")assert(!result.rows.length);
      else{
        const first=rows[selection==="journal"?0:1].text;
        assert.deepEqual(result.rows.map(row=>row.text),[first,rows[2].text]);
        const all=example.act(ending);
        assert.equal(all.rows.length,3);
        const visible=example.act("withdraw");
        assert.deepEqual(visible.rows,[all.rows[0],all.rows[2]]);
      }
      example.endSession();
    }
  }
  const title=t("今晚，还要提醒我吗？试试 AI 助手的长期记忆","One night or every night? Try long-term AI memory");
  const desc=t("两条睡前提醒，一句“先停一阵”。本人指出说的是哪一件，换个应用也能看见前后原话。亲自试用知今，在 5,000 条发言中比较自动检索和本人确认后的回看。","Two bedtime reminders. One ambiguous pause. Connect the messages yourself, switch apps and change your mind. Compare direct lookup with search across 5,000 messages.");
  const option=(row,step)=>`<button disabled type="button" data-step="${step}" class="night-option">
    <small>${e(trial.mark(row))}</small><span>${e(row.text)}</span>
    <svg width="22" height="22" viewBox="0 0 22 22" stroke="currentColor" fill="none" aria-hidden="true"><path d="M2 11h17m-7-7 7 7-7 7"/></svg>
  </button>`;
  const hero=`<section id="tonight" class="wrap evening">
    <div class="night-lead">
      <h1>${t("今晚，<br>还要提醒我吗？","A reminder tonight,<br>or every night?")}</h1>
      <p data-ask>${t("你给自己留过两条睡前提醒。到了七月，你在另一个应用里改了主意。","Early in the year, you wrote about two bedtime habits. In July, you told your AI companion you wanted a break.")}</p>
      <img src="${prefix}evening.svg" width="440" height="204" alt="${t("台灯下，摊开的书和一支笔。","An open book and a pen under a reading lamp.")}">
    </div>
    <div class="night-book">
      <div data-evening data-stage="choose" aria-live="polite" aria-atomic="true">
        <blockquote><small>${e(trial.mark(rows[2]))}</small>${lang==="zh"?"<span>"+e(rows[2].text).replace("，","，</span><span>")+"</span>":e(rows[2].text)}</blockquote>
        <h2 tabindex="-1">${t("你当时指的是哪一件？","Which habit did you mean?")}</h2>
        ${option(rows[0],"journal")}${option(rows[1],"read")}
        <button type="button" class="night-action" data-step="unsure" disabled>${t("记不清了，先不关联","I’m not sure. Leave them separate.")}</button>
      </div>
      <p data-evening-error hidden>${t("这次没能核实原话。请刷新页面再试。","We couldn’t verify the messages. Reload to try again.")}</p>
      <noscript><p>${t("开启 JavaScript 可体验选句、换应用和撤回。","Enable JavaScript to select a message, switch apps and revoke access.")}</p></noscript>
      <p class="night-caption">${t("虚构故事 · 选择只留在本页，不会设置提醒。","Fictional example. Choices stay on this page. No reminders are set.")}</p>
    </div>
  </section>`;
  const explanation=`<section class="night-plain"><div class="wrap night-section">
    <h2>${t("“只在今晚”，<br>明天还算数吗？","People change.<br>Memory should keep up.")}</h2>
    <div>
      <p>${t("“这个习惯”指什么，得由你说。你点选原消息后，知今把两次谈话连起来。你没选，助手就不能替你认定。","Only you know what “this habit” meant. When you choose a message, MeetAnew connects the two conversations. If you’re unsure, they stay separate.")}</p>
      <p>${t("后来，你只想今晚收到一次提醒。这一句也值得记住。几个月前说过的“每天”，不能替今天的你做决定。","If you ask for one reminder tonight, that choice matters too. An old request for “every night” can’t decide what you want today.")}</p>
      <p>${t("三个应用分开授权。这里模拟同一账号重新登录，页面直接运行知今的开源代码。原话按日期展示，提问和回应是写好的示例。","Three apps have separate permissions. The page runs the open-source library with simulated sign-ins to one account. It displays actual stored messages in date order. Questions and replies are scripted.")}</p>
      ${link(go("guide/#account"),t("接入多个应用，怎样确认同一账号？ →","How to recognize one account across apps →"),"inline")}
    </div>
  </div></section>`;
  const evidence=`<section id="results" class="wrap night-section">
    <div><h2>${t("如果没人指给它看，<br>AI 自己能找到吗？","Can it find both messages without help?")}</h2>
      <p class="night-side">${t("另一组测试。5,000 条虚构中文发言，三款应用，500 段会话。","A separate test with 5,000 fictional Chinese messages across 500 sessions in three apps.")}</p></div>
    <div>
      <p>${t("同一个虚构账号里，有 24 个故事。每个故事都有前后两句话。我们对每个故事问两遍。一次保留原词，一次换个问法。检索时没有告诉系统哪两句话有关。","We wrote 24 changes of mind and asked about each twice, once with familiar words and once in different words. Search saw the question and messages, without links between them.")}</p>
      <div class="night-bars">
        ${[[47,t("前五条里，至少找到前后两句中的一句","At least one of the two in the first five")],
            [13,t("前五条里，两句都找到","Both messages in the first five")]].map(([n,copy])=>`<div><span>${copy}</span><strong>${n} / 48</strong><meter min="0" max="48" value="${n}" aria-label="${copy}">${n} / 48</meter></div>`).join("")}
      </div>
      <p>${t("另外 12 个问题没有答案，系统却每次都能找到相似句。就算提前标好了故事，仍有 8 次搜到了别的故事。原话可以是真的，却答非所问。","We also asked 12 questions the records couldn’t answer. All 12 returned suggestions. Eight pointed to a confirmed but unrelated story. A real quote can still be the wrong answer.")}</p>
      <p>${t("我们又模拟了本人把 24 对原话都连对的情况。换应用登录后，直接点开每件事，24 次都找齐了。每次只读两条原文，发给对话模型的记忆是 0 个 token。这一组测的是按出处回看。","When a simulated user correctly linked all 24 pairs, direct lookup after a new login returned both messages in all 24 cases. Each view opened two originals and sent zero tokens to a chat model. This depended on correct prior choices.")}</p>
      ${link(prefix+"downloads/meetanew-5000.html",t("亲自翻这 5,000 条消息，试试另一款模型 E5 →","Try a second model, E5, on these 5,000 messages →"),"inline")}
      <details class="night-method">
        <summary>${t("查一次要多久？存下来占多大？","Time, disk space and where it missed")}</summary>
        <p>${t("Apple M2，精简 SQLite，本地中文 BGE，2 位向量，三次独立重建。每个问题先比较全部向量，最多打开 12 条原文。","On an Apple M2 with compact SQLite, local Chinese BGE and 2-bit vectors. Three independent builds. Each search compared all vectors and opened up to 12 originals.")}</p>
        <dl>${[
          [t("首次建语义索引","Initial semantic indexing"),range(zh5000.prepareMs,2,1000)+" s"],
          [t("新进程启动到首次查完","Fresh process through first search"),range(zh5000.coldTotalMs,0)+" ms"],
          [t("预热后检索中位数","Warm search median"),range(zh5000.systems.compact.p50Ms)+" ms"],
          [t("原话、索引等数据库合计","Database including sources and indexes"),range(zh5000.diskBytes,3,1000000)+" MB"],
          [t("另需模型和分词器","Separate model and tokenizer"),"24.45 MB"]
        ].map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
        <p>${t("检索耗时不含助手生成回复。中文模型在 16 个新故事里找回 13 条后续，增加文字重排后是 14 条，纯文字找到 4 条。但在 LongMemEval-S 中文译本里，轻量配置找全相关会话的是 303/342，完整混合检索为 316/342。LifeBench 只测了 3,380 题中符合条件的 67 题，同一轻量配置找全 46 题，纯文字 47 题。","Search times exclude answer generation. In 16 other stories this model found 13 updates, or 14 with lexical reranking. Text alone found four. On translated LongMemEval-S the small configuration found all required sessions in 303 of 342 cases, the full hybrid in 316. In the eligible 67 of 3,380 LifeBench questions the small configuration found all sources in 46, text alone in 47.")}</p>
        <p>${t("以上按前五条计。题目此前看过。数据来自试用版 0.7.0-rc.2，稳定版 0.6.4 不含这些新增接口。","All coverage counts use the first five results. These sets had been inspected before. Tests use 0.7.0-rc.2. Stable 0.6.4 does not include the new APIs.")}</p>
        <div class="night-links">
          ${link(prefix+"benchmarks/compact-zh.json",t("全部测量数据","All measurements"),"inline")}
          ${link(github+"/blob/codex/initial-release/docs/compact-zh.md",t("接入与复现","Integration and reproduction"),"inline")}
        </div>
      </details>
      <div class="night-links">
        ${link(go("import/"),t("导入过去的聊天 →","Bring an old conversation →"),"inline")}
        ${link(go("whose-story/"),t("再试一次，分清我和堂姐 →","Try another story about two cousins →"),"inline")}
      </div>
    </div>
  </section>`;
  const cost=`<section class="night-plain" id="tokens"><div class="wrap night-section">
    <div><h2>${t("只给 AI 看后一句，<br>会丢掉什么？","What gets lost when you send just one line?")}</h2>
      <p class="night-side">${t("用上面的中文例子算一次。只算送给对话模型的记忆，包含日期、编号和提示语。","Measured on the Chinese messages above. These token counts cover the memory input, including dates, quotation numbers and instructions.")}</p></div>
    <div>
      <p>${t("只发“最近下夜班太晚，先把这个习惯停一阵。”用 39 个 token。助手还是不知道，你停的是写三件好事，还是读书。","Sending “Let’s put this habit on hold” costs 39 tokens. The assistant still can’t tell which habit you meant.")}</p>
      <p>${t("连同一月的“每天睡前提醒我写三件好事”一起发，用 62 个 token。接入方可以要求两句一起引用。装不下，就请你缩小范围。","Include January’s request to write down three good things and it takes 62. An app can require a citation for both. When they don’t fit, it can ask you to narrow the question.")}</p>
      <table class="night-cost">
        <caption>${t("24 件已确认的事，48 种问法","48 questions about 24 already linked stories")}</caption>
        <thead><tr>${[t("token 上限","Token cap"),t("两句齐全","Both"),t("放不下","Too long"),t("需确认","Unclear")].map(k=>`<th scope="col">${k}</th>`).join("")}</tr></thead>
        <tbody>${paired.budgets.filter(q=>[48,64,72,80].includes(q.maxTokens)).map(q=>`<tr><th scope="row">${q.maxTokens}</th><td>${q.both}</td><td>${q.noRoom}</td><td>${q.withheld}</td></tr>`).join("")}</tbody>
      </table>
      <p>${t("有 7 次，加大预算也没用。像“我后来跟弟弟道歉了吗？”，系统担心把别人的经历说成你的，连这句也拦了。在这 7 次测试里，模拟本人单独点开对应的事，都能读到前后原话。是否真的道了歉，还得看原话里有没有说。","Seven still needed clarification, including “Did I ever apologize to my brother?” The speaker check was too cautious here. In all seven, a separate tap on the right story showed both messages. The messages may still leave the question unanswered.")}</p>
      <div class="night-links">
        ${link(prefix+"benchmarks/paired-tokens.json",t("查看 o200k_base 计数","See o200k_base counts"),"inline")}
        ${link(base+"downloads/preview/here-evidence-memory-0.7.0-rc.2.tgz",t("下载 SDK 试用版 0.7.0-rc.2","Download SDK 0.7.0-rc.2"),"inline")}
        ${link(base+"downloads/preview/SHA256SUMS.txt","SHA-256","inline")}
      </div>
    </div>
  </div></section>`;
  shell("tonight/",title,desc,hero+explanation+evidence+cost);
}
