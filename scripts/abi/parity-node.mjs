#!/usr/bin/env node
// native(MSVC CRT) vs wasm32(emscripten musl libm) 跨目标对拍 —— task-84 双轨政策实现
//
// 政策：docs/parity/2026-10-23-cross-target-precision-policy.md（Lead 2026-10-23 拍板，方案 A）
//   ① native 逐字节 = 唯一真值（由 rust/server-rs/tests/goldens + cargo xtask verify-goldens 保证，1168/1168）；
//   ② wasm32 不要求逐字节，分层判定：
//      L1 结构硬红：sign / mansion / aspect / 分支 / 数组顺序 / 文本 / 布尔 / 缺失键 等「非数值、非时标」差异一律红；
//         唯一例外是基线里**逐条登记**的边界翻转（当前 1 条：draconic/b05 South Node），
//         登记必须同时满足：母数值相距分类边界 ≤1e-9° 且两侧母数值在 L2 内，且「差异路径集合」与登记完全一致；
//         例外集合只减不增（新增必须改基线文件并 review）。
//      L2 数值：每个数值差异 abs ≤ 1e-6（字段自身单位）**或** rel ≤ 1e-8 —— OR，不是 AND。
//         实测包络 abs ≤ 1.69e-7、rel ≤ 3.24e-5（rel 只出现在 near-zero 速率字段，绝对量仍 ≤1.7e-7）。
//      ISO 时标：`YYYY-MM-DDTHH:MM:SS.ffffff` 按 µs 语义比较（f64 日→秒的文本渲染差），|Δ| ≤ 1e-5 s；
//         集合冻结在基线里，只减不增。
//      L3 逐字节集合只增不减：基线列出的 kind 必须全部逐字节相等（当前 22 kinds / 611 例）。
//   ③ 基线文件 scripts/abi/libm-drift-baseline.json 冻结：L3 kinds、差异例集合、ISO 例集合、边界例、容差与实测包络。
//      **没有任何 --allow-* 放行开关**；不一致默认 exit 1。`--write-baseline` 只用于人工重钉基线（写完后仍按新基线判定）。
//   ④ 星历交付集 = 6 个文件（2,260,662 B / 2.16 MiB，清单见 scripts/abi/ephemeris-files.mjs）。
//      缺 seorbel.txt 会让 Uranian 退回内置 Neely 表（Kronos 半长轴 64.81960 vs 文件 64.81690），
//      germany/b11 的 tnp[3].lon 偏 5.5e-3°（19.8″）—— 这类「未解释差异」其实是**交付集不全**，不是 libm。
//
// 流程：
//   1. 从 rust/server-rs/tests/goldens/*.json.gz 取请求（每 kind 默认最多 40 例），写 .artifacts/abi-parity/requests.jsonl；
//   2. native：target/abi/examples/dump_native.exe（--profile abi）或 cargo run 兜底；
//   3. wasm32：WebAssembly.instantiate 加载 xuanyu_core_abi.wasm，xuanyu_alloc 写请求 → xuanyu_calculate_json → free；
//   4. 两侧注入同一个「现在」（XUANYU_ABI_NOW / xuanyu_set_now_rfc3339），calculatedAt 也必须相等；
//   5. 星历：宿主用 xuanyu_ephemeris_add 把 6 个文件注册成 fmemopen 内存文件，注册数与 xuanyu_ephemeris_count() 必须一致；
//      缺文件导致的 ENGINE_ERROR 单列 ephemeris-blocked，不算通过；
//   6. 新鲜度（判据 = mtime，不是 git 状态）：取 rust/ 下所有 .rs/.c/.h/.toml 的**最大** mtime 作为 newestSource，
//      取两个产物（dump_native.exe / xuanyu_core_abi.wasm）的**较小** mtime 作为 olderArtifact；
//      newestSource > olderArtifact 即判 stale，计入失败项（exit 1），失败消息直接打印重建命令。理由：产物若旧于源码，
//      两侧比的就不是同一份实现，数字没有意义；脚本不自动重建，避免在一次校验里偷偷换实现。
//   7. 负例：跨例比较必须不相等、篡改请求响应必须变化、换一个 now 后响应必须变化。
//
// 用法：node scripts/abi/parity-node.mjs [--wasm <path>] [--native-dump <path>] [--limit <n>]
//        [--per-kind <n>] [--min-cases <n>] [--write-baseline]
// 退出码：0 = L1/L2/ISO/L3 全过且负例成立；1 = 有失败项（L1/L2 超界/ISO 超界/新增未登记差异例/L3 缩减/负例不成立/产物过期）；
//         2 = 环境或参数错误（找不到产物、星历交付集不全、基线文件缺失或不合法、--write-baseline 被截断用例集调用）。

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { loadDataPackBundles } from "./data-packs.mjs";
import { loadEphemerisFiles } from "./ephemeris-files.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "..", "..");
const ARTIFACTS = join(REPO, ".artifacts", "abi-parity");
const RUST_ROOT = join(REPO, "rust");
const GOLDENS = join(RUST_ROOT, "server-rs", "tests", "goldens");
const DEFAULT_WASM = join(REPO, "target", "wasm32-unknown-unknown", "abi", "xuanyu_core_abi.wasm");
const NATIVE_EXAMPLE = join(REPO, "target", "abi", "examples", process.platform === "win32" ? "dump_native.exe" : "dump_native");
const BASELINE_PATH = join(HERE, "libm-drift-baseline.json");

const PINNED_NOW = "2026-10-23T00:00:00.000000000+00:00";
const PINNED_TODAY = "2026-10-23";
const SHIFTED_NOW = "2026-10-23T00:00:01.000000000+00:00";
const EPHEMERIS_MARKER = "Missing packaged ephemeris data";
const SWISSEPH_FILE_MARKER = /SwissEph file '([^']+)' not found/g;
const SKIP_GOLDENS = new Set(["modules-catalog"]);

