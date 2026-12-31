import type { MemoryStore } from "../dist/agent.js";

/** Synchronous, single-host encrypted SQLite storage. Requires Node.js 22.13+.
 * Supply a stable 32-byte key from a secure source and close when finished. */
export declare function openSQLiteStore(options: {
  filename: string;
  key: Uint8Array;
  /** New files default to classic. Existing files are auto-detected unless pinned. */
  layout?: "classic" | "compact";
  /** Keep opaque topic references for one authorized view per connection. Default true. */
  topicIndex?: boolean;
  /** Bounded cache of compact directory metadata, including optional topic date and row pointers. Default true. */
  cacheSessionStats?: boolean;
  /** Compact layout only. Maintain encrypted date pointers during new writes for
   * up to 32 host-defined topic keys. Seed existing topics via indexHistory({endpoints:true}). */
  liveTopics?: readonly string[];
}): MemoryStore & { readonly layout: "classic" | "compact"; close(): void };
