// 跨平台计算核心的 wasm 胶水（task-72 P1）。
//
// 职责只有三件：加载 .wasm、把 UTF-8 请求写进线性内存、把响应字节读成字符串。
// **绝不** JSON.parse / JSON.stringify / 改写数字：ABI 的精度承诺是「同一个字节序列进出」。
// 契约见 rust/xuanyu-core-abi/include/xuanyu_core_abi.h（版本 2）：version / alloc / set_now_rfc3339 /
// calculate_json（UTF-8 JSON 进、出，失败体带 code）/ free_string / free_buffer。
// set_now 是必需的：wasm 没有系统时钟，calculatedAt 只能由宿主注入（否则是 1970 纪元）。

/** ABI 语义版本；加载时与 wasm 导出的 xuanyu_abi_version() 比对，不一致直接拒绝。 */
export const WASM_CORE_ABI_VERSION = 2;

/** wasm 核心对外暴露的最小接口（纯字节进出，不碰 JSON 结构）。 */
export interface WasmCore {
  readonly abiVersion: number;
  readonly wasmBytes: number;
  readonly compiledModule: WebAssembly.Module;
  /** 注入「现在」（RFC 3339）。wasm 没有系统时钟；不注入时引擎用 1970 纪元并在 calculatedAt 上可见。 */
  setNow(nowRfc3339: string): void;
  /** UTF-8 JSON 请求文本进，UTF-8 JSON 响应文本出（失败体形如 {"code":...,"message":...}）。 */
  calculate(requestJson: string): string;
  request(requestJson: string): string;
  addEphemeris(name: string, bytes: Uint8Array): void;
}

export interface LoadWasmCoreOptions {
  /** .wasm 地址（fetch 或本地资源）；由调用方决定产物位置，胶水不打包字节。 */
  wasmUrl: string | URL;
  /** Verified bytes obtained from the browser's calculation cache. */
  wasmBytes?: ArrayBuffer;
  /** Pre-compiled module shared from another Worker to skip duplicate compilation. */
  wasmModule?: WebAssembly.Module;
  /** 测试注入点；默认 globalThis.fetch。 */
  fetchImpl?: typeof fetch;
  /** Supply an optional Swiss file from a preloaded, local asset. */
  loadEphemeris?: (name: string) => Uint8Array | undefined;
}

interface WasmExports {
  memory: WebAssembly.Memory;
  xuanyu_abi_version: () => number;
  xuanyu_alloc: (length: number) => number;
  xuanyu_set_now_rfc3339: (pointer: number) => number;
  xuanyu_calculate_json: (pointer: number) => number;
  xuanyu_browser_request_json?: (pointer: number) => number;
  xuanyu_ephemeris_add: (name: number, pointer: number, length: number) => number;
  _initialize?: () => void;
  xuanyu_free_string: (pointer: number) => void;
  xuanyu_free_buffer: (pointer: number, length: number) => void;
}

const WASM_LOAD_ERROR = "本机排盘引擎加载异常，请刷新页面后重试。";

function asFunction(value: unknown, name: string): (...args: number[]) => number {
  if (typeof value !== "function") {
    console.error("[wasmCore] wasm 导出缺失或不合法:", name);
    throw new Error(WASM_LOAD_ERROR);
  }
  return value as (...args: number[]) => number;
}

function asMemory(value: unknown): WebAssembly.Memory {
  if (typeof value !== "object" || value === null) {
    console.error("[wasmCore] wasm 未导出 memory");
    throw new Error(WASM_LOAD_ERROR);
  }
  const memory = value as WebAssembly.Memory;
  if (!(memory instanceof WebAssembly.Memory)) {
    console.error("[wasmCore] wasm 导出的 memory 不是 WebAssembly.Memory");
    throw new Error(WASM_LOAD_ERROR);
  }
  return memory;
}

