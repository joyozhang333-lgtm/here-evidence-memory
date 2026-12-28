/** A single authorized user turn. The caller must scope records to one identity. */
export interface AgentRecord {
  product: string;
  sessionId: string;
  turnId: string;
  /** Unix milliseconds. */
  at: number;
  text: string;
  /** Stable host-assigned key for a replaceable fact, shared across products. */
  factKey?: string;
}

type RankOptions = {
  limit?: number;
  asOf?: number;
  history?: boolean;
  aliases?: readonly (readonly string[])[];
  /** Optional synchronous relevance in [0, 1]. At least 0.75 allows a semantic-only hit. */
  semanticScore?: (record: Readonly<AgentRecord>, query: string) => number;
};

export const commonConcepts = [
  ["母亲", "妈妈", "我妈", "mother", "mom", "mum", "mama"],
  ["父亲", "爸爸", "我爸", "father", "dad", "papa"],
  ["外婆", "姥姥", "maternal grandmother"],
  ["生日", "birthday", "date of birth"],
  ["过敏", "allergy", "allergies", "allergic"],
  ["睡不着", "失眠", "insomnia", "trouble sleeping"],
  ["跑步", "慢跑", "running", "jogging"],
  ["单车", "自行车", "bike", "bicycle", "cycling"],
  ["辞职", "离职", "quit my job", "resigned"],
  ["工作", "上班", "职场", "job", "work", "workplace"],
  ["宠物", "pet", "pets"], ["猫咪", "小猫", "cat", "kitten"],
  ["狗狗", "小狗", "dog", "puppy"],
  ["最喜欢", "最爱", "favorite", "favourite"],
  ["颜色", "色彩", "color", "colour"],
];
const vocabulary = commonConcepts.map(list => list.map(phrase));
export const filler = new Set((
  "a an the and or in on to from by for my our me i you your we they it its this that those these " +
  "can could would should will might have has had do did does is are am was were be been being " +
  "why where what which who when how about of with at as if some there here again before last time " +
  "previously once earlier now still just hey happened please tell remind remember recall know say said " +
  "mentioned mention talked talk discussed chat chatting conversation any anything something ever"
).split(" "));
export const splitHan = /你还记得|还记得|记不记得|能不能|可不可以|可否|记得|知道|记住|帮我|请问|告诉我|能否|上次|上回|那天|之前|以前|现在|最近|当时|刚才|曾经|后来|我们|你们|我的|说过|提到|聊过|说的|聊的|说了|聊了|发生了|关于|那个|这个|那件|这件|什么时候|什么|怎么|哪里|哪儿|一下|有关|事情|回事|情况|[的吗呢吧啊呀嘛啥]/gu;

function normal(value: string) {
  return value.normalize("NFKC").toLowerCase().trim();
}

