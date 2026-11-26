import { createHash } from "node:crypto";

export const WEB_RELEASE_MANIFEST = "release-manifest.json";
export const ASTRODATA_PAGE = "astrodata/index.html";

export function describeReleaseFile(content) {
  return {
    size: typeof content === "string" ? Buffer.byteLength(content) : content.byteLength,
    sha256: createHash("sha256").update(content).digest("hex"),
  };
}

export function publicAssetPath(name) {
  return typeof name === "string" && name.length <= 512 &&
    name.split("/").every(part => /^[-_A-Za-z0-9][A-Za-z0-9._-]*$/.test(part) && !part.endsWith(".")) &&
    !/^astrodata\/astrodata-aa\.sqlite(?:[.-]|$)/i.test(name);
}

export function isReleaseDescription(file) {
  return Number.isSafeInteger(file?.size) && file.size > 0 &&
    typeof file.sha256 === "string" && /^[a-f0-9]{64}$/.test(file.sha256);
}

export function releaseVersion(files, source, workerTemplate) {
  const digest = createHash("sha256");
  digest.update(JSON.stringify([source, workerTemplate, Object.entries(files).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)]));
  return digest.digest("hex").slice(0, 24);
}

export function astrodataControlPaths(html) {
  return ["js", "css"].map(extension => {
    const attribute = extension === "js" ? "src" : "href";
    const pattern = new RegExp(`\\b${attribute}="(controls-[a-f0-9]{24})\\.${extension}"`, "g");
    const references = Array.from(html.matchAll(pattern));
    if (references.length !== 1 || html.includes(`${attribute}="controls.${extension}"`)) {
      throw new Error(`名人库 HTML 必须引用唯一的内容寻址 ${extension.toUpperCase()} 文件`);
    }
    return `astrodata/${references[0][1]}.${extension}`;
  });
}

export function validateReleaseManifest(manifest) {
  const sourceName = manifest?.sourceFile === undefined
    ? /^source\/horosa-[a-f0-9]{12,40}-source\.tar\.gz$/
    : /^source\/horosa-[a-f0-9]{40}-source\.tar\.gz$/;
  if (manifest?.schema !== 1 || typeof manifest.version !== "string" || !/^[a-f0-9]{24}$/.test(manifest.version) ||
      typeof manifest.source !== "string" || !sourceName.test(manifest.source) ||
      (manifest.sourceFile !== undefined && !isReleaseDescription(manifest.sourceFile)) ||
      !manifest.files || typeof manifest.files !== "object" || Array.isArray(manifest.files)) {
    throw new Error("公网发布文件清单格式无效");
  }
  for (const [name, file] of Object.entries(manifest.files)) {
    if (!publicAssetPath(name) || name === WEB_RELEASE_MANIFEST || name.startsWith("source/") ||
        !isReleaseDescription(file)) {
      throw new Error(`公网发布文件清单包含无效文件 ${name}`);
    }
  }
  for (const name of ["index.html", "sw.js", "version.json", ASTRODATA_PAGE, "astrodata/vendor/sql-wasm.wasm"]) {
    if (!Object.hasOwn(manifest.files, name)) throw new Error(`公网发布文件清单缺少 ${name}`);
  }
  const files = Object.keys(manifest.files);
  if (!files.some(name => /^engine\/[a-f0-9]{24}-horosa\.wasm$/.test(name)) ||
      !files.some(name => /^assets\/.+\.js$/.test(name)) || !files.some(name => /^assets\/.+\.css$/.test(name))) {
    throw new Error("公网发布文件清单缺少 WASM、JS 或 CSS");
  }
  return manifest;
}

export function assertReleaseFile(name, content, expected) {
  const actual = describeReleaseFile(content);
  if (!expected || actual.size !== expected.size || actual.sha256 !== expected.sha256) {
    throw new Error(`公网发布文件与清单不一致 ${name}`);
  }
}
