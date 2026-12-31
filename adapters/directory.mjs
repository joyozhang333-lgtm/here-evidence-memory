/** Disposable lexical index for compact SQLite. Each product can build and erase its
 * own index. The source of truth is always the authenticated record. No model calls. */
import { randomBytes } from "node:crypto";

export function installDirectory(db) {
  db.exec([
    "CREATE TABLE hem_lexical (p INTEGER REFERENCES hem_products(num) ON DELETE CASCADE, slot INTEGER NOT NULL,",
    "sealed BLOB NOT NULL, PRIMARY KEY(p,slot));",
    "CREATE TRIGGER hem_drop_index_delete AFTER DELETE ON hem_records BEGIN",
    "  DELETE FROM hem_lexical WHERE p=OLD.p;",
    "END;",
    "CREATE TRIGGER hem_drop_index_update AFTER UPDATE ON hem_records BEGIN",
    "  DELETE FROM hem_lexical WHERE p=OLD.p OR p=NEW.p;",
    "END;"
  ].join("\n"));
}

// The directory stores candidate IDs, never text or a dictionary of words. A
// keyed bucket can contain several words. Re-read every candidate to resolve
// those collisions. Deltas are unsigned base-128 values, bounded by row IDs.
function encodeSegment(entries) {
  const bytes=[];
  function put(n){
    if(!Number.isSafeInteger(n)||n<0)throw new RangeError("Invalid lexical offset");
    while(n>=128){bytes.push((n%128)+128);n=Math.floor(n/128);}
    bytes.push(n);
  }
  let lastBucket=0;
  for(const [bucket,ids] of entries.sort((a,b)=>a[0]-b[0])){
    put(bucket-lastBucket);
    lastBucket=bucket;
    ids.sort((a,b)=>a-b);
    let last=0;
    for(const id of ids){
      if(id===last)continue;
      put(id-last);
      last=id;
    }
    put(0);
  }
  return Buffer.from(bytes);
}
function delta(cursor){
  const bytes=cursor.bytes;
  let value=0,place=1;
  while(cursor.i<bytes.length&&place<=Number.MAX_SAFE_INTEGER){
    const byte=bytes[cursor.i++];
    value+=(byte%128)*place;
    if(byte<128&&Number.isSafeInteger(value))return value;
    place*=128;
  }
  throw new Error("Invalid lexical offset");
}
function decodeSegment(bytes,requested,selected) {
  const cursor={bytes,i:0};
  let bucket=0;
  while(cursor.i<bytes.length){
    bucket+=delta(cursor);
    const take=requested.has(bucket);
    let id=0;
    for(let d=delta(cursor);d;d=delta(cursor)){
      id+=d;
      if(take)selected.add(id);
    }
  }
}

// Index row IDs are positive and sorted. Keep one cursor per distinct
// bucket instead of first materializing up to 16 full posting lists.
function posting(bytes,needle){
  const cursor={bytes,i:0,id:0};
  let bucket=0;
  while(cursor.i<bytes.length){
    bucket+=delta(cursor);
    if(bucket===needle)return cursor;
    if(bucket>needle)return;
    while(delta(cursor)!==0){ /* Skip the rest of this bucket. */ }
  }
}
function intersectPostings(slots,piece,wanted,upperBound){
  const streams=[];
  for(const [slot,ids] of slots){
    const bytes=piece(slot);
    for(const bucket of ids){
      const cursor=posting(bytes,bucket);
      if(!cursor)return;
      streams.push(cursor);
    }
  }
  if(!streams.length)return;
  let target=1;
  while(wanted.size<=upperBound){
    let matches=true;
    for(let j=0;j<streams.length;j++){
      const stream=streams[j];
      while(stream.id<target){
        const d=delta(stream);
        if(d===0)return;
        stream.id+=d;
        if(!Number.isSafeInteger(stream.id))throw new Error("Invalid lexical source");
      }
      if(stream.id>target){
        target=stream.id;
        // No earlier cursor can have reached the new target yet.
        if(j>0)matches=false;
      }
    }
    if(matches){wanted.add(target);target++;}
  }
}

