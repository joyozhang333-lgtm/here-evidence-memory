import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { closeSync, openSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const format = "here-evidence-memory/sqlite/v1";

function seal(key, aad, value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(JSON.stringify([format, ...aad])));
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

function open(key, aad, bytes) {
  try {
    const cipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
    cipher.setAAD(Buffer.from(JSON.stringify([format, ...aad])));
    cipher.setAuthTag(bytes.subarray(12, 28));
    const body = Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]);
    return JSON.parse(body.toString("utf8"));
  } catch {
    // Even a JSON parse error can quote the decrypted payload.
    throw new Error("SQLite memory record authentication failed");
  }
}

function transact(db, write, operation) {
  db.exec(write ? "BEGIN IMMEDIATE" : "BEGIN");
  try {
    const result = operation();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try { db.exec("ROLLBACK"); } catch { /* SQLite may have already rolled back. */ }
    throw error;
  }
}

function initialize(db, key) {
  // Refuse to enroll an existing store again if its key check is missing.
  const fresh = !db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' LIMIT 1").get();
  if (fresh) db.exec(`
    CREATE TABLE hem_header (id INTEGER PRIMARY KEY CHECK(id=1), salt BLOB NOT NULL, proof BLOB NOT NULL);
    CREATE TABLE hem_policies (owner TEXT PRIMARY KEY, sealed BLOB NOT NULL) WITHOUT ROWID;
    CREATE TABLE hem_records (
      owner TEXT NOT NULL REFERENCES hem_policies(owner),
      product TEXT NOT NULL, identity TEXT NOT NULL, sealed BLOB NOT NULL,
      PRIMARY KEY(owner, product, identity)
    ) WITHOUT ROWID;
  `);
  const header = db.prepare("SELECT salt, proof FROM hem_header WHERE id = 1").get();
  const salt = fresh ? randomBytes(32) : header?.salt;
  if (salt?.length !== 32) throw new Error("Invalid SQLite memory header");
  const material = Buffer.from(hkdfSync("sha256", key, salt, format, 64));
  try {
    const proof = createHmac("sha256", material.subarray(32)).update("key-check").digest();
    if (fresh) {
      db.prepare("INSERT INTO hem_header VALUES (1, ?, ?)").run(salt, proof);
    } else if (header.proof.length !== proof.length || !timingSafeEqual(header.proof, proof)) {
      throw new Error("Wrong SQLite memory key or invalid header");
    }
    return material;
  } catch (error) {
    material.fill(0);
    throw error;
  }
}

function id(value) {
  if (typeof value !== "string" || !value.length) throw new TypeError("Invalid SQLite memory identifier");
  return value;
}

function snapshot(record) {
  const { product, sessionId, turnId, at, text, factKey } = record;
  if (!Number.isFinite(at) || typeof text !== "string" ||
      (factKey !== undefined && typeof factKey !== "string")) {
    throw new TypeError("Invalid SQLite memory record");
  }
  return { product: id(product), sessionId: id(sessionId), turnId: id(turnId), at, text, factKey };
}

export function openSQLiteStore({ filename, key, topicIndex = true }) {
  if (!(key instanceof Uint8Array) || key.byteLength !== 32)
    throw new TypeError("SQLite memory requires a 32-byte key");
  if (typeof filename !== "string" || !filename || filename.includes("\0"))
    throw new TypeError("Invalid SQLite memory filename");
  const path = filename === ":memory:" ? filename : resolve(filename);
  // Use a host-owned private directory. Never change permissions on an existing file.
  if (path !== ":memory:") closeSync(openSync(path, "a", 0o600));
  const db = new DatabaseSync(path);
  let material;
  try {
    db.exec("PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA secure_delete=ON;");
    transact(db, true, () => { material = initialize(db, key); });
    db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;");
    return createStore(db, material, topicIndex);
  } catch (error) {
    material?.fill(0);
    db.close();
    throw error;
  }
}