function pickExports(exports: WebAssembly.Exports): WasmExports {
  const version = asFunction(exports.xuanyu_abi_version, "xuanyu_abi_version");
  const alloc = asFunction(exports.xuanyu_alloc, "xuanyu_alloc");
  const setNow = asFunction(exports.xuanyu_set_now_rfc3339, "xuanyu_set_now_rfc3339");
  const calculate = asFunction(exports.xuanyu_calculate_json, "xuanyu_calculate_json");
  const freeString = asFunction(exports.xuanyu_free_string, "xuanyu_free_string");
  const freeBuffer = asFunction(exports.xuanyu_free_buffer, "xuanyu_free_buffer");
  return {
    memory: asMemory(exports.memory),
    xuanyu_abi_version: version,
    xuanyu_alloc: alloc,
    xuanyu_set_now_rfc3339: setNow,
    xuanyu_calculate_json: calculate,
    xuanyu_browser_request_json: typeof exports.xuanyu_browser_request_json === "function"
      ? asFunction(exports.xuanyu_browser_request_json, "xuanyu_browser_request_json")
      : undefined,
    xuanyu_ephemeris_add: asFunction(exports.xuanyu_ephemeris_add, "xuanyu_ephemeris_add"),
    _initialize: typeof exports._initialize === "function" ? () => (exports._initialize as () => void)() : undefined,
    xuanyu_free_string: freeString as unknown as (pointer: number) => void,
    xuanyu_free_buffer: freeBuffer as unknown as (pointer: number, length: number) => void,
  };
}

/** Allow only the host calls needed by the standalone build. All ephemeris
 * reads go through the in-memory catalog. Standard streams stay inside WASM. */
function hostImports(
  memory: () => WebAssembly.Memory,
  now: () => number,
  localYear: (millis?: number) => number,
  loadEphemeris: (pointer: number) => number,
): WebAssembly.Imports {
  const badDescriptor = 8; // WASI ERRNO_BADF
  const writeU32 = (pointer: number, value: number) => new DataView(memory().buffer).setUint32(pointer, value, true);
  return {
    env: { emscripten_notify_memory_growth: () => {}, xuanyu_local_year: localYear, xuanyu_load_ephemeris: loadEphemeris },
    wasi_snapshot_preview1: {
      environ_sizes_get(count: number, bytes: number) {
        writeU32(count, 0);
        writeU32(bytes, 0);
        return 0;
      },
      environ_get: () => 0,
      fd_read(fd: number, _iov: number, _count: number, read: number) {
        if (fd !== 0) return badDescriptor;
        writeU32(read, 0);
        return 0;
      },
      fd_write(fd: number, iov: number, count: number, written: number) {
        if (fd !== 1 && fd !== 2) return badDescriptor;
        const view = new DataView(memory().buffer);
        let length = 0;
        for (let index = 0; index < count; index++) length += view.getUint32(iov + index * 8 + 4, true);
        writeU32(written, length);
        return 0;
      },
      fd_seek: () => badDescriptor,
      fd_close: () => badDescriptor,
      clock_time_get(clock: number, _precision: bigint, timestamp: number) {
        if (clock !== 0 && clock !== 1) return 28; // WASI ERRNO_INVAL
        // Realtime can be pinned for replay; elapsed durations must still advance.
        const nanos = clock === 0
          ? BigInt(now()) * 1_000_000n
          : BigInt(Math.floor(performance.now() * 1_000_000));
        if (nanos < 0n || nanos > 0xffff_ffff_ffff_ffffn) return 61; // WASI ERRNO_OVERFLOW
        new DataView(memory().buffer).setBigUint64(timestamp, nanos, true);
        return 0;
      },
      random_get(pointer: number, length: number) {
        const bytes = new Uint8Array(memory().buffer, pointer, length);
        for (let offset = 0; offset < bytes.length; offset += 65536) {
          globalThis.crypto.getRandomValues(bytes.subarray(offset, offset + 65536));
        }
        return 0;
      },
    },
  };
}

