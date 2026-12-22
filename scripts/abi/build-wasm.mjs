#!/usr/bin/env node
// 构建 wasm32-unknown-unknown 的计算核心产物（task-72 P1）。
//
// 为什么分两步：swisseph 的 9 个 .c 文件由 cc-rs 在 build.rs 里用 emcc 编译，
// 但 rust-lld 直接链接 wasm32-unknown-unknown 时会缺 35 个 libc 符号
// （fopen/malloc/getenv/__errno_location ...）。因此先只产 staticlib，
// 再交给 emcc 统一链接 emscripten libc 与 standalonewasm crt。
//
// 用法：
//   node scripts/abi/build-wasm.mjs              # 完整构建（约 3-4 分钟）
//   node scripts/abi/build-wasm.mjs --skip-cargo # 只重跑 emcc 链接
// 环境变量：
//   EMCC  覆盖 emcc 路径（Windows 默认使用 C:/emsdk 中的 SDK）
//   CARGO 覆盖 cargo 路径（默认 cargo）
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, renameSync, rmdirSync, unlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";
import { describeEphemerisFiles, loadEphemerisFiles } from "./ephemeris-files.mjs";
import { loadDataPackBundles } from "./data-packs.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../..");
const TARGET_DIR = resolve(REPO, process.env.CARGO_TARGET_DIR || "target", "wasm32-unknown-unknown/abi");
const STATICLIB = join(TARGET_DIR, "libxuanyu_core_abi.a");
const WASM = join(TARGET_DIR, "xuanyu_core_abi.wasm");
const EMCC = process.env.EMCC ?? (process.platform === "win32" ? "C:/emsdk/upstream/emscripten/emcc.bat" : "emcc");
const WASM_OPT = process.env.WASM_OPT ?? (process.platform === "win32" ? "C:/emsdk/upstream/bin/wasm-opt.exe" : "wasm-opt");
const CARGO = process.env.CARGO ?? "cargo";
const ABI_FUNCTIONS = [
  "xuanyu_abi_version",
  "xuanyu_alloc",
  "xuanyu_set_now_rfc3339",
  "xuanyu_calculate_json",
  "xuanyu_browser_request_json",
  "xuanyu_free_string",
  "xuanyu_free_buffer",
  "xuanyu_ephemeris_add",
  "xuanyu_ephemeris_count",
  "xuanyu_data_pack_add",
];

export function linkStandaloneWasm({
  compiler, staticLibrary, wasm, cwd, requiredFunctions = ABI_FUNCTIONS,
  platform = process.platform, env = process.env, run = spawnSync,
  wasmOpt = run === spawnSync ? WASM_OPT : undefined,
  reportDiagnostic = message => process.stderr.write(message),
}) {
  let executable = compiler;
  let prefix = [];
  let compilerEnv = env;
  if (platform === "win32" && /\.(?:bat|cmd)$/i.test(compiler)) {
    // Invoke the SDK's Python entry directly so paths and compiler flags remain separate arguments.
    const script = resolve(cwd, compiler.replace(/\.(?:bat|cmd)$/i, ".py"));
    if (!existsSync(script)) throw new Error("Windows 请指定 Emscripten SDK 的 emcc.bat 或可直接运行的编译器");
    executable = env.EMSDK_PYTHON || "python.exe";
    prefix = ["-E", script];
    compilerEnv = { ...env, _PYTHON_SYSCONFIGDATA_NAME: undefined };
  }

  const staging = mkdtempSync(join(dirname(wasm), ".wasm-link-"));
  const winmath = join(REPO, "rust/xuanyu-ephe/native/winmath");
  const candidate = join(staging, "xuanyu_core_abi.wasm");
  const optimized = join(staging, "xuanyu_core_abi.opt.wasm");
  const useExternalWasmOpt = Boolean(wasmOpt && (wasmOpt === "wasm-opt" || existsSync(wasmOpt)));
  try {
    const result = run(executable, [
      ...prefix, "-Oz", "-fno-fast-math", "-ffp-contract=off", staticLibrary,
      // Swiss C and Rust's scalar math both resolve these symbols at final link.
      ...["trig.c", "inverse.c", "exp.c", "log.c", "wasm_link.c"].map(name => join(winmath, name)),
      ...["sin", "cos", "tan", "atan", "atan2", "asin", "acos", "exp", "log"].map(name => "-Wl,--wrap=" + name),
      // The JSON host decoder needs more than the default 64 KiB to reach
      // serde_json's recursion guard on deeply nested calculation requests.
      "-o", candidate, "--no-entry", "-sSTANDALONE_WASM=1", "-sALLOW_MEMORY_GROWTH=1", "-sSTACK_SIZE=524288",
      "-sEXPORTED_FUNCTIONS=" + requiredFunctions.map(name => "_" + name).join(","),
      "-sERROR_ON_UNDEFINED_SYMBOLS=1",
    ], { cwd, env: compilerEnv, encoding: "utf8", stdio: ["ignore", "inherit", "pipe"], shell: false });
    const diagnostics = result.stderr ?? "";
    let unoptimized = result.status === 1 &&
      /^Unknown option '--enable-bulk-memory-opt'\r?$/m.test(diagnostics) &&
      /^emcc: error: .*wasm-opt.*--enable-bulk-memory-opt.* failed \(returned 1\)\r?$/m.test(diagnostics);
    if (diagnostics && !(unoptimized && useExternalWasmOpt)) reportDiagnostic(diagnostics);
    if (result.error || (result.status !== 0 && !unoptimized)) {
      throw new Error("emcc 链接失败" + (result.status === null ? "" : "，退出码 " + result.status), { cause: result.error });
    }
    if (!existsSync(candidate)) throw new Error("emcc 输出缺少 WebAssembly");
    let finalCandidate = candidate;
    if (useExternalWasmOpt) {
      const optRun = run(wasmOpt, [
        "-Oz",
        "--enable-bulk-memory",
        "--enable-sign-ext",
        "--enable-mutable-globals",
        "--enable-nontrapping-float-to-int",
        "--enable-multivalue",
        "--enable-reference-types",
        "--strip-debug",
        "--strip-producers",
        candidate,
        "-o",
        optimized,
      ], { cwd, env: compilerEnv, encoding: "utf8", stdio: ["ignore", "inherit", "pipe"], shell: false });
      if (optRun.stderr) reportDiagnostic(optRun.stderr);
      if (!optRun.error && optRun.status === 0 && existsSync(optimized)) {
        finalCandidate = optimized;
        unoptimized = false;
      } else {
        unoptimized = true;
      }
    }
    const content = readFileSync(finalCandidate);
    let module;
    try {
      module = new WebAssembly.Module(content);
    } catch (error) {
      throw new Error("emcc 输出为无效 WebAssembly", { cause: error });
    }
    const exportKinds = new Map(WebAssembly.Module.exports(module).map(({ name, kind }) => [name, kind]));
    const missing = requiredFunctions.filter(name => exportKinds.get(name) !== "function");
    if (exportKinds.get("memory") !== "memory") missing.push("memory");
    if (missing.length) throw new Error("WebAssembly 缺少导出 " + missing.join(", "));
    renameSync(finalCandidate, wasm);
    return { bytes: content.byteLength, sha256: createHash("sha256").update(content).digest("hex"), unoptimized };
  } finally {
    if (existsSync(candidate)) unlinkSync(candidate);
    if (existsSync(optimized)) unlinkSync(optimized);
    rmdirSync(staging);
  }
}

