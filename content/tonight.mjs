import {replies} from "./replies.mjs";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createAgentMemory,createMemoryStore} from "../dist/agent.js";
import {tonight} from "../site/tonight.js";
export const numbers=JSON.parse(readFileSync("examples/compact-search/zh-observed.json"));
export const paired=JSON.parse(readFileSync("examples/compact-search/paired-tokens.json"));
const inputCosts=JSON.parse(readFileSync("content/night-input.json"));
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
  const costs=new Map(inputCosts.slice(lang==="zh"?0:2,lang==="zh"?2:4));
  assert.equal(costs.size,2);
  const measure=text=>{
    const result=costs.get(text);
    assert(Number.isSafeInteger(result));
    return result;
  };
  const trial=tonight(inPage,lang);
  const {rows}=trial.current();
  assert.equal(rows.length,3);
  trial.endSession();
  for(const selection of ["journal","read","unsure"]){
    for(const ending of ["alone","once","withdraw"]){
      const example=tonight(inPage,lang);
      const result=example.act(selection);
      if(selection==="unsure"){
        assert(!result.rows.length);
        assert.equal(example.preview(64,measure),null);
      }
      else{
        const first=rows[selection==="journal"?0:1].text;
        assert.deepEqual(result.rows.map(row=>row.text),[first,rows[2].text]);
        const full=example.preview(64,measure);
        assert.equal(full.tokens,measure(full.text));
        for(const budget of [48,60,full.tokens-1,full.tokens]){
          const actual=example.preview(budget,measure);
          assert.deepEqual(actual,budget<full.tokens?{text:"",tokens:0,required:true}:full);
        }
        if(ending==="withdraw"){
          example.act(ending);
          assert.equal(example.preview(64,measure),null);
          example.endSession();
          continue;
        }
        const all=example.act(ending);
        assert.equal(example.preview(64,measure),null);
        assert.equal(all.rows.length,3);
        const visible=example.act("withdraw");
        assert.deepEqual(visible.rows,[all.rows[0],all.rows[2]]);
      }
      example.endSession();
      assert.equal(example.preview(64,measure),null);
    }
  }
  const title=t("今晚，还要提醒我吗？试试 AI 助手的长期记忆","One night or every night? Try long-term AI memory");
  const desc=t("两条睡前提醒，一句“先停一阵”。本人指出说的是哪一件，换个应用也能看见前后原话。亲自试用忆序，在 5,000 条发言中比较自动检索和本人确认后的回看。","Two bedtime reminders. One ambiguous pause. Connect the messages yourself, switch apps and change your mind. Compare direct lookup with search across 5,000 messages.");
  const option=(row,step)=>`<button disabled type="button" data-step="${step}" class="night-option">
    <small>${e(trial.mark(row))}</small><span>${e(row.text)}</span>
    <svg width="22" height="22" viewBox="0 0 22 22" stroke="currentColor" fill="none" aria-hidden="true"><path d="M2 11h17m-7-7 7 7-7 7"/></svg>
  </button>`;
  const hero=`<section id="tonight" class="wrap evening" data-measured="${e(JSON.stringify([...costs]))}">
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
    <h2>${t("只提醒今晚。<br>明天呢？","One night only.<br>What about tomorrow?")}</h2>
    <div>
      <p>${t("你在一月的日记里写了「我想让你每天睡前提醒我写三件好事。」七月向陪伴助手倾诉时说「最近下夜班太晚，先把这个习惯停一阵。」两款应用分别获得授权后，由你选出这两句、确认说的是同一件事。想不起指的是写日记还是读书，就先不关联。","In January you wanted to write down three good things every night. In July you told a companion to put “that habit” on hold. With both apps authorized, you can link those two messages. If it might have been about reading, leave them separate.")}</p>
      <p>${t("你只要今晚提醒一次。明晚再次登录，今晚的例外已经到期。一月定下的「每天提醒」仍然暂停，恢复要等你重新确认。","If you ask for just one reminder tonight, that exception expires. Sign in tomorrow and the daily reminder is still paused until you choose to restart it.")}</p>
      <h3>${t("换到另一个应用，能读到之前的变化吗？","Can the same person pick this up in another app?")}</h3>
      <p>${t("能。用同一账号登录，日记、陪伴助手和日程助手分别授权。本人确认关联后，日程助手能回看那两句原话。关掉陪伴助手的共享，七月那句就不可见了。","Yes. One verified account connects your journal, AI companion and personal agent. Each app needs permission. After you link the messages, your planner can open both originals. Revoke the companion’s access and July’s message disappears.")}</p>
      <p class="night-side">${t("本页在浏览器里运行忆序，登录和对话是模拟的。实际调用日历还要另行授权。","The SDK runs in your browser. Sign-ins and replies are simulated. Calendar access would need separate approval.")}</p>
      ${link(go("guide/#account"),t("接入多个应用，怎样确认同一账号？ →","How to recognize one account across apps →"),"inline")}
    </div>
  </div></section>`;
  const evidence=`<section id="results" class="wrap night-section">
    <div><h2>${t("导入旧聊天，<br>能自动找到后续吗？","Can search find<br>what changed?")}</h2>
      <p class="night-side">${t("另一组测试。5,000 条虚构中文发言，三款应用，500 段会话。","A separate test with 5,000 fictional Chinese messages across 500 sessions in three apps.")}</p></div>
    <div>
      <h3>${t("五千条聊天里，多少次只找回了事情的一半？","How often did the assistant find half a story and miss the rest?")}</h3>
      <p>${t("有 34 次。我们把 24 件事的前后两句话混在 5,000 条聊天记录里，去掉主题标签。每件事问两遍，用中文 BGE 搜索。48 次查询里，前五条至少有一句相关原话的有 47 次，原话和后续都找到的只有 13 次。","34 times. We removed the topic labels and asked the memory system two questions per story. Local Chinese BGE search found at least one message in 47 of 48 searches. Only 13 showed both the old and new versions in the first five results.")}</p>
      <div class="night-bars">
        ${[[47,t("前五条里，至少找到前后两句中的一句","At least one of the two in the first five")],
            [13,t("前五条里，两句都找到","Both messages in the first five")]].map(([n,copy])=>`<div><span>${copy}</span><strong>${n} / 48</strong><meter min="0" max="48" value="${n}" aria-label="${copy}">${n} / 48</meter></div>`).join("")}
      </div>
      <h3>${t("没有答案的问题，测试也算进去了吗？","Do the benchmarks include questions the agent can’t answer?")}</h3>
      <p>${t("会。另有 12 个问题，在记录里都没有答案，系统却每次都给出了相似的句子。比如搜到一句关于买票的对话，不代表你说过花了多少积分。","Yes. We count these questions separately. The answer was missing in all 12 cases, but search still returned a suggestion each time. A message about booking a ticket doesn’t say how many points it cost. The agent should leave the cost unknown.")}</p>
      <h3>${t("如果已经知道是哪件事呢？","Can I see what I said without sending my conversation to an LLM?")}</h3>
      <p>${t("模拟本人把 24 对原话全部关联正确，换个应用登录后，点开每件事都找齐了。每次只读两条原话，不用把记忆交给模型。可要是让系统从 12 个无答案的问题倒推是哪件事，有 8 次会搜到别的故事。","Yes. Search locally without paying for a chat API. Opening the originals sends zero tokens to the chat model. With the correct links in place, opening each story in another app returned both original messages in all 24 cases. Two source reads per story, no model call. Even with these links, search suggested unrelated stories on 8 of the 12 unanswered questions.")}</p>
      ${link(prefix+"downloads/meetanew-5000.html",t("亲自翻这 5,000 条消息，试试另一款模型 E5 →","Try a second model, E5, on these 5,000 messages →"),"inline")}
      <h3 id="cost">${t("本地搜五千条中文记忆，查一次要几毫秒？","How long does local Chinese search take from a cold start?")}</h3>
      <p>${t("在一台 Apple M2 上，已建好索引，从启动程序到第一次查完，用了 217–303 毫秒。预热后，一次检索的中位数为 4.84–4.87 毫秒。用的是中文 BGE 小模型，不含生成回复。","With a saved index of 5,000 messages and a small Chinese BGE model on an Apple M2, a fresh process took 217–303 ms through the first query. Warm searches had a median of 4.84–4.87 ms. Both exclude drafting an answer.")}</p>
      <h3 id="size">${t("在本机跑向量检索，记忆索引和小模型各占多少磁盘空间？","How much disk space for 5,000 Chinese messages?")}</h3>
      <p>${t("服务端检索时，手机不用另装模型。在本地电脑实测，5,000 条短消息和索引占 2.105–2.114 MB，中文 BGE 模型和分词器另占 24.45 MB。长篇消息和备份另算。手机性能还没测。","The encrypted SQLite database, including sources and the vector index, used 2.105–2.114 MB. The Chinese BGE model and tokenizer need another 24.45 MB. These are short messages. Longer conversations and backups take more space. Server-side search needs no model on the phone. Mobile performance is untested.")}</p>
      <details class="night-method">
        <summary>${t("实测方法、公开数据和没找回的原话","Methods, public tests and misses")}</summary>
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
    <div><h2>${t("只给 AI 看最新一条，<br>会丢掉什么？","What gets lost if the AI reads just the latest message?")}</h2>
      <p class="night-side">${t("用上面的中文例子算一次。只算送给对话模型的记忆，包含日期、编号和提示语。","Measured on the Chinese messages above. These token counts cover the memory input, including dates, quotation numbers and instructions.")}</p></div>
    <div>
      <h3>${t("上下文只放最新一条记忆，能省多少 token？","How do I keep a chat assistant from quoting half of a change in plans?")}</h3>
      <p>${t("只发后一句，用 39 个 token。助手能读到“最近下夜班太晚，先把这个习惯停一阵”，却不知道你想停掉哪条提醒。加上一月那句“每天睡前提醒我写三件好事”，把两次说法一起送给大模型，合计 62 个。","Require both messages to fit the same memory budget. On a 64-token limit, both Chinese quotes about writing before bed fit in 62 tokens. Sending just the latest costs 39. It mentions a pause but leaves out which habit.")}</p>
      <p>${t("在页首试着把上限调到 60。读书那组用 59 个，刚好能发。写日记那组放不下，忆序就把两句都留下。接入方可要求 AI 把两句一起引用。","Try a 60-token limit above. In English, both messages about reading fit exactly, while the writing example takes 61. Apps can require both quotes to fit and be cited together.")}</p>
      <table class="night-cost">
        <caption>${t("24 件已确认的事，48 种问法","48 questions about 24 already linked stories")}</caption>
        <thead><tr>${[t("token 上限","Token cap"),t("两句齐全","Both"),t("放不下","Too long"),t("需确认","Unclear")].map(k=>`<th scope="col">${k}</th>`).join("")}</tr></thead>
        <tbody>${paired.budgets.filter(q=>[48,64,72,80].includes(q.maxTokens)).map(q=>`<tr><th scope="row">${q.maxTokens}</th><td>${q.both}</td><td>${q.noRoom}</td><td>${q.withheld}</td></tr>`).join("")}</tbody>
      </table>
      <h3>${t("问我和弟弟的事，AI 会认错人吗？","Why withhold a result about my brother?")}</h3>
      <p>${t("会。48 次提问里，4 次自动搜索把另一个人的经历排在第一。即使事先标好主题，也有 7 次因为人物不清而没有提交给模型。","In four of the 48 searches, someone else’s story came first. Even with the right topics supplied separately, the speaker check withheld seven pairs.")}</p>
      <p>${t("“我后来跟弟弟道歉了吗？”也被拦了，尽管问的确实是自己。点开原话，只知道“那条消息写了又删，我还没有发出去”。后来有没有当面道歉，记录里没有说。","It even blocked “Did I apologize to my brother?” although I was asking about myself. Open the story and the message says the text was never sent. It leaves open whether I apologized in person.")}</p>
      <div class="night-links">
        ${link(prefix+"benchmarks/paired-tokens.json",t("查看 o200k_base 计数","See o200k_base counts"),"inline")}
        ${link(base+"downloads/preview/here-evidence-memory-0.7.0-rc.2.tgz",t("下载 SDK 试用版 0.7.0-rc.2","Download SDK 0.7.0-rc.2"),"inline")}
        ${link(base+"downloads/preview/SHA256SUMS.txt","SHA-256","inline")}
      </div>
    </div>
  </div></section>`;
  const solo=replies({lang,t,prefix,link,github,e});
  shell("tonight/",title,desc,hero+explanation+solo+evidence+cost);
}
