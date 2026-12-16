#!/usr/bin/env node
/**
 * Build-time binary delta generator (`XYD1`) for browser WASM incremental updates.
 *
 * Synchronous by design so Vite's browserCalculationBuild stays synchronous across
 * all build/test callers. Self-verifies round-trip reconstruction and enforces a
 * size-savings threshold (`<= 75%` of gzip-compressed full WASM).
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import {
  assembleBinaryDelta,
  BINARY_DELTA_FLAG_GZIP,
  BINARY_DELTA_HEADER_BYTES,
  decodeBinaryDeltaInstructions,
  encodeBinaryDeltaInstructions,
  parseBinaryDeltaHeader,
} from "../../web/src/platform/binaryDelta.ts";

export const DEFAULT_WASM_DELTA_MAX_RATIO = 0.75;
export const DEFAULT_WASM_DELTA_MAX_BASES = 5;

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function resolveBaseFiles(basePaths) {
  const entries = [];
  for (const rawPath of basePaths) {
    if (!rawPath) continue;
    const candidate = path.resolve(rawPath);
    if (!existsSync(candidate)) continue;
    const info = statSync(candidate);
    if (info.isFile()) {
      entries.push(candidate);
      continue;
    }
    if (info.isDirectory()) {
      for (const item of readdirSync(candidate, { withFileTypes: true })) {
        if (item.isFile() && item.name.endsWith(".wasm")) {
          entries.push(path.join(candidate, item.name));
        }
      }
    }
  }
  return entries;
}

/**
 * Synchronously create & verify a gzipped XYD1 binary delta from baseBytes -> targetBytes.
 * Returns null when base and target are identical or when patch exceeds maxRatio * gzip(target).
 */
export function createWasmDeltaSync(baseBytes, targetBytes, options = {}) {
  const maxRatio = options.maxRatio ?? DEFAULT_WASM_DELTA_MAX_RATIO;
  const fromSha256 = sha256(baseBytes);
  const toSha256 = sha256(targetBytes);
  if (fromSha256 === toSha256) return null;

  const fullCompressed = options.fullCompressedSize ?? gzipSync(targetBytes, { level: 6 }).byteLength;
  const instructions = encodeBinaryDeltaInstructions(baseBytes, targetBytes);
  const compressed = gzipSync(instructions, { level: 9 });
  const patch = assembleBinaryDelta(
    baseBytes.byteLength,
    targetBytes.byteLength,
    fromSha256,
    toSha256,
    compressed,
    BINARY_DELTA_FLAG_GZIP,
  );
  if (patch.byteLength > fullCompressed * maxRatio) {
    return null;
  }

  // Verify exact byte-for-byte round-trip reconstruction before accepting this patch.
  const header = parseBinaryDeltaHeader(patch);
  const unpacked = gunzipSync(patch.subarray(BINARY_DELTA_HEADER_BYTES));
  const reconstructed = decodeBinaryDeltaInstructions(baseBytes, unpacked, header.targetSize);
  if (reconstructed.byteLength !== targetBytes.byteLength || sha256(reconstructed) !== toSha256) {
    throw new Error("生成 WASM 增量补丁回环校验失败");
  }

  const patchSha256 = sha256(patch);
  return {
    fromSha256,
    fromSize: baseBytes.byteLength,
    url: `engine/${patchSha256.slice(0, 24)}-xuanyu.wasm.xydelta`,
    size: patch.byteLength,
    sha256: patchSha256,
    bytes: patch,
  };
}

export async function createWasmDelta(baseBytes, targetBytes, options = {}) {
  return createWasmDeltaSync(baseBytes, targetBytes, options);
}

/**
 * Build verified `.xydelta` assets synchronously for up to `maxBases` distinct archived WASM files.
 */
export function buildWasmDeltasForReleaseSync({
  targetBytes,
  basePaths = [],
  maxBases = DEFAULT_WASM_DELTA_MAX_BASES,
  maxRatio = DEFAULT_WASM_DELTA_MAX_RATIO,
}) {
  const targetSha256 = sha256(targetBytes);
  const fullCompressedSize = gzipSync(targetBytes, { level: 6 }).byteLength;
  const resolved = resolveBaseFiles(basePaths);
  const seenBaseSha = new Set([targetSha256]);
  const deltas = [];

  resolved.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);

  for (const file of resolved) {
    if (deltas.length >= maxBases) break;
    const baseBytes = readFileSync(file);
    const fromSha = sha256(baseBytes);
    if (seenBaseSha.has(fromSha) || baseBytes.byteLength === 0) continue;
    seenBaseSha.add(fromSha);
    const delta = createWasmDeltaSync(baseBytes, targetBytes, {
      maxRatio,
      fullCompressedSize,
    });
    if (delta) deltas.push(delta);
  }
  return deltas;
}

export async function buildWasmDeltasForRelease(options) {
  return buildWasmDeltasForReleaseSync(options);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [baseFile, targetFile] = process.argv.slice(2);
  if (!baseFile || !targetFile) {
    console.error("Usage: node scripts/abi/wasm-delta.mjs <base.wasm> <target.wasm>");
    process.exit(1);
  }
  const baseBytes = readFileSync(baseFile);
  const targetBytes = readFileSync(targetFile);
  const delta = createWasmDeltaSync(baseBytes, targetBytes);
  if (!delta) {
    console.log(JSON.stringify({ skipped: true, reason: "identical-or-exceeded-ratio" }));
  } else {
    const { bytes: _bytes, ...meta } = delta;
    console.log(JSON.stringify(meta, null, 2));
  }
}