// Bit-sliced Bloom filters bound the space for small, vocabulary-dense
// histories. All rows share the same bit positions for a token. A positive
// only selects candidates. Re-tokenizing the authenticated source below
// removes false positives before ranking. The bit matrix is encrypted.
function denseFilter({rows,pairs,postings,keyFor,write,aad,meta,budget}){
  const ids=encodeSegment([[0,rows]]);
  const height=Math.ceil(rows.length/8);
  const width=Math.min(1024,Math.floor((budget-write(aad,meta).length-128-ids.length)/height));
  if(width<64||width*rows.length<4*pairs)return;
  const probes=Math.min(6,Math.max(2,Math.round(0.69*width*rows.length/Math.max(pairs,1))));
  const data=Buffer.alloc(4+ids.length+height*width);
  data.writeUInt32BE(ids.length);
  ids.copy(data,4);
  const bits=data.subarray(4+ids.length);
  const numbers=new Map(rows.map((id,i)=>[id,i]));
  for(const [word,list] of postings){
    const key=Buffer.from(keyFor(word),"base64url");
    for(let j=0;j<probes;j++){
      const offset=(key.readUInt32BE(j*4)%width)*height;
      for(const id of list) {
        const i=numbers.get(id);
        bits[offset+(i>>3)]|=1<<(i&7);
      }
    }
  }
  const header=write(aad,{...meta,slots:1,width,probes});
  const body=write([...aad,meta.build,0],data);
  if(header.length+body.length<=budget)return {header,body};
}
function filterMatches(bytes,{n,probes,width},terms,keyFor,wanted,all){
  const offset=4+bytes.readUInt32BE();
  const ids=new Set();
  decodeSegment(bytes.subarray(4,offset),new Set([0]),ids);
  const height=Math.ceil(n/8);
  const bits=bytes.subarray(offset);
  if(ids.size!==n||bits.length!==height*width)throw Error("Invalid lexical filter");
  const matches=Buffer.alloc(height,all?255:0);
  for(const term of terms){
    const key=Buffer.from(keyFor(term),"base64url");
    const offsets=[];
    for(let j=0;j<probes;j++)offsets.push((key.readUInt32BE(j*4)%width)*height);
    for(let i=0;i<height;i++){
      let mask=255;
      for(const at of offsets)if(!(mask&=bits[at+i]))break;
      if(all)matches[i]&=mask;
      else matches[i]|=mask;
    }
  }
  let i=0;
  for(const id of ids){
    if(matches[i>>3]&(1<<(i&7)))wanted.add(id);
    i++;
  }
}

// Optional, separate from word matching. An encrypted segment holds row
// numbers only. For each retained turn keep the next row in its session.
// Include a witness for ties, so neither import order nor an opaque ID can
// silently decide which statement came next. Never store a copy of the text.
function followingSegments(threads,meta,aad,write,budget){
  const stride=Math.ceil(meta.n/512);
  const slots=Array.from({length:stride},()=>[]);
  for(const thread of threads.values()){
    thread.sort((a,b)=>a.at-b.at);
    for(let i=0;i<thread.length;i++){
      const {rid,at}=thread[i],after=thread[i+1];
      const targets=[];
      if(thread[i-1]?.at===at)targets.push(thread[i-1].rid);
      else if(after){
        targets.push(after.rid);
        if(after.at!==at&&thread[i+2]?.at===after.at)targets.push(thread[i+2].rid);
      }
      if(targets.length){
        // Nearby turns usually have consecutive row numbers. Positive, relative
        // steps compress well. Keep zero for the segment's end-of-list marker.
        const steps=targets.map(value=>value>rid?(value-rid)*2-1:(rid-value)*2);
        if(!steps.every(Number.isSafeInteger))return;
        slots[rid%stride].push([Math.floor(rid/stride),steps]);
      }
    }
  }
  const chunks=[];
  for(const [i,entries] of slots.entries()){
    const slot=-2-i;
    const bytes=write([...aad,meta.build,slot],encodeSegment(entries));
    budget-=bytes.length;
    if(budget<0)return;
    chunks.push({slot,bytes});
  }
  return {stride,chunks,budget};
}

