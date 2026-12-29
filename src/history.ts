import type {AgentIdentity, MemoryPolicy} from "./agent.js";
import type {AgentRecord} from "./rank.js";

export type HistoryFormat = "messages" | "codex" | "claude-code" | "chatgpt" | "claude";
export type ImportRow = Readonly<Pick<AgentRecord,"sessionId"|"turnId"|"at"|"text">>;
export interface ImportOptions {
  /** Auto-detection fails closed on an unrecognized or mixed file. Default is messages. */
  format?: HistoryFormat | "auto";
  /** Trusted host only. The parser never accepts associations from file metadata. */
  topicFor?: (record:ImportRow) => string | undefined;
}
export type ImportReport = Readonly<{
  state: "ready" | "disabled" | "stale";
  revision: number;
  format?: HistoryFormat;
  examined: number;
  eligible: number;
  sessions: number;
  from?: number;
  through?: number;
  skipped: Readonly<Record<"nonUser"|"restricted"|"invalid"|"erased"|"duplicate"|"conflict",number>>;
}>;
export type ImportResult = Readonly<{
  state: "ok" | "stale" | "conflict" | "unsupported" | "restricted";
  inserted: number;
  duplicates: number;
}>;
type ObjectValue = Record<string, unknown>;
const object = (value:unknown): ObjectValue =>
  value && typeof value === "object" && !Array.isArray(value) ? value as ObjectValue : {};
