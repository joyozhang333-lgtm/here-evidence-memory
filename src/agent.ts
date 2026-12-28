/** Cross-session agent memory. Identities, consent decisions and times come from the trusted host. */
import { rankMemories, type AgentRecord } from "./rank.js";
export { rankMemories, type AgentRecord } from "./rank.js";

export interface MemoryPolicy { revision: number; products: string[] }
export type MemoryMutation =
  | { kind: "append"; record: AgentRecord }
  | { kind: "grant" | "clear" | "revoke"; product: string }
  | { kind: "forget"; product: string; sessionId: string; turnId: string }
  | { kind: "purge" };
export type WriteResult = "ok" | "duplicate" | "stale" | "conflict";
export interface MemoryStore {
  policy(scope: string): MemoryPolicy;
  list(scope: string, products: readonly string[]): AgentRecord[];
  /** Optional fast count for checking additions during generation. Same visibility as list(). */
  count?(scope: string, products: readonly string[]): number;
  /** Compare the revision and apply in ONE transaction. Never recycle a revision on erasure. */
  apply(scope: string, expected: number, mutation: MemoryMutation): WriteResult;
}
export interface AgentIdentity { tenantId: string; userId: string; product: string; space?: string }
export interface AgentTurn {
  sessionId: string; turnId: string; text: string; at?: number; factKey?: string;
  role?: "user"; private?: boolean;
}
export type RecallOptions = NonNullable<Parameters<typeof rankMemories>[2]> & {
  maxChars?: number; products?: readonly string[];
};
export interface Recall {
  readonly state: "ok" | "disabled" | "private" | "stale";
  readonly revision: number;
  readonly evidence: readonly Readonly<AgentRecord>[];
  readonly scanned: number;
  readonly omittedForBudget: number;
}
export interface MemoryOptions {
  store?: MemoryStore;
  clock?: () => number;
  /** A host can reject additional material, never override explicit opt-out. */
  allow?: (record: Readonly<AgentRecord>) => boolean;
}

