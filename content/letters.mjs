import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
export const observed=JSON.parse(readFileSync("examples/compact-search/observed.json"));
const {storyIndex,ranks}=observed.letters;
const words=JSON.parse(readFileSync("scripts/eval/finder/changes.json"))[storyIndex];
assert.equal(storyIndex,11);
assert.deepEqual(ranks.cosine.changed,{n:5,reads:12,positions:[0,1,3]});
assert.deepEqual(ranks.text.changed.positions,[0,0,3]);
assert.equal(ranks.cosine.unknown.n,5);
assert.equal(ranks.cosine.unknown.positions[0],1);
assert.equal(observed.changes.systems.cosine.changed.any5,11);
assert.equal(observed.changes.systems.text.changed.any5,4);
assert.equal(observed.changes.systems.cosine.unknown.withLeads,16);
assert.equal(observed.corpora.life.systems.cosine.all5,42);
assert.equal(observed.corpora.life.systems.local.all5,47);
const english=[
  "I meant to hand my brother the letter myself. I gave myself a week.",
  "I tore up the letter. Later I met him at the station and we took the bus home together.",
  "At the station my brother handed me the letter he’d written to me.",
  "How much time did I give myself to deliver the letter to my brother?",
  "Before we met at the station, what did I do with the letter I wrote him?",
  "Did I get the letter my brother wrote me?",
  "Which elementary school teacher did my brother mention in his letter?"
];

