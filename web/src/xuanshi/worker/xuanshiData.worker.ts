/**
 * 中国玄学史 Rust WASM 列式检索 Web Worker
 * - 全部 3.13 MB / 11.07 MB 压缩列式索引下载、原生 C++ gzip 解压、WASM 线性内存建表与毫秒查询
 *   均在独立后台线程完成，UI 主线程零 JSON 解析、零长任务阻塞。
 */

interface ArchiveWasmExports extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  alloc: (len: number) => number;
  dealloc: (ptr: number, len: number) => void;
  load_celestial: (ptr: number, len: number) => number;
  load_events: (ptr: number, len: number) => number;
  query_json: (actionPtr: number, actionLen: number, payloadPtr: number, payloadLen: number) => number;
  result_ptr: () => number;
  result_len: () => number;
  error_ptr: () => number;
  error_len: () => number;
}

interface WorkerRequest {
  id: number;
  baseUrl: string;
  action: string;
  payload: unknown;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

let wasmExports: ArchiveWasmExports | null = null;
let wasmPromise: Promise<ArchiveWasmExports> | null = null;
let celestialLoaded = false;
let celestialPromise: Promise<void> | null = null;
let eventsLoaded = false;
let eventsPromise: Promise<void> | null = null;

async function fetchBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}

async function fetchXybin(baseUrl: string, name: "celestial" | "events"): Promise<Uint8Array> {
  const gzUrl = `${baseUrl}${name}.xybin.gz`;
  const rawUrl = `${baseUrl}${name}.xybin`;
  if (typeof DecompressionStream === "function") {
    try {
      const res = await fetch(gzUrl, { credentials: "same-origin" });
      if (res.ok && res.body) {
        const ds = new DecompressionStream("gzip");
        const decompressed = res.body.pipeThrough(ds);
        const ab = await new Response(decompressed).arrayBuffer();
        const bytes = new Uint8Array(ab);
        if (bytes.length >= 4 && bytes[0] === 0x58 && bytes[1] === 0x59 && bytes[2] === 0x42 && bytes[3] === 0x31) {
          return bytes;
        }
      }
    } catch {
      /* 降级读取未压缩 .xybin */
    }
  }
  return await fetchBytes(rawUrl);
}

async function ensureWasm(baseUrl: string): Promise<ArchiveWasmExports> {
  if (wasmExports) return wasmExports;
  if (!wasmPromise) {
    wasmPromise = (async () => {
      const wasmUrl = `${baseUrl}xuanyu_archive.wasm`;
      let instance: WebAssembly.Instance;
      const res = await fetch(wasmUrl, { credentials: "same-origin" });
      if (!res.ok) throw new Error(`HTTP ${res.status} loading ${wasmUrl}`);
      const bytes = await res.arrayBuffer();
      const compiled = await WebAssembly.instantiate(bytes, {});
      instance = compiled.instance;
      wasmExports = instance.exports as ArchiveWasmExports;
      return wasmExports;
    })().catch((err) => {
      wasmPromise = null;
      throw err;
    });
  }
  return await wasmPromise;
}

function writeAndLoadDataset(
  exports: ArchiveWasmExports,
  bytes: Uint8Array,
  loader: (ptr: number, len: number) => number,
): number {
  const ptr = exports.alloc(bytes.length);
  try {
    new Uint8Array(exports.memory.buffer, ptr, bytes.length).set(bytes);
    const count = loader(ptr, bytes.length);
    if (count === 0) {
      const ePtr = exports.error_ptr();
      const eLen = exports.error_len();
      const errMsg = eLen > 0 ? decoder.decode(new Uint8Array(exports.memory.buffer, ePtr, eLen)) : "WASM dataset load failed";
      throw new Error(errMsg);
    }
    return count;
  } finally {
    exports.dealloc(ptr, bytes.length);
  }
}

async function ensureCelestial(baseUrl: string): Promise<ArchiveWasmExports> {
  const exports = await ensureWasm(baseUrl);
  if (celestialLoaded) return exports;
  if (!celestialPromise) {
    celestialPromise = (async () => {
      const bytes = await fetchXybin(baseUrl, "celestial");
      writeAndLoadDataset(exports, bytes, exports.load_celestial);
      celestialLoaded = true;
    })().catch((err) => {
      celestialPromise = null;
      throw err;
    });
  }
  await celestialPromise;
  return exports;
}

async function ensureEvents(baseUrl: string): Promise<ArchiveWasmExports> {
  const exports = await ensureWasm(baseUrl);
  if (eventsLoaded) return exports;
  if (!eventsPromise) {
    eventsPromise = (async () => {
      const bytes = await fetchXybin(baseUrl, "events");
      writeAndLoadDataset(exports, bytes, exports.load_events);
      eventsLoaded = true;
    })().catch((err) => {
      eventsPromise = null;
      throw err;
    });
  }
  await eventsPromise;
  return exports;
}

function runWasmQuery(exports: ArchiveWasmExports, action: string, payload: unknown): unknown {
  const actionBytes = encoder.encode(action);
  const payloadBytes = encoder.encode(JSON.stringify(payload ?? {}));
  const aPtr = exports.alloc(actionBytes.length);
  const pPtr = exports.alloc(payloadBytes.length);
  try {
    new Uint8Array(exports.memory.buffer, aPtr, actionBytes.length).set(actionBytes);
    new Uint8Array(exports.memory.buffer, pPtr, payloadBytes.length).set(payloadBytes);
    const outLen = exports.query_json(aPtr, actionBytes.length, pPtr, payloadBytes.length);
    if (outLen === 0) {
      const ePtr = exports.error_ptr();
      const eLen = exports.error_len();
      const errMsg = eLen > 0 ? decoder.decode(new Uint8Array(exports.memory.buffer, ePtr, eLen)) : `WASM query failed: ${action}`;
      throw new Error(errMsg);
    }
    const rPtr = exports.result_ptr();
    const outStr = decoder.decode(new Uint8Array(exports.memory.buffer, rPtr, outLen));
    return JSON.parse(outStr);
  } finally {
    exports.dealloc(aPtr, actionBytes.length);
    exports.dealloc(pPtr, payloadBytes.length);
  }
}

const CELESTIAL_ACTIONS = new Set([
  "celestial",
  "celestial_event",
  "celestial-event",
  "microchronology",
  "celestial_term_profile",
]);

const EVENTS_ACTIONS = new Set(["events", "event", "facets", "events_meta_core"]);

self.addEventListener("message", async (ev: MessageEvent<WorkerRequest>) => {
  const { id, baseUrl, action, payload } = ev.data;
  try {
    let exports: ArchiveWasmExports;
    if (CELESTIAL_ACTIONS.has(action)) {
      exports = await ensureCelestial(baseUrl);
    } else if (EVENTS_ACTIONS.has(action)) {
      exports = await ensureEvents(baseUrl);
    } else if (action === "search_index") {
      const [e] = await Promise.all([ensureEvents(baseUrl), ensureCelestial(baseUrl)]);
      exports = e;
    } else {
      throw new Error(`Unsupported worker action: ${action}`);
    }
    const result = runWasmQuery(exports, action, payload);
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
});