function id(value: string): string {
  if (typeof value !== "string" || !value || value.trim() !== value || value.length > 256 ||
      /[\u0000-\u001f\u007f]/u.test(value)) throw new TypeError("Expected a non-empty identifier");
  return value;
}
function time(ms: number) {
  if (!Number.isSafeInteger(ms) || ms < 0 || ms > 8640000000000000) throw new RangeError("Invalid timestamp");
  return ms;
}
function positive(n: number) {
  if (!Number.isSafeInteger(n) || n < 1) throw new RangeError("Expected a positive integer");
  return n;
}
function source(row: Pick<AgentRecord, "product" | "sessionId" | "turnId">) {
  return JSON.stringify([row.product, row.sessionId, row.turnId]);
}
const refuse = /(?:别|不要|不必|不用|不想|不准|不允许|拒绝|不希望|禁止|请勿|不能|停止).{0,12}(?:记|分享|保存|共享|记录|同步|保留|传给|记入|泄露)|只告诉你|只限本次|保密|不外传|忘掉|请忘记|(?:donot|don['’]?t|never|stop|avoid)(?:ever|please)?(?:remember|save|keep|share|retain|record|store|memorize|log|sync|usemymemor)|offtherecord|forgetthis/u;
const restricted = /(?:别|不要|不愿|不许|请勿|禁止|不能|不希望|不允许|不想|不必|不可以|不用).{0,18}(?:告诉|传给|同步|带到|看到|知道|留存|外传|透露|发给|共享|告知|存下来|用到)|仅限|只(?:能|想|可以)?(?:限|留在|放在|在这里|在这次|在本次|在这个|给你|告诉你)|不外传|不记入|私下说|就咱俩|仅本次|就这一次|这次不要用|(?:donot|don['’]?t|never|pleaseavoid).{0,14}(?:tell|disclose|share|remember|save|store|keep|record|retain|sync|log|usememory)|(?:between(?:thetwoof)?us|justbetweenyouandme|offtherecord|(?:stay|keep(?:this|it)?|remain)private|(?:this|one)(?:chat|session|conversation|app)only|only(?:for|in)this(?:chat|session|conversation|app)|no(?:memory|sharing|recording))/u;
const sensitive = /验证码|银行卡|密码|身份证|私钥|口令|\d{7}|@[^\s@]+\.\S+|https?:\/\/|(?:api[ _-]?key|password|passcode|secret[ _-]?key|bearer\s|private[ _-]?key)/iu;
function privateText(text: string) {
  if (typeof text !== "string") throw new TypeError("Expected text");
  const plain = text.normalize("NFKC").toLowerCase();
  const compact = plain.replace(/[\s\u200b-\u200f\ufeff]/gu, "");
  return !compact || refuse.test(compact) || restricted.test(compact) || sensitive.test(plain);
}

/** Ephemeral store for tests, browser demos and short-lived agents. */
export function createMemoryStore(): MemoryStore {
  type Bucket = { revision: number; products: Set<string>; rows: Map<string, AgentRecord> };
  const buckets = new Map<string, Bucket>();
  return {
    policy(scope) {
      const b = buckets.get(scope);
      return { revision: b?.revision ?? 0, products: [...(b?.products ?? [])].sort() };
    },
    list(scope, products) {
      const b = buckets.get(scope);
      if (!b) return [];
      const allowed = new Set(products.filter(p => b.products.has(p)));
      return [...b.rows.values()].filter(row => allowed.has(row.product)).map(row => ({...row}));
    },
    count(scope, products) {
      const b = buckets.get(scope);
      if (!b) return 0;
      const allowed = new Set(products.filter(p => b.products.has(p)));
      let total = 0;
      for (const row of b.rows.values()) if (allowed.has(row.product)) total++;
      return total;
    },
    apply(scope, expected, m) {
      const b: Bucket = buckets.get(scope) ?? { revision: 0, products: new Set(), rows: new Map() };
      if (b.revision !== expected) return "stale";
      if (m.kind === "append") {
        const row = m.record;
        if (!b.products.has(row.product)) return "stale";
        const key = source(row);
        const old = b.rows.get(key);
        if (old) return old.text === row.text && old.factKey === row.factKey ? "duplicate" : "conflict";
        b.rows.set(key, {...row});
        return "ok";
      }
      if (b.revision >= Number.MAX_SAFE_INTEGER) throw new RangeError("Revision exhausted");
      if (m.kind === "purge") { b.products.clear(); b.rows.clear(); }
      else if (m.kind === "forget") b.rows.delete(source(m));
      else if (m.kind === "grant") b.products.add(m.product);
      else if (m.kind === "clear" || m.kind === "revoke") {
        if (m.kind === "revoke") b.products.delete(m.product);
        for (const [key, row] of b.rows) if (row.product === m.product) b.rows.delete(key);
      } else throw new TypeError("Invalid mutation");
      b.revision++;
      buckets.set(scope, b);
      return "ok";
    }
  };
}

export function createAgentMemory({store = createMemoryStore(), clock = Date.now, allow}: MemoryOptions = {}) {
  function identity(i: Omit<AgentIdentity, "product">) {
    return JSON.stringify(["hem/1", id(i.tenantId), id(i.userId), id(i.space === undefined ? "default" : i.space)]);
  }
  function change(scope: string, m: MemoryMutation, expected = store.policy(scope).revision) {
    if (store.apply(scope, expected, m) !== "ok") throw new Error("STALE_MEMORY_POLICY");
    return store.policy(scope);
  }
  function forProduct(identityInput: AgentIdentity) {
    const scope = identity(identityInput);
    const product = id(identityInput.product);
    const receipts = new WeakMap<Recall, {permitted: string[]; count: number}>();
    function size(permitted: string[]) {
      return store.count?.(scope, permitted) ?? store.list(scope, permitted).length;
    }
    function policy() { return store.policy(scope); }
    function status() {
      const p = policy();
      return { enabled: p.products.includes(product), revision: p.revision };
    }
    function control(kind: "grant" | "clear" | "revoke", expected?: number) {
      const p = change(scope, {kind, product}, expected);
      return {enabled: p.products.includes(product), revision: p.revision};
    }
    function remember(turn: AgentTurn, expected?: number): WriteResult | "disabled" | "skipped" {
      const p = policy();
      if (expected !== undefined && p.revision !== expected) return "stale";
      if (!p.products.includes(product)) return "disabled";
      if ((turn.role !== undefined && turn.role !== "user") ||
          (turn.private !== undefined && turn.private !== false) || privateText(turn.text)) return "skipped";
      const now = time(clock());
      const at = turn.at === undefined ? now : time(turn.at);
      if (at > now) return "skipped";
      const row: AgentRecord = Object.freeze({
        product, sessionId: id(turn.sessionId), turnId: id(turn.turnId), at, text: turn.text,
        ...(turn.factKey === undefined ? {} : { factKey: id(turn.factKey) })
      });
      if (allow && allow(row) !== true) return "skipped";
      return store.apply(scope, p.revision, {kind:"append", record:row});
    }
    function recall(query: string, options: RecallOptions = {}): Recall {
      const {revision, products} = policy();
      const result = (state: Recall["state"], evidence: AgentRecord[] = [], scanned = 0, omittedForBudget = 0): Recall => {
        const response = Object.freeze({state, revision, evidence: Object.freeze(evidence), scanned, omittedForBudget});
        return response;
      };
      if (!products.includes(product)) return result("disabled");
      if (privateText(query)) return result("private");
      const limit = positive(options.limit ?? 6);
      const budget = positive(options.maxChars ?? 2400);
      const now = time(clock());
      const asOf = Math.min(now, time(options.asOf ?? now));
      if (options.products !== undefined && !Array.isArray(options.products)) throw new TypeError("Expected products array");
      const filter = options.products === undefined ? undefined : new Set(options.products.map(id));
      const permitted = products.filter(p => !filter || filter.has(p));
      const raw = store.list(scope, permitted);
      const rows: AgentRecord[] = [];
      for (const item of raw) {
        if (!permitted.includes(item.product) || item.at > asOf || privateText(item.text)) continue;
        const row = Object.freeze({...item});
        if (allow) {
          if (policy().revision !== revision) return result("stale");
          if (allow(row) !== true) continue;
        }
        rows.push(row);
      }
      if (policy().revision !== revision) return result("stale");
      const scorer = options.semanticScore;
      let stale = false;
      const ranked = rankMemories(rows, query, {limit:Math.max(rows.length, 1), asOf,
        history:options.history, aliases:options.aliases,
        semanticScore: scorer ? (record,q) => {
          if (stale || policy().revision !== revision) { stale = true; return 0; }
          return scorer(record,q);
        } : undefined});
      let used = 0, omitted = 0;
      const evidence: AgentRecord[] = [];
      for (const row of ranked) {
        if (evidence.length >= limit || used + row.text.length > budget) { omitted++; continue; }
        evidence.push(Object.freeze({...row}));
        used += row.text.length;
      }
      if (stale || size(permitted) !== raw.length || policy().revision !== revision) return result("stale");
      const receipt = result("ok", evidence, rows.length, omitted);
      receipts.set(receipt, {permitted, count:raw.length});
      return receipt;
    }
    /** Check again immediately before using retrieved evidence or returning a generated response. */
    function isCurrent(receipt: Recall) {
      const snapshot = receipts.get(receipt);
      if (!snapshot || receipt.state !== "ok" || size(snapshot.permitted) !== snapshot.count) return false;
      const p = policy();
      return p.revision === receipt.revision && p.products.includes(product);
    }
    function beginTurn() {
      const {revision,enabled} = status();
      return Object.freeze({revision, enabled, commit: (turn: AgentTurn) =>
        enabled ? remember(turn,revision) : "disabled" as const});
    }
    return Object.freeze({
      status, beginTurn, remember, recall, isCurrent,
      grant: (expected?: number) => control("grant", expected),
      revoke: (expected?: number) => control("revoke", expected),
      clear: (expected?: number) => control("clear", expected),
      forget: (sessionId: string, turnId: string, expected?: number) =>
        change(scope, {kind:"forget", product, sessionId:id(sessionId), turnId:id(turnId)}, expected).revision,
    });
  }
  return Object.freeze({
    forProduct,
    /** Owner-level erasure intentionally lives outside product handles. */
    purge: (owner: Omit<AgentIdentity, "product">, expected?: number) =>
      change(identity(owner), {kind:"purge"}, expected).revision,
  });
}