async function compileWasm(options: LoadWasmCoreOptions): Promise<{ module: WebAssembly.Module; bytes: number }> {
  if (options.wasmModule) {
    return { module: options.wasmModule, bytes: options.wasmBytes?.byteLength ?? 0 };
  }
  if (options.wasmBytes) {
    return { module: await WebAssembly.compile(options.wasmBytes), bytes: options.wasmBytes.byteLength };
  }
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    console.error("[wasmCore] 当前环境没有 fetch，无法加载 wasm");
    throw new Error(WASM_LOAD_ERROR);
  }
  const response = await fetchImpl(String(options.wasmUrl), { credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" });
  if (!response.ok) {
    console.error("[wasmCore] 加载 wasm 失败: HTTP", response.status);
    throw new Error(WASM_LOAD_ERROR);
  }
  const buffer = await response.arrayBuffer();
  return { module: await WebAssembly.compile(buffer), bytes: buffer.byteLength };
}

export async function loadWasmCore(options: LoadWasmCoreOptions): Promise<WasmCore> {
  const { module, bytes } = await compileWasm(options);
  let memory: WebAssembly.Memory;
  let pinnedClock: { millis: number; localYear: number } | undefined;
  let registerMissingFile = (_pointer: number): number => 0;
  const instance = await WebAssembly.instantiate(module, hostImports(
    () => memory,
    () => pinnedClock?.millis ?? Date.now(),
    millis => typeof millis === "number" && Number.isFinite(millis)
      ? new Date(millis).getFullYear()
      : pinnedClock?.localYear ?? new Date().getFullYear(),
    pointer => registerMissingFile(pointer),
  ));
  const api = pickExports(instance.exports);
  memory = api.memory;
  const abiVersion = api.xuanyu_abi_version();
  if (abiVersion !== WASM_CORE_ABI_VERSION) {
    console.error("[wasmCore] wasm ABI 版本不一致:", abiVersion, "expected:", WASM_CORE_ABI_VERSION);
    throw new Error(WASM_LOAD_ERROR);
  }
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  // 每次取视图：memory.grow 之后旧的 ArrayBuffer 会 detach，必须重新取。
  const view = (): Uint8Array => new Uint8Array(api.memory.buffer);

  const writeBytes = (encoded: Uint8Array): { pointer: number; length: number } => {
    const pointer = api.xuanyu_alloc(encoded.length);
    if (pointer === 0) {
      console.error("[wasmCore] xuanyu_alloc 返回空指针");
      throw new Error(WASM_LOAD_ERROR);
    }
    view().set(encoded, pointer);
    view()[pointer + encoded.length] = 0;
    return { pointer, length: encoded.length };
  };
  const writeString = (text: string) => writeBytes(encoder.encode(text));

  const readCString = (pointer: number): string => {
    const memory = view();
    let end = pointer;
    while (end < memory.length && memory[end] !== 0) end += 1;
    if (end >= memory.length) {
      console.error("[wasmCore] wasm 响应缺少 NUL 结尾");
      throw new Error(WASM_LOAD_ERROR);
    }
    return decoder.decode(memory.subarray(pointer, end));
  };

  const call = (exported: (pointer: number) => number, requestJson: string) => {
    const input = writeString(requestJson);
    try {
      const out = exported(input.pointer);
      if (out === 0) {
        console.error("[wasmCore] 浏览器计算引擎返回空指针");
        throw new Error(WASM_LOAD_ERROR);
      }
      try {
        return readCString(out);
      } finally {
        api.xuanyu_free_string(out);
      }
    } finally {
      api.xuanyu_free_buffer(input.pointer, input.length);
    }
  };

  const core: WasmCore = {
    abiVersion,
    wasmBytes: bytes,
    compiledModule: module,
    setNow(nowRfc3339: string): void {
      const buffer = writeString(nowRfc3339);
      try {
        if (api.xuanyu_set_now_rfc3339(buffer.pointer) !== 1) {
          console.error("[wasmCore] 注入时钟失败");
          throw new Error(WASM_LOAD_ERROR);
        }
        const instant = new Date(nowRfc3339);
        const millis = instant.getTime();
        // Preserve the year before applying the caller's RFC 3339 offset.
        const year = /^([+-]?\d{4,})-/.exec(nowRfc3339.trim())?.[1];
        pinnedClock = Number.isFinite(millis) ? { millis, localYear: year ? Number(year) : instant.getFullYear() } : undefined;
      } finally {
        api.xuanyu_free_buffer(buffer.pointer, buffer.length);
      }
    },
    calculate: (requestJson) => call(api.xuanyu_calculate_json, requestJson),
    request(requestJson) {
      if (!api.xuanyu_browser_request_json) {
        console.error("[wasmCore] 浏览器计算引擎版本不匹配");
        throw new Error(WASM_LOAD_ERROR);
      }
      return call(api.xuanyu_browser_request_json, requestJson);
    },
    addEphemeris(name, data) {
      const filename = writeString(name);
      try {
        const content = writeBytes(data);
        try {
          if (api.xuanyu_ephemeris_add(filename.pointer, content.pointer, data.length) !== 0) {
            console.error("[wasmCore] 无法加载星历文件:", name);
            throw new Error("星历资料加载失败，请刷新页面后重试。");
          }
        } finally {
          api.xuanyu_free_buffer(content.pointer, content.length);
        }
      } finally {
        api.xuanyu_free_buffer(filename.pointer, filename.length);
      }
    },
  };
  registerMissingFile = pointer => {
    if (!options.loadEphemeris) return 0;
    const name = readCString(pointer);
    const content = options.loadEphemeris(name);
    if (!content) return 0;
    core.addEphemeris(name, content);
    return 1;
  };
  api._initialize?.();
  return core;
}
