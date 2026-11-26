// 在 Node 里直接实例化 standalone wasm（无 Emscripten JS glue）并调用探针导出。
// 用法：node scripts/spike/run-standalone-probe.mjs <probe.wasm> [memfs|none]
import { readFileSync } from "node:fs";

const wasmPath = process.argv[2];
const mode = process.argv[3] ?? "none";
const bytes = readFileSync(wasmPath);
const module = await WebAssembly.compile(bytes);
const imports = WebAssembly.Module.imports(module);
const exportsNeeded = WebAssembly.Module.exports(module).map((e) => e.name);
console.log("IMPORTS=" + JSON.stringify(imports.map((i) => i.module + "." + i.name)));
console.log("EXPORTS=" + JSON.stringify(exportsNeeded));

// standalone emscripten 模块只 import wasi_snapshot_preview1（若 -sSTANDALONE_WASM），
// 这里给一个最小 WASI 桩：只实现 fd_write / proc_exit，其余返回 ENOSYS。
const memoryRef = { current: null };
function wasiStub() {
  const dec = new TextDecoder();
  const impl = {
    fd_write(fd, iovs, iovsLen, nwritten) {
      const mem = new DataView(memoryRef.current.buffer);
      let written = 0;
      for (let i = 0; i < iovsLen; i++) {
        const ptr = mem.getUint32(iovs + i * 8, true);
        const len = mem.getUint32(iovs + i * 8 + 4, true);
        const buf = new Uint8Array(memoryRef.current.buffer, ptr, len);
        process.stdout.write(dec.decode(buf));
        written += len;
      }
      mem.setUint32(nwritten, written, true);
      return 0;
    },
    proc_exit(code) { throw new Error("proc_exit(" + code + ")"); },
  };
  return new Proxy(impl, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return () => 52; // ENOSYS
    },
  });
}
const importObject = {};
for (const imp of imports) {
  if (imp.module === "wasi_snapshot_preview1" || imp.module === "wasi_unstable") {
    importObject[imp.module] = wasiStub();
  } else {
    importObject[imp.module] = new Proxy({}, { get: () => () => 0 });
  }
}
const instance = await WebAssembly.instantiate(module, importObject);
const ex = instance.exports;
memoryRef.current = ex.memory;
if (ex._initialize) ex._initialize();
const enc = new TextEncoder();

if (mode === "memfs") {
  const p = enc.encode("/ephe/sepl_18.se1\0");
  const ptr = ex.malloc ? ex.malloc(p.length) : 0;
  console.log("MALLOC=" + ptr);
  if (ptr) {
    new Uint8Array(ex.memory.buffer, ptr, p.length).set(p);
    const fn = ex.probe_fopen_size ?? ex._probe_fopen_size;
    console.log("FOPEN_SIZE=" + fn(ptr));
  }
} else {
  const payload = enc.encode("FAKE-SE1-CONTENT");
  const ptr = ex.malloc ? ex.malloc(payload.length) : 0;
  console.log("MALLOC=" + ptr);
  new Uint8Array(ex.memory.buffer, ptr, payload.length).set(payload);
  const fn = ex.probe_fmemopen ?? ex._probe_fmemopen;
  console.log("FMEMOPEN_RESULT=" + fn(ptr, payload.length));
}
