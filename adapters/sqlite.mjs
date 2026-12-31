import { installDirectory, directory } from "./directory.mjs";
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { closeSync, openSync } from "node:fs";
import { resolve } from "node:path";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { DatabaseSync } from "node:sqlite";

const format = "here-evidence-memory/sqlite/v1";
const compactFormat = "here-evidence-memory/sqlite/v2";
// One source per envelope. Never combine inputs from different turns or users.
const inflationLimit = 64 * 1024 * 1024;
function encode(value, pack) {
  const bytes = Buffer.isBuffer(value) ? Buffer.concat([Buffer.of(1), value]) : Buffer.from(JSON.stringify(value));
  if (!pack || bytes.length < 384 || bytes.length > inflationLimit) return bytes;
  const compressed = deflateRawSync(bytes, { level: 3 });
  // 0x00 cannot start a valid JSON representation.
  return compressed.length + 1 < bytes.length ? Buffer.concat([Buffer.of(0), compressed]) : bytes;
}

function seal(key, aad, value, pack = false) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(JSON.stringify([format, ...aad])));
  const body = Buffer.concat([cipher.update(encode(value, pack)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

function open(key, aad, bytes) {
  try {
    const cipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
    cipher.setAAD(Buffer.from(JSON.stringify([format, ...aad])));
    cipher.setAuthTag(bytes.subarray(12, 28));
    const body = Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]);
    const json = body[0] === 0 ? inflateRawSync(body.subarray(1), { maxOutputLength: inflationLimit }) : body;
    return json[0] === 1 ? json.subarray(1) : JSON.parse(json.toString("utf8"));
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

function initialize(db, key, layout) {
  // Refuse to enroll an existing store again if its key check is missing.
  const fresh = !db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' LIMIT 1").get();
  const compact = fresh ? layout === "compact" :
    Boolean(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='hem_products'").get());
  if (!fresh && layout && (layout === "compact") !== compact)
    throw new Error("SQLite memory layout differs. Use a new file or omit layout.");
  if (fresh) db.exec(`
    CREATE TABLE hem_header (id INTEGER PRIMARY KEY CHECK(id=1), salt BLOB NOT NULL, proof BLOB NOT NULL);
    CREATE TABLE hem_policies (owner TEXT PRIMARY KEY, sealed BLOB NOT NULL) WITHOUT ROWID;
  `);
  if (fresh && compact) db.exec(`
    CREATE TABLE hem_products (
      num INTEGER PRIMARY KEY,
      owner TEXT NOT NULL REFERENCES hem_policies(owner), product TEXT NOT NULL,
      n INTEGER NOT NULL DEFAULT 0 CHECK(n>=0), UNIQUE(owner, product)
    );
    CREATE TABLE hem_records (
      rid INTEGER PRIMARY KEY,
      p INTEGER NOT NULL REFERENCES hem_products(num) ON DELETE CASCADE,
      identity BLOB NOT NULL UNIQUE, topic BLOB, sealed BLOB NOT NULL
    );
    -- SQLite appends rowid to (p). Keep the tail range searchable even
    -- when most records have no topic. A (p,topic) index alone forces
    -- rescanning every row under p and an extra sort for every lookup.
    CREATE INDEX hem_by_product ON hem_records(p);
    CREATE INDEX hem_by_topic ON hem_records(p,topic) WHERE topic IS NOT NULL;
    CREATE TRIGGER hem_inc AFTER INSERT ON hem_records BEGIN
      UPDATE hem_products SET n=n+1 WHERE num=NEW.p;
    END;
    CREATE TRIGGER hem_dec AFTER DELETE ON hem_records BEGIN
      UPDATE hem_products SET n=n-1 WHERE num=OLD.p;
    END;
  `);
  if (fresh && compact) installDirectory(db);
  if (fresh && !compact) db.exec(`
    CREATE TABLE hem_records (
      owner TEXT NOT NULL REFERENCES hem_policies(owner),
      product TEXT NOT NULL, identity TEXT NOT NULL, sealed BLOB NOT NULL,
      PRIMARY KEY(owner, product, identity)
    ) WITHOUT ROWID;
  `);
  const header = db.prepare("SELECT salt, proof FROM hem_header WHERE id = 1").get();
  const salt = fresh ? randomBytes(32) : header?.salt;
  if (salt?.length !== 32) throw new Error("Invalid SQLite memory header");
  const material = Buffer.from(hkdfSync("sha256", key, salt, compact ? compactFormat : format, 64));
  try {
    const proof = createHmac("sha256", material.subarray(32)).update("key-check").digest();
    if (fresh) {
      db.prepare("INSERT INTO hem_header VALUES (1, ?, ?)").run(salt, proof);
    } else if (header.proof.length !== proof.length || !timingSafeEqual(header.proof, proof)) {
      throw new Error("Wrong SQLite memory key or invalid header");
    }
    return { material, compact };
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

export function openSQLiteStore({ filename, key, topicIndex = true, layout, cacheSessionStats = true, liveTopics = [] }) {
  if (!Array.isArray(liveTopics) || liveTopics.length > 32 ||
      Array.from(liveTopics).some(v=>typeof v!=="string"||!v||v.trim()!==v||v.length>256||/[\u0000-\u001f\u007f]/u.test(v)) ||
      new Set(liveTopics).size!==liveTopics.length || (liveTopics.length && !topicIndex))
    throw new TypeError("Use up to 32 distinct liveTopics with the topic index");
  const tracked = new Set(liveTopics);
  if (layout !== undefined && layout !== "compact" && layout !== "classic")
    throw new TypeError("Unknown SQLite memory layout");
  if (!(key instanceof Uint8Array) || key.byteLength !== 32)
    throw new TypeError("SQLite memory requires a 32-byte key");
  if (typeof filename !== "string" || !filename || filename.includes("\0"))
    throw new TypeError("Invalid SQLite memory filename");
  const path = filename === ":memory:" ? filename : resolve(filename);
  // Use a host-owned private directory. Never change permissions on an existing file.
  if (path !== ":memory:") closeSync(openSync(path, "a", 0o600));
  const db = new DatabaseSync(path);
  let material, compact;
  try {
    db.exec("PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF; PRAGMA secure_delete=ON;");
    transact(db, true, () => {
      ({material, compact} = initialize(db, key, layout));
      if(tracked.size&&!compact)throw new TypeError("liveTopics requires the compact SQLite layout");
    });
    db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;");
    return createStore(db, material, topicIndex, compact, cacheSessionStats, tracked);
  } catch (error) {
    material?.fill(0);
    db.close();
    throw error;
  }
}

function createStore(db, material, topicIndex, compact, cacheSessionStats, tracked) {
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
  const p = "(SELECT num FROM hem_products WHERE owner=? AND product=?)";
  const where = compact ? "p=" + p : "owner=? AND product=?";
  const ensureProduct = compact && db.prepare("INSERT OR IGNORE INTO hem_products(owner, product) VALUES (?, ?)");
  const countRows = db.prepare(compact
    ? "SELECT n FROM hem_products WHERE owner=? AND product=?"
    : "SELECT count(*) AS n FROM hem_records WHERE " + where);
  const countOf = (owner, product) => countRows.get(owner, product)?.n ?? 0;
  const selectRecords = db.prepare("SELECT identity, sealed FROM hem_records WHERE " + where);
  const selectTopic = compact && db.prepare("SELECT identity, sealed FROM hem_records WHERE " + where + " AND topic=?");
  const selectOne = db.prepare("SELECT sealed FROM hem_records WHERE " + where + " AND identity=?");
  const insert = db.prepare(compact ? "INSERT INTO hem_records(p,identity,topic,sealed) VALUES (" + p + ", ?, ?, ?)" :
    "INSERT INTO hem_records VALUES (?, ?, ?, ?)");
  const updateBody = db.prepare("UPDATE hem_records SET sealed=?" + (compact ? ", topic=?" : "") +
    " WHERE " + where + " AND identity=?");
  const forget = db.prepare("DELETE FROM hem_records WHERE " + where + " AND identity=?");
  const clear = db.prepare("DELETE FROM " + (compact ? "hem_products" : "hem_records") + " WHERE owner=? AND product=?");
  const purge = db.prepare("DELETE FROM " + (compact ? "hem_products" : "hem_records") + " WHERE owner=?");
  // In the compact layout labels are linkable only within a single approved product.
  const binary = value => Buffer.from(value, "base64url");
  const rowId = (owner, product, row) => {
    const identity = identityFor(owner, product, row);
    return compact ? binary(identity) : identity;
  };
  const topicId = (owner, product, key) => key === undefined ? null : binary(digest("topic", owner, product, key));
  const aad = (owner, product, identity) => ["record", owner, product,
    compact ? Buffer.from(identity).toString("base64url") : identity];
  function pack(owner, product, identity, row) {
    const {sessionId, turnId, at, text, factKey} = row;
    const value = compact ? [sessionId, turnId, at, text, factKey ?? null] : row;
    return seal(encryptionKey, aad(owner, product, identity), value, compact);
  }
  function unpack(owner, product, identity, sealed, name) {
    const value = open(encryptionKey, aad(owner, product, identity), sealed);
    if (!compact) return value;
    const [sessionId, turnId, at, text, factKey] = value;
    return {product:name, sessionId, turnId, at, text, ...(factKey === null ? {} : {factKey})};
  }
  function appendRecord(owner, product, record, matchTime, dates) {
    const identity = rowId(owner, product, record);
    const existing = selectOne.get(owner, product, identity);
    if (existing) {
      const source = unpack(owner, product, identity, existing.sealed, record.product);
      // An untagged history replay is not a request to undo a later owner edit.
      const agrees = source.factKey === record.factKey || (matchTime && record.factKey === undefined);
      return (!matchTime || source.at === record.at) && source.text === record.text && agrees ? "duplicate" : "conflict";
    }
    const sealed = pack(owner, product, identity, record);
    if (compact) {
      if (!matchTime) ensureProduct.run(owner, product);
      const result=insert.run(owner, product, identity, topicId(owner, product, record.factKey), sealed);
      dates?.add(record.factKey,record.at,result.lastInsertRowid);
    } else insert.run(owner, product, identity, sealed);
    return {identity};
  }
  let closed = false;
  function checkOpen() {
    if (closed) throw new Error("SQLite memory store is closed");
  }
  function policy(owner) {
    const row = readPolicy.get(owner);
    if(!row)return { revision:0,products:[] };
    const state=open(encryptionKey,["policy",owner],row.sealed);
    if(Array.isArray(state.products))return state;
    // The protected form deliberately isn't iterable. Older adapters cannot
    // silently reuse its grants or overwrite it with a permissive policy.
    if(!Array.isArray(state.products?.onRequest))throw new Error("UNSUPPORTED_MEMORY_POLICY");
    return {...state,products:state.products.onRequest,onRequest:true};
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
  function listSource(scope, revision, target, charge) {
    checkOpen();
    const owner = ownerFor(scope);
    return transact(db, false, () => {
      const current = policy(owner);
      if (current.revision !== revision || !current.products.includes(target.product)) return;
      const product = productFor(owner, target.product), identity = rowId(owner, product, target);
      const count = countOf(owner, product);
      // A miss does not authenticate or open any quote. Fetch by the same
      // composite key as append, never by the sender's turn number alone.
      charge(1);
      const hit = selectOne.get(owner, product, identity);
      if (!hit) return {count, records: []};
      const row = unpack(owner, product, identity, hit.sealed, target.product);
      if (row.product !== target.product || row.sessionId !== target.sessionId || row.turnId !== target.turnId)
        throw new Error("Unexpected SQLite memory source");
      return {count, records: [row]};
    });
  }
  function listTopics(scope, products, keys, charge) {
    checkOpen();
    const owner = ownerFor(scope);
    const requested = new Set(products);
    const wanted = new Set(keys);
    return transact(db, false, () => {
      const { products: grants, revision } = policy(owner);
      const permitted = grants.filter(n => requested.has(n)).map(n => productFor(owner, n));
      if (compact) {
        const records = [];
        let count = 0;
        for (const name of grants) {
          if (!requested.has(name)) continue;
          const product = productFor(owner, name);
          count += countOf(owner, product);
          for (const key of wanted) {
            const topic = topicId(owner, product, id(key));
            for (const {identity, sealed} of selectTopic.iterate(owner, product, topic)) {
              charge?.(1);
              const row = unpack(owner, product, identity, sealed, name);
              if (row.factKey !== key) throw new Error("Stale SQLite memory link");
              records.push(row);
            }
          }
        }
        return {records, count};
      }
      const view = digest("view", owner, permitted);
      const version = dataVersion.get().data_version;
      const records = [];
      let count;
      if (index?.view !== view || index.revision !== revision || index.version !== version) {
        index = undefined;
        count = 0;
        for (const product of permitted) count += countOf(owner, product);
        if (!wanted.size) return { records, count };
        charge?.(count);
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
            charge?.(1);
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

  // Volatile reads add no table, model or plaintext. INTEGER PRIMARY KEY is stable
  // through append-only changes. Erasure, relinking or any grant change will
  // retire the view before row numbers can be reused for this identity.
  const tailCount=compact&&db.prepare("SELECT count(*) AS n FROM hem_records WHERE "+where+" AND rid>?");
  const tailRows=compact&&db.prepare("SELECT rid,identity,sealed FROM hem_records WHERE "+where+" AND rid>? ORDER BY rid");
  const pickRow=compact&&db.prepare("SELECT identity,sealed FROM hem_records WHERE "+where+" AND rid=?");
  function localRows(scope,revision,products,request,charge){
    checkOpen();
    const owner=ownerFor(scope);
    return transact(db,false,()=>{
      const current=policy(owner);
      if(current.revision!==revision||new Set(products).size!==products.length||
         products.some(name=>!current.products.includes(name)))return;
      const allowed=products.map(name=>({name,key:productFor(owner,name)}));
      let count=0;
      for(const {key} of allowed)count+=countOf(owner,key);
      const rows=[];
      if("after" in request){
        const {after}=request;
        if(!Number.isSafeInteger(after)||after<0)return;
        let n=0;
        for(const {key} of allowed)n+=tailCount.get(owner,key,after).n;
        charge(n);
        for(const {key,name} of allowed){
          for(const {rid,identity,sealed} of tailRows.iterate(owner,key,after)){
            rows.push({pointer:rid,record:unpack(owner,key,identity,sealed,name)});
          }
        }
        rows.sort((a,b)=>a.pointer-b.pointer);
      }else{
        if(new Set(request.pick).size!==request.pick.length)return;
        charge(request.pick.length);
        for(const pointer of request.pick){
          if(!Number.isSafeInteger(pointer)||pointer<1)return;
          for(const {key,name} of allowed){
            const hit=pickRow.get(owner,key,pointer);
            if(!hit)continue;
            rows.push({pointer,record:unpack(owner,key,hit.identity,hit.sealed,name)});
            break;
          }
        }
        if(rows.length!==request.pick.length)return;
      }
      return {count,rows};
    });
  }
  // One optional checkpoint per owner and reader product. A new selector
  // cannot open a differently scoped checkpoint. A policy UPDATE, including
  // one made by an older SDK, removes every checkpoint in that same commit.
  function localSnapshot(scope,revision,name,{products,encoder,maxBytes,op,bytes}){
    checkOpen();
    if(!["load","save","drop"].includes(op)||!Number.isSafeInteger(maxBytes)||maxBytes<=0||
       maxBytes>64*1024*1024||typeof encoder!=="string")throw new Error("Invalid snapshot request");
    const owner=ownerFor(scope),reader=productFor(owner,name);
    const variant=digest("finder-v1",owner,reader,products,encoder);
    const binding=["finder-v1",owner,reader,variant,revision];
    return transact(db,op!=="load",()=>{
      const current=policy(owner);
      if(current.revision!==revision||!current.products.includes(name)||
         !products.every(product=>current.products.includes(product)))return false;
      if(op==="save"){
        if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>maxBytes)throw new Error("Invalid snapshot size");
        db.exec(`CREATE TABLE IF NOT EXISTS hem_finder_snapshots(
            owner TEXT NOT NULL REFERENCES hem_policies(owner) ON DELETE CASCADE,
            reader TEXT NOT NULL,variant TEXT NOT NULL,sealed BLOB NOT NULL,
            PRIMARY KEY(owner,reader)
          ) WITHOUT ROWID;
          CREATE TRIGGER IF NOT EXISTS hem_invalidate_finder AFTER UPDATE ON hem_policies
          BEGIN DELETE FROM hem_finder_snapshots WHERE owner=OLD.owner; END;`);
        const sealed=seal(encryptionKey,binding,Buffer.from(bytes.buffer,bytes.byteOffset,bytes.length));
        // Free this reader's previous overflow pages before allocating the new
        // snapshot. Both statements are inside the same IMMEDIATE transaction.
        // A failed insert rolls back to the previous authenticated snapshot.
        db.prepare("DELETE FROM hem_finder_snapshots WHERE owner=? AND reader=?").run(owner,reader);
        db.prepare("INSERT INTO hem_finder_snapshots(owner,reader,variant,sealed) VALUES(?,?,?,?)")
          .run(owner,reader,variant,sealed);
        return true;
      }
      if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='hem_finder_snapshots'").get())return true;
      if(op==="drop"){
        db.prepare("DELETE FROM hem_finder_snapshots WHERE owner=? AND reader=? AND variant=?").run(owner,reader,variant);
        return true;
      }
      // The envelope adds 12 bytes for the IV, 16 for the tag, one format byte.
      const row=db.prepare(`SELECT sealed FROM hem_finder_snapshots
        WHERE owner=? AND reader=? AND variant=? AND length(sealed)<=?`).get(owner,reader,variant,maxBytes+29);
      if(!row)return true;
      const decoded=open(encryptionKey,binding,row.sealed);
      if(!Buffer.isBuffer(decoded)||decoded.length>maxBytes)throw new Error("Invalid local snapshot");
      return decoded;
    });
  }
  const lexical=compact?directory({
    db, checkOpen, transact, policy, ownerFor, productFor, rowId, unpack, digest, selectTopic, topicId, cacheSessionStats, tracked,
    write:(aad,value)=>seal(encryptionKey,aad,value,true),
    read:(aad,bytes)=>open(encryptionKey,aad,bytes)
  }):undefined;
  return {
    layout: compact ? "compact" : "classic",
    ...lexical?.operations,
    ...(compact ? {localRows,localSnapshot}:{}),
    listSource,
    ...(topicIndex ? { listTopics } : {listEndpoints:undefined}),
    supportsRecallMode:true,
    policy(scope,reader) {
      checkOpen();
      const current=policy(ownerFor(scope));
      if(current.onRequest&&reader!=="on-request-v1")throw new Error("MEMORY_READER_UPGRADE_REQUIRED");
      return current;
    },
    supportsReadBudget:true,
    list(scope, products, charge) {
      checkOpen();
      const owner = ownerFor(scope);
      const requested = new Set(products);
      return transact(db, false, () => {
        const records = [];
        for (const name of policy(owner).products) {
          if (!requested.has(name)) continue;
          const product = productFor(owner, name);
          if(charge)charge(countOf(owner,product));
          for (const { identity, sealed } of selectRecords.all(owner, product)) {
            records.push(unpack(owner, product, identity, sealed, name));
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
        for (const product of permitted) total += countOf(owner, product);
        return total;
      });
    },
    importBatch(scope, expected, name, records, admissionVersion) {
      checkOpen();
      const owner = ownerFor(scope), product = productFor(owner, name);
      const abort = Symbol("cancel history import");
      const empty = state => Object.freeze({state, inserted:0, duplicates:0});
      let failure = "stale";
      try {
        const result = transact(db, true, () => {
          const current = policy(owner);
          if (current.revision !== expected || !current.products.includes(name)) throw abort;
          if (compact && records.length) ensureProduct.run(owner, product);
          let inserted = 0, duplicates = 0;
          const dates=lexical?.updates(owner,product,admissionVersion);
          for (const input of records) {
            const record = snapshot(input);
            if (record.product !== name || (current.erasedThrough !== undefined &&
                record.at <= current.erasedThrough)) throw abort;
            const result = appendRecord(owner, product, record, true, dates);
            if (result === "conflict") { failure = "conflict"; throw abort; }
            if (result === "duplicate") duplicates++;
            else inserted++;
          }
          dates?.flush();
          return Object.freeze({state:"ok", inserted, duplicates});
        });
        if (index?.owner === owner && result.inserted) index = undefined;
        return result;
      } catch (error) {
        if (error !== abort) throw error;
        return empty(failure);
      }
    },
    apply(scope, expected, mutation, admissionVersion) {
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
          const dates=lexical?.updates(owner,product,admissionVersion);
          const inserted = appendRecord(owner, product, record, false, dates);
          if (typeof inserted === "string") return inserted;
          dates?.flush();
          const identity = inserted.identity;
          appended = { key: record.factKey, product, identity };
          return "ok";
        }

        if (!Number.isSafeInteger(current.revision + 1)) throw new RangeError("SQLite memory revision exhausted");
        const products = new Set(current.products);
        let erasedThrough = current.erasedThrough;
        let onRequest=current.onRequest;
        if(kind==="recallMode"){
          if(mutation.mode!=="on-request"&&mutation.mode!=="automatic")throw new TypeError("Invalid recall mode");
          onRequest=mutation.mode==="on-request";
        } else if (kind === "link") {
          const { targets, factKey, count, permitted } = mutation;
          const allowed = new Set(permitted.filter(name => products.has(name)));
          let observed = 0;
          for (const name of allowed) observed += countOf(owner, productFor(owner, name));
          if (observed !== count || !targets.length) return "stale";
          if (factKey !== null) id(factKey);
          const changes = [];
          for (const target of targets) {
            if (!allowed.has(target.product)) return "stale";
            const product = productFor(owner, target.product);
            const identity = rowId(owner, product, target);
            const found = selectOne.get(owner, product, identity);
            if (!found) return "stale";
            const row = unpack(owner, product, identity, found.sealed, target.product);
            if (factKey !== null && row.factKey !== undefined && row.factKey !== factKey) return "conflict";
            if (factKey === null && row.factKey === undefined) return "conflict";
            if (factKey === null) delete row.factKey;
            else row.factKey = factKey;
            changes.push([pack(owner, product, identity, row),
              ...(compact ? [topicId(owner, product, row.factKey)] : []), owner, product, identity]);
          }
          for (const edit of changes) updateBody.run(...edit);
        } else if (kind === "purge") {
          if (mutation.at !== undefined && (!Number.isSafeInteger(mutation.at) || mutation.at < 0))
            throw new TypeError("Invalid deletion time");
          erasedThrough = mutation.at === undefined ? undefined : Math.max(erasedThrough ?? 0, mutation.at);
          purge.run(owner);
          products.clear();
        } else if (kind === "forgetTopic") {
          const key = id(mutation.factKey);
          for (const name of products) {
            const product = productFor(owner, name);
            const matches = compact ? selectTopic.all(owner, product, topicId(owner, product, key)) :
              selectRecords.all(owner, product);
            for (const { identity, sealed } of matches) {
              const record = unpack(owner, product, identity, sealed, name);
              if (record.factKey === key) forget.run(owner, product, identity);
            }
          }
        } else {
          const name = mutation.product;
          const product = productFor(owner, name);
          if (kind === "grant") {
            products.add(name);
          } else if (kind === "forget") {
            forget.run(owner, product, rowId(owner, product, mutation));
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
        const names=[...products].sort();
        writePolicy.run(owner, seal(encryptionKey, ["policy", owner], {
          revision: current.revision + 1, products:onRequest?{onRequest:names}:names, erasedThrough,
        }));
        return "ok";
      });
      // Publish cache changes only after COMMIT. A different connection invalidates
      // the view through data_version, even if no row count changed.
      if(result==="ok"&&!appended)lexical?.clearStats();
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
      lexical?.clearStats();
      index = undefined;
      material.fill(0);
      db.close();
    },
  };
}