// 未冻结时的默认容差（--write-baseline 写入；平时一律从基线文件读，脚本内常量只用于生成/校验基线合法性）
const DEFAULT_TOLERANCES = { numericAbsolute: 1e-6, numericRelative: 1e-8, isoInstantSeconds: 1e-5, boundaryDistanceDeg: 1e-9 };

function missingEphemerisFiles(line) {
  const names = [];
  if (line.includes(EPHEMERIS_MARKER)) names.push("(packaged data path)");
  SWISSEPH_FILE_MARKER.lastIndex = 0;
  let match = SWISSEPH_FILE_MARKER.exec(line);
  while (match !== null) {
    names.push(match[1]);
    match = SWISSEPH_FILE_MARKER.exec(line);
  }
  return names;
}

function parseArgs(argv) {
  const options = { wasm: DEFAULT_WASM, nativeDump: "", limit: 0, perKind: 40, minCases: 100, writeBaseline: false };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag === "--wasm") options.wasm = resolve(REPO, argv[++index]);
    else if (flag === "--native-dump") options.nativeDump = resolve(REPO, argv[++index]);
    else if (flag === "--limit") options.limit = Number(argv[++index]) || 0;
    else if (flag === "--per-kind") options.perKind = Number(argv[++index]) || 40;
    else if (flag === "--min-cases") options.minCases = Number(argv[++index]) || 0;
    else if (flag === "--write-baseline") options.writeBaseline = true;
    else if (flag === "--help" || flag === "-h") {
      console.log("[abi-parity] 用法：node scripts/abi/parity-node.mjs [--wasm <path>] [--native-dump <path>] [--limit <n>] [--per-kind <n>] [--min-cases <n>] [--write-baseline]");
      process.exit(0);
    } else {
      console.error("[abi-parity] 未知参数：" + flag + "（没有 --allow-* 之类的放行开关，差异必须修实现或改基线并 review）");
      process.exit(2);
    }
  }
  return options;
}

function selectCases(limit, perKind) {
  const files = readdirSync(GOLDENS).filter((name) => name.endsWith(".json.gz"));
  const picked = [];
  for (const file of files.sort()) {
    const kind = file.slice(0, -".json.gz".length);
    if (SKIP_GOLDENS.has(kind)) continue;
    const golden = JSON.parse(gunzipSync(readFileSync(join(GOLDENS, file))).toString("utf8"));
    const cases = Array.isArray(golden.cases) ? golden.cases : [];
    for (const item of cases.slice(0, perKind)) {
      picked.push({ kind, id: String(item.id), request: JSON.stringify(item.request) });
    }
  }
  const limited = limit > 0 ? picked.slice(0, limit) : picked;
  return { cases: limited, kindCount: new Set(limited.map((item) => item.kind)).size };
}

// 源文件最大 mtime：任何参与编译的 rust/ 源都比产物新，就说明两个产物不是同一份源码。
function newestSourceMtime() {
  let newest = 0;
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "target" || entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(rs|c|h|toml)$/.test(entry.name)) newest = Math.max(newest, statSync(full).mtimeMs);
    }
  };
  walk(RUST_ROOT);
  return newest;
}

function fileMtime(path) {
  return existsSync(path) ? statSync(path).mtimeMs : 0;
}

function runNative(requestsText, prebuiltPath) {
  const env = Object.assign({}, process.env, { XUANYU_ABI_TODAY: PINNED_TODAY, XUANYU_ABI_NOW: PINNED_NOW });
  if (prebuiltPath) {
    if (!existsSync(prebuiltPath)) throw new Error("找不到 --native-dump 文件：" + prebuiltPath);
    return { text: readFileSync(prebuiltPath, "utf8"), via: "file", path: prebuiltPath };
  }
  if (existsSync(NATIVE_EXAMPLE)) {
    const output = execFileSync(NATIVE_EXAMPLE, [], { cwd: REPO, env, input: requestsText, encoding: "utf8", maxBuffer: 1 << 29 });
    return { text: output, via: "binary", path: NATIVE_EXAMPLE };
  }
  const cargo = process.env.CARGO || (process.platform === "win32" ? join(process.env.USERPROFILE || "", ".cargo", "bin", "cargo.exe") : "cargo");
  const output = execFileSync(cargo, ["run", "--quiet", "--profile", "abi", "-p", "xuanyu-core-abi", "--example", "dump_native"], {
    cwd: REPO, env, input: requestsText, encoding: "utf8", maxBuffer: 1 << 29,
  });
  return { text: output, via: "cargo", path: NATIVE_EXAMPLE };
}

async function instantiateWasm(wasmPath) {
  if (!existsSync(wasmPath)) throw new Error("找不到 wasm 产物：" + wasmPath + "（先跑 node scripts/abi/build-wasm.mjs）");
  const bytes = readFileSync(wasmPath);
  const module = await WebAssembly.compile(bytes);
  let onLoadDataPack = () => 0;
  const importObject = {};
  for (const entry of WebAssembly.Module.imports(module)) {
    if (entry.kind !== "function") continue;
    if (!importObject[entry.module]) importObject[entry.module] = {};
    if (entry.module === "env" && entry.name === "xuanyu_load_data_pack") {
      importObject[entry.module][entry.name] = (ptr) => onLoadDataPack(ptr);
    } else {
      importObject[entry.module][entry.name] = () => 0;
    }
  }
  const instance = await WebAssembly.instantiate(module, importObject);
  return {
    instance,
    imports: WebAssembly.Module.imports(module),
    bytes: bytes.length,
    setDataPackLoader(fn) { onLoadDataPack = fn; },
  };
}

