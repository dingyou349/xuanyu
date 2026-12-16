#!/usr/bin/env node
/**
 * typecheck-strict-slices.mjs — Incremental `noUncheckedIndexedAccess` gate via tsgo.
 *
 * Runs TypeScript 7 Native (`@typescript/native`) against `tsconfig.strict-slices.json`
 * and enforces ZERO errors inside the enrolled strict-slice directories, ignoring
 * transitive diagnostics from un-migrated legacy modules.
 */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const webDir = fileURLToPath(new URL("..", import.meta.url));
const nativePackage = createRequire(import.meta.url).resolve("@typescript/native/package.json");
const compiler = path.join(path.dirname(nativePackage), "bin", "tsc");

const STRICT_SLICE_PREFIXES = [
  "src/hooks/",
  "src/dianji/reader/",
  "src/archive/panel/",
  "src/app/",
  "src/platform/boundarySchema.ts",
  "src/platform/queryClient.ts",
  "src/ai/serverCatalogQueries.ts",
  "src/ai/turn/",
  "src/archive/archiveQueries.ts",
  "src/dianji/dianjiQueries.ts",
];

const result = spawnSync(
  process.execPath,
  ["--max-old-space-size=8192", compiler, "-p", "tsconfig.strict-slices.json", "--noEmit", "--pretty", "false"],
  { cwd: webDir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
);

if (result.error) {
  console.error(`Unable to start TypeScript: ${result.error.message}`);
  process.exit(1);
}

const combined = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
const lines = combined.split(/\r?\n/);
const strictErrors = [];
let inStrictDiagnostic = false;

for (const line of lines) {
  const match = line.match(/^([^(\s]+)\(\d+,\d+\): error TS\d+:/);
  if (match) {
    const normalized = match[1].replace(/\\/g, "/");
    inStrictDiagnostic = STRICT_SLICE_PREFIXES.some((prefix) => normalized.startsWith(prefix));
    if (inStrictDiagnostic) strictErrors.push(line);
  } else if (inStrictDiagnostic && /^\s+/.test(line)) {
    strictErrors.push(line);
  } else {
    inStrictDiagnostic = false;
  }
}

if (strictErrors.length > 0) {
  console.error(strictErrors.join("\n"));
  console.error(`FAIL strict-slices (noUncheckedIndexedAccess): ${strictErrors.filter((l) => !/^\s/.test(l)).length} error(s)`);
  process.exit(1);
}

console.log(`OK strict-slices (noUncheckedIndexedAccess): 0 errors across ${STRICT_SLICE_PREFIXES.length} enrolled slices`);
