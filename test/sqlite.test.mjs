import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { isBuiltin } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

const scope = "tenant-one/opaque-account";
const product = "synthetic-notebook";
const grant = { kind: "grant", product };
const record = {
  product, sessionId: "synthetic-session", turnId: "synthetic-turn", at: 42,
  text: "The fictional lighthouse is on an amber island.", factKey: "fictional-location",
};
const append = { kind: "append", record };

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), "hem-sqlite-"));
  const filename = join(directory, "test.sqlite");
  const key = randomBytes(32);
  const stores = [];
  const connect = () => {
    const store = openSQLiteStore({ filename, key });
    stores.push(store);
    return store;
  };
  t.after(() => {
    for (const store of stores) store.close();
    rmSync(directory, { recursive: true, force: true });
  });
  return { directory, filename, key, connect };
}

const support = isBuiltin("node:sqlite");
const { openSQLiteStore } = support ? await import("here-evidence-memory/sqlite") : {};
if (!support) {
  test("SQLite adapter", { skip: "requires node:sqlite (Node.js 22.13+)" }, () => {});
} else if (!isMainThread) {
  const store = openSQLiteStore(workerData);
  const revision = store.policy(scope).revision;
  parentPort.postMessage(revision);
  parentPort.once("message", mutation => {
    const result = store.apply(scope, revision, mutation);
    store.close();
    parentPort.postMessage(result);
  });
} else {
  const { DatabaseSync } = await import("node:sqlite");

  test("reopens a private database and rejects wrong keys without exposing plaintext", t => {
    const { directory, filename, key, connect } = fixture(t);
    assert.throws(() => openSQLiteStore({ filename, key: new Uint8Array(31) }), /32-byte/);
    const a = connect();
    assert.deepEqual(a.policy(scope), { revision: 0, products: [] });
    assert.equal(a.apply(scope, 0, append), "stale");
    assert.equal(a.apply(scope, 0, grant), "ok");
    assert.equal(a.apply(scope, 1, append), "ok");
    for (const file of readdirSync(directory)) {
      const bytes = readFileSync(join(directory, file));
      for (const value of [key, scope, product, record.sessionId, record.turnId, record.text, record.factKey]) {
        assert.equal(bytes.includes(value), false);
      }
    }
    a.close();
    assert.throws(() => a.list(scope, [product]), /closed/);
    assert.throws(() => openSQLiteStore({ filename, key: randomBytes(32) }), /wrong.*key/i);
    const b = connect();
    assert.deepEqual(b.policy(scope), { revision: 1, products: [product] });
    assert.deepEqual(b.list(scope, [product]), [record]);
    assert.equal(b.apply(scope, 1, { kind: "append", record: { ...record, at: 75 } }), "duplicate");
    for (const patch of [{ text: "Different text" }, { factKey: undefined }, { factKey: "another-key" }]) {
      assert.equal(b.apply(scope, 1, { kind: "append", record: { ...record, ...patch } }), "conflict");
    }
    assert.deepEqual(b.list(scope, [product]), [record]);
  });

  test("isolates tenant, product and exact source across deletion, regrant and restart", t => {
    const { connect } = fixture(t);
    const a = connect(), b = connect();
    const other = "tenant-two/opaque-account";
    const second = "synthetic-chat";
    const elsewhere = { ...record, product: second, text: "A second app" };
    const another = { ...record, sessionId: "new-session", text: "A second session" };
    assert.equal(a.apply(scope, 0, grant), "ok");
    assert.equal(a.apply(scope, 1, grant), "ok");
    assert.equal(a.apply(scope, 2, { kind: "grant", product: second }), "ok");
    assert.equal(a.apply(other, 0, grant), "ok");
    assert.equal(a.apply(other, 1, append), "ok");
    for (const row of [record, elsewhere, another])
      assert.equal(a.apply(scope, 3, { kind: "append", record: row }), "ok");
    assert.deepEqual(b.list(scope, [second, second]), [elsewhere]);
    assert.deepEqual(b.list(scope, []), []);
    const remove = { kind: "forget", product, sessionId: record.sessionId, turnId: record.turnId };
    assert.equal(b.apply(scope, 3, remove), "ok");
    assert.equal(a.apply(scope, 3, append), "stale");
    assert.deepEqual(a.list(scope, [product]), [another]);
    assert.equal(b.apply(scope, 4, { kind: "clear", product }), "ok");
    assert.equal(a.apply(scope, 4, append), "stale");
    assert.deepEqual(a.list(scope, [product, second]), [elsewhere]);
    assert.equal(a.apply(scope, 5, append), "ok");
    assert.equal(b.apply(scope, 5, { kind: "revoke", product }), "ok");
    assert.equal(a.apply(scope, 6, append), "stale");
    assert.equal(a.apply(scope, 6, grant), "ok");
    assert.equal(b.apply(scope, 5, append), "stale");
    assert.deepEqual(b.list(scope, [product, second]), [elsewhere]);
    assert.equal(a.apply(scope, 7, { kind: "purge" }), "ok");
    a.close();
    b.close();
    const c = connect();
    assert.deepEqual(c.policy(scope), { revision: 8, products: [] });
    assert.equal(c.apply(scope, 0, grant), "stale");
    assert.equal(c.apply(scope, 8, { kind: "grant", product: second }), "ok");
    assert.deepEqual(c.list(scope, [product, second]), []);
    assert.deepEqual(c.list(other, [product, second]), [record]);
  });

  test("competing connections cannot restore a revoked turn", { timeout: 20000 }, async t => {
    const { filename, key, connect } = fixture(t);
    const a = connect();
    a.apply(scope, 0, grant);
    const workers = [0, 1].map(() => new Worker(new URL(import.meta.url), { workerData: { filename, key } }));
    try {
      const ready = await Promise.all(workers.map(w => once(w, "message")));
      assert.deepEqual(ready, [[1], [1]]);
      const results = Promise.all(workers.map(w => once(w, "message")));
      workers[0].postMessage(append);
      workers[1].postMessage({ kind: "revoke", product });
      const [[write], [revoke]] = await results;
      assert.ok(["ok", "stale"].includes(write));
      assert.equal(revoke, "ok");
      assert.deepEqual(a.policy(scope), { revision: 2, products: [] });
      assert.equal(a.apply(scope, 2, grant), "ok");
      assert.equal(a.apply(scope, 1, append), "stale");
      assert.deepEqual(a.list(scope, [product]), []);
    } finally {
      await Promise.all(workers.map(w => w.terminate()));
    }
  });

  test("authenticates row identity and refuses a damaged key check", t => {
    const { filename, connect } = fixture(t);
    const store = connect();
    store.apply(scope, 0, grant);
    store.apply(scope, 1, append);
    store.apply(scope, 1, { kind: "append", record: { ...record, turnId: "another-turn" } });
    const raw = new DatabaseSync(filename);
    try {
      const [first, second] = raw.prepare("SELECT identity, sealed FROM hem_records").all();
      assert.notDeepEqual(first.sealed, second.sealed);
      raw.prepare("UPDATE hem_records SET sealed=? WHERE identity=?").run(first.sealed, second.identity);
      assert.throws(() => store.list(scope, [product]), /authentication failed/);
      assert.deepEqual(store.policy(scope), { revision: 1, products: [product] });
      raw.exec("DELETE FROM hem_header");
    } finally {
      raw.close();
      store.close();
    }
    assert.throws(connect, /header/);
  });

  test("rolls back record deletion if updating the revision fails", t => {
    const { filename, connect } = fixture(t);
    const a = connect();
    a.apply(scope, 0, grant);
    a.apply(scope, 1, append);
    const raw = new DatabaseSync(filename);
    try {
      raw.exec(`CREATE TRIGGER fail_revision BEFORE UPDATE ON hem_policies
        BEGIN SELECT RAISE(ABORT, 'synthetic storage failure'); END`);
      assert.throws(() => a.apply(scope, 1, { kind: "purge" }), /synthetic storage failure/);
      assert.deepEqual(a.list(scope, [product]), [record]);
      assert.deepEqual(a.policy(scope), { revision: 1, products: [product] });
    } finally {
      raw.close();
    }
  });

  test("recalls early and late sources in another product after restarting with 5,000 turns", async t => {
    const { createAgentMemory } = await import("here-evidence-memory/agent");
    const { connect } = fixture(t);
    const store = connect();
    const identity = { tenantId: "demo", userId: "member", product };
    const reader = { ...identity, product: "synthetic-chat" };
    const memory = createAgentMemory({ store });
    const writer = memory.forProduct(identity);
    writer.grant(0);
    memory.forProduct(reader).grant(1);
    const clues = new Map([[0, "amber island"], [999, "silk road"], [2499, "silver moon"], [4999, "brass dragon"]]);
    for (let i = 0; i < 5000; i++) {
      const row = { sessionId: "session-" + Math.floor(i / 20), turnId: String(i % 20),
        at: i, text: clues.get(i) ?? ("Synthetic observation " + i) };
      assert.equal(writer.remember(row, 2), "ok");
    }
    store.close();
    const reopened = createAgentMemory({ store: connect() });
    const chat = reopened.forProduct(reader);
    for (const [index, query] of clues) {
      const result = chat.recall(query, { products: [product] });
      assert.equal(result.scanned, 5000);
      assert.equal(result.evidence[0].at, index);
      assert.equal(result.evidence[0].sessionId, "session-" + Math.floor(index / 20));
      assert.equal(result.evidence[0].turnId, String(index % 20));
      assert.ok(chat.isCurrent(result));
    }
    const pending = chat.recall("amber island");
    reopened.forProduct(identity).revoke(pending.revision);
    assert.equal(chat.isCurrent(pending), false);
    assert.equal(chat.recall("amber island").scanned, 0);
  });
}