function createBridge(instance) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const exports = instance.exports;
  const view = () => new Uint8Array(exports.memory.buffer);
  function writeString(text) {
    const bytes = encoder.encode(text);
    const pointer = exports.xuanyu_alloc(bytes.length);
    if (pointer === 0) throw new Error("xuanyu_alloc 返回 0");
    view().set(bytes, pointer);
    view()[pointer + bytes.length] = 0;
    return { pointer, length: bytes.length };
  }
  function readCString(pointer) {
    const memory = view();
    let end = pointer;
    while (end < memory.length && memory[end] !== 0) end += 1;
    if (end >= memory.length) throw new Error("响应字符串没有 NUL 结尾");
    return decoder.decode(memory.subarray(pointer, end));
  }
  function setNow(text) {
    const buffer = writeString(text);
    const ok = exports.xuanyu_set_now_rfc3339(buffer.pointer);
    exports.xuanyu_free_buffer(buffer.pointer, buffer.length);
    return ok;
  }
  function calculate(requestText) {
    const input = writeString(requestText);
    const outPointer = exports.xuanyu_calculate_json(input.pointer);
    if (outPointer === 0) throw new Error("xuanyu_calculate_json 返回空指针");
    const response = readCString(outPointer);
    exports.xuanyu_free_string(outPointer);
    exports.xuanyu_free_buffer(input.pointer, input.length);
    return response;
  }
  // 星历注册：宿主把字节写进 wasm 线性内存，再按 basename 注册成 fmemopen 内存文件。
  function addEphemerisFiles(files) {
    let ok = 0;
    for (const file of files) {
      const nameBuffer = writeString(file.name);
      const pointer = exports.xuanyu_alloc(file.bytes.length);
      if (pointer === 0) throw new Error("xuanyu_alloc 返回 0（星历 " + file.name + "）");
      view().set(file.bytes, pointer);
      const status = exports.xuanyu_ephemeris_add(nameBuffer.pointer, pointer, file.bytes.length);
      exports.xuanyu_free_buffer(pointer, file.bytes.length);
      exports.xuanyu_free_buffer(nameBuffer.pointer, nameBuffer.length);
      if (status === 0) ok += 1;
      else throw new Error("xuanyu_ephemeris_add 拒绝 " + file.name + "（status=" + status + "）");
    }
    return ok;
  }
  function addDataPackEntry(key, bytes) {
    if (typeof exports.xuanyu_data_pack_add !== "function") return 0;
    const keyBuffer = writeString(key);
    const pointer = exports.xuanyu_alloc(bytes.length);
    if (pointer === 0) throw new Error("xuanyu_alloc 返回 0（数据包 " + key + "）");
    view().set(bytes, pointer);
    const status = exports.xuanyu_data_pack_add(keyBuffer.pointer, pointer, bytes.length);
    exports.xuanyu_free_buffer(pointer, bytes.length);
    exports.xuanyu_free_buffer(keyBuffer.pointer, keyBuffer.length);
    if (status !== 0) throw new Error("xuanyu_data_pack_add 拒绝 " + key + "（status=" + status + "）");
    return 1;
  }
  function bindDataPacks(setDataPackLoader) {
    let packs = null;
    setDataPackLoader((ptr) => {
      const packId = readCString(ptr);
      if (packs === null) {
        packs = new Map(loadDataPackBundles({ repoRoot: REPO }).map((pack) => [
          pack.id,
          pack.files.map(({ name, offset, size }) => ({
            name,
            bytes: pack.bytes.subarray(offset, offset + size),
          })),
        ]));
      }
      const entries = packs.get(packId);
      if (!entries || entries.length === 0) return 0;
      for (const entry of entries) addDataPackEntry(`${packId}/${entry.name}`, entry.bytes);
      return 1;
    });
  }
  return { version: () => exports.xuanyu_abi_version(), ephemerisCount: () => exports.xuanyu_ephemeris_count(), addEphemerisFiles, bindDataPacks, setNow, calculate };
}

function firstDifference(left, right) {
  const max = Math.min(left.length, right.length);
  for (let index = 0; index < max; index += 1) {
    if (left.charCodeAt(index) !== right.charCodeAt(index)) {
      const from = Math.max(0, index - 60);
      return { index, left: left.slice(from, index + 100), right: right.slice(from, index + 100) };
    }
  }
  if (left.length !== right.length) {
    const from = Math.max(0, max - 60);
    return { index: max, left: left.slice(from, max + 100), right: right.slice(from, max + 100) };
  }
  return null;
}

function tamper(requestText) {
  for (let index = 0; index < requestText.length; index += 1) {
    const code = requestText.charCodeAt(index);
    if (code >= 48 && code <= 57) {
      const replacement = code === 48 ? "1" : "0";
      return requestText.slice(0, index) + replacement + requestText.slice(index + 1);
    }
  }
  return requestText + " ";
}

const ISO_INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:?\d{2})?$/;

// 'YYYY-MM-DDTHH:MM:SS.ffffff[Z|+HH:MM]' → 整数微秒（UTC）。不是时标就返回 null。
// 用整数微秒而不是 Date，避免 f64 毫秒精度的二次误差；legacy 的 dasha 时标只到 6 位小数。
function isoMicros(text) {
  const match = ISO_INSTANT.exec(text);
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const fraction = match[7] === undefined ? "" : match[7];
  const zone = match[8] === undefined ? "Z" : match[8];
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 60) return null;
  const millis = Date.UTC(year, month - 1, day, hour, minute, second);
  if (!Number.isFinite(millis)) return null;
  const micro = fraction.length === 0 ? 0 : Number((fraction + "000000").slice(0, 6));
  let offsetMinutes = 0;
  if (zone !== "Z") {
    const sign = zone[0] === "-" ? -1 : 1;
    const body = zone.slice(1).replace(":", "");
    offsetMinutes = sign * (Number(body.slice(0, 2)) * 60 + Number(body.slice(2, 4)));
  }
  return millis * 1000 + micro - offsetMinutes * 60000 * 1000;
}

function distanceToMultiple(value, step) {
  if (!Number.isFinite(value) || !Number.isFinite(step) || step <= 0) return Number.POSITIVE_INFINITY;
  const remainder = Math.abs(value % step);
  return Math.min(remainder, Math.abs(step - remainder));
}

function withinL2(diff, tolerances) {
  return diff.abs <= tolerances.numericAbsolute || diff.rel <= tolerances.numericRelative;
}

