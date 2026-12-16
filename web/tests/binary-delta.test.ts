import { webcrypto } from "node:crypto";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyBinaryDelta,
  BINARY_DELTA_HEADER_BYTES,
  createBinaryDelta,
  encodeBinaryDeltaInstructions,
  parseBinaryDeltaHeader,
} from "../src/platform/binaryDelta";

function makeSyntheticWasm(size: number, seed = 13): Uint8Array<ArrayBuffer> {
  const buf = new Uint8Array(size);
  let state = seed >>> 0;
  for (let i = 0; i < size; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    buf[i] = (state >>> 16) & 0xff;
  }
  return buf;
}

describe("XYD1 binary delta codec", () => {
  beforeEach(() => {
    vi.stubGlobal("crypto", webcrypto);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("round-trips identical, shifted, and modified large buffers with huge savings", async () => {
    const base = makeSyntheticWasm(120_000, 42);

    // 1. Identical buffer -> tiny copy-only delta
    const samePatch = await createBinaryDelta(base, base, raw => gzipSync(raw, { level: 9 }));
    expect(samePatch.byteLength).toBeLessThan(200);
    const sameRestored = await applyBinaryDelta(base, samePatch);
    expect(sameRestored).toEqual(base);

    // 2. Inserted bytes in the middle + shifted/relocated trailing bytes
    const inserted = new Uint8Array(base.length + 128);
    inserted.set(base.subarray(0, 50_000), 0);
    inserted.set(makeSyntheticWasm(128, 99), 50_000);
    inserted.set(base.subarray(50_000), 50_128);
    // Simulate a few 1-byte immediate/branch relocations after the insertion point
    for (let offset = 60_000; offset < 62_000; offset += 240) {
      inserted[offset] = (inserted[offset]! + 3) & 0xff;
    }

    const rawInstr = encodeBinaryDeltaInstructions(base, inserted);
    expect(rawInstr.byteLength).toBeLessThan(inserted.byteLength * 0.25);

    const patch = await createBinaryDelta(base, inserted, raw => gzipSync(raw, { level: 9 }));
    expect(patch.byteLength).toBeLessThan(gzipSync(inserted).byteLength * 0.2);

    const header = parseBinaryDeltaHeader(patch);
    expect(header.baseSize).toBe(base.byteLength);
    expect(header.targetSize).toBe(inserted.byteLength);

    const restored = await applyBinaryDelta(base, patch, {
      expectedBaseSha256: header.baseSha256,
      expectedTargetSha256: header.targetSha256,
      expectedTargetSize: inserted.byteLength,
    });
    expect(restored).toEqual(inserted);
  });

  it("fails closed on bad magic, wrong base bytes, corrupted payload, or tampered hashes", async () => {
    const base = makeSyntheticWasm(8_192, 7);
    const target = new Uint8Array(base);
    target[2048] ^= 0xff;
    const patch = await createBinaryDelta(base, target, raw => gzipSync(raw, { level: 9 }));

    const badMagic = new Uint8Array(patch);
    badMagic[0] = 0x5a;
    await expect(applyBinaryDelta(base, badMagic)).rejects.toThrow(/标识无效/);

    const wrongBase = new Uint8Array(base);
    wrongBase[100] ^= 1;
    await expect(applyBinaryDelta(wrongBase, patch)).rejects.toThrow(/基线文件校验失败/);

    const shortBase = base.subarray(0, base.length - 1);
    await expect(applyBinaryDelta(shortBase, patch)).rejects.toThrow(/大小不匹配/);

    const tamperedTargetHash = new Uint8Array(patch);
    tamperedTargetHash[BINARY_DELTA_HEADER_BYTES - 1] ^= 0xff;
    await expect(applyBinaryDelta(base, tamperedTargetHash)).rejects.toThrow(/重构校验失败/);

    const corruptBody = new Uint8Array(patch);
    corruptBody[corruptBody.length - 10] ^= 0xff;
    await expect(applyBinaryDelta(base, corruptBody)).rejects.toThrow();
  });
});