function buildWasm() {
  const ephemeris = loadEphemerisFiles();
  if (!process.argv.includes("--skip-cargo")) {
    console.log("[build-wasm] 1/2 cargo rustc --target wasm32-unknown-unknown --profile abi (opt-level=z, panic=abort) --crate-type staticlib");
    const cargo = spawnSync(
      CARGO,
      [
        "rustc", "--locked", "-p", "xuanyu-core-abi",
        "--target", "wasm32-unknown-unknown", "--profile", "abi",
        "--config", 'profile.abi.opt-level="z"',
        "--config", 'profile.abi.panic="abort"',
        "--crate-type", "staticlib",
      ],
      {
        cwd: REPO, stdio: "inherit",
        env: {
          ...process.env,
          // cc-rs 默认添加的 --target=wasm32-unknown-unknown 无法由 emcc 处理。
          CRATE_CC_NO_DEFAULTS: "1",
          CC_wasm32_unknown_unknown: EMCC,
          AR_wasm32_unknown_unknown: process.env.AR_wasm32_unknown_unknown ??
            (process.platform === "win32" ? "C:/emsdk/upstream/emscripten/emar.bat" : "emar"),
          CFLAGS_wasm32_unknown_unknown: "-Oz -fno-fast-math -ffp-contract=off",
        },
      },
    );
    if (cargo.status !== 0) throw new Error("Rust 静态库构建失败", { cause: cargo.error });
  }
  if (!existsSync(STATICLIB)) throw new Error("缺少静态库 " + STATICLIB + "（首次构建需要 Cargo）");

  console.log("[build-wasm] 2/2 emcc 链接 + wasm-opt -Oz 优化 standalone wasm");
  const result = linkStandaloneWasm({ compiler: EMCC, staticLibrary: STATICLIB, wasm: WASM, cwd: REPO });
  if (result.unoptimized) console.warn("[build-wasm] 当前 Binaryen 不支持后处理选项，已校验未经后处理的模块");
  const wasmBuf = readFileSync(WASM);
  const gzBytes = gzipSync(wasmBuf, { level: 6 }).byteLength;
  const brBytes = brotliCompressSync(wasmBuf, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 5 } }).byteLength;
  const packs = loadDataPackBundles({ repoRoot: REPO });
  console.log("[build-wasm] ok  " + WASM);
  console.log(`[build-wasm] size  ${result.bytes} B (${(result.bytes / 1048576).toFixed(2)} MB) | gzip-6 ${(gzBytes / 1048576).toFixed(2)} MB | br-5 ${(brBytes / 1048576).toFixed(2)} MB`);
  console.log("[build-wasm] sha256  " + result.sha256);
  console.log("[build-wasm] 外部数据包 " + packs.map(p => `${p.id}=${(p.size / 1048576).toFixed(2)}MB`).join(", "));
  console.log("[build-wasm] 星历交付目录 " + ephemeris.dir);
  for (const line of describeEphemerisFiles(ephemeris).split("\n")) console.log("[build-wasm] " + line);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    buildWasm();
  } catch (error) {
    console.error("[build-wasm] " + error.message);
    process.exitCode = 1;
  }
}
