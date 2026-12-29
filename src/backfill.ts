import type {ImportOptions,ImportReport,ImportResult} from "./history.js";

type Awaitable<T> = T | Promise<T>;
export type ReadPage = (cursor: string | null) => Awaitable<{
  /** One self-contained input as accepted by previewImport. */
  data: unknown;
  /** Opaque next page of the same source snapshot. Null means done. */
  next: string | null;
}>;
export interface BackfillOptions extends ImportOptions {
  /** Revision captured at consent time. Never refresh a paused task to a new revision. */
  revision: number;
  /** Host revalidates the approval, subject, source snapshot and destination at each boundary. */
  authorize: () => Awaitable<boolean>;
  /** Resume from a previously committed page. Only use an opaque cursor from your own backend. */
  cursor?: string | null;
  maxPages?: number;
  /** Called after a successful transaction, with null after the final page. Must be idempotent. */
  checkpoint?: (next: string | null) => Awaitable<void>;
  signal?: Readonly<{aborted:boolean}>;
}
export type BackfillReport = Readonly<{
  state:"complete"|"paused"|"aborted"|"unavailable"|"invalid"|"stale"|"conflict"|"unsupported"|"restricted";
  pages:number;
  examined:number;
  skipped:number;
  inserted:number;
  duplicates:number;
  cursor:string|null;
}>;
interface Target {
  status: () => {enabled:boolean;revision:number};
  previewImport: (data:unknown,options:ImportOptions) => ImportReport;
  commitImport: (report:ImportReport) => ImportResult;
}
function valid(value:unknown):value is string {
  return typeof value==="string"&&value.length>0&&value.length<=1024&&!/[\u0000-\u001f\u007f]/u.test(value);
}
/**
 * Only for a trusted host with blanket approval for a frozen, single-person source.
 * One atomic commit per page. A stopped job never undoes a previous committed page.
 * Duplicate source IDs are harmless on resume, different content stops the page.
 */
export async function backfill(target:Target,read:ReadPage,options:BackfillOptions):Promise<BackfillReport> {
  const {revision,authorize,maxPages,checkpoint,signal,format,topicFor}=options;
  let cursor=options.cursor??null;
  if(typeof read!=="function"||typeof authorize!=="function"||
    !Number.isSafeInteger(revision)||revision<0||
    (maxPages!==undefined&&(!Number.isSafeInteger(maxPages)||maxPages<1))||
    (checkpoint!==undefined&&typeof checkpoint!=="function")||
    (cursor!==null&&!valid(cursor)))throw new TypeError("Invalid history job");
  const seen=new Set<string>();
  const totals={pages:0,examined:0,skipped:0,inserted:0,duplicates:0};
  const done=(state:BackfillReport["state"]):BackfillReport=>Object.freeze({state,...totals,cursor});
  function local(){
    if(signal?.aborted)return done("aborted");
    const state=target.status();
    if(!state.enabled||state.revision!==revision)return done("stale");
  }
  // Recheck synchronously after each await, including after a permission callback.
  try {
    while(true){
      const before=local();
      if(before)return before;
      if(await authorize()!==true)return done("restricted");
      const start=local();
      if(start)return start;
      if(cursor!==null)seen.add(cursor);
      const {data,next}=await read(cursor);
      const after=local();
      if(after)return after;
      if(next!==null&&(!valid(next)||seen.has(next)))return done("invalid");
      if(await authorize()!==true)return done("restricted");
      const inspect=local();
      if(inspect)return inspect;
      let preview:ImportReport;
      try{preview=target.previewImport(data,{format,topicFor});}
      catch{return done("invalid");}
      if(preview.state!=="ready"||preview.revision!==revision)return done("stale");
      if(preview.skipped.conflict)return done("conflict");
      // Do not advance past an invalid export without operator review.
      if(preview.skipped.invalid)return done("invalid");
      if(await authorize()!==true)return done("restricted");
      const write=local();
      if(write)return write;
      const outcome=target.commitImport(preview);
      if(outcome.state!=="ok")return done(outcome.state);
      totals.pages++;
      totals.examined+=preview.examined;
      totals.inserted+=outcome.inserted;
      totals.duplicates+=outcome.duplicates+preview.skipped.duplicate;
      totals.skipped+=preview.examined-preview.eligible-preview.skipped.duplicate;
      if(checkpoint)await checkpoint(next);
      cursor=next;
      const persisted=local();
      if(persisted)return persisted;
      if(next===null)return done("complete");
      if(maxPages!==undefined&&totals.pages>=maxPages)return done("paused");
    }
  }catch{return done("unavailable");}
}
