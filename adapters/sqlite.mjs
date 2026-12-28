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

export function openSQLiteStore({ filename, key }) {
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
    return createStore(db, material);
  } catch (error) {
    material?.fill(0);
    db.close();
    throw error;
  }
}

function createStore(db, material) {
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

  return {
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
        let total = 0;
        for (const name of policy(owner).products) {
          if (requested.has(name)) total += countRows.get(owner, productFor(owner, name)).n;
        }
        return total;
      });
    },
    apply(scope, expected, mutation) {
      checkOpen();
      const owner = ownerFor(scope);
      return transact(db, true, () => {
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
          return "ok";
        }

        if (!Number.isSafeInteger(current.revision + 1)) throw new RangeError("SQLite memory revision exhausted");
        const products = new Set(current.products);
        if (kind === "purge") {
          purge.run(owner);
          products.clear();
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
        writePolicy.run(owner, seal(encryptionKey, ["policy", owner], {
          revision: current.revision + 1, products: [...products].sort(),
        }));
        return "ok";
      });
    },
    close() {
      if (closed) return;
      closed = true;
      material.fill(0);
      db.close();
    },
  };
}