// Optional boundary pointers for high-frequency topics. Keep two rows on a tie
// so the caller can decline to choose. Use observed dates, never insertion order.
// Actual source text is read only from authenticated rows under a fresh grant.
function rememberEnds(topics,topic,at,rid){
  if(topic===undefined)return;
  let e=topics.get(topic);
  if(!e){
    topics.set(topic,{n:1,first:at,last:at,lo:rid,hi:rid,loTie:0,hiTie:0});
    return;
  }
  e.n++;
  if(at<e.first){e.first=at;e.lo=rid;e.loTie=0;}
  else if(at===e.first&&!e.loTie)e.loTie=rid;
  if(at>e.last){e.last=at;e.hi=rid;e.hiTie=0;}
  else if(at===e.last&&!e.hiTie)e.hiTie=rid;
}

// A short, highly reused vocabulary is cheap to pack without merging
// unrelated postings. Only occupied buckets are written. Width is already
// part of the on-disk header and does not allocate a dense array. Candidate
// widths are bounded so the product with at most 4,096 slots fits 32 bits.
function disjointWidth(codes,slots,base){
  const occupied=new Set();
  for(const width of [base,base+1,base+3,16385,65537,262145,1048576]){
    occupied.clear();
    for(const code of codes)occupied.add(code%(slots*width));
    if(occupied.size===codes.length)return width;
  }
  return base;
}

