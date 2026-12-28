import type { MemoryStore } from "../dist/agent.js";

/** Synchronous, single-host encrypted SQLite storage. Requires Node.js 22.13+.
 * Supply a stable 32-byte key from a secure source and close when finished. */
export declare function openSQLiteStore(options: {
  filename: string;
  key: Uint8Array;
}): MemoryStore & { close(): void };