function parse(input: unknown) {
  if (typeof input !== "string") return input;
  input=input.replace(/^\uFEFF/u,"");
  if (typeof input!=="string") throw new TypeError("Invalid history");
  try { return JSON.parse(input); } catch {
    // Never put a fragment of chat text into an exception or a log.
    try { return input.split(/\r?\n/u).filter(s=>s.trim()).map(s=>JSON.parse(s)); }
    catch { throw new TypeError("Invalid history JSON or JSON Lines"); }
  }
}
function identifier(v:unknown) {
  if (typeof v==="number" && Number.isSafeInteger(v) && v>=0) return String(v);
  if (typeof v!=="string"||v.trim()!==v||!v||v.length>256||/[\u0000-\u001f\u007f]/u.test(v))return;
  return v;
}
function timestamp(v:unknown) {
  if(typeof v==="string") {
    const match=/^(\d{4}-\d\d-\d\d)T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(Z|[+-]\d\d:\d\d)$/u.exec(v);
    if (!match || new Date(match[1]+"T00:00:00Z").toJSON()?.slice(0,10)!==match[1]) return;
    // Exporters often emit microseconds. JS time is truncated to milliseconds.
    v=Date.parse(v.replace(/(\.\d{3})\d+/u,"$1"));
  }
  if(typeof v==="number" && Number.isSafeInteger(v) && v>=0 && v<=8640000000000000)return v;
}
function detect(parsed:unknown):HistoryFormat {
  const found=new Set<HistoryFormat>();
  for(const raw of Array.isArray(parsed)?parsed:[parsed]){
    const v=object(raw);
    if(v.mapping!==undefined || v.current_node!==undefined)found.add("chatgpt");
    if(v.chat_messages!==undefined)found.add("claude");
    if(v.thread!==undefined&&object(v.thread).turns!==undefined)found.add("codex");
    if(v.type!==undefined && v.message!==undefined &&
      (v.sessionId!==undefined||v.session_id!==undefined)&&v.uuid!==undefined)found.add("claude-code");
    if(v.messages!==undefined||v.role!==undefined)found.add("messages");
    if(found.size>1)throw new TypeError("Mixed history formats");
  }
  if(found.size!==1)throw new TypeError("Unrecognized history format");
  return Array.from(found)[0];
}
function userText(v:unknown,owner:AgentIdentity) {
  if(typeof v==="string")return v;
  if(!Array.isArray(v)||v.length!==1)return;
  const chunk=object(v[0]);
  if(chunk.type==="text"&&typeof chunk.text==="string"&&
    !restricted(chunk,owner))return chunk.text;
}
function restricted(row:ObjectValue, identity:AgentIdentity) {
  if(row.metadata!==undefined&&row.metadata!==null&&blockedFields(object(row.metadata),identity))return true;
  return blockedFields(row,identity);
}
function blockedFields(row:ObjectValue, identity:AgentIdentity) {
  for(const key of ["attachments","files","images","text_elements","textElements"]){
    const items=row[key];
    if(items!=null&&(!Array.isArray(items)||items.length>0))return true;
  }
  // Any explicit restriction on the parent session also covers all its children.
  for(const key of ["private","isPrivate","is_private","ephemeral","hidden","archivedPrivate","isMeta","isSidechain",
    "isCompactSummary","isSynthetic","isApiErrorMessage","isVisibleInTranscriptOnly","isToolResult","deleted",
    "redacted","temporary","isTemporary","noMemory","doNotStore","is_temporary","is_archived","is_do_not_remember",
    "is_visually_hidden_from_conversation","is_user_system_message","is_user_editable_context","is_hidden","is_deleted"]) {
    if (row[key]!==undefined && row[key]!==false) return true;
  }
  for(const key of ["deletedAt","deleted_at","toolUseResult","parent_tool_use_id","agentId","user_context_message_data","system_generated"]) {
    if (row[key]!==undefined && row[key]!==null) return true;
  }
  for(const key of ["memoryEnabled","shareable","consent","memoryAllowed","allowMemory"]) {
    if (row[key]!==undefined && row[key]!==true) return true;
  }
  // Scope comes exclusively from the verified destination. Declared, mismatched
  // routing fields are cause to reject, not a way to switch destinations.
  for(const [key,expected] of Object.entries({userId:identity.userId,user_id:identity.userId,
    ownerId:identity.userId,owner_id:identity.userId,accountId:identity.userId,account_id:identity.userId,
    tenantId:identity.tenantId,tenant_id:identity.tenantId,product:identity.product,space:identity.space??"default"})){
    if(row[key]!==undefined && row[key]!==expected)return true;
  }
  return false;
}
type Candidate = {
  role:unknown; session:unknown; turn:unknown; at:unknown; text:unknown; blocked:boolean;
};
function* messages(parsed:unknown,format:HistoryFormat,owner:AgentIdentity):Generator<Candidate> {
  const roots=Array.isArray(parsed)?parsed:[parsed];
  for(const raw of roots) {
    const root=object(raw);
    const blocked=restricted(root,owner);
    if(format==="chatgpt"){
      // Only the active path of a conversation. Never merge alternate edits.
      const mapping=object(root.mapping);
      const path:ObjectValue[]=[];
      const visited=new Set<string>();
      let cursor:unknown=root.current_node;
      if(!identifier(cursor))throw new TypeError("Expected a ChatGPT conversation with current_node");
      while(cursor!==null) {
        if(typeof cursor!=="string"||visited.has(cursor)||!Object.hasOwn(mapping,cursor))
          throw new TypeError("Invalid ChatGPT conversation path");
        visited.add(cursor);
        const node=object(mapping[cursor]);
        if(node.id!==undefined&&node.id!==cursor)throw new TypeError("Invalid ChatGPT node id");
        if(node.message!=null)path.push(node);
        cursor=node.parent;
      }
      for(const node of path.reverse()){
        const item=object(node.message),author=object(item.author),metadata=object(item.metadata);
        const body=object(item.content);
        const parts=body.parts;
        yield {role:author.role,session:root.conversation_id??root.id,turn:item.id,
          at:typeof item.create_time==="number"?Math.round(item.create_time*1000):undefined,
          text:body.content_type==="text"&&Array.isArray(parts)&&parts.length===1?parts[0]:undefined,
          blocked:blocked||restricted(node,owner)||restricted(item,owner)||restricted(author,owner)||
            restricted(metadata,owner)||restricted(body,owner)||(item.recipient!==undefined&&item.recipient!=="all")||
            (item.status!==undefined&&item.status!=="finished_successfully")};
      }
    } else if(format==="claude") {
      if(!Array.isArray(root.chat_messages))throw new TypeError("Expected a Claude conversation with chat_messages");
      const parents=new Set<string>();
      let branched=false;
      for(const entry of root.chat_messages) {
        const parent=object(entry).parent_message_uuid;
        if(typeof parent!=="string")continue;
        if(parents.has(parent))branched=true;
        parents.add(parent);
      }
      for(const entry of root.chat_messages){
        const item=object(entry);
        const content=item.content;
        const extra=content!==undefined&&!(Array.isArray(content)&&!content.length);
        const chunk=extra?userText(content,owner):undefined;
        const text=item.text||chunk;
        yield {role:item.sender==="human"?"user":null,session:root.uuid,turn:item.uuid,
          at:item.created_at,text,blocked:blocked||branched||restricted(item,owner)||
            extra&&(!chunk||chunk!==text)};
      }
    } else if(format==="codex"){
      // thread/read with includeTurns:true. Only completed userMessage text items.
      const thread=object(root.thread);
      if(!Array.isArray(thread.turns))throw new TypeError("Expected a Codex thread/read result with turns");
      for(const rawTurn of thread.turns){
        const turn=object(rawTurn);
        if(!Array.isArray(turn.items))throw new TypeError("Expected Codex turn items");
        for(const rawItem of turn.items){
          const item=object(rawItem);
          yield {role:item.type==="userMessage"?"user":null,session:thread.id,turn:item.id,
            at:typeof turn.startedAt==="number"?turn.startedAt*1000:undefined,text:userText(item.content,owner),
            blocked:blocked||thread.ephemeral!==false||turn.status!=="completed"||
              restricted(thread,owner)||restricted(turn,owner)||restricted(item,owner)};
        }
      }
    } else if(format==="claude-code") {
      const message=object(root.message);
      yield {role:root.type==="user"&&message.role==="user"?"user":null,session:root.sessionId??root.session_id,
        turn:root.uuid,at:root.timestamp,text:userText(message.content,owner),
        blocked:blocked||restricted(message,owner)||root.isSidechain!==false||
          root.sourceToolAssistantUUID!=null||root.tool_use_id!=null};
    } else {
      const nested=Array.isArray(root.messages);
      const items=nested?root.messages as unknown[]:[root];
      for(const rawItem of items){
        const item=object(rawItem);
        const session=nested?root.sessionId??root.id:item.sessionId;
        yield {role:item.role,session,turn:item.turnId??item.id,at:item.at??item.createdAt??item.timestamp,
          text:userText(item.text??item.content,owner),
          blocked:blocked||restricted(item,owner)||
            (item.text!=null&&item.content!=null&&userText(item.text,owner)!==userText(item.content,owner))||
            (nested&&item.sessionId!==undefined&&item.sessionId!==session)};
      }
    }
  }
}