if (support && isMainThread) {
  test("topic cache follows appends, full visibility, revocations and other connections", async t=>{
    const {connect}=fixture(t);
    const {createAgentMemory}=await import("here-evidence-memory/agent");
    const owner={tenantId:"example",userId:"user"};
    const x=connect(),y=connect();
    let now=5;
    const memory=createAgentMemory({store:x,clock:()=>now});
    const local=memory.forProduct({...owner,product:"one"});
    const other=memory.forProduct({...owner,product:"two"});
    const remote=createAgentMemory({store:y,clock:()=>now}).forProduct({...owner,product:"two"});
    local.grant();other.grant();
    const append=(writer,id,topic="book",text="I like poetry.")=>{
      const r=writer.remember({text,sessionId:"one",at:id,turnId:String(id),factKey:topic});
      assert.equal(r,"ok");
    };
    append(local,1);append(other,2);
    const trace=()=>local.trace("reading",{topic:"book"});
    const before=trace();
    assert.equal(before.evidence.length,2);
    assert.deepEqual(trace(),before);
    append(local,3,"snack");
    assert(!local.isCurrent(before));
    const r=trace();
    assert.equal(r.scanned,2);
    append(other,4);
    assert(!local.isCurrent(r));
    const prior=trace();
    assert.equal(prior.evidence.length,3);
    append(remote,5,"book","I like biography.");
    assert(!local.isCurrent(prior),"an external append invalidates the whole snapshot");
    const after=trace();
    assert.equal(after.evidence.at(-1).turnId,"5");
    assert.equal(after.evidence.length,4);
    assert.equal(local.trace("reading",{topic:"book",products:["one"]}).evidence.length,1);
    assert.deepEqual(trace(),after);
    remote.forget("one","5");
    assert.equal(remote.remember({sessionId:"one",turnId:"5",at:5,text:"I like biography."}),"skipped");
    now=6;
    append(remote,6,"book","I prefer science fiction.");
    assert.equal(trace().evidence.at(-1).turnId,"6");
    remote.revoke();
    assert.equal(trace().evidence.length,1);
    assert(!local.isCurrent(after));
    assert.equal(other.trace("reading",{topic:"book"}).state,"disabled");
    remote.grant();
    assert.equal(trace().evidence.length,1);
    memory.purge(owner);
    local.grant();
    assert.equal(trace().evidence.length,0);
  });

  test("selecting a topic never broadens an allowed view, and full-scan fallback agrees", async t=>{
    const {connect,filename,key}=fixture(t);
    const {createAgentMemory}=await import("here-evidence-memory/agent");
    const fast=connect();
    const slow=openSQLiteStore({filename,key,topicIndex:false});
    t.after(()=>slow.close());
    assert.equal(slow.listTopics,undefined);
    const make=(store,id)=>createAgentMemory({store,clock:()=>111,allow:r=>r.turnId!=="4"})
      .forProduct({tenantId:"tenant",userId:id,product:"demo"});
    for(const id of ["first","second"]){
      const writer=createAgentMemory({store:fast,clock:()=>111}).forProduct({tenantId:"tenant",userId:id,product:"demo"});
      writer.grant();
      for(let i=0;i<10;i++)writer.remember({sessionId:"s",turnId:String(i),text:"I like the "+id+" choice.",
        at:100+i,factKey:i%2?"a":"b"});
    }
    for(const id of ["first","second","first"]){
      const a=make(fast,id), b=make(slow,id);
      for(const topics of [["a"],["b"],["b","a"],["a","a"],[],["c"]]){
        const request=agent=>agent.brief("test",{topics,limit:8});
        assert.deepEqual(request(a),request(b));
        assert.deepEqual(request(a),request(b));
        assert(request(a).evidence.every(e=>e.text.includes(id)&&e.turnId!=="4"));
      }
    }
  });
}
