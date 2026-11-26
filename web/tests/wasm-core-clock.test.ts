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
      horosa_abi_version: () => 2,
      horosa_alloc: () => 32,
      horosa_set_now_rfc3339: () => 1,
      horosa_calculate_json: () => 0,
      horosa_ephemeris_add: () => 0,
      horosa_free_string: () => {},
      horosa_free_buffer: () => {},
    } };
  });

  const core = await loadWasmCore({
    wasmUrl: "https://test.invalid/engine.wasm",
    fetchImpl: async () => new Response(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0)),
  });
  const timeGet = imports!.wasi_snapshot_preview1.clock_time_get as (id: number, precision: bigint, out: number) => number;
  const localYear = imports!.env.horosa_local_year as () => number;
  const now = "2030-01-01T00:15:00.012+08:00"; // 2029 in UTC
  core.setNow(now);

  const timestamp = new DataView(memory.buffer);
  const realtime = BigInt(Date.parse(now)) * 1_000_000n;
  expect(timeGet(0, 1_000_000n, 0)).toBe(0);
  expect(timestamp.getBigUint64(0, true)).toBe(realtime);
  expect(localYear()).toBe(2030);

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