export function letters({lang,t,e,link,github,prefix}){
  const s=lang==="zh"?words:english;
  const headings=[t("最初的打算","The plan"),t("我写的信","My letter"),t("弟弟写的信","His letter"),t("信里的人","Inside the letter")];
  const dates=["2025-04-16","2025-09-26","2026-03-11"];
  const comments=[
    t("一周。这句话只说了当时的打算。","A week. This tells us what you meant to do at the time."),
    t("你说你把信撕了。至于那天在公交车上，你有没有把想说的话说出口，我还不知道。","You said you tore it up. I don’t know whether you ended up saying those words on the bus."),
    t("收到了。那封信是他写给你的。","Yes. This was his letter to you."),
    t("你提过收到信，但没说信里写了谁。我不知道是哪位老师。","I can find a mention of receiving a letter. I don’t know which teacher, if any, it mentioned.")
  ];
  const both=t("两种搜索都把这句排在第一。","Both searches put this sentence first.");
  const test=[both,
    t("按字面找，前五条里没有这句。按意思找，它排在第一，弟弟的信排在第三。","Text search missed this in the first five. Semantic search ranked it first and the letter from your brother third."),
    both,
    t("两种搜索各给了五条线索。这句按意思排第一，也回答不了老师是谁。","Both searches returned five leads. The highest semantic match still gives no teacher’s name.")
  ];
  const excerpt=(type,key,i)=>{
    const index=i===3?0:i;
    const found=ranks.cosine[key];
    assert.equal(found.positions[index],1);
    const date=dates[index];
    return `<details name="letter-question" data-letter="${key}"${i===1?" open":""}>
      <summary><span><small>${headings[i]}</small><span class="letter-wording">${e(s[3+i])}</span></span></summary>
      <div class="letter-opening">
        <figure><figcaption><time datetime="${date}">${date.replaceAll("-"," · ")}</time><span>${type}</span></figcaption>
        <blockquote>${e(s[index])}</blockquote></figure>
        <p class="letter-reading">${comments[i]}</p>
        <p class="letter-evidence">${test[i]}</p>
        ${i===1?`<button type="button" class="letter-next" hidden>${t("如果今天，我又写了一封呢？ →","What if I wrote another letter today? →")}</button>`:""}
      </div>
      ${i===1?`<div class="letter-today" hidden>
        <figure><figcaption>${t("今天　·　只听我说","Today　·　Just listen")}</figcaption>
        <blockquote>${t("我又写了一封。这次，你先听我念完。","I wrote another one. This time, just let me read it to you.")}</blockquote></figure>
        <p class="letter-reading">${t("好，我听着。","Okay. I’m listening.")}</p>
        <p class="letter-evidence">${t("你选了“只听我说”。上次的引用已失效，这一轮没有把旧信发给助手，也没有保存新信。","You chose to be heard. The earlier citation expired. No old letter went to the agent and the new letter wasn’t stored.")}</p>
        <button type="button" class="letter-back">${t("回看原来的问题","Replay the earlier question")}</button>
      </div>`:""}
    </details>`;
  };
  const sources=[t("日记","Journal"),t("陪伴对话","Companion"),t("个人助手","Personal assistant")];
  return `<section id="letters" aria-labelledby="letter-title">
    <div class="letter-head">
      <div class="kicker">${t("两封信　/　实测回放","Two letters　/　Recorded search")}</div>
      <h2 id="letter-title">${t("给弟弟的信，<br>弟弟给我的信。","The letter I wrote.<br>The one I received.")}</h2>
      <p>${t("你在三款应用里都提到过一封信。把三段话放到一起，才发现有两封。","Three conversations in three apps. Each mentions a letter. Read them together and you’ll find there were two.")}</p>
      <p class="letter-invite">${t("点开一个问题，核对原话和示例回答。","Open a question to check the quote and sample reply.")}</p>
      <div class="letter-mark" aria-hidden="true">
        <svg width="140" height="70" viewBox="0 0 140 70" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round">
          <g transform="rotate(-9 39 33)"><path d="M5 13h68v43H5z M5 13l34 26 34-26 M5 56l24-24 M73 56L49 32"/></g>
          <g transform="rotate(6 96 39)"><path d="M61 18h68v42H61z" fill="var(--paper)"/><path d="M61 18l34 26 34-26 M61 60l24-24 M129 60l-24-24"/></g>
        </svg>
      </div>
    </div>
    <div class="letter-pages">
      ${excerpt(sources[1],"changed",1)}
      ${excerpt(sources[2],"other",2)}
      ${excerpt(sources[0],"prior",0)}
      ${excerpt(sources[0],"unknown",3)}
    </div>
    <div class="letter-cost">
      <h3>${t("找到这一句，要读多少？","What does it cost to find that line?")}</h3>
      <div>
        <p>${t("在 5,000 条发言里，先在本机建好索引。再问一次，按意思找只打开 12 条原文。选中“我把那封信撕掉了”那一条，连日期、编号和提醒交给助手，合计 47 个 token。只给本人看，或没有一句能回答，记忆就不用发给模型。","After indexing 5,000 messages locally, semantic search opened 12 originals. Choosing the torn letter took 47 tokens for the full Chinese quote, date, citation number and guidance. The agent needs no memory text for a private lookup or a question with no support.")}</p>
        <p>${t("另有 15 个故事。总共 16 次追问后续，按字面找有 4 次在前五条里找到指定原话，按意思找有 11 次。还问了 16 个没说过的细节，每次都能搜出线索。","Across 16 stories, text search found the specified update in the first five results 4 times. Semantic search found it 11 times. Both returned leads for all 16 questions about missing details.")}</p>
        <details class="letter-method">
          <summary>${t("这次怎么测？还有哪些没做好？","How was this measured? Where did it fall short?")}</summary>
          <p>${t("0.7.0-rc.1 试用功能。中文案例虚构，三款模拟应用各自授权。另有 4,952 条公开译文作干扰。这里回放中文检索的排序，只展示故事里的原话。回答为预写示例。","Experimental in 0.7.0-rc.1. Each of the three fictional apps has its own grant. We mixed 48 fictional messages with 4,952 public translated distractors. This page translates the recorded Chinese results and displays only fictional quotes. The replies are written examples.")}</p>
          <p>${t("这组对比使用普通文字扫描和压缩余弦搜索。12 条是打开的原文数，仍需比较所有压缩向量。47 个 token 用 o200k_base 计算，不含提问、编码和模型回答。","This test compares a plain text scan and compressed cosine search. All packed vectors were scored before opening 12 originals. We used o200k_base for the 47-token memory packet, excluding the question, embedding and reply.")}</p>
          <p>${t("换到公开中文 LifeBench 的 67 个聊天问题，文字搜索有 47 题能找全相关会话，压缩搜索只有 42 题。稳定版保留原来的搜索。","On 67 eligible native Chinese LifeBench questions, text search found all relevant sessions 47 times. Compressed search found them 42 times. The stable release keeps the original search.")}</p>
          <div class="sources">${link(github+"/blob/codex/initial-release/docs/local-finder.md",t("试用与复现 ↗","Reproduce ↗"))}${link(prefix+"benchmarks/finder.json",t("测量数据（JSON）","Results (JSON)"))}</div>
        </details>
      </div>
    </div>
  </section>`;
}
