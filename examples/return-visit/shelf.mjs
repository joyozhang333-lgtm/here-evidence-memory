// Example for a trusted Node 24 backend. Separate encrypted settings file.
// Never pass a viewer, account object, slot or approval callback to an agent.
import {DatabaseSync} from "node:sqlite";
import {openSync,closeSync} from "node:fs";
import {resolve as absolute} from "node:path";
import {createCipheriv,createDecipheriv,createHmac,createHash,hkdfSync,randomBytes,randomUUID} from "node:crypto";
import {openRecheck} from "../personal-search/recheck.mjs";

const id=x=>{
  if(typeof x!=="string"||!x||x.length>256||x.trim()!==x||/[\u0000-\u001f\u007f]/u.test(x))
    throw new TypeError("Invalid identifier");
  return x;
};
function names(input){
  if(!Array.isArray(input)||input.length<1||input.length>32)throw new TypeError("Choose approved products");
  const values=Array.from(input,id);
  if(new Set(values).size!==values.length)throw new TypeError("Repeated product");
  return Object.freeze(values);
}
function address(row){
  const {product,sessionId,turnId,at}=row;
  if(!Number.isSafeInteger(at)||at<0||at>8640000000000000)throw new TypeError("Expected an exact timestamp");
  return Object.freeze({product:id(product),sessionId:id(sessionId),turnId:id(turnId),at});
}
function pair(rows){
  if(!Array.isArray(rows)||rows.length!==2)throw new TypeError("Choose two messages");
  const [a,b]=Array.from(rows,address);
  if(a.product===b.product&&a.sessionId===b.sessionId&&a.turnId===b.turnId)
    throw new TypeError("Choose distinct messages");
  return Object.freeze([a,b]);
}
const copy=rows=>Object.freeze(rows.map(({product,at,text})=>Object.freeze({product,at,text})));
const fingerprints=rows=>createHash("sha256").update(JSON.stringify(rows.map(r=>[address(r),r.text]))).digest("base64url");
const slotName=value=>typeof value==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
const stop=(state="unavailable",reads=0)=>Object.freeze({state,reads,read:()=>null});
const namespace="timeply/saved-pair/v1/";
const declined=Object.freeze({state:"not-saved"});
const invalid=Object.freeze({state:"unavailable"});