function createStore(db, material, topicIndex) {
  const encryptionKey = material.subarray(0, 32);
  const lookupKey = material.subarray(32);
  const digest = (...parts) => createHmac("sha256", lookupKey).update(JSON.stringify(parts)).digest("base64url");
  const ownerFor = scope => digest("owner", id(scope));
  const productFor = (owner, product) => digest("product", owner, id(product));
  const identityFor = (owner, product, row) =>
    digest("record", owner, product, id(row.sessionId), id(row.turnId));

  const readPolicy = db.prepare("SELECT sealed FROM hem_policies WHERE owner=?");
  const writePolicy = db.prepare(`INSERT INTO hem_policies VALUES (?, ?)
    ON CONFLICT(owner) DO UPDATE SET sealed=excluded.sealed`);
  const countRows = db.prepare("SELECT count(*) AS n FROM hem_records WHERE owner=? AND product=?");
  const selectRecords = db.prepare("SELECT identity, sealed FROM hem_records WHERE owner=? AND product=?");
  const selectOne = db.prepare("SELECT sealed FROM hem_records WHERE owner=? AND product=? AND identity=?");
  const insert = db.prepare("INSERT INTO hem_records VALUES (?, ?, ?, ?)");
  const updateBody = db.prepare("UPDATE hem_records SET sealed=? WHERE owner=? AND product=? AND identity=?");
  const forget = db.prepare("DELETE FROM hem_records WHERE owner=? AND product=? AND identity=?");
  const clear = db.prepare("DELETE FROM hem_records WHERE owner=? AND product=?");
  const purge = db.prepare("DELETE FROM hem_records WHERE owner=?");
  let closed = false;
  function checkOpen() {
    if (closed) throw new Error("SQLite memory store is closed");
  }
  function policy(owner) {
    const row = readPolicy.get(owner);
    return row ? open(encryptionKey, ["policy", owner], row.sealed) : { revision: 0, products: [] };
  }

  // A disposable, single-scope index of opaque identifiers. It holds no quote bodies,
  // cleartext topic names or raw customer identifiers. Never persist or share it.
  const dataVersion = db.prepare("PRAGMA data_version");
  let index;
  function addReference(cache, key, product, identity) {
    if (key === undefined) return;
    const token = digest("topic", cache.owner, key);
    const batch = cache.topics.get(token) ?? [];
    if (!batch.length) cache.topics.set(token, batch);
    batch.push({ product, identity });
  }
  function listTopics(scope, products, keys) {
    checkOpen();
    const owner = ownerFor(scope);
    const requested = new Set(products);
    const wanted = new Set(keys);
    return transact(db, false, () => {
      const { products: grants, revision } = policy(owner);
      const permitted = grants.filter(n => requested.has(n)).map(n => productFor(owner, n));
      const view = digest("view", owner, permitted);
      const version = dataVersion.get().data_version;
      const records = [];
      let count;
      if (index?.view !== view || index.revision !== revision || index.version !== version) {
        index = undefined;
        count = 0;
        for (const product of permitted) count += countRows.get(owner, product).n;
        if (!wanted.size) return { records, count };
        const fresh = { owner, view, revision, count, version, products: new Set(permitted), topics: new Map() };
        for (const product of permitted) {
          for (const { identity, sealed } of selectRecords.iterate(owner, product)) {
            const row = open(encryptionKey, ["record", owner, product, identity], sealed);
            if (wanted.has(row.factKey)) records.push(row);
            addReference(fresh, row.factKey, product, identity);
          }
        }
        index = fresh;
      } else {
        count = index.count;
        for (const key of wanted) {
          const token = digest("topic", owner, key);
          for (const { product, identity } of index.topics.get(token) ?? []) {
            const found = selectOne.get(owner, product, identity);
            if (!found || !permitted.includes(product)) throw new Error("Stale SQLite memory index");
            const row = open(encryptionKey, ["record", owner, product, identity], found.sealed);
            if (row.factKey !== key || productFor(owner, row.product) !== product)
              throw new Error("Stale SQLite memory link");
            records.push(row);
          }
        }
      }
      return { records, count };
    });
  }

  return {
    ...(topicIndex ? { listTopics } : {}),
    policy(scope) {
      checkOpen();
      return policy(ownerFor(scope));
    },
    list(scope, products) {
      checkOpen();
      const owner = ownerFor(scope);
      const requested = new Set(products);
      return transact(db, false, () => {
        const records = [];
        for (const name of policy(owner).products) {
          if (!requested.has(name)) continue;
          const product = productFor(owner, name);
          for (const { identity, sealed } of selectRecords.all(owner, product)) {
            records.push(open(encryptionKey, ["record", owner, product, identity], sealed));
          }
        }
        return records;
      });
    },
    count(scope, products) {
      checkOpen();
      const owner = ownerFor(scope);
      const requested = new Set(products);
      return transact(db, false, () => {
        const { products: grants, revision } = policy(owner);
        const permitted = grants.filter(n => requested.has(n)).map(n => productFor(owner, n));
        // Every same-connection commit updates or drops this index after COMMIT.
        // The version check covers commits from other connections and processes.
        if (index?.owner === owner && index.revision === revision &&
            index.view === digest("view", owner, permitted) && index.version === dataVersion.get().data_version)
          return index.count;
        let total = 0;
        for (const product of permitted) total += countRows.get(owner, product).n;
        return total;
      });
    },
    apply(scope, expected, mutation) {
      checkOpen();
      const owner = ownerFor(scope);
      let appended;
      const result = transact(db, true, () => {
        const current = policy(owner);
        if (current.revision !== expected) return "stale";
        const { kind } = mutation;
        if (kind === "append") {
          const record = snapshot(mutation.record);
          if (!current.products.includes(record.product)) return "stale";
          const product = productFor(owner, record.product);
          const identity = identityFor(owner, product, record);
          const aad = ["record", owner, product, identity];
          const existing = selectOne.get(owner, product, identity);
          if (existing) {
            const source = open(encryptionKey, aad, existing.sealed);
            return source.text === record.text && source.factKey === record.factKey ? "duplicate" : "conflict";
          }
          insert.run(owner, product, identity, seal(encryptionKey, aad, record));
          appended = { key: record.factKey, product, identity };
          return "ok";
        }

        if (!Number.isSafeInteger(current.revision + 1)) throw new RangeError("SQLite memory revision exhausted");
        const products = new Set(current.products);
        let erasedThrough = current.erasedThrough;
        if (kind === "link") {
          const { targets, factKey, count, permitted } = mutation;
          const allowed = new Set(permitted.filter(name => products.has(name)));
          let observed = 0;
          for (const name of allowed) observed += countRows.get(owner, productFor(owner, name)).n;
          if (observed !== count || !targets.length) return "stale";
          if (factKey !== null) id(factKey);
          const changes = [];
          for (const target of targets) {
            if (!allowed.has(target.product)) return "stale";
            const product = productFor(owner, target.product);
            const identity = identityFor(owner, product, target);
            const found = selectOne.get(owner, product, identity);
            if (!found) return "stale";
            const aad = ["record", owner, product, identity];
            const row = open(encryptionKey, aad, found.sealed);
            if (factKey !== null && row.factKey !== undefined && row.factKey !== factKey) return "conflict";
            if (factKey === null && row.factKey === undefined) return "conflict";
            if (factKey === null) delete row.factKey;
            else row.factKey = factKey;
            changes.push([seal(encryptionKey, aad, row), owner, product, identity]);
          }
          for (const edit of changes) updateBody.run(...edit);
        } else if (kind === "purge") {
          erasedThrough = undefined;
          purge.run(owner);
          products.clear();
        } else if (kind === "forgetTopic") {
          const key = id(mutation.factKey);
          for (const name of products) {
            const product = productFor(owner, name);
            for (const { identity, sealed } of selectRecords.all(owner, product)) {
              const record = open(encryptionKey, ["record", owner, product, identity], sealed);
              if (record.factKey === key) forget.run(owner, product, identity);
            }
          }
        } else {
          const name = mutation.product;
          const product = productFor(owner, name);
          if (kind === "grant") {
            products.add(name);
          } else if (kind === "forget") {
            forget.run(owner, product, identityFor(owner, product, mutation));
          } else if (kind === "clear" || kind === "revoke") {
            clear.run(owner, product);
            if (kind === "revoke") products.delete(name);
          } else {
            throw new TypeError("Invalid SQLite memory mutation");
          }
        }
        if (kind !== "purge" && kind !== "grant" && (kind !== "link" || mutation.factKey === null) && mutation.at !== undefined) {
          if (!Number.isSafeInteger(mutation.at) || mutation.at < 0)
            throw new TypeError("Invalid deletion time");
          erasedThrough = Math.max(erasedThrough ?? 0, mutation.at);
        }
        writePolicy.run(owner, seal(encryptionKey, ["policy", owner], {
          revision: current.revision + 1, products: [...products].sort(), erasedThrough,
        }));
        return "ok";
      });
      // Publish cache changes only after COMMIT. A different connection invalidates
      // the view through data_version, even if no row count changed.
      if (result === "ok" && index?.owner === owner) {
        if (!appended) index = undefined;
        else if (index.products.has(appended.product)) {
          addReference(index, appended.key, appended.product, appended.identity);
          index.count++;
        }
      }
      return result;
    },
    close() {
      if (closed) return;
      closed = true;
      index = undefined;
      material.fill(0);
      db.close();
    },
  };
}