export function prepareHistory(input:unknown,options:ImportOptions,identity:AgentIdentity,p:MemoryPolicy,now:number,
    permitted:(r:Readonly<AgentRecord>)=>boolean){
  const {format:requested="messages",topicFor}=options;
  if(!["messages","codex","claude-code","chatgpt","claude","auto"].includes(requested))throw new TypeError("Unknown history format");
  const skipped={nonUser:0,restricted:0,invalid:0,erased:0,duplicate:0,conflict:0};
  const rows=new Map<string,Readonly<AgentRecord>>();
  const rejected=new Set<string>();
  const enabled=p.products.includes(identity.product);
  let examined=0;
  const parsed=enabled?parse(input):undefined;
  const format=enabled?(requested==="auto"?detect(parsed):requested):undefined;
  if(format) for(const candidate of messages(parsed,format,identity)){
    examined++;
    if(candidate.role!=="user"){skipped.nonUser++;continue;}
    const sessionId=identifier(candidate.session),turnId=identifier(candidate.turn),at=timestamp(candidate.at);
    const key=JSON.stringify([sessionId,turnId]);
    function block(reason:"restricted"|"invalid"|"erased"|"conflict") {
      skipped[reason]++;
      if(sessionId&&turnId) {
        rejected.add(key);
        if(rows.delete(key))skipped.conflict++;
      }
    }
    if(candidate.blocked){block("restricted");continue;}
    const text=candidate.text;
    if(!sessionId||!turnId||at===undefined||at>now||typeof text!=="string"||!text.trim()) {
      block("invalid");continue;
    }
    if(p.erasedThrough!==undefined&&at<=p.erasedThrough){block("erased");continue;}
    // Logs from coding tools can contain framework, injected or tool-generated user wrappers.
    if(/^\s*<(?:system[-_ ]reminder|local-command|command-|tool[_-]|environment_context|permissions |user_instructions|subagent|task-notification|ide_|turn_aborted)|^\s*# AGENTS\.md instructions/iu.test(text)){
      block("restricted");continue;
    }
    const source=Object.freeze({sessionId,turnId,at,text});
    const raw=Object.freeze({...source,product:identity.product});
    if(!permitted(raw)){block("restricted");continue;}
    const factKey=topicFor?.(source);
    if(factKey!==undefined && identifier(factKey)!==factKey)throw new TypeError("Invalid import topic");
    const row=factKey===undefined?raw:Object.freeze({...raw,factKey});
    if(factKey!==undefined&&!permitted(row)){block("restricted");continue;}
    const other=rows.get(key);
    if(rejected.has(key)||other&&(other.text!==text||other.at!==at||other.factKey!==factKey)){
      block("conflict");continue;
    }
    if(other){skipped.duplicate++;continue;}
    rows.set(key,row);
  }
  const entries=Object.freeze([...rows.values()].sort((a,b)=>a.at-b.at));
  const report:ImportReport=Object.freeze({state:enabled?"ready":"disabled",revision:p.revision,...(format?{format}:{}),examined,
    eligible:entries.length,sessions:new Set(entries.map(x=>x.sessionId)).size,
    ...(entries.length?{from:entries[0].at,through:entries.at(-1)!.at}:{}),skipped:Object.freeze(skipped)});
  return {report,entries};
}

export function outcome(state:ImportResult["state"],inserted=0,duplicates=0):ImportResult {
  return Object.freeze({state,inserted,duplicates});
}
