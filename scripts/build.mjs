import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { build } from "esbuild";

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
execFileSync(process.execPath, ["node_modules/typescript/lib/tsc.js", "-p", "tsconfig.json", "--emitDeclarationOnly"], { stdio: "inherit" });
// This package's declaration is self-contained; each module format needs its own identity.
copyFileSync("dist/index.d.ts", "dist/index.d.cts");
for (const [format, outfile] of [
  ["esm", "dist/index.js"],
  ["cjs", "dist/index.cjs"],
  ["iife", "dist/here-evidence-memory.iife.js"],
]) {
  const result = await build({
    entryPoints: ["src/index.ts"], bundle: true, format, outfile,
    platform: format === "cjs" ? "node" : "browser", target: "es2022",
    ...(format === "iife" ? { globalName: "HereEvidenceMemory" } : {}),
    banner: { js: "/*! MeetAnew (Here Evidence Memory) | MIT License */" },
    metafile: true,
  });
  for (const output of Object.values(result.metafile.outputs)) {
    if (output.imports.length) throw new Error("Runtime bundle must be standalone.");
  }
}

// Keep the old evidence bundle portable. Stateful memory is a separate entry,
// and the optional Node-only SQLite module must never enter a browser bundle.
for (const format of ["esm", "cjs"]) {
  const result = await build({
    entryPoints: ["src/agent.ts"], bundle: true, format,
    outfile: format === "esm" ? "dist/agent.js" : "dist/agent.cjs",
    platform: "neutral", target: "es2022", metafile: true,
    banner: { js: "/*! MeetAnew (Here Evidence Memory) | MIT License */" },
  });
  if (Object.values(result.metafile.outputs).some(o => o.imports.length)) throw new Error("Unexpected agent dependency");
}
const {readFileSync, writeFileSync} = await import("node:fs");
for(const entry of ["agent","rank","retrieval","trace","history","backfill","packet","screen","trail","packing","finder"]) {
  const types=readFileSync("dist/"+entry+".d.ts","utf8");
  writeFileSync("dist/"+entry+".d.cts",types.replaceAll(/"(\.\/[^"]+)\.js"/g,'"$1.cjs"'));
}