export function openShelf({filename,key}){
  if(!(key instanceof Uint8Array)||key.byteLength!==32)throw TypeError("Provide a dedicated 32-byte settings key");
  const derive=name=>Buffer.from(hkdfSync("sha256",key,Buffer.alloc(0),namespace+name,32));
  const lookup=derive("account"),data=derive("envelope");
  const links=derive("sources");
  const path=filename===":memory:"?filename:absolute(filename);
  if(path!==":memory:")closeSync(openSync(path,"a",0o600));
  const db=new DatabaseSync(path);
  let shut=false;
  try{
    db.exec(`PRAGMA trusted_schema=OFF;
      PRAGMA busy_timeout=2500;
      PRAGMA auto_vacuum=FULL;
      PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS saved_pair_v1(
        account BLOB NOT NULL, slot TEXT NOT NULL, value BLOB NOT NULL,
        first BLOB NOT NULL, second BLOB NOT NULL,
        PRIMARY KEY(account,slot), UNIQUE(first,second)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS saved_second_v1 ON saved_pair_v1(second);
      CREATE TABLE IF NOT EXISTS saved_pair_reset_v1(
        account BLOB PRIMARY KEY, generation TEXT NOT NULL
      ) STRICT, WITHOUT ROWID;`);
  }catch{db.close();lookup.fill(0);data.fill(0);links.fill(0);throw Error("Settings store unavailable")}
  const get=db.prepare("SELECT value FROM saved_pair_v1 WHERE account=? AND slot=?");
  // A source already chosen in a trusted history viewer is enough to find
  // one saved pair across products. Never walk an entire graph of memories.
  const linked=db.prepare(`SELECT slot,value FROM saved_pair_v1 WHERE account=? AND first=?
    UNION ALL SELECT slot,value FROM saved_pair_v1 WHERE account=? AND second=? LIMIT 9`);
  const same=db.prepare("SELECT 1 AS ok FROM saved_pair_v1 WHERE account=? AND slot=? AND value=?");
  // Reject a late save even if a reset committed on a second connection
  // between the final authorization check and this statement.
  const epoch=db.prepare("SELECT generation FROM saved_pair_reset_v1 WHERE account=?");
  const reset=db.prepare(`INSERT INTO saved_pair_reset_v1(account,generation) VALUES(?,?)
    ON CONFLICT(account) DO UPDATE SET generation=excluded.generation`);
  const insert=db.prepare(`INSERT INTO saved_pair_v1(account,slot,value,first,second)
    SELECT ?,?,?,?,? WHERE COALESCE((SELECT generation FROM saved_pair_reset_v1 WHERE account=?),'')=?`);
  const drop=db.prepare("DELETE FROM saved_pair_v1 WHERE account=? AND slot=? AND value=?");
  const clear=db.prepare("DELETE FROM saved_pair_v1 WHERE account=?");
  const aad=(account,generation,slot)=>Buffer.concat([
    Buffer.from(namespace),account,Buffer.from(JSON.stringify([generation,slot]))
  ]);
  function seal(account,generation,slot,body){
    const iv=randomBytes(12);
    const c=createCipheriv("aes-256-gcm",data,iv,{authTagLength:16});
    c.setAAD(aad(account,generation,slot));
    // Positional fields in the versioned, authenticated envelope. There is
    // no second copy of either text or a generated summary.
    const refs=body.sources.map(r=>[r.product,r.sessionId,r.turnId,r.at]);
    const input=Buffer.from(JSON.stringify([body.revision,body.audience,refs,body.check]));
    try{
      const payload=Buffer.concat([c.update(input),c.final()]);
      return Buffer.concat([iv,c.getAuthTag(),payload]);
    }finally{input.fill(0)}
  }
  function unpack(account,generation,slot,bytes){
    if(!bytes||bytes.length<=28||bytes.length>65536)return null;
    const d=createDecipheriv("aes-256-gcm",data,bytes.subarray(0,12),{authTagLength:16});
    d.setAAD(aad(account,generation,slot));
    d.setAuthTag(bytes.subarray(12,28));
    const head=d.update(bytes.subarray(28));
    let decoded;
    try{
      decoded=Buffer.concat([head,d.final()]);
      const [revision,audience,refs,check]=JSON.parse(decoded.toString("utf8"));
      const sources=refs.map(([product,sessionId,turnId,at])=>({product,sessionId,turnId,at}));
      if(!Number.isSafeInteger(revision)||revision<0||typeof check!=="string")return null;
      return {sources:pair(sources),revision,audience:names(audience),check};
    }catch{return null}
    finally{head.fill(0);decoded?.fill(0)}
  }

  function forLogin({owner,memory,product,products,isActive}){
    if(shut||typeof isActive!=="function")throw Error("Authenticated settings session required");
    const identity=Object.freeze({tenantId:id(owner.tenantId),userId:id(owner.userId),space:id(owner.space)});
    const account=createHmac("sha256",lookup).update(JSON.stringify(identity)).digest();
    const generation=epoch.get(account)?.generation??"";
    // Each tag already commits to its account, settings generation and
    // source revision. Both lookup branches also filter on account in SQL.
    const tag=(r,revision)=>createHmac("sha256",links).update(account)
      .update(JSON.stringify([generation,revision,address(r)])).digest();
    const scope=names(products);
    const reader=memory.forProduct({...identity,product:id(product)});
    if(!scope.includes(product))throw TypeError("The reader must be in the approved product scope");
    let closed=false,checking=false,ticket={},selection,search,opened;
    function retire(){
      const old=search;
      search=selection=opened=undefined;
      ticket={};
      old?.close();
      return ticket;
    }
    function close(){
      closed=true;retire();
    }
    function active(){
      if(closed||shut||checking)return false;
      checking=true;
      try{
        const answer=isActive();
        if(answer instanceof Promise)void answer.catch(()=>{});
        if(answer===true&&!closed&&!shut&&(epoch.get(account)?.generation??"")===generation)return true;
      }catch{}
      finally{checking=false}
      close();
      return false;
    }
    const valid=token=>ticket===token&&active()&&ticket===token;
    function enabled(revision){
      const state=reader.status();
      return state.enabled&&!state.onRequest&&state.revision===revision;
    }
    const allowed=(destinations,revision)=>destinations.every(name=>{
      if(!scope.includes(name))return false;
      const state=memory.forProduct({...identity,product:name}).status();
      return state.enabled&&!state.onRequest&&state.revision===revision;
    });
    // A raw read is never accepted as authority. Pin the SDK receipt, exact
    // source address, current login and revision for both messages.
    function reopen(token,sources,revision,stored){
      let reads=0;
      const receipts=[];
      let retired=false,reading=false;
      const current=()=>!retired&&valid(token)&&enabled(revision)&&
        receipts.every(r=>reader.isCurrent(r))&&ticket===token&&!closed&&!shut&&
        (!stored||((!stored.unique||stored.unique())&&same.get(account,stored.slot,stored.bytes)?.ok===1));
      try{
        if(!sources.every(r=>scope.includes(r.product))||!current())return stop();
        for(const loc of sources){
          const r=reader.revisit(loc,{signedIn:active,maxChars:2400});
          reads+=r.readCount;
          if(r.state!=="ok"||r.revision!==revision||r.evidence.length!==1||
             JSON.stringify(address(r.evidence[0]))!==JSON.stringify(loc))return stop("unavailable",reads);
          receipts.push(r);
          if(!current())return stop("unavailable",reads);
        }
        const rows=receipts.map(r=>r.evidence[0]);
        if(rows[0].text.length+rows[1].text.length>2400||
           (stored&&fingerprints(rows)!==stored.check))return stop("unavailable",reads);
        function take(){
          if(reading||retired)return null;
          reading=true;
          try{
            if(current()&&!retired)return rows;
          }catch{}
          finally{reading=false}
          retired=true;
          return null;
        }
        const view=Object.freeze({state:"show",reads,read(){
          const fresh=take();
          return fresh?copy(fresh):null;
        }});
        if(!stored)selection={token,view,take,revision};
        else opened={view,slot:stored.slot};
        return view;
      }catch{return stop("unavailable",reads)}
    }
    // For an explicit selection in the host's authenticated message history.
    function inspect(addresses){
      const token=retire();
      if(!valid(token))return stop();
      return reopen(token,pair(addresses),reader.status().revision);
    }
    // A second path uses the live five-result comparison. It needs no
    // additional original reads when the user decides to keep the pair.
    function startSearch(encoder){
      const token=retire();
      if(!valid(token))throw Error("Viewer unavailable");
      const agent=openRecheck({reader,products:scope,encoder,isActive:active});
      search=agent;
      return Object.freeze({prepare:agent.prepare,ask:agent.ask,compare:agent.compare,
        async choose(compared,requestChoice){
          const view=await agent.choose(compared,requestChoice);
          if(valid(token)&&search===agent&&view.read())
            selection={token,view,take:view.read,revision:reader.status().revision};
          return view;
        }
      });
    }
    // A separate explicit action by the person. Supply the audience from
    // the authenticated settings screen, and show the exact pair again.
    async function keep(view,destinations,approve){
      const pick=selection;
      if(!pick||pick.view!==view)return invalid;
      selection=undefined;
      const {token,revision,take}=pick;
      try{
        if(typeof approve!=="function"||!valid(token)||!enabled(revision))return invalid;
        const audience=names(destinations);
        if(!allowed(audience,revision))return invalid;
        const rows=take();
        if(!rows||!valid(token))return invalid;
        const sources=pair(rows);
        const accepted=await approve(copy(rows),audience);
        if(accepted!==true)return declined;
        if(!valid(token)||!allowed(audience,revision)||!enabled(revision)||!take())return invalid;
        const slot=randomUUID();
        const bytes=seal(account,generation,slot,{revision,audience,sources,check:fingerprints(rows)});
        if(bytes.byteLength>65536||!valid(token)||!take()||ticket!==token)return invalid;
        const [a,b]=sources.map(r=>tag(r,revision)).sort(Buffer.compare);
        if(insert.run(account,slot,bytes,a,b,account,generation).changes!==1)return invalid;
        // The conditional INSERT commits the choice. No host callback ever
        // sees a provisional row. Opening it requires fresh authorization.
        return Object.freeze({state:"saved",slot,recordBytes:bytes.byteLength});
      }catch{return invalid}
      finally{
        if(ticket===token)retire();
      }
    }
    // A caller gets a slot only from its own confidential, server-side task.
    function open(slot){
      const token=retire();
      if(!slotName(slot)||!valid(token))return stop();
      try{
        const bytes=get.get(account,slot)?.value;
        const item=unpack(account,generation,slot,bytes);
        if(!item||!item.audience.includes(product)||!enabled(item.revision))return stop();
        return reopen(token,item.sources,item.revision,{slot,bytes,check:item.check});
      }catch{return stop()}
    }
    // Alternative to persisting a slot in the host. Only an exact address
    // from the signed-in owner's history. No text, nearest match or chaining.
    function resolve(anchor,revision){
      const key=tag(anchor,revision);
      const hits=linked.all(account,key,account,key);
      if(hits.length>8)return null;
      let candidate;
      for(const {slot,value:bytes} of hits){
        if(!slotName(slot))return null;
        const item=unpack(account,generation,slot,bytes);
        if(!item||item.revision!==revision||!item.sources.some(r=>JSON.stringify(r)===JSON.stringify(anchor)))
          return null;
        if(!item.audience.includes(product)||!item.sources.every(r=>scope.includes(r.product)))continue;
        if(candidate)return "ambiguous";
        candidate={slot,bytes,...item};
      }
      return candidate;
    }
    function fromSource(selected){
      const token=retire();
      try{
        if(!valid(token))return stop();
        const anchor=address(selected);
        const {revision}=reader.status();
        if(!scope.includes(anchor.product)||!enabled(revision))return stop();
        const candidate=resolve(anchor,revision);
        if(candidate==="ambiguous")return stop("ambiguous");
        if(!candidate)return stop();
        // Another device could add a second link between lookup and display.
        candidate.unique=()=>resolve(anchor,revision)?.slot===candidate.slot;
        return reopen(token,candidate.sources,revision,candidate);
      }catch{return stop()}
    }
    // This changes only a private reference. Neither original is deleted.
    async function remove(target,approve){
      const slot=opened&&target===opened.view?opened.slot:target;
      const token=retire();
      if(!slotName(slot)||typeof approve!=="function"||!valid(token))return false;
      try{
        const bytes=get.get(account,slot)?.value;
        const item=unpack(account,generation,slot,bytes);
        if(!item||!item.audience.includes(product)||await approve()!==true||!valid(token))return false;
        return drop.run(account,slot,bytes).changes===1;
      }catch{return false}
    }
    return Object.freeze({inspect,startSearch,keep,open,fromSource,remove,close});
  }
  // Trusted account-deletion or settings service only. Invoke on durable
  // policy changes even if the person can no longer open the old view.
  function purge(owner){
    if(shut)throw Error("Settings store closed");
    const scope={tenantId:id(owner.tenantId),userId:id(owner.userId),space:id(owner.space)};
    const token=createHmac("sha256",lookup).update(JSON.stringify(scope)).digest();
    db.exec("BEGIN IMMEDIATE");
    try{
      const count=clear.run(token).changes;
      reset.run(token,randomUUID());
      db.exec("COMMIT");
      return count;
    }catch(error){
      db.exec("ROLLBACK");
      throw error;
    }
  }
  function close(){
    if(shut)return;
    shut=true;lookup.fill(0);data.fill(0);links.fill(0);db.close();
  }
  return Object.freeze({forLogin,purge,close});
}
