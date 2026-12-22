import { createHash } from "node:crypto";
import { existsSync, readFileSync, watch } from "node:fs";
import { readFile } from "node:fs/promises";
import path, { basename, dirname, join, resolve } from "node:path";
import { loadDataPackBundles } from "../../scripts/abi/data-packs.mjs";
import { loadEphemerisFiles, loadExtendedEphemerisBundles, resolveEphemerisDir } from "../../scripts/abi/ephemeris-files.mjs";
import { buildWasmDeltasForReleaseSync } from "../../scripts/abi/wasm-delta.mjs";
import { assertReleaseFile, isReleaseDescription, validateReleaseManifest, WEB_RELEASE_MANIFEST } from "./public-web-manifest.mjs";

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function describeAsset(name, size, digest) {
  return { url: `engine/${digest.slice(0, 24)}-${name}`, size, sha256: digest };
}

function assetContentType(filename) {
  if (filename.endsWith(".wasm")) return "application/wasm";
  if (filename.endsWith(".txt") || filename.endsWith(".cat")) return "text/plain; charset=utf-8";
  return "application/octet-stream";
}

function wasmOutputPath(repoRoot) {
  return resolve(repoRoot, process.env.CARGO_TARGET_DIR || "target", "wasm32-unknown-unknown/abi/xuanyu_core_abi.wasm");
}

