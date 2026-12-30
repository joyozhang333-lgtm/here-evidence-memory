import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stories,prompts,hashOf} from "../examples/my-story/fixture.mjs";
export const mine=JSON.parse(readFileSync("examples/my-story/observed.json","utf8"));
for(const [name,hash] of Object.entries(mine.sha256)){
  assert(/^[a-zA-Z]+\.(json|md|mjs)$/.test(name));
  assert.equal(hashOf(name),hash);
}
const {routine,mixed,nearby,regression}=mine;
assert.deepEqual([routine,mixed,nearby].map(b=>["all","prefix","mine"].map(mode=>b.systems[mode].personal.both)),
  [[37,33,37],[35,32,40],[34,30,35]]);
assert.deepEqual([regression.supported,regression.systems.all.all5,regression.systems.mine.all5],[342,295,285]);
assert.deepEqual([routine.trace.all[89],routine.trace.mine[89]],[[2,0,1,0],[1,4,2,0]]);
assert.deepEqual([routine.trace.all[120],routine.trace.mine[120]],[[1,6,2,3],[1,0,3,5]]);
assert.deepEqual([mixed.systems.mine.personal.gained.length,mixed.systems.mine.personal.lost.length],[6,1]);
assert.deepEqual([routine.systems.mine.personal.gained.length,routine.systems.mine.personal.lost.length],[4,4]);

export function myStory({t,e,github,link,prefix}){
  // Ranks come from the published Chinese experiment. English text is a
  // translation of the same synthetic messages, never a separate run.
  const home=github+"/tree/codex/initial-release/examples/my-story";
  const quote=(i,j,label,translation)=>`<blockquote><small>${label}</small>${e(t(stories[i][j],translation))}</blockquote>`;
  const passage=(q,label,translations,explain,button,lesson)=>{
    const i=Math.floor((q-1)/4),s=routine.trace;
    const rank=(mode,k)=>{
      const n=s[mode][q-1][k];
      return n?t("第 "+n+" 条","#"+n):t("未进前八","missed");
    };
    const line=(k,title)=>quote(i,k,
      t(title+"　·　原来"+rank("all",k)+"　·　调整后"+rank("mine",k),
        title+" · Before "+rank("all",k)+" · After "+rank("mine",k)),translations[k]);
    return `<article class="vignette" data-question="${q}">
      <h3>${e(t(prompts[q-1],label))}</h3>
      <div class="proof-views">
        ${line(0,t("当时的打算","The plan"))}
        ${line(2,t("另一个人","Someone else"))}
      </div>
      <details class="deeper"><summary>${button}</summary>
        <div class="proof-views">${line(1,t("后来的原话","The update"))}</div>
        <p>${explain}</p><p><strong>${lesson}</strong></p>
      </details>
    </article>`;
  };
  return `<p>${t("同一个人写了两家人的事。能不能让助手先找“我自己的经历”？我们把两种查法用在同一批 5,000 条虚构消息上。每问最多读八句，下面是其中三句的实际名次。","We tried giving a person’s own experiences more weight. Both questions come from one fictional account with 5,000 messages. Each search could open eight. The positions below come from a Chinese test, translated here.")}</p>
    ${passage(90,"Who visited whom for the holiday, and for how long?",[
      "I’m planning to have my parents stay with me for a week over the holiday.",
      "They didn’t want to leave the vegetables in their garden. I took the kids to their place for three days.",
      "My sister had her in-laws over for a week."
    ],t("“一周”出现了两次。一次是我的打算，一次是姐姐家里发生的事。调整后，第四条才是我带孩子回去住了三天。","A week was my plan. It was also how long my sister’s guests stayed. Only the adjusted search surfaced the three-day visit, in fourth place."),
    t("看后来谁去了谁家","See who actually made the trip"),
    t("下次要不要再回去，得听我今天怎么说。","I still get to decide where to spend the next holiday."))}
    ${passage(121,"I planned to go to my checkup alone. Did anyone join me?",[
      "I hate imposing on people. I was going to my follow-up appointment on my own.",
      "At the hospital entrance I texted an old friend, “Could you come and sit with me?” I felt a little calmer with someone there while I waited.",
      "The person I shared a room with told me she always went for checkups alone."
    ],t("原来的第六条，恰好是我开口请朋友来的那句。换了查法，它掉出了前八条。如果助手只剩下最初的打算，再说“你一向喜欢独自去”，就会错过这次变化。","The original sixth result showed me reaching out. It disappeared from the adjusted top eight. “You always prefer to go alone” would miss the moment I asked for company."),
    t("看这回漏掉的那句话","Read the line the new search missed"),
    t("下次可以问“这回你想有人陪，还是自己去？”","A better next question is “Would you like company this time?”"))}
    <details class="deeper" data-rank-report><summary>${t("72 问里，有几次能找齐两句原话？","What changed across all 72 questions?")}</summary>
      <p>${t("我们拿 70 个虚构故事教搜索程序辨认本人讲自己的话。学到的参数只有 512 字节，大家共用。它只调整这次的查找顺序，沿用原有索引。没有训练聊天模型，也不需要给用户建立性格档案。","We fitted 512 bytes of shared search parameters on 70 invented stories. This shifts the query and uses the same index. The chat model stays unchanged. No personality profile is created.")}</p>
      <p>${t("另写 36 个故事，每个问两次。两句原话都要出现才算找齐。日常闲聊里，从 37 次到 37 次，多找回四次，也丢了四次。换成相近话题，从 34 到 35。混入公开聊天译文，从 35 到 40，新增六次，丢了一次。","We then wrote 36 other stories and asked two questions per story. Both the plan and the update had to appear. With everyday chatter the count stayed at 37, with four gains and four losses. It rose from 34 to 35 with similar topics, and from 35 to 40 with translated public messages, gaining six and losing one.")}</p>
      <p>${t("另测公开长对话译文，前五条里找全来源会话的次数从 295/342 降到 285/342。所以这项实验没有替换默认搜索。","On a separate translated public test, the top five covered all supporting conversations less often, falling from 295/342 to 285/342. The new approach stays experimental. Default search is unchanged.")}</p>
    </details>
    <div class="sources">${link(home,t("复测步骤与限制 ↗","Method and limits ↗"))}${link(prefix+"benchmarks/my-story.json",t("逐题排名 · JSON","Per-question ranks · JSON"))}</div>`;
}