// Pad Latin words so "art" does not match "party", even in a mixed-script turn.
function words(value: string) {
  return " " + value.replace(/['’]s\b/gu, "").replace(/\p{Script=Han}+/gu, " $& ")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim() + " ";
}
function phrase(value: string) {
  const part = words(normal(value)).trim();
  if (!part) return "";
  return (/^\p{Script=Han}/u.test(part) ? "" : " ") + part + (/\p{Script=Han}$/u.test(part) ? "" : " ");
}

type Slot = "name" | "home";
// Only infer a replaceable fact from a short, standalone first-person assertion.
// Explicit keys are authoritative. Never infer a key for a multi-topic turn.
function assertion(text: string): Slot | undefined {
  if (text.length > 100 || !/^(?:我|请|以后|更正|纠正|actually|correction|my |please |call me |i['’ ])/u.test(text)) return;
  if (/如果|打算|想要|可能|也许|计划|曾经|以前|当年|的时候|过去|准备|假如|要是|原来|比如|[?“”"「」]|\b(if|might|would|used to|previously|formerly|maybe|but|and|or)\b/u.test(text)) return;
  const line = text.replace(/^(?:更正(?:一下)?|纠正(?:一下)?|actually|correction)[:, ]+/u, "")
    .replace(/[。.!]+$/u, "").trim();
  if (/^(?:我的名字是|我叫(?!了|车|人|外卖|他|她|你|出租|朋友|网约|一辆|辆|个车)|请叫我|以后叫我|请称呼我|my name is |(?:please )?call me (?!a |an |the |back\b|tomorrow\b|later\b|at\b))[\p{L}·'’-]{1,20}(?: [\p{L}'’-]{1,20})?$/u.test(line)) return "name";
  if (/^(?:我(?:现在|目前|已经|刚刚|刚)?(?:住在|搬到|定居在)|i (?:now )?(?:live in|moved to|just moved to) |i['’]ve moved to |my home is in )[\p{L}\p{N}· -]{1,48}$/u.test(line)) return "home";
}

const dayPattern = /(?<!\d)(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})日?(?!\d)/gu;
export function dates(value: string) {
  const days = new Set<string>();
  for (const [, year, month, day] of value.matchAll(dayPattern)) {
    const iso = year + "-" + month.padStart(2, "0") + "-" + day.padStart(2, "0");
    const ms = Date.parse(iso + "T00:00:00Z");
    if (Number.isFinite(ms) && new Date(ms).toISOString().startsWith(iso)) days.add(iso);
  }
  return days;
}

type Feature = { terms: string[]; slot?: Slot; count: number; weight: number };
function features(question: string, aliases: RankOptions["aliases"]) {
  const result: Feature[] = [];
  let rest = words(question.replace(dayPattern, " "));
  function group(terms: string[], slot?: Slot) {
    const found = terms.filter(term => term && rest.includes(term));
    if (!found.length) return;
    result.push({ terms, slot, count: 0, weight: 0 });
    // Count one concept only once, regardless of the spelling or number of aliases.
    for (const term of found.sort((a, b) => b.length - a.length)) rest = rest.replaceAll(term, " ");
  }
  for (const list of aliases ?? []) group(list.map(phrase).filter(Boolean));
  group(["我叫什么名字", "我叫啥名字", "我叫什么", "我叫啥", "我的名字", "怎么称呼我", "叫我什么", " my name ", " call me "], "name");
  group(["住在哪个城市", "住在哪里", "住在哪儿", "住在哪", "住哪里", "住哪儿", "住哪", "搬到哪里", "搬到哪儿",
    "搬到哪", "我的住处", "我的住址", " i live ", " i move ", " i moved ", " my home ", " my address "], "home");
  for (const list of vocabulary) group(list);
  if (rest.trim() === "名字" || rest.trim() === "name") group([rest.trim()], "name");
  if (rest.trim() === "住处" || rest.trim() === "home") group([rest.trim()], "home");

  const terms = new Set<string>();
  for (const part of rest.split(" ")) {
    if (!part) continue;
    if (!/^\p{Script=Han}/u.test(part)) {
      if (!filler.has(part) && part.length > 1) terms.add(" " + part + " ");
      continue;
    }
    for (const segment of part.split(splitHan)) {
      const chars = Array.from(segment);
      // A noun such as 茶 can be the only distinguishing detail in a short question.
      if (chars.length === 1 && !/[我你他她它您们在了有说过聊叫要是还又也和谁想请去来为问下时才几哪地儿里不把将给着个到与这那让会能从对]/u.test(segment))
        terms.add(segment);
      for (let i = 1; i < chars.length; i++) terms.add(chars[i - 1] + chars[i]);
    }
  }
  // Bound work on pasted transcripts while retaining the question at the end.
  const all = [...terms];
  for (const term of all.length > 96 ? [...all.slice(0, 32), ...all.slice(-64)] : all)
    result.push({ terms: [term], count: 0, weight: 0 });
  return result;
}

export function latestFirst(a: AgentRecord, b: AgentRecord) {
  if (a.at !== b.at) return b.at - a.at;
  for (const field of ["product", "sessionId", "turnId"] as const)
    if (a[field] !== b[field]) return a[field] < b[field] ? 1 : -1;
  return 0;
}

/**
 * Rank already authorized records without modifying them. Project the snapshot
 * before applying any query, date or scorer, so old values cannot win by matching
 * a term omitted by a correction. YYYY-MM-DD, YYYY/M/D and YYYY年M月D日 restrict
 * matches to the UTC turn date or a date explicitly mentioned in the text.
 */
export function rankMemories(records: readonly AgentRecord[], query: string, options: RankOptions = {}): AgentRecord[] {
  const { asOf = Date.now(), limit = 6, semanticScore } = options;
  const question = normal(query);
  if (!question || !Number.isFinite(asOf) || !Number.isSafeInteger(limit) || limit <= 0) return [];
  const days = dates(question);
  if (!days.size && question.search(dayPattern) !== -1) return [];
  const tests = features(question, options.aliases);
  if (!tests.length && !days.size && !semanticScore) return [];

  const ordered = records.filter(r => Number.isSafeInteger(r.at) && r.at >= 0 && r.at <= asOf &&
    r.at <= 8_640_000_000_000_000 && r.text.trim()).sort(latestFirst);
  const keys = new Set<string>();
  const hits: { record: AgentRecord; text: string; matches: Feature[]; semantic: number; score: number }[] = [];
  let total = 0;
  for (const record of ordered) {
    const text = normal(record.text);
    const slot = assertion(text);
    const key = record.factKey ? "host:" + record.factKey : slot;
    if (key && options.history !== true) {
      if (keys.has(key)) continue;
      keys.add(key);
    }
    if (days.size && !days.has(new Date(record.at).toISOString().slice(0, 10)) &&
        ![...dates(text)].some(day => days.has(day))) continue;
    total++;
    // Han phrases need no tokenization. Build the padded representation only
    // when the query also needs a word boundary or a multi-word alias.
    let padded: string | undefined;
    const matches: Feature[] = [];
    for (const test of tests) {
      const found = test.slot ? test.slot === slot : test.terms.some(term => {
        if (!term.includes(" ")) return text.includes(term);
        padded ??= words(text);
        return padded.includes(term);
      });
      if (found) {
        test.count++;
        matches.push(test);
      }
    }
    const value = semanticScore?.(record, query) ?? 0;
    const semantic = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
    if (matches.length || semantic >= 0.75 || (days.size && !tests.length))
      hits.push({record, text, matches, semantic, score: 0});
  }

  // Binary document frequency: repeating a common word cannot drown a rare clue.
  for (const test of tests) test.weight = Math.log((total + 1) / (test.count + 0.5));
  let best = 0;
  for (const hit of hits) {
    for (const test of hit.matches) hit.score += test.weight;
    best = Math.max(best, hit.score);
  }
  // Reject boilerplate when a specific question has no matching detail.
  const missing = total >= 32 && tests.some(test => test.count === 0);
  const ranked = hits.filter(hit => hit.semantic >= 0.75 || (hit.score >= best * 0.25 &&
    (!missing || hit.matches.some(test => test.count < total * 0.9))));
  for (const hit of ranked) hit.score = hit.score / (best || 1) + hit.semantic;
  ranked.sort((a, b) => b.score - a.score || latestFirst(a.record, b.record));
  const selected: AgentRecord[] = [];
  const seen = new Set<string>();
  for (const item of ranked) {
    const fingerprint = item.text.replace(/\s+/gu, " ").replace(/[。.!]+$/u, "");
    if (seen.has(fingerprint)) continue;
    seen.add(fingerprint);
    selected.push(item.record);
    if (selected.length === limit) break;
  }
  return selected;
}