export function directory({db, checkOpen, transact, policy, ownerFor, productFor, rowId, unpack, digest, write, read, selectTopic, topicId, cacheSessionStats, tracked=new Set()}) {
  const group=db.prepare("SELECT num, n FROM hem_products WHERE owner=? AND product=?");
  const tail=db.prepare("SELECT rid, identity, sealed FROM hem_records WHERE p=? AND rid>? ORDER BY rid");
  const topicTail=db.prepare("SELECT rid,identity,sealed FROM hem_records WHERE p=? AND topic=? AND rid>? ORDER BY rid");
  const numberFor=db.prepare("SELECT rid FROM hem_records WHERE p=? AND identity=?");
  const one=db.prepare("SELECT rid, identity, sealed FROM hem_records WHERE p=? AND rid=?");
  const slice=db.prepare("SELECT sealed FROM hem_lexical WHERE p=? AND slot=?");
  const save=db.prepare("INSERT INTO hem_lexical VALUES (?, ?, ?)");
  const remove=db.prepare("DELETE FROM hem_lexical WHERE p=?");
  // Reserved outside lexical buckets (>=0), metadata (-1), and all possible
  // adjacency segments (-2 down to -1-ceil(MAX_SAFE_INTEGER/512)). Existing
  // deletion, edit, revoke and dropIndex paths invalidate the same table.
  const liveSlot=-(2**48);
  const gap=tracked.size&&db.prepare("SELECT rid FROM hem_records WHERE p=? AND topic=? AND rid>? AND rid<? LIMIT 1");
  const replaceLive=tracked.size&&db.prepare("INSERT OR REPLACE INTO hem_lexical VALUES (?,?,?)");
  const binding=(owner,product)=>["dates-v1",owner,product];
  function loadDates(owner,product,num,version){
    const bytes=slice.get(num,liveSlot);
    if(!bytes)return new Map();
    const data=read(binding(owner,product),bytes.sealed);
    return data.version===version?new Map(data.entries):new Map();
  }
  function sealDates(owner,product,version,dates){
    return write(binding(owner,product),{version,entries:[...dates]});
  }
  // Called inside the same write transaction as the rows. Read and seal at
  // most one small header per batch. A client without tracking can add rows.
  // Never advance over one of those rows without checking its timestamp.
  function updates(owner,product,version){
    if(!tracked.size||!Number.isSafeInteger(version)||version<1)return;
    let num,dates,dirty=false;
    const covered=new Map();
    return {
      add(key,at,rid){
        if(!tracked.has(key))return;
        if(!dates){
          num=group.get(owner,product).num;
          dates=loadDates(owner,product,num,version);
        }
        const token=topicId(owner,product,key),label=token.toString("base64url");
        if(!covered.has(label)){
          const last=dates.get(label)?.through??0;
          covered.set(label,last<rid&&!gap.get(num,token,last,rid));
        }
        if(!covered.get(label))return;
        rememberEnds(dates,label,at,rid);
        dates.get(label).through=rid;
        dirty=true;
      },
      flush(){
        if(!dirty)return;
        // Configuration may change across processes. Only discard metadata,
        // never a record. Evicted topics keep using bounded original reads.
        while(dates.size>32)dates.delete(dates.keys().next().value);
        replaceLive.run(num,liveSlot,sealDates(owner,product,version,dates));
      }
    };
  }
  const sessionKey=(name,id)=>JSON.stringify([name,id]);
  // One authorized view per connection, bounded even for a very large store.
  // This cache holds authenticated directory metadata (session lengths,
  // optional time and row pointers under opaque topic IDs) and header bytes.
  // No topic names, source content or previous search results are cached.
  let cache;
  const clearStats=()=>{cache=undefined;};
  function sessionStats(owner,revision,view,product,bytes,aad) {
    const key=JSON.stringify([owner,revision,view]);
    if(!cache||cache.key!==key)cache={key,items:new Map(),sessions:0,chars:0};
    const hit=cache.items.get(product);
    if(hit&&Buffer.compare(bytes,hit.sealed)===0)return hit.meta;
    const stored=read(aad,bytes);
    const {sessions,hot=[],ends,...rest}=stored;
    const bySession=new Map(sessions);
    let total=0,chars=0;
    for(const [id,n] of bySession){total+=n;chars+=id.length;}
    const meta={...rest,bySession,total,ends:ends&&new Map(ends),frequent:new Map(hot.map((key,i)=>[key,i+rest.slots]))};
    if(hit)clearStats();
    else if(cacheSessionStats&&cache.sessions+bySession.size<=32768&&cache.chars+chars+bytes.length<=1048576){
      cache.items.set(product,{sealed:Buffer.from(bytes),meta});
      cache.sessions+=bySession.size;
      cache.chars+=chars+bytes.length;
    }
    return meta;
  }
  function productState(owner,name,expected) {
    const current=policy(owner);
    if(current.revision!==expected||!current.products.includes(name))throw new Error("STALE_MEMORY_POLICY");
    return group.get(owner,productFor(owner,name));
  }
  function route(key) {
    return Buffer.from(key,"base64url").readUInt32BE(0);
  }
  function indexProduct(scope,name,expected,version,tokenize,maxBytes,followUps,endpoints){
    checkOpen();
    const owner=ownerFor(scope),product=productFor(owner,name);
    return transact(db,true,()=>{
      const data=productState(owner,name,expected);
      if(!data)return 0;
      const {num,n}=data;
      // New encrypted payloads default to a per-turn allowance. Adding an
      // index to a small, vocabulary-dense account can otherwise cost more
      // than just scanning the compact rows. Appending remains independent.
      // A long history makes a fallback scan more expensive. Give the
      // optional directory slightly more room once 1,000 rows share it.
      let budget=maxBytes??Math.max(4096,n*(n<1000?64:112));
      const postings=new Map(),lengths=new Map(),rows=[];
      const threads=followUps?new Map():undefined;
      const topics=endpoints?new Map():undefined;
      let last=0,latest=0,pairs=0,excluded=0,literals=true;
      for(const {rid,identity,sealed} of tail.iterate(num,0)){
        const row=unpack(owner,product,identity,sealed,name);
        // Old releases may have admitted a boundary now excluded. Preserve
        // only row position and the optional adjacency barrier for that turn.
        // No postings, topic endpoints or ranking statistics may use it.
        const {sessionId,at}=row;
        if(n<1000)rows.push(rid);
        last=rid;
        if(threads){
          if(!threads.has(sessionId))threads.set(sessionId,[]);
          threads.get(sessionId).push({rid,at});
        }
        const doc=tokenize(row.text);
        if(!doc){excluded++;continue;}
        if(!doc.literals)literals=false;
        if(topics)rememberEnds(topics,row.factKey,at,rid);
        lengths.set(sessionId,(lengths.get(sessionId)??0)+doc.length);
        latest=Math.max(at,latest);
        for(const term of doc.words){
          let list=postings.get(term);
          if(!list){list=[];postings.set(term,list);}
          list.push(rid);
          pairs++;
        }
      }
      // Dense CJK conversations may have more single-character postings
      // than the target budget. Small vocabulary-rich histories can use
      // bit filters instead. If singles are omitted, any query that needs
      // one falls back to the full scan under its original read budget.
      const dense=n<1000&&postings.size>n*4;
      const noSingles=pairs>(maxBytes??Math.max(4096,n*64))*0.65;
      const includeAll=noSingles&&n>=128&&dense;
      if(noSingles&&!includeAll)for(const [word,ids] of postings){
        if(/^\p{Script=Han}$/u.test(word)){pairs-=ids.length;postings.delete(word);}
      }
      const build=randomBytes(16).toString("base64url");
      const aad=["search",owner,product];
      const info={version,build,last,latest,n,...(excluded&&{excluded}),...(literals&&{literals:1}),noSingles:noSingles&&!includeAll,sessions:[...lengths]};
      if(topics){
        // A short topic already costs <=3 source reads with the existing B-tree.
        // Do not create another persistent entry for every unique import key.
        const entries=[];
        // Bound header growth. Other topics retain their normal indexed scan.
        const frequent=[...topics].filter(([,e])=>e.n>=4).sort((a,b)=>b[1].n-a[1].n).slice(0,128);
        for(const [key,e] of frequent){
          entries.push([topicId(owner,product,key).toString("base64url"),
            [e.first,e.lo,e.loTie,e.last,e.hi,e.hiTie]]);
        }
        if(entries.length)info.ends=entries;
      }
      let live;
      if(topics&&tracked.size){
        const dates=new Map();
        for(const key of tracked){
          const e=topics.get(key);
          if(e)dates.set(topicId(owner,product,key).toString("base64url"),{...e,through:last});
        }
        if(dates.size){
          live=sealDates(owner,product,version,dates);
          budget-=live.length;
          if(budget<=0)return 0;
        }
      }
      const following=threads&&followingSegments(threads,info,aad,write,budget);
      if(threads&&!following)return 0;
      if(following){budget=following.budget;info.stride=following.stride;}
      const replace=header=>{
        clearStats();
        remove.run(num);
        save.run(num,-1,header);
        if(live)save.run(num,liveSlot,live);
        if(following)for(const {slot,bytes} of following.chunks)save.run(num,slot,bytes);
      };
      if(includeAll){
        const filter=denseFilter({rows,pairs,postings,keyFor:word=>digest("word",owner,product,word),
          write,aad,meta:info,budget});
        if(filter){
          replace(filter.header);
          save.run(num,0,filter.body);
          return n;
        }
      }
      // Give very common terms separate lists so collisions do not exhaust
      // a rare clue's read budget. A sparse table for a tiny vocabulary-rich
      // history can itself exceed the budget.
      const hot=n<128||dense?[]:[...postings].filter(([,ids])=>ids.length>=16)
        .sort((a,b)=>b[1].length-a[1].length).slice(0,Math.min(128,Math.floor(n/20)));
      for(const [term,ids] of hot){postings.delete(term);pairs-=ids.length;}
      // Compress several sparse labels into a common candidate set. The
      // expected fan-out grows slowly and never changes the actual ranker.
      // Moderately larger chunks reduce page fragmentation in dense CJK
      // histories. Bound both the search fan-out and per-chunk decoding work.
      const slots=Math.max(1,Math.min(4096,Math.ceil(pairs/2560)));
      const base=Math.max(hot.length?8192:32,Math.ceil(pairs/(slots*3)));
      // Limit the extra routing array to 16 KiB, with at most 128 labels
      // per chunk on average. Prefer the original small representation when
      // most labels point at only a few rows.
      const repeated=base===8192&&postings.size>1&&postings.size<=Math.min(4096,slots*128)&&
        pairs>=postings.size*8;
      const codes=repeated?new Uint32Array(postings.size):undefined;
      if(codes){
        let i=0;
        for(const word of postings.keys()){
          codes[i++]=route(digest("word",owner,product,word));
        }
      }
      const selected=codes?disjointWidth(codes,slots,base):base;
      function pack(width){
        const segments=Array.from({length:slots},()=>new Map());
        let i=0;
        for(const [term,ids] of postings){
          const code=codes?codes[i++]:route(digest("word",owner,product,term));
          const index=code%(slots*width);
          const part=segments[Math.floor(index/width)], bucket=index%width;
          const previous=part.get(bucket);
          if(!previous)part.set(bucket,ids);
          // A widened layout is tried only when every label is separate.
          // Only the final, original layout can combine lists in place.
          else for(const id of ids)previous.push(id);
        }
        const meta={...info,slots,width};
        if(hot.length) {
          meta.hot=hot.map(([term])=>digest("word",owner,product,term));
          for(const [,ids] of hot)segments.push(new Map([[0,ids]]));
        }
        const header=write(aad,meta);
        const chunks=[];
        let required=header.length;
        for(const [slot,entries] of segments.entries()){
          const bytes=write([...aad,build,slot],encodeSegment([...entries]));
          required+=bytes.length;
          if(required>budget)return;
          chunks.push(bytes);
        }
        return {header,chunks};
      }
      // A layout with fewer false candidates may be slightly larger.
      // Never lose a previously viable index when the byte budget is tight.
      const packed=pack(selected)??(selected===base?undefined:pack(base));
      if(!packed)return 0;
      replace(packed.header);
      for(const [slot,bytes] of packed.chunks.entries())save.run(num,slot,bytes);
      return n;
    });
  }
  function dropIndex(scope,name,expected){
    checkOpen();
    const owner=ownerFor(scope);
    transact(db,true,()=>{
      const data=productState(owner,name,expected);
      if(data)remove.run(data.num);
      clearStats();
    });
  }
  function listFollowing(scope,seed,charge){
    checkOpen();
    const owner=ownerFor(scope),name=seed.product,product=productFor(owner,name);
    return transact(db,false,()=>{
      const approved=policy(owner);
      if(!approved.products.includes(name))return [];
      const data=group.get(owner,product);
      if(!data)return [];
      const {num,n}=data;
      const aad=["search",owner,product];
      const encrypted=slice.get(num,-1);
      if(!encrypted)return;
      const meta=sessionStats(owner,approved.revision,[name],product,encrypted.sealed,aad);
      if(!meta.stride)return;
      const anchor=numberFor.get(num,rowId(owner,product,seed));
      if(!anchor)return [];
      // A late import may itself be the anchor. It has no position in the
      // encrypted directory yet. Fall back before charging any sources.
      if(anchor.rid>meta.last)return;
      const slot=-2-anchor.rid%meta.stride;
      const chunk=slice.get(num,slot);
      if(!chunk)throw new Error("Missing follow-up index segment");
      const bytes=read([...aad,meta.build,slot],chunk.sealed);
      const ids=new Set([anchor.rid]),steps=new Set();
      decodeSegment(bytes,new Set([Math.floor(anchor.rid/meta.stride)]),steps);
      for(const step of steps){
        const rid=anchor.rid+(step%2?(step+1)/2:-step/2);
        if(!Number.isSafeInteger(rid)||rid<1||rid>meta.last)throw new Error("Invalid follow-up record");
        ids.add(rid);
      }
      const rows=[];
      charge(ids.size+n-meta.n);
      for(const rid of ids){
        const hit=one.get(num,rid);
        if(!hit)throw new Error("Missing follow-up source");
        const row=unpack(owner,product,hit.identity,hit.sealed,name);
        if(row.sessionId!==seed.sessionId)throw new Error("Stale follow-up index");
        rows.push(row);
      }
      // The tail can contain a backdated correction, including a tie.
      let fresh=0;
      for(const {identity,sealed} of tail.iterate(num,meta.last)){
        const row=unpack(owner,product,identity,sealed,name);
        if(row.sessionId===seed.sessionId)rows.push(row);
        fresh++;
      }
      if(fresh+meta.n!==n)throw new Error("Stale follow-up index");
      return rows;
    });
  }
  function listEndpoints(scope,products,topic,which,now,version,charge){
    checkOpen();
    const owner=ownerFor(scope);
    return transact(db,false,()=>{
      const approved=policy(owner);
      const allowed=approved.products.filter(name=>products.includes(name));
      if(!allowed.length)clearStats();
      const records=[];
      // Compare dates across all permitted products before decrypting
      // a single indexed source. Retain two witnesses to any tie.
      const early=[],late=[];
      function consider(choices,at,rid,tie,take,num,earliest){
        const best=choices[0]?.at;
        if(best===undefined||(earliest?at<best:at>best))choices.length=0;
        else if(at!==best)return;
        if(choices.length<2)choices.push({at,rid,take,num});
        if(tie&&choices.length<2)choices.push({at,rid:tie,take,num});
      }
      let count=0;
      for(const name of allowed){
        const product=productFor(owner,name);
        const data=group.get(owner,product);
        if(!data)continue;
        const {num,n}=data;
        count+=n;
        const key=topicId(owner,product,topic);
        const label=key.toString("base64url");
        const dates=tracked.has(topic)&&loadDates(owner,product,num,version).get(label);
        const current=dates&&dates.last<=now&&dates.n<=n;
        // A direct date lookup need not open a large lexical header.
        const encrypted=!current&&slice.get(num,-1);
        const meta=encrypted&&sessionStats(owner,approved.revision,allowed,product,encrypted.sealed,
          ["search",owner,product]);
        // If the clock moved back, the latest indexed row can be in the future.
        // A normal bounded scan of this one topic can still find the correct row.
        const ends=current?[dates.first,dates.lo,dates.loTie,dates.last,dates.hi,dates.hiTie]:
          meta&&meta.version===version&&meta.latest<=now&&meta.n<=n&&meta.ends?.get(label);
        const through=current?dates.through:ends?meta.last:0;
        const take=(hit,expected)=>{
          if(!hit)throw new Error("Missing original source");
          const row=unpack(owner,product,hit.identity,hit.sealed,name);
          if(row.factKey!==topic||(expected!==undefined&&row.at!==expected))throw new Error("Stale SQLite memory link");
          records.push(row);
        };
        if(ends){
          if(ends.length!==6||ends.some(v=>!Number.isSafeInteger(v)||v<0)||
              !ends[1]||!ends[4]||ends[0]>ends[3]||ends[3]>now||!Number.isSafeInteger(through)||
              [1,2,4,5].some(i=>ends[i]>through))throw new Error("Invalid endpoint record");
          if(which!=="latest")consider(early,ends[0],ends[1],ends[2],take,num,true);
          if(which!=="first")consider(late,ends[3],ends[4],ends[5],take,num,false);
        }
        // Include every newly added turn on this topic. It could be a late
        // import with an earlier event time, or tie a previously unique endpoint.
        for(const hit of topicTail.iterate(num,key,through)){
          charge(1);take(hit);
        }
      }
      const winners=new Map([...early,...late].map(e=>[e.rid,e]));
      charge(winners.size);
      for(const {num,rid,at,take} of winners.values())take(one.get(num,rid),at);
      return {records,count};
    });
  }
  function listContaining(scope,products,terms,version,now,tokenize,charge){
    if(!terms.length)return;
    return listMatches(scope,products,terms,version,now,false,tokenize,charge,true);
  }
  function listMatches(scope,products,terms,version,now,includeRevisions,tokenize,charge,all=false){
    checkOpen();
    const owner=ownerFor(scope);
    return transact(db,false,()=>{
      const approved=policy(owner);
      const allowed=approved.products.filter(name=>products.includes(name));
      if(!allowed.length)clearStats();
      const sources=[];
      let indexed=false;
      for(const name of allowed){
        const product=productFor(owner,name);
        const data=group.get(owner,product);
        if(!data||!data.n)continue;
        const aad=["search",owner,product];
        const encrypted=slice.get(data.num,-1);
        if(!encrypted)clearStats();
        const stored=encrypted&&sessionStats(owner,approved.revision,allowed,product,encrypted.sealed,aad);
        const meta=stored?.version===version&&(!all||stored.literals===1)?stored:undefined;
        // Excluding future observations changes the ranking statistics.
        if(meta&&meta.latest>now)return;
        if(meta?.noSingles&&terms.some(t=>/^\p{Script=Han}$/u.test(t)))return;
        if(meta)indexed=true;
        sources.push({name,product,data,aad,meta});
      }
      if(!indexed)return;
      const requested=new Set(terms);
      const exactHan=terms.length>0&&terms.every(term=>/^\p{Script=Han}+$/u.test(term));
      const records=[];
      const lengths=new Map();
      let count=0,total=0,sessionCount=0,excluded=0;
      for(const {name,product,data:{num,n},meta,aad} of sources){
        const wanted=new Set();
        count+=n;
        if(meta){
          total+=meta.total;
          sessionCount+=meta.bySession.size;
          excluded+=meta.excluded??0;
          const piece=slot=>{
            const chunk=slice.get(num,slot);
            if(!chunk)throw new Error("Missing lexical index segment");
            return read([...aad,meta.build,slot],chunk.sealed);
          };
          const keyFor=word=>digest("word",owner,product,word);
          if(meta.probes){
            filterMatches(piece(0),meta,terms,keyFor,wanted,all);
          }else{
            const slots=new Map();
            for(const term of terms) {
              const key=keyFor(term);
              const hot=meta.frequent.get(key);
              if(hot!==undefined){slots.set(hot,new Set([0]));continue;}
              const index=route(key)%(meta.slots*meta.width);
              const slot=Math.floor(index/meta.width);
              if(!slots.has(slot))slots.set(slot,new Set());
              slots.get(slot).add(index%meta.width);
            }
            if(!all){
              for(const [slot,buckets] of slots)decodeSegment(piece(slot),buckets,wanted);
            }else{
              intersectPostings(slots,piece,wanted,Math.max(128,n*0.55));
            }
          }
          // A common term can touch the entire database. Sequential scan is
          // cheaper in that case and preserves unusual ranking and tie cases.
          if(wanted.size>Math.max(128,n*0.55)){
            if(!all)return;
            // A previous app may already have consumed its share. Do not
            // restart a whole-archive scan and charge the same app twice.
            charge?.(n);
            const previous=records.length;
            for(const {identity,sealed} of tail.iterate(num,0)){
              records.push(unpack(owner,product,identity,sealed,name));
            }
            if(records.length-previous!==n)throw new Error("Stale lexical index");
            continue;
          }
          charge?.(wanted.size);
          for(const rid of wanted){
            const hit=one.get(num,rid);
            if(!hit)throw new Error("Missing lexical source");
            const row=unpack(owner,product,hit.identity,hit.sealed,name);
            if(all)records.push(row);
            else if(exactHan) {
              const normalized=row.text.normalize("NFKC");
              if(terms.some(term=>normalized.includes(term)))records.push(row);
            } else if(tokenize(row.text)?.words.some(word=>requested.has(word)))records.push(row);
          }
        }
        // Always read the append-only tail, including records from unindexed apps.
        // A deletion or edit invalidates all segments of its product atomically.
        let fresh=0;
        charge?.(n-(meta?.n??0));
        for(const {identity,sealed} of tail.iterate(num,meta?.last??0)){
          const row=unpack(owner,product,identity,sealed,name);
          if(all){records.push(row);fresh++;continue;}
          if(row.at>now)return;
          const doc=tokenize(row.text);
          if(!doc){excluded++;fresh++;continue;}
          const key=sessionKey(name,row.sessionId);
          const prior=lengths.get(key)??meta?.bySession.get(row.sessionId);
          if(prior===undefined)sessionCount++;
          lengths.set(key,(prior??0)+doc.length);
          total+=doc.length;
          if(doc.words.some(word=>requested.has(word)))records.push(row);
          fresh++;
        }
        if(fresh+(meta?.n??0)!==n)throw new Error("Stale lexical index");
      }
      if(all)return {records,count};
      if(includeRevisions) {
        // A match to an old word must also retrieve later corrections even if
        // they have zero word overlap and came from another authorized product.
        const topics=new Set(records.map(r=>r.factKey).filter(k=>k!==undefined));
        const source=r=>JSON.stringify([r.product,r.sessionId,r.turnId]);
        const seen=new Set(records.map(source));
        for(const {name,product} of sources) for(const key of topics){
          for(const {identity,sealed} of selectTopic.iterate(owner,product,topicId(owner,product,key))){
            charge?.(1);
            const row=unpack(owner,product,identity,sealed,name);
            if(row.factKey!==key)throw new Error("Stale SQLite memory link");
            if(!seen.has(source(row))&&(!excluded||tokenize(row.text)))records.push(row);
          }
        }
      }
      // The ranker needs per-session lengths for matches and the exact total
      // number of groups for IDF. Avoid copying every unrelated session per turn.
      const stats=new Map(sources.map(s=>[s.name,s.meta?.bySession]));
      for(const row of records){
        const key=sessionKey(row.product,row.sessionId);
        if(lengths.has(key))continue;
        const current=stats.get(row.product)?.get(row.sessionId);
        if(current===undefined)throw new Error("Missing session length");
        lengths.set(key,current);
      }
      return {records,count,corpus:{documents:count-excluded,lengths,total,sessionCount}};
    });
  }
  return {clearStats,updates,operations:{indexProduct,dropIndex,listMatches,listContaining,listFollowing,listEndpoints}};
}