// 类型化比较：数值对数值、ISO 时标对 ISO 时标、其余任何差异（字符串/布尔/null/数组长度/缺键/类型不同）都算结构。
function collectDiffs(nativeValue, wasmValue) {
  const numeric = [];
  const iso = [];
  const structural = [];
  const walk = (left, right, path) => {
    if (left === right) return;
    const leftType = typeof left;
    const rightType = typeof right;
    if (left !== null && right !== null && leftType === "object" && rightType === "object") {
      const leftArray = Array.isArray(left);
      const rightArray = Array.isArray(right);
      if (leftArray !== rightArray) {
        structural.push({ path, type: "array-vs-object" });
        return;
      }
      if (leftArray) {
        if (left.length !== right.length) structural.push({ path, type: "length", native: left.length, wasm: right.length });
        const shared = Math.min(left.length, right.length);
        for (let index = 0; index < shared; index += 1) walk(left[index], right[index], path + "[" + index + "]");
        return;
      }
      const keys = new Set(Object.keys(left).concat(Object.keys(right)));
      for (const key of Array.from(keys).sort()) {
        const child = path === "" ? key : path + "." + key;
        if (!Object.prototype.hasOwnProperty.call(left, key)) { structural.push({ path: child, type: "missing-native" }); continue; }
        if (!Object.prototype.hasOwnProperty.call(right, key)) { structural.push({ path: child, type: "missing-wasm" }); continue; }
        walk(left[key], right[key], child);
      }
      return;
    }
    if (leftType === "number" && rightType === "number") {
      const abs = Math.abs(left - right);
      const rel = abs / Math.max(Math.abs(left), Math.abs(right), 1e-300);
      numeric.push({ path, native: left, wasm: right, abs, rel });
      return;
    }
    if (leftType === "string" && rightType === "string") {
      const leftMicros = isoMicros(left);
      const rightMicros = isoMicros(right);
      if (leftMicros !== null && rightMicros !== null) {
        iso.push({ path, native: left, wasm: right, deltaSeconds: Math.abs(leftMicros - rightMicros) / 1e6 });
        return;
      }
    }
    structural.push({ path, type: "value", native: left, wasm: right });
  };
  walk(nativeValue, wasmValue, "");
  return { numeric, iso, structural };
}

function differingPaths(diffs) {
  return diffs.numeric.map((item) => item.path)
    .concat(diffs.iso.map((item) => item.path))
    .concat(diffs.structural.map((item) => item.path))
    .sort();
}

// 边界例铰链：两侧数值都贴近同一个「分类边界」（legacy 分类是裸 floor(lon/30)，边界 = 30 的倍数），
// 且两值本身在 L2 内 —— 只有这种情形才允许登记成边界例外。
function findBoundaryHinges(diffs, tolerances) {
  const hinges = [];
  for (const diff of diffs.numeric) {
    if (!withinL2(diff, tolerances)) continue;
    const nativeDistance = distanceToMultiple(diff.native, 30);
    const wasmDistance = distanceToMultiple(diff.wasm, 30);
    if (nativeDistance <= tolerances.boundaryDistanceDeg && wasmDistance <= tolerances.boundaryDistanceDeg) {
      hinges.push({
        path: diff.path,
        boundaryMultipleOfDeg: 30,
        native: diff.native,
        wasm: diff.wasm,
        deltaAbs: diff.abs,
        nativeDistanceDeg: nativeDistance,
        wasmDistanceDeg: wasmDistance,
      });
    }
  }
  return hinges;
}

function readBaselineFile() {
  if (!existsSync(BASELINE_PATH)) return null;
  const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8"));
  const problems = [];
  if (baseline.version !== 1) problems.push("version 必须是 1");
  const tolerances = baseline.tolerances || {};
  for (const key of Object.keys(DEFAULT_TOLERANCES)) {
    if (!Number.isFinite(tolerances[key]) || tolerances[key] <= 0) problems.push("tolerances." + key + " 必须是正数");
  }
  for (const key of ["l3Kinds", "differingCases", "isoCases", "boundaryExceptions"]) {
    if (!Array.isArray(baseline[key])) problems.push(key + " 必须是数组");
  }
  if (problems.length > 0) throw new Error("基线文件不合法（" + BASELINE_PATH + "）：" + problems.join("；"));
  return baseline;
}

function classifyCase(caseItem, nativeLine, wasmLine, tolerances, baseline) {
  const key = caseItem.kind + "/" + caseItem.id;
  const base = { key, kind: caseItem.kind, id: caseItem.id };
  if (nativeLine === wasmLine) return Object.assign(base, { verdict: "equal" });
  const nativeParsed = JSON.parse(nativeLine);
  const wasmParsed = JSON.parse(wasmLine);
  const diffs = collectDiffs(nativeParsed, wasmParsed);
  const paths = differingPaths(diffs);
  const hingeCandidates = findBoundaryHinges(diffs, tolerances);
  const numericOut = diffs.numeric.filter((diff) => !withinL2(diff, tolerances));
  const isoOut = diffs.iso.filter((diff) => diff.deltaSeconds > tolerances.isoInstantSeconds);
  Object.assign(base, { diffs, paths, hingeCandidates, structural: diffs.structural });

  if (diffs.structural.length > 0) {
    // 结构差异只有「已登记的边界例」能容忍；未登记一律 L1 硬红。
    const registered = baseline === null ? null : baseline.boundaryExceptions.find((item) => item.case === key) || null;
    if (registered === null) return Object.assign(base, { verdict: "l1", violations: ["未登记的结构差异（L1 硬红）"] });
    const violations = validateBoundaryException(registered, base, tolerances);
    if (violations.length === 0) return Object.assign(base, { verdict: "boundary", exception: registered });
    return Object.assign(base, { verdict: "l1", violations });
  }
  if (isoOut.length > 0) return Object.assign(base, { verdict: "iso-fail", isoOut });
  if (numericOut.length > 0) return Object.assign(base, { verdict: "l2-fail", numericOut });
  return Object.assign(base, { verdict: diffs.iso.length > 0 ? "iso" : "l2" });
}

