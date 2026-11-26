import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { loadEphemerisFiles, loadExtendedEphemerisBundles } from "../../scripts/abi/ephemeris-files.mjs";
import { assertReleaseFile, isReleaseDescription, validateReleaseManifest, WEB_RELEASE_MANIFEST } from "./public-web-manifest.mjs";

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function describeAsset(name, size, digest) {
  return { url: `engine/${digest.slice(0, 24)}-${name}`, size, sha256: digest };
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
  const urls = new Set([assets.wasm.url, ...assets.ephemeris.map(file => file.url), ...bundles.map(file => file.url)]);
  const unexpected = Object.keys(manifest.files).find(name => name.startsWith("engine/") && !urls.has(name));
  if (unexpected) throw new Error("Web 发布清单含有其他计算资源 " + unexpected);

  const wasm = await readAsset(assets.wasm);
  const ephemeris = await Promise.all(assets.ephemeris.map(async file => ({ name: file.name, bytes: await readAsset(file) })));
  const historical = new Map();
  for (const bundle of bundles) {
    const bytes = await readAsset(bundle);
    for (const { name, offset, size } of bundle.files) {
      historical.set(name, bytes.subarray(offset, offset + size));
    }
  }
  return {
    wasm, ephemeris, historical,
    evidence: { webRelease: manifest.version, wasmSha256: assets.wasm.sha256,
      ephemerisFiles: ephemeris.length + bundles.length, manifestSha256: sha256(manifestBytes) },
  };
}

export function browserCalculationBuild(repoRoot, env) {
  if (env.HOROSA_BROWSER_CALCULATION !== "1") return null;

  const output = resolve(repoRoot, process.env.CARGO_TARGET_DIR || "target", "wasm32-unknown-unknown/abi/horosa_core_abi.wasm");
  let bytes;
  try {
    bytes = readFileSync(output);
  } catch (error) {
    throw new Error("浏览器计算引擎缺少构建产物，请先执行 node scripts/abi/build-wasm.mjs", { cause: error });
  }
  const module = new WebAssembly.Module(bytes);
  if (!WebAssembly.Module.exports(module).some(item => item.name === "horosa_browser_request_json")) {
    throw new Error("浏览器计算引擎产物过期，请重新构建");
  }
  const wasm = describeAsset("horosa.wasm", bytes.length, sha256(bytes));
  const engineVersion = `wasm+${wasm.sha256.slice(0, 16)}`;
  const catalog = readFileSync(resolve(repoRoot, "rust/horosa-service/data/modules.json"));
  const catalogVersion = sha256(catalog).slice(0, 16);
  const baseFiles = loadEphemerisFiles({ repoRoot }).files;
  const ephemeris = baseFiles.map(({ name, size, sha256 }) => ({ name, ...describeAsset(name, size, sha256) }));
  const historical = loadExtendedEphemerisBundles({ repoRoot });
  const bundles = historical.bundles.map(({ group, bytes, files }) => ({
    ...describeAsset(`extended-ephemeris-${group}.bin`, bytes.length, sha256(bytes)),
    files,
  }));
  const legacy = {
    ...describeAsset("extended-ephemeris.bin", historical.legacy.size, historical.legacy.sha256),
    files: historical.legacy.files,
  };
  const extendedEphemeris = { bundles, legacy };
  const sourceUrl = env.HOROSA_BROWSER_SOURCE_URL || undefined;
  if (sourceUrl && !/^source\/horosa-[0-9a-f]{12,40}-source\.tar\.gz$/.test(sourceUrl)) {
    throw new Error("对应源码包地址必须是当前网页版下的发行文件");
  }
  let sourceFile;
  if (env.HOROSA_BROWSER_SOURCE_SIZE || env.HOROSA_BROWSER_SOURCE_SHA256) {
    sourceFile = { size: Number(env.HOROSA_BROWSER_SOURCE_SIZE), sha256: env.HOROSA_BROWSER_SOURCE_SHA256 };
    if (!sourceUrl || !isReleaseDescription(sourceFile)) throw new Error("公网对应源码文件的摘要或长度无效");
  }

  const emitted = [
    { url: wasm.url, bytes },
    ...ephemeris.map((file, index) => ({ url: file.url, bytes: baseFiles[index].bytes })),
    ...bundles.map((bundle, index) => ({ url: bundle.url, bytes: historical.bundles[index].bytes })),
  ];
  return {
    assets: { wasm, ephemeris, extendedEphemeris, engineVersion, catalogVersion, sourceUrl },
    sourceFile,
    files: emitted.map(file => file.url),
    legacyFiles: [wasm.url, ...ephemeris.map(file => file.url), legacy.url],
    plugin: {
      name: "horosa-browser-calculation-assets",
      apply: "build",
      buildStart() {
        for (const file of emitted) {
          this.emitFile({ type: "asset", fileName: file.url, source: file.bytes });
        }
      },
    },
  };
}