function loadCalculationArtifacts(repoRoot, env, { keepBytesInMemory = true } = {}) {
  const output = wasmOutputPath(repoRoot);
  let bytes;
  try {
    bytes = readFileSync(output);
  } catch (error) {
    throw new Error("浏览器计算引擎缺少构建产物，请先执行 node scripts/abi/build-wasm.mjs", { cause: error });
  }
  const module = new WebAssembly.Module(bytes);
  if (!WebAssembly.Module.exports(module).some(item => item.name === "xuanyu_browser_request_json")) {
    throw new Error("浏览器计算引擎产物过期，请重新构建");
  }
  const baseWasm = describeAsset("xuanyu.wasm", bytes.length, sha256(bytes));
  const rawDeltaBases = (env.XUANYU_WASM_DELTA_BASES ?? process.env.XUANYU_WASM_DELTA_BASES ?? "").trim();
  const basePaths = rawDeltaBases
    ? rawDeltaBases.split(new RegExp(`[${path.delimiter === ";" ? ";," : ":,"}]`)).map(item => item.trim()).filter(Boolean)
    : [];
  const builtDeltas = basePaths.length > 0
    ? buildWasmDeltasForReleaseSync({ targetBytes: bytes, basePaths })
    : [];
  const wasm = builtDeltas.length > 0
    ? {
        ...baseWasm,
        deltas: builtDeltas.map(({ fromSha256, fromSize, url, size, sha256: deltaSha }) => ({
          fromSha256,
          fromSize,
          url,
          size,
          sha256: deltaSha,
        })),
      }
    : baseWasm;
  const engineVersion = `wasm+${wasm.sha256.slice(0, 16)}`;
  const catalogPath = resolve(repoRoot, "rust/xuanyu-service/data/modules.json");
  const catalog = readFileSync(catalogPath);
  const catalogVersion = sha256(catalog).slice(0, 16);
  const epheEnv = { ...process.env, ...env };
  const ephemerisDir = resolveEphemerisDir({ repoRoot, env: epheEnv });
  const baseFiles = loadEphemerisFiles({ repoRoot, env: epheEnv }).files;
  const ephemeris = baseFiles.map(({ name, size, sha256: digest }) => ({ name, ...describeAsset(name, size, digest) }));
  const historical = loadExtendedEphemerisBundles({ repoRoot, env: epheEnv });
  const bundles = historical.bundles.map(({ group, bytes: bundleBytes, files }) => ({
    ...describeAsset(`extended-ephemeris-${group}.bin`, bundleBytes.length, sha256(bundleBytes)),
    files,
  }));
  const legacy = {
    ...describeAsset("extended-ephemeris.bin", historical.legacy.size, historical.legacy.sha256),
    files: historical.legacy.files,
  };
  const extendedEphemeris = { bundles, legacy };
  const rawDataPacks = loadDataPackBundles({ repoRoot, optional: true });
  const dataPacks = rawDataPacks.map(({ id, size, sha256: digest, files: packFiles }) => ({
    id,
    ...describeAsset(`datapack-${id}.bin`, size, digest),
    files: packFiles,
  }));
  const sourceUrl = env.XUANYU_BROWSER_SOURCE_URL || undefined;
  if (sourceUrl && !/^source\/xuanyu-[0-9a-f]{12,40}-source\.tar\.gz$/.test(sourceUrl)) {
    throw new Error("对应源码包地址必须是当前网页版下的发行文件");
  }
  let sourceFile;
  if (env.XUANYU_BROWSER_SOURCE_SIZE || env.XUANYU_BROWSER_SOURCE_SHA256) {
    sourceFile = { size: Number(env.XUANYU_BROWSER_SOURCE_SIZE), sha256: env.XUANYU_BROWSER_SOURCE_SHA256 };
    if (!sourceUrl || !isReleaseDescription(sourceFile)) throw new Error("公网对应源码文件的摘要或长度无效");
  }

  const assets = {
    wasm,
    ephemeris,
    extendedEphemeris,
    ...(dataPacks.length > 0 ? { dataPacks } : {}),
    engineVersion,
    catalogVersion,
    sourceUrl,
  };
  const files = [
    wasm.url,
    ...builtDeltas.map(delta => delta.url),
    ...ephemeris.map(file => file.url),
    ...bundles.map(bundle => bundle.url),
    ...dataPacks.map(pack => pack.url),
  ];
  const legacyFiles = [wasm.url, ...ephemeris.map(file => file.url), legacy.url];

  if (keepBytesInMemory) {
    const emitted = [
      { url: wasm.url, bytes },
      ...builtDeltas.map(delta => ({ url: delta.url, bytes: delta.bytes })),
      ...ephemeris.map((file, index) => ({ url: file.url, bytes: baseFiles[index].bytes })),
      ...bundles.map((bundle, index) => ({ url: bundle.url, bytes: historical.bundles[index].bytes })),
      ...dataPacks.map((pack, index) => ({ url: pack.url, bytes: rawDataPacks[index].bytes })),
    ];
    return { assets, sourceFile, files, legacyFiles, emitted };
  }

  // Dev serve mode keeps only tiny descriptors in memory and reads WASM / ephemeris lazily on request.
  const readers = new Map();
  readers.set(wasm.url, {
    size: wasm.size,
    sha256: wasm.sha256,
    contentType: assetContentType("xuanyu.wasm"),
    read: () => readFileSync(output),
  });
  for (const delta of builtDeltas) {
    readers.set(delta.url, {
      size: delta.size,
      sha256: delta.sha256,
      contentType: "application/octet-stream",
      read: () => delta.bytes,
    });
  }
  ephemeris.forEach((file, index) => {
    const filePath = baseFiles[index].path;
    readers.set(file.url, {
      size: file.size,
      sha256: file.sha256,
      contentType: assetContentType(file.name),
      read: () => readFileSync(filePath),
    });
  });
  bundles.forEach((bundle) => {
    const partPaths = bundle.files.map(part => join(ephemerisDir, part.name));
    readers.set(bundle.url, {
      size: bundle.size,
      sha256: bundle.sha256,
      contentType: "application/octet-stream",
      read: () => Buffer.concat(partPaths.map(filePath => readFileSync(filePath))),
    });
  });
  dataPacks.forEach((pack, index) => {
    const sourcePaths = rawDataPacks[index].sources;
    readers.set(pack.url, {
      size: pack.size,
      sha256: pack.sha256,
      contentType: "application/octet-stream",
      read: () => Buffer.concat(sourcePaths.map(filePath => readFileSync(filePath))),
    });
  });
  return { assets, sourceFile, files, legacyFiles, readers, watchTargets: { wasmPath: output, catalogPath } };
}