// 边界例登记校验：①差异路径集合与登记完全一致 ②登记的每个铰链都仍然是「两侧同贴 30 的倍数」且在 L2 内
// ③不允许漏登记新的贴界点（否则等于用一条记录掩盖第二个翻转）。
function validateBoundaryException(registered, result, tolerances) {
  const violations = [];
  const recorded = Array.isArray(registered.differingPaths) ? registered.differingPaths.slice().sort() : [];
  const actual = result.paths.slice();
  if (JSON.stringify(recorded) !== JSON.stringify(actual)) {
    violations.push("差异路径集合与登记不一致（登记 " + recorded.length + " 条 / 实际 " + actual.length + " 条）");
  }
  const hinges = Array.isArray(registered.hinges) ? registered.hinges : [];
  if (hinges.length === 0) violations.push("登记里没有铰链记录");
  const candidatePaths = result.hingeCandidates.map((item) => item.path).sort();
  const recordedPaths = hinges.map((item) => item.path).sort();
  if (JSON.stringify(candidatePaths) !== JSON.stringify(recordedPaths)) {
    violations.push("贴界点集合与登记不一致（登记 [" + recordedPaths.join(", ") + "] / 实际 [" + candidatePaths.join(", ") + "]）");
  }
  for (const hinge of hinges) {
    const candidate = result.hingeCandidates.find((item) => item.path === hinge.path);
    if (candidate === undefined) { violations.push("铰链 " + hinge.path + " 已不再贴界"); continue; }
    if (candidate.nativeDistanceDeg > tolerances.boundaryDistanceDeg || candidate.wasmDistanceDeg > tolerances.boundaryDistanceDeg) {
      violations.push("铰链 " + hinge.path + " 距边界 " + Math.max(candidate.nativeDistanceDeg, candidate.wasmDistanceDeg) + "° 超过 " + tolerances.boundaryDistanceDeg + "°");
    }
  }
  return violations;
}

// --write-baseline 用：从实际差异里**派生**边界例登记（只在两侧同贴 30 的倍数且铰链差在 L2 内时成立）。
function deriveBoundaryException(result, tolerances) {
  if (result.hingeCandidates.length === 0) return null;
  const outOfRange = result.hingeCandidates.filter((item) => item.deltaAbs > tolerances.numericAbsolute && item.deltaAbs / Math.max(Math.abs(item.native), Math.abs(item.wasm), 1e-300) > tolerances.numericRelative);
  if (outOfRange.length > 0) return null;
  return {
    case: result.key,
    kind: result.kind,
    id: result.id,
    reason: "legacy 分类是裸 floor(lon/30)，两侧母数值相距 30 的倍数 ≤" + tolerances.boundaryDistanceDeg + "°，1 ULP 级差异导致 sign/mansion/house 级联翻转；母数值差本身在 L2 内，登记后仍不计入数值容差桶。",
    hinges: result.hingeCandidates.map((item) => ({
      path: item.path,
      boundaryMultipleOfDeg: item.boundaryMultipleOfDeg,
      native: item.native,
      wasm: item.wasm,
      deltaAbs: item.deltaAbs,
      nativeDistanceDeg: item.nativeDistanceDeg,
      wasmDistanceDeg: item.wasmDistanceDeg,
    })),
    differingPaths: result.paths.slice(),
  };
}

function bucketFor(perKind, kind) {
  if (perKind[kind] === undefined) {
    perKind[kind] = { total: 0, equal: 0, blocked: 0, boundary: 0, l2: 0, iso: 0, l1: 0, l2Fail: 0, isoFail: 0 };
  }
  return perKind[kind];
}

