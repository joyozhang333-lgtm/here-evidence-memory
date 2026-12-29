// Fictional standalone demo. No files, network, or real profiles.
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { createAgentMemory } from "here-evidence-memory/agent";
import { createMemoryServer } from "./server.mjs";

const now=Date.UTC(2026,8,19);
const memory=createAgentMemory({clock:()=>now});
const scope={tenantId:"demo",userId:"fictional",space:"trial"};
const notes=memory.forProduct({...scope,product:"notebook"});
const reader=memory.forProduct({...scope,product:"assistant"});
notes.grant();
reader.grant();
for (const [days,factKey,text] of [
  [150,"stage","我怕上台，读书会的分享先不报了。"],
  [49,"stage","我发现我紧张的是临时回答问题。"],
  [2,"stage","我决定下个月去读书会讲十分钟。"],
  [100,"talk","I felt nervous about speaking at the book club."],
  [16,"talk","I realized that unplanned questions worry me."],
  [1,"talk","I decided to give a short talk next month."]
]) notes.remember({at:now-days*86400000,sessionId:"s"+days,turnId:"1",factKey,text});

// These two always-true callbacks are for this fixed public fixture only.
const server=createMemoryServer({reader,signedIn:()=>true,approve:()=>true,
  includeSourceIds:process.argv.includes("--show-synthetic-ids")});
await server.connect(new StdioServerTransport());