export function createBrowserCalculationMiddleware(readers, { onStaleAsset } = {}) {
  return function browserCalculationMiddleware(req, res, next) {
    const method = (req.method ?? "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") return next();
    const rawPath = (req.url ?? "").split("?", 1)[0];
    let decoded;
    try {
      decoded = decodeURIComponent(rawPath);
    } catch {
      return next();
    }
    const key = decoded.replace(/^\/+/, "");
    const entry = readers.get(key);
    if (!entry) return next();
    const headers = {
      "Content-Type": entry.contentType,
      "Content-Length": String(entry.size),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    };
    if (method === "HEAD") {
      res.writeHead(200, headers);
      res.end();
      return;
    }
    try {
      const payload = entry.read();
      if (payload.length !== entry.size || (entry.sha256 && sha256(payload) !== entry.sha256)) {
        onStaleAsset?.(key);
        res.writeHead(503, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
        res.end(JSON.stringify({
          code: "BROWSER_CALCULATION_ASSET_STALE",
          message: "本地计算引擎已更新，正在刷新页面资源，请稍后重试。",
        }));
        return;
      }
      res.writeHead(200, { ...headers, "Content-Length": String(payload.length) });
      res.end(payload);
    } catch (error) {
      res.writeHead(503, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(JSON.stringify({
        code: "BROWSER_CALCULATION_ASSET_READ_FAILED",
        message: error instanceof Error ? error.message : String(error),
      }));
    }
  };
}

export async function readPackagedCalculation(releaseRoot, assets) {
  const manifestBytes = await readFile(resolve(releaseRoot, WEB_RELEASE_MANIFEST));
  const manifest = validateReleaseManifest(JSON.parse(manifestBytes));
  const readAsset = async ({ url, size, sha256 }) => {
    const entry = manifest.files[url];
    if (!url.startsWith("engine/") || !entry || entry.size !== size || entry.sha256 !== sha256) {
      throw new Error("计算资源与 Web 发布清单不一致 " + url);
    }
    const content = await readFile(resolve(releaseRoot, url));
    assertReleaseFile(url, content, entry);
    return content;
  };

  const bundles = assets.extendedEphemeris?.bundles ?? [];
  const dataPacksList = assets.dataPacks ?? [];
  const deltas = assets.wasm.deltas ?? [];
  const urls = new Set([
    assets.wasm.url,
    ...deltas.map(delta => delta.url),
    ...assets.ephemeris.map(file => file.url),
    ...bundles.map(file => file.url),
    ...dataPacksList.map(pack => pack.url),
  ]);
  const unexpected = Object.keys(manifest.files).find(name => name.startsWith("engine/") && !urls.has(name));
  if (unexpected) throw new Error("Web 发布清单含有其他计算资源 " + unexpected);

  const wasm = await readAsset(assets.wasm);
  for (const delta of deltas) await readAsset(delta);
  const ephemeris = await Promise.all(assets.ephemeris.map(async file => ({ name: file.name, bytes: await readAsset(file) })));
  const historical = new Map();
  for (const bundle of bundles) {
    const bytes = await readAsset(bundle);
    for (const { name, offset, size } of bundle.files) {
      historical.set(name, bytes.subarray(offset, offset + size));
    }
  }
  const dataPacks = new Map();
  for (const pack of dataPacksList) {
    const bytes = await readAsset(pack);
    dataPacks.set(pack.id, pack.files.map(({ name, offset, size }) => ({
      name,
      bytes: bytes.subarray(offset, offset + size),
    })));
  }
  return {
    wasm, ephemeris, historical, dataPacks,
    evidence: { webRelease: manifest.version, wasmSha256: assets.wasm.sha256,
      ephemerisFiles: ephemeris.length + bundles.length, manifestSha256: sha256(manifestBytes) },
  };
}

export function browserCalculationBuild(repoRoot, env) {
  if (env.XUANYU_BROWSER_CALCULATION !== "1") return null;
  const { assets, sourceFile, files, legacyFiles, emitted } = loadCalculationArtifacts(repoRoot, env, { keepBytesInMemory: true });
  return {
    assets,
    sourceFile,
    files,
    legacyFiles,
    plugin: {
      name: "xuanyu-browser-calculation-assets",
      apply: "build",
      buildStart() {
        for (const file of emitted) {
          this.emitFile({ type: "asset", fileName: file.url, source: file.bytes });
        }
      },
    },
  };
}

/**
 * Dev-server mirror of `browserCalculationBuild`: injects the exact same
 * `__XUANYU_BROWSER_CALCULATION__` asset manifest and serves `engine/*`
 * (WASM + ephemeris + historical bundles) lazily via Vite middleware so
 * local `vite dev` matches the public Web release topology 1:1.
 */
export function browserCalculationDev(repoRoot, env = {}, { auto = false } = {}) {
  const rawFlag = (env.XUANYU_BROWSER_CALCULATION ?? "").trim();
  if (rawFlag === "0") return null;
  if (rawFlag !== "1" && !auto) return null;

  const output = wasmOutputPath(repoRoot);
  if (!existsSync(output)) {
    if (rawFlag === "1") {
      throw new Error("浏览器计算引擎缺少构建产物，请先执行 node scripts/abi/build-wasm.mjs");
    }
    return null;
  }

  let loaded;
  try {
    loaded = loadCalculationArtifacts(repoRoot, env, { keepBytesInMemory: false });
  } catch (error) {
    if (rawFlag === "1") throw error;
    return null;
  }

  const { assets, sourceFile, files, legacyFiles, readers, watchTargets } = loaded;
  let triggerRestart = null;
  const middleware = createBrowserCalculationMiddleware(readers, {
    onStaleAsset: (key) => triggerRestart?.(`asset-mismatch:${key}`, true),
  });
  return {
    assets,
    sourceFile,
    files,
    legacyFiles,
    middleware,
    plugin: {
      name: "xuanyu-browser-calculation-dev",
      apply: "serve",
      configureServer(server) {
        server.config.logger.info(
          `[xuanyu] Browser WASM calculation enabled in dev (${assets.engineVersion}, ${assets.ephemeris.length} core + ${assets.extendedEphemeris.bundles.length} history bundles)`,
        );
        server.middlewares.use(middleware);

        const watchers = [];
        let debounceTimer = null;
        let pendingForce = false;
        let restarting = false;

        const closeWatchers = () => {
          if (debounceTimer) {
            clearTimeout(debounceTimer);
            debounceTimer = null;
          }
          pendingForce = false;
          for (const w of watchers) {
            try {
              w.close();
            } catch {
              /* ignore */
            }
          }
          watchers.length = 0;
        };

        const artifactChangedAndReady = (force) => {
          try {
            const wasmBytes = readFileSync(watchTargets.wasmPath);
            const nextWasmSha = sha256(wasmBytes);
            const catalogChanged = existsSync(watchTargets.catalogPath)
              && sha256(readFileSync(watchTargets.catalogPath)).slice(0, 16) !== assets.catalogVersion;
            const wasmChanged = nextWasmSha !== assets.wasm.sha256;
            if (!force && !wasmChanged && !catalogChanged) return false;
            if (wasmChanged) {
              const mod = new WebAssembly.Module(wasmBytes);
              if (!WebAssembly.Module.exports(mod).some(item => item.name === "xuanyu_browser_request_json")) {
                return false;
              }
            }
            return true;
          } catch {
            return false;
          }
        };

        const scheduleRestart = (reason, force = false) => {
          if (restarting || typeof server.restart !== "function") return;
          if (!force && pendingForce) return;
          if (debounceTimer) clearTimeout(debounceTimer);
          pendingForce = force;
          debounceTimer = setTimeout(() => {
            debounceTimer = null;
            pendingForce = false;
            if (restarting || !artifactChangedAndReady(force)) return;
            restarting = true;
            closeWatchers();
            server.config.logger.info(
              `[xuanyu] Browser calculation artifact updated (${reason}), restarting Vite dev server to refresh WASM manifest...`,
            );
            void server.restart();
          }, force ? 50 : 300);
          debounceTimer.unref?.();
        };

        triggerRestart = scheduleRestart;

        const watchFileByDir = (filePath, label) => {
          const dir = dirname(filePath);
          const targetName = basename(filePath).toLowerCase();
          if (!existsSync(dir)) return;
          try {
            const watcher = watch(dir, (_eventType, filename) => {
              if (!filename || basename(String(filename).replaceAll("\\", "/")).toLowerCase() === targetName) {
                scheduleRestart(label, false);
              }
            });
            watcher.on?.("error", () => {});
            watchers.push(watcher);
          } catch {
            /* non-fatal: middleware staleness guard still triggers restart on request */
          }
        };

        watchFileByDir(watchTargets.wasmPath, "xuanyu_core_abi.wasm");
        watchFileByDir(watchTargets.catalogPath, "modules.json");
        server.httpServer?.once("close", closeWatchers);
      },
    },
  };
}