function countVerdict(perKind, result) {
  const bucket = bucketFor(perKind, result.kind);
  bucket.total += 1;
  if (result.verdict === "equal") bucket.equal += 1;
  else if (result.verdict === "ephemeris-blocked") bucket.blocked += 1;
  else if (result.verdict === "boundary") bucket.boundary += 1;
  else if (result.verdict === "l2" || result.verdict === "l2-fail") bucket.l2 += 1;
  else if (result.verdict === "iso" || result.verdict === "iso-fail") bucket.iso += 1;
  else bucket.l1 += 1;
  if (result.verdict === "l2-fail") bucket.l2Fail += 1;
  if (result.verdict === "iso-fail") bucket.isoFail += 1;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  mkdirSync(ARTIFACTS, { recursive: true });
  let baseline = options.writeBaseline ? null : readBaselineFile();
  if (baseline === null && !options.writeBaseline) {
    console.error("[abi-parity] 找不到基线文件 " + BASELINE_PATH);
    console.error("[abi-parity] 先人工跑一次 node scripts/abi/parity-node.mjs --write-baseline，review 生成的基线再回到常规流程");
    process.exit(2);
  }
  const tolerances = baseline === null ? Object.assign({}, DEFAULT_TOLERANCES) : baseline.tolerances;

  if (options.writeBaseline && (options.limit > 0 || options.perKind !== 40)) {
    console.error("[abi-parity] 拒绝用 --limit/--per-kind 截断的用例集写基线（会把缺失的用例从冻结集合里删掉）");
    process.exit(2);
  }
  const selection = selectCases(options.limit, options.perKind);
  const cases = selection.cases;
  if (cases.length === 0) {
    console.error("[abi-parity] 没有选中任何用例（检查 rust/server-rs/tests/goldens）");
    process.exit(2);
  }
  const requestsText = cases.map((item) => item.request).join("\n");
  writeFileSync(join(ARTIFACTS, "requests.jsonl"), requestsText + "\n");

  const nativeRun = runNative(requestsText, options.nativeDump);
  const nativeLines = nativeRun.text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  writeFileSync(join(ARTIFACTS, "native.jsonl"), nativeLines.join("\n") + "\n");
  if (nativeLines.length !== cases.length) {
    console.error("[abi-parity] native 输出行数 " + nativeLines.length + " 与用例数 " + cases.length + " 不一致（" + nativeRun.path + "）");
    process.exit(2);
  }

  const wasmInfo = await instantiateWasm(options.wasm);
  const bridge = createBridge(wasmInfo.instance);
  bridge.bindDataPacks(wasmInfo.setDataPackLoader);
  const ephemeris = loadEphemerisFiles();
  const registered = bridge.addEphemerisFiles(ephemeris.files);
  const ephemerisCount = bridge.ephemerisCount();
  if (registered !== ephemeris.files.length || ephemerisCount !== ephemeris.files.length) {
    console.error("[abi-parity] 星历注册数不符：注册 " + registered + " / xuanyu_ephemeris_count() " + ephemerisCount + " / 期望 " + ephemeris.files.length);
    process.exit(2);
  }
  if (bridge.setNow(PINNED_NOW) === 0) {
    console.error("[abi-parity] xuanyu_set_now_rfc3339(" + PINNED_NOW + ") 失败");
    process.exit(2);
  }
  const wasmLines = cases.map((item) => bridge.calculate(item.request));
  writeFileSync(join(ARTIFACTS, "wasm.jsonl"), wasmLines.join("\n") + "\n");
  if (wasmLines.length !== cases.length) {
    console.error("[abi-parity] wasm 输出行数 " + wasmLines.length + " 与用例数 " + cases.length + " 不一致");
    process.exit(2);
  }

  const perKind = {};
  const results = [];
  for (let index = 0; index < cases.length; index += 1) {
    const caseItem = cases[index];
    const nativeLine = nativeLines[index];
    const wasmLine = wasmLines[index];
    const missingNative = missingEphemerisFiles(nativeLine);
    const missingWasm = missingEphemerisFiles(wasmLine);
    let result;
    if (missingNative.length > 0 || missingWasm.length > 0) {
      result = { key: caseItem.kind + "/" + caseItem.id, kind: caseItem.kind, id: caseItem.id, verdict: "ephemeris-blocked", missing: Array.from(new Set(missingNative.concat(missingWasm))) };
    } else {
      result = classifyCase(caseItem, nativeLine, wasmLine, tolerances, baseline);
      if (result.verdict !== "equal" && result.verdict !== "ephemeris-blocked") {
        result.firstDifference = firstDifference(nativeLine, wasmLine);
      }
    }
    results.push(result);
  }

  // --write-baseline：把「结构性 + 有合法铰链」的用例派生为边界例登记（其余结构差异仍是 L1 硬红，不会被写进基线）。
  let derivedExceptions = [];
  if (options.writeBaseline) {
    for (const result of results) {
      if (result.verdict !== "l1") continue;
      const exception = deriveBoundaryException(result, tolerances);
      if (exception === null) continue;
      result.verdict = "boundary";
      result.exception = exception;
      derivedExceptions.push(exception);
    }
  }
  // 计数必须放在派生之后：--write-baseline 时边界例是派生出来的，先计数会把同一例同时记成 L1。
  for (const result of results) countVerdict(perKind, result);

  const pick = (verdict) => results.filter((result) => result.verdict === verdict);
  const equalCases = pick("equal");
  const blockedCases = pick("ephemeris-blocked");
  const boundaryCases = pick("boundary");
  const l1Cases = pick("l1");
  const l2FailCases = pick("l2-fail");
  const isoFailCases = pick("iso-fail");
  const tolerated = results.filter((result) => result.verdict === "l2" || result.verdict === "iso");
  const isoCases = results.filter((result) => result.diffs !== undefined && result.diffs.iso.length > 0);
  const numericCases = results.filter((result) => result.diffs !== undefined && result.diffs.numeric.length > 0);

  let maxAbsolute = 0;
  let maxRelative = 0;
  let maxIsoDelta = 0;
  for (const result of results) {
    if (result.verdict === "boundary" || result.diffs === undefined) continue;
    for (const diff of result.diffs.numeric) {
      if (diff.abs > maxAbsolute) maxAbsolute = diff.abs;
      if (diff.rel > maxRelative) maxRelative = diff.rel;
    }
    for (const diff of result.diffs.iso) {
      if (diff.deltaSeconds > maxIsoDelta) maxIsoDelta = diff.deltaSeconds;
    }
  }

  const observedKinds = Array.from(new Set(results.map((result) => result.kind))).sort();
  const fullyEqualKinds = observedKinds.filter((kind) => perKind[kind].total > 0 && perKind[kind].equal === perKind[kind].total);

  // ---- 负例探针：比较器必须能抓到差异 ----
  const negative = { crossDistinct: { checked: 0, ok: 0 }, tamper: null, nowSensitive: null };
  for (let index = 0; index + 1 < nativeLines.length && negative.crossDistinct.checked < 5; index += 1) {
    negative.crossDistinct.checked += 1;
    if (nativeLines[index] !== nativeLines[index + 1]) negative.crossDistinct.ok += 1;
  }
  const tamperedRequest = tamper(cases[0].request);
  const tamperedWasm = bridge.calculate(tamperedRequest);
  negative.tamper = { requestChanged: tamperedRequest !== cases[0].request, responseChanged: tamperedWasm !== wasmLines[0] };
  bridge.setNow(SHIFTED_NOW);
  const shiftedWasm = bridge.calculate(cases[0].request);
  bridge.setNow(PINNED_NOW);
  negative.nowSensitive = { changed: shiftedWasm !== wasmLines[0] };

  // ---- 新鲜度：rust/ 源文件必须比两个产物都旧 ----
  const newestSource = newestSourceMtime();
  const olderArtifact = Math.min(fileMtime(nativeRun.path), fileMtime(options.wasm));
  const freshness = {
    newestSource: new Date(newestSource).toISOString(),
    olderArtifact: new Date(olderArtifact).toISOString(),
    stale: newestSource > olderArtifact,
  };

  // ---- 与冻结基线比对（写基线时刚写入的集合自然一致） ----
  if (options.writeBaseline) {
    baseline = {
      version: 1,
      generatedAt: new Date().toISOString(),
      policyDoc: "docs/parity/2026-10-23-cross-target-precision-policy.md",
      note: "冻结基线：任何新增容忍差异 / 新增 ISO 差异 / L3 kind 减少都判红；改善（集合变小、L3 变大）只告警，需要 --write-baseline 重钉。禁止用命令行开关放行。",
      tolerances,
      measured: {
        cases: results.length,
        byteEqual: equalCases.length,
        numericCases: numericCases.length,
        isoCases: isoCases.length,
        toleratedCases: tolerated.length,
        boundaryCases: boundaryCases.length,
        numericMaxAbsolute: maxAbsolute,
        numericMaxRelative: maxRelative,
        isoMaxDeltaSeconds: maxIsoDelta,
      },
      l3Kinds: fullyEqualKinds,
      differingCases: tolerated.map((result) => result.key).sort(),
      isoCases: isoCases.map((result) => result.key).sort(),
      boundaryExceptions: derivedExceptions,
    };
    writeFileSync(BASELINE_PATH, JSON.stringify(baseline, null, 2) + "\n");
  }
  const baselineDiff = {
    path: BASELINE_PATH,
    written: options.writeBaseline,
    l3Kinds: baseline.l3Kinds.length,
    differingCases: baseline.differingCases.length,
    isoCases: baseline.isoCases.length,
    boundaryExceptions: baseline.boundaryExceptions.length,
  };

  const failures = [];
  const warnings = [];
  const baselineDiffering = new Set(baseline.differingCases);
  const baselineIso = new Set(baseline.isoCases);
  const baselineL3 = new Set(baseline.l3Kinds);
  const observedDiffering = tolerated.map((result) => result.key).sort();
  const observedIso = isoCases.map((result) => result.key).sort();
  const newDifferent = observedDiffering.filter((key) => !baselineDiffering.has(key));
  const removedDifferent = baseline.differingCases.filter((key) => !observedDiffering.includes(key) && results.some((result) => result.key === key));
  const newIso = observedIso.filter((key) => !baselineIso.has(key));
  const removedIso = baseline.isoCases.filter((key) => !observedIso.includes(key) && results.some((result) => result.key === key));
  const l3Shrink = baseline.l3Kinds.filter((kind) => observedKinds.includes(kind) && !fullyEqualKinds.includes(kind));
  const l3Grow = fullyEqualKinds.filter((kind) => !baselineL3.has(kind));
  const boundaryViolations = l1Cases.filter((result) => result.exception === undefined).map((result) => result.key);
  const boundaryObsolete = baseline.boundaryExceptions.map((item) => item.case).filter((key) => results.some((result) => result.key === key && result.verdict !== "boundary"));

  if (blockedCases.length > 0) failures.push("星历阻塞 " + blockedCases.length + " 例（缺文件：" + Array.from(new Set(blockedCases.reduce((all, item) => all.concat(item.missing), []))).join(", ") + "）");
  if (l1Cases.length > 0) failures.push("L1 结构差异 " + l1Cases.length + " 例：" + l1Cases.slice(0, 6).map((result) => result.key + "（" + (result.violations || []).join("；") + "）").join(" / "));
  if (l2FailCases.length > 0) failures.push("L2 数值超界 " + l2FailCases.length + " 例：" + l2FailCases.slice(0, 6).map((result) => result.key).join(", "));
  if (isoFailCases.length > 0) failures.push("ISO 时标超界 " + isoFailCases.length + " 例：" + isoFailCases.slice(0, 6).map((result) => result.key).join(", "));
  if (newDifferent.length > 0) failures.push("新增未登记的容忍差异例 " + newDifferent.length + " 例：" + newDifferent.slice(0, 8).join(", ") + "（修实现或改基线并 review）");
  if (newIso.length > 0) failures.push("新增未登记的 ISO 差异例 " + newIso.length + " 例：" + newIso.slice(0, 8).join(", "));
  if (l3Shrink.length > 0) failures.push("L3 逐字节 kind 减少：" + l3Shrink.join(", "));
  if (boundaryViolations.length > 0) failures.push("边界例校验失败：" + boundaryViolations.slice(0, 6).join(", "));
  if (equalCases.length < options.minCases) failures.push("逐字节相等 " + equalCases.length + " 例 < --min-cases " + options.minCases);
  if (negative.crossDistinct.ok < negative.crossDistinct.checked) failures.push("负例失败：跨例响应有相等（比较器可能没在比较）");
  if (negative.tamper === null || negative.tamper.responseChanged !== true) failures.push("负例失败：篡改请求后响应没有变化");
  if (negative.nowSensitive === null || negative.nowSensitive.changed !== true) failures.push("负例失败：换 now 后响应没有变化");
  if (freshness.stale) failures.push("产物过期（rust/ 源 mtime > 产物 mtime，判定口径见文件头 §6）：先重建再对拍 —— cargo build --offline --profile abi -p xuanyu-core-abi --example dump_native && node scripts/abi/build-wasm.mjs");

  if (removedDifferent.length > 0) warnings.push("容忍差异例减少 " + removedDifferent.length + " 例（改善）：" + removedDifferent.slice(0, 6).join(", ") + "，可 --write-baseline 重钉");
  if (removedIso.length > 0) warnings.push("ISO 差异例减少 " + removedIso.length + " 例（改善）：" + removedIso.slice(0, 6).join(", "));
  if (l3Grow.length > 0) warnings.push("L3 新增逐字节 kind " + l3Grow.length + " 个（改善）：" + l3Grow.join(", ") + "，可 --write-baseline 重钉");
  if (boundaryObsolete.length > 0) warnings.push("边界例已不再翻转（改善）：" + boundaryObsolete.join(", ") + "，可从基线删除");

  const report = {
    generatedAt: new Date().toISOString(),
    policy: "native 逐字节=唯一真值；wasm L1 结构硬红（仅登记边界例例外）/ L2 abs<=1e-6 OR rel<=1e-8 / ISO |Δ|<=1e-5s / L3 kinds 只增不减；无 --allow-* 开关",
    native: { path: nativeRun.path, via: nativeRun.via, bytes: existsSync(nativeRun.path) ? statSync(nativeRun.path).size : 0 },
    wasm: { path: options.wasm, bytes: wasmInfo.bytes, imports: wasmInfo.imports.length },
    pinnedNow: PINNED_NOW,
    pinnedToday: PINNED_TODAY,
    ephemeris: {
      deliverySet: ephemeris.files.map((file) => ({ name: file.name, size: file.size, sha256: file.sha256 })),
      registered,
      count: ephemerisCount,
      totalBytes: ephemeris.totalBytes,
    },
    freshness,
    cases: results.length,
    kinds: observedKinds.length,
    perKind,
    byteEqual: equalCases.length,
    ephemerisBlocked: blockedCases.length,
    mismatches: l1Cases.length,
    l1: { count: l1Cases.length, cases: l1Cases.map((result) => ({ case: result.key, violations: result.violations, firstDifference: result.firstDifference })), policy: "结构性差异硬红；只有基线里逐条登记的边界例例外" },
    l2: { count: tolerated.length, cases: tolerated.map((result) => result.key), numericCases: numericCases.length, maxAbsolute, maxRelative, policy: "abs<=1e-6 OR rel<=1e-8（字段自身单位）" },
    iso: { count: isoCases.length, cases: isoCases.map((result) => result.key), maxDeltaSeconds: maxIsoDelta, policy: "按 µs 语义比较 |Δ|<=1e-5s，集合冻结" },
    boundary: { registered: baseline.boundaryExceptions.length, observed: boundaryCases.length, exceptions: boundaryCases.map((result) => result.key) },
    l3: { kinds: fullyEqualKinds, caseCount: equalCases.length, shrink: l3Shrink, grow: l3Grow },
    negative,
    baseline: baselineDiff,
    gate: { failures, warnings },
    verdict: failures.length === 0 ? "PASS" : "FAIL",
  };
  writeFileSync(join(ARTIFACTS, "report.json"), JSON.stringify(report, null, 2) + "\n");

  // ---- 打印 ----
  console.log("[abi-parity] 政策   L1 结构硬红（仅登记边界例例外）· L2 abs<=" + tolerances.numericAbsolute + " OR rel<=" + tolerances.numericRelative + " · ISO |Δ|<=" + tolerances.isoInstantSeconds + "s · L3 只增不减");
  console.log("[abi-parity] native " + nativeRun.path + "（" + nativeRun.via + "，0 字节说明未统计）");
  console.log("[abi-parity] wasm   " + options.wasm + "（" + wasmInfo.bytes + " B，imports " + wasmInfo.imports.length + "）");
  console.log("[abi-parity] 星历   " + ephemeris.files.length + " 文件 " + ephemeris.totalBytes + " B 全部注册（xuanyu_ephemeris_count=" + ephemerisCount + "）");
  console.log("[abi-parity] 用例   " + results.length + " 例 / " + observedKinds.length + " kinds（--per-kind " + options.perKind + (options.limit > 0 ? "，--limit " + options.limit : "") + "）");
  console.log("[abi-parity] 判定   逐字节 " + equalCases.length + " · 星历阻塞 " + blockedCases.length + " · 边界例 " + boundaryCases.length + " · L2 容忍 " + tolerated.length + "（含 ISO " + isoCases.length + "）" + " · L1 " + l1Cases.length + " · L2 超界 " + l2FailCases.length + " · ISO 超界 " + isoFailCases.length);
  console.log("[abi-parity] 包络   数值 abs<=" + maxAbsolute + " / rel<=" + maxRelative + "（边界例不计）；ISO Δ<=" + maxIsoDelta + "s");
  const changedKinds = observedKinds.filter((kind) => perKind[kind].equal !== perKind[kind].total);
  for (const kind of changedKinds) {
    const bucket = perKind[kind];
    console.log("[abi-parity]   " + kind.padEnd(14) + " 总 " + bucket.total + " 逐字节 " + bucket.equal + " 阻塞 " + bucket.blocked + " 边界 " + bucket.boundary + " L2 " + bucket.l2 + " ISO " + bucket.iso + " L1 " + bucket.l1);
  }
  const cleanKinds = observedKinds.filter((kind) => perKind[kind].equal === perKind[kind].total);
  if (cleanKinds.length > 0) console.log("[abi-parity] 全逐字节 kind（" + cleanKinds.length + "）：" + cleanKinds.join(", "));
  console.log("[abi-parity] 基线   " + baselineDiff.path + "（L3 " + baselineDiff.l3Kinds + " kinds / 差异例 " + baselineDiff.differingCases + " / ISO " + baselineDiff.isoCases + " / 边界例 " + baselineDiff.boundaryExceptions + (options.writeBaseline ? "，本次已重写" : "") + "）");
  console.log("[abi-parity] 负例   跨例不相等 " + negative.crossDistinct.ok + "/" + negative.crossDistinct.checked + " · 篡改 responseChanged=" + negative.tamper.responseChanged + " · now 敏感=" + negative.nowSensitive.changed);
  console.log("[abi-parity] 新鲜度 stale=" + freshness.stale + "（newestSource " + freshness.newestSource + " / olderArtifact " + freshness.olderArtifact + "）");
  for (const warning of warnings) console.log("[abi-parity] 告警   " + warning);
  for (const failure of failures) console.log("[abi-parity] 失败   " + failure);
  console.log("[abi-parity] 结论   " + report.verdict + (failures.length === 0 ? "（L1/L2/ISO/L3 全过）" : "（" + failures.length + " 项未过）"));

  if (failures.length > 0) process.exit(1);
}

main().catch((error) => {
  console.error("[abi-parity] 运行失败：" + (error && error.stack ? error.stack : String(error)));
  process.exit(2);
});
