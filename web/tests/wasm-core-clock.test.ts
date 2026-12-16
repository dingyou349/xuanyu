import { afterEach, expect, it, vi } from "vitest";
import { loadWasmCore } from "../src/platform/wasmCore";

afterEach(() => vi.restoreAllMocks());

it("supplies the injected local year and realtime independently of monotonic scan timing", async () => {
  const memory = new WebAssembly.Memory({ initial: 1 });
  let imports: WebAssembly.Imports | undefined;
  vi.spyOn(WebAssembly, "instantiate").mockImplementation(async (_module, host) => {
    imports = host;
    return { exports: {
      memory,
      xuanyu_abi_version: () => 2,
      xuanyu_alloc: () => 32,
      xuanyu_set_now_rfc3339: () => 1,
      xuanyu_calculate_json: () => 0,
      xuanyu_ephemeris_add: () => 0,
      xuanyu_free_string: () => {},
      xuanyu_free_buffer: () => {},
    } };
  });

  const core = await loadWasmCore({
    wasmUrl: "https://test.invalid/engine.wasm",
    fetchImpl: async () => new Response(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0)),
  });
  const timeGet = imports!.wasi_snapshot_preview1.clock_time_get as (id: number, precision: bigint, out: number) => number;
  const localYear = imports!.env.xuanyu_local_year as (millis?: number) => number;
  const now = "2030-01-01T00:15:00.012+08:00"; // 2029 in UTC
  core.setNow(now);

  const timestamp = new DataView(memory.buffer);
  const realtime = BigInt(Date.parse(now)) * 1_000_000n;
  expect(timeGet(0, 1_000_000n, 0)).toBe(0);
  expect(timestamp.getBigUint64(0, true)).toBe(realtime);
  expect(localYear()).toBe(2030);
  expect(localYear(Date.parse("2042-06-01T12:00:00Z"))).toBe(2042);

  vi.spyOn(performance, "now").mockReturnValueOnce(42.25).mockReturnValueOnce(43);
  expect(timeGet(1, 1_000n, 0)).toBe(0);
  expect(timestamp.getBigUint64(0, true)).toBe(42_250_000n);
  expect(timeGet(1, 1_000n, 0)).toBe(0);
  expect(timestamp.getBigUint64(0, true)).toBe(43_000_000n);
  expect(timeGet(9, 1_000n, 0)).toBe(28); // WASI ERRNO_INVAL
  expect(timestamp.getBigUint64(0, true)).toBe(43_000_000n);
  expect(timeGet(0, 1_000_000n, 0)).toBe(0);
  expect(timestamp.getBigUint64(0, true)).toBe(realtime);
});
