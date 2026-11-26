import { execFile } from "node:child_process";
import { lstat, readFile, readdir, writeFile } from "node:fs/promises";
import { get } from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import {
  ASTRODATA_PAGE, WEB_RELEASE_MANIFEST, assertReleaseFile,
  astrodataControlPaths, describeReleaseFile, isReleaseDescription, validateReleaseManifest,
} from "../../web/scripts/public-web-manifest.mjs";
import { WEB_RELEASE_FILE, webReleaseStamp } from "../../web/src/platform/webRelease.ts";
import { PUBLIC_SITE_ORIGIN, SITE_RELEASE_MANIFEST, checkSiteOutputs } from "./site-release.mjs";

const WEB_ROOT = fileURLToPath(new URL("../../web/dist/", import.meta.url));
export const SITE_ROOT = fileURLToPath(new URL("../../site/dist/", import.meta.url));
const JSON_MIME = /^application\/json\b/i;
const FRESH_METADATA = new Set([WEB_RELEASE_FILE, WEB_RELEASE_MANIFEST, SITE_RELEASE_MANIFEST]);
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
const ASTRODATA_RUNTIME = ["astrodata/vendor/sql-wasm.js", "astrodata/vendor/sql-wasm.wasm",
  "astrodata/vendor/fflate.min.js", "astrodata/astrodata-zh-vocab.json"];
const sourceVerifier = fileURLToPath(new URL("./pack-browser-source.py", import.meta.url));
const runFile = promisify(execFile);

export function checkReleaseEntrypoints(manifest, version, html, worker, database) {
  if (version?.version !== manifest.version || !html.includes(webReleaseStamp(manifest.version)) ||
      !worker.includes('const cacheName = prefix + ' + JSON.stringify(manifest.version))) {
    throw new Error("index.html、sw.js、version.json 与发布清单的版本不一致");
  }
  const app = [...html.matchAll(/\b(?:src|href)="(?:\.\/)?(assets\/[-_A-Za-z0-9.]+\.(?:js|css))"/g)].map(match => match[1]);
  if (!app.some(name => name.endsWith(".js"))) throw new Error("公网 HTML 缺少入口 JS");
  const controls = astrodataControlPaths(database);
  for (const name of [...app, ...controls]) {
    if (!Object.hasOwn(manifest.files, name)) throw new Error("公网发布清单缺少 HTML 所引用的 " + name);
  }
  for (const name of controls) {
    if (!name.includes("controls-" + manifest.files[name].sha256.slice(0, 24) + ".")) {
      throw new Error("名人库控件文件名与实际内容不一致 " + name);
    }
  }
  return [...new Set([...app, ...controls])];
}

export async function verifyReleaseFiles(files, read, names = Object.keys(files)) {
  for (const name of names) assertReleaseFile(name, await read(name, files[name].size), files[name]);
  return names.length;
}

async function readReleaseDirectory(root) {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  const files = new Map();
  for (const entry of entries) {
    if (entry.isDirectory()) continue;
    const file = path.join(entry.parentPath, entry.name);
    const relative = path.relative(root, file).split(path.sep).join("/");
    if (!entry.isFile()) throw new Error("发布目录含非常规文件 " + relative);
    files.set(relative, file);
  }
  const read = async (name, size) => {
    const file = files.get(name);
    if (!file) throw new Error("发布目录缺少 " + name);
    const stat = await lstat(file);
    if (!stat.isFile() || (size !== undefined && stat.size !== size)) throw new Error("发布文件长度或类型不一致 " + name);
    return readFile(file);
  };
  return { names: [...files.keys()], read, files };
}

async function readWebRelease(root, candidate, sourceRevision) {
  const { names, read, files } = await readReleaseDirectory(root);
  const manifestBytes = await read(WEB_RELEASE_MANIFEST);
  const manifest = validateReleaseManifest(JSON.parse(manifestBytes));
  const expected = new Set([...Object.keys(manifest.files), WEB_RELEASE_MANIFEST, manifest.source]);
  for (const name of names) {
    if (!expected.has(name)) throw new Error("发布目录含清单外文件 " + name);
  }
  for (const name of ASTRODATA_RUNTIME) {
    if (!Object.hasOwn(manifest.files, name)) throw new Error("发布清单缺少名人库运行资源 " + name);
  }
  if (!candidate && !manifest.sourceFile) throw new Error("正式发布缺少对应源码摘要，请使用 pnpm release:build");
  if (sourceRevision !== undefined && (!/^[a-f0-9]{40}$/.test(sourceRevision) || !manifest.sourceFile ||
      manifest.source !== "source/horosa-" + sourceRevision + "-source.tar.gz")) {
    throw new Error("对应源码包必须匹配指定的完整 Git 发布提交");
  }
  let sourceFiles;
  if (manifest.sourceFile) {
    const source = files.get(manifest.source);
    if (!source) throw new Error("发布目录缺少 " + manifest.source);
    const sourceStat = await lstat(source);
    if (!sourceStat.isFile() || sourceStat.size !== manifest.sourceFile.size) {
      throw new Error("对应源码包文件长度或类型不一致");
    }
    if (sourceRevision !== undefined) {
      const python = process.platform === "win32" ? "python" : "python3";
      try {
        const { stdout } = await runFile(python, ["-X", "utf8", "-B", sourceVerifier, "--verify-archive", source,
          "--sha256", manifest.sourceFile.sha256, "--size", String(manifest.sourceFile.size),
          "--git-revision", sourceRevision],
        { windowsHide: true, timeout: 120000 });
        sourceFiles = JSON.parse(stdout).files;
      } catch (error) {
        throw new Error("对应源码包校验失败 " + (error.stderr?.trim() || error.code || "无法运行 Python 校验器"), { cause: error });
      }
    } else {
      const sourceBytes = await readFile(source);
      if (sourceBytes[0] !== 0x1f || sourceBytes[1] !== 0x8b) throw new Error("对应源码包不是 gzip 文件");
      assertReleaseFile(manifest.source, sourceBytes, manifest.sourceFile);
    }
  }
  return { manifest, manifestBytes, read, sourceFiles };
}

export async function writeSiteRelease({ root = WEB_ROOT, siteRoot = SITE_ROOT, candidate = false } = {}) {
  const { manifestBytes } = await readWebRelease(root, candidate);
  const directory = await readReleaseDirectory(siteRoot);
  const { names } = await checkSiteOutputs(directory);
  const files = {};
  for (const name of names) files[name] = describeReleaseFile(await directory.read(name));
  const stamp = { schema: 1, webManifest: describeReleaseFile(manifestBytes), files };
  await writeFile(path.join(siteRoot, SITE_RELEASE_MANIFEST), JSON.stringify(stamp, null, 2) + "\n");
}

async function readSiteRelease(siteRoot, webManifest) {
  const directory = await readReleaseDirectory(siteRoot);
  const bytes = await directory.read(SITE_RELEASE_MANIFEST);
  const metadata = JSON.parse(bytes);
  const files = metadata?.files;
  const { names, routes } = await checkSiteOutputs(directory);
  if (metadata?.schema !== 1 || !isReleaseDescription(metadata.webManifest) ||
      !files || typeof files !== "object" || Array.isArray(files) ||
      Object.keys(files).length !== names.length ||
      names.some(name => !Object.hasOwn(files, name) || !isReleaseDescription(files[name]))) {
    throw new Error("官网发布清单与构建文件不一致");
  }
  assertReleaseFile("同批 " + WEB_RELEASE_MANIFEST, webManifest, metadata.webManifest);
  const count = await verifyReleaseFiles(files, directory.read, names);
  return { count, routes, files, names, manifestFile: describeReleaseFile(bytes) };
}

function deploymentUrl(value, staticOrigin) {
  const url = value ? new URL(value) : undefined;
  if (staticOrigin && (url?.protocol !== "http:" || !LOOPBACK.has(url.hostname))) {
    throw new Error("静态源站校验只接受回环 HTTP 地址");
  }
  if (!url) return undefined;
  if ((url.protocol !== "https:" && !(url.protocol === "http:" && LOOPBACK.has(url.hostname))) ||
      url.username || url.password || url.search || url.hash || url.pathname !== "/app/") {
    throw new Error("--url 必须是 HTTPS 的 /app/ 地址，回环预览允许 HTTP");
  }
  if (staticOrigin && url.hostname === "localhost") url.hostname = "127.0.0.1";
  return url;
}

function expectedMime(name) {
  if (name.endsWith(".html")) return /^text\/html\b/i;
  if (name.endsWith(".js")) return /^(application|text)\/javascript\b/i;
  if (name.endsWith(".css")) return /^text\/css\b/i;
  if (name.endsWith(".json")) return JSON_MIME;
  if (name.endsWith(".wasm")) return /^application\/wasm\b/i;
  if (name.endsWith(".txt")) return /^text\/plain\b/i;
  if (name.endsWith(".xml")) return /^(text|application)\/xml\b/i;
  if (name.endsWith(".svg")) return /^image\/svg\+xml\b/i;
  if (name.endsWith(".png")) return /^image\/png\b/i;
  return null;
}

function getStaticOrigin(url, signal) {
  // Node fetch derives Host from the destination URL. The local Nginx
  // virtual host expects the public name, even on its loopback listener.
  const headers = { Host: new URL(PUBLIC_SITE_ORIGIN).hostname, "Accept-Encoding": "identity", "Cache-Control": "no-cache" };
  return new Promise((resolve, reject) => {
    get(url, { headers, signal, agent: false }, response => resolve({
      status: response.statusCode, headers: new Headers(response.headers), body: Readable.toWeb(response),
    })).once("error", reject);
  });
}

async function readDeployment(root, name, size, { route = name === "index.html" ? "." : name, status = 200, staticOrigin } = {}) {
  const url = new URL(route, root);
  const signal = AbortSignal.timeout(45000);
  const response = staticOrigin ? await getStaticOrigin(url, signal) : await fetch(url, { cache: "no-store", redirect: "error", signal });
  let reading = false;
  try {
    if (response.status !== status || !response.body) throw new Error("公网文件 HTTP " + response.status + " " + name);
    const mime = expectedMime(name);
    if (mime && !mime.test(response.headers.get("content-type") ?? "")) throw new Error("公网文件 Content-Type 无效 " + name);
    const cacheControl = response.headers.get("cache-control") ?? "";
    if (FRESH_METADATA.has(name) && !cacheControl.split(",").some(directive => directive.trim().toLowerCase() === "no-store")) {
      throw new Error("发布元数据必须禁止缓存 " + name);
    }
    const chunks = [];
    let length = 0;
    reading = true;
    for await (const chunk of response.body) {
      length += chunk.byteLength;
      if (length > size) throw new Error("公网文件超过清单的字节数 " + name);
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, length);
  } finally {
    if (!reading) await response.body?.cancel();
  }
}

async function verifyDeployedRelease(remote, { manifest, manifestFile, entrypoints, site, all, staticOrigin }) {
  const origin = new URL("/", remote);
  const readWeb = (name, size) => readDeployment(remote, name, size, { staticOrigin });
  const readSite = (name, size) => {
    if (name === "404.html") {
      return readDeployment(origin, name, size, { staticOrigin, route: "__horosa_release_missing__", status: 404 });
    }
    const route = name.endsWith("/index.html") ? name.slice(0, -"index.html".length) : undefined;
    return readDeployment(origin, name, size, { staticOrigin, route });
  };
  const webMetadata = { [WEB_RELEASE_MANIFEST]: manifestFile, [WEB_RELEASE_FILE]: manifest.files[WEB_RELEASE_FILE] };
  const siteMetadata = site ? { [SITE_RELEASE_MANIFEST]: site.manifestFile } : undefined;
  await verifyReleaseFiles(webMetadata, readWeb);
  if (siteMetadata) await verifyReleaseFiles(siteMetadata, readSite);

  const deployedSite = site ? await verifyReleaseFiles(site.files, readSite, site.names) : 0;
  const mutableWeb = ["index.html", "sw.js", ASTRODATA_PAGE, ...ASTRODATA_RUNTIME];
  const wasm = Object.keys(manifest.files).find(name => /^engine\/[a-f0-9]{24}-horosa\.wasm$/.test(name));
  const critical = [...mutableWeb, ...entrypoints, wasm];
  const names = all ? Object.keys(manifest.files).filter(name => name !== WEB_RELEASE_FILE) : [...new Set(critical)];
  const deployed = 1 + await verifyReleaseFiles(manifest.files, readWeb, names);
  if (manifest.sourceFile) {
    await verifyReleaseFiles({ [manifest.source]: manifest.sourceFile }, readWeb);
  }

  // The deployment publishes the version marker after its mutable URLs. Re-read
  // those URLs before reading the marker again so a cutover during the sweep fails.
  try {
    if (site) {
      await verifyReleaseFiles(site.files, readSite, site.names.filter(name => !name.startsWith("assets/")));
    }
    await verifyReleaseFiles(manifest.files, readWeb, mutableWeb);
    if (siteMetadata) await verifyReleaseFiles(siteMetadata, readSite);
    await verifyReleaseFiles(webMetadata, readWeb);
  } catch (error) {
    throw new Error("回读结束时发布状态检查失败，" + error.message, { cause: error });
  }
  return { deployed, deployedSite };
}

export async function verifyPublicRelease({ root = WEB_ROOT, siteRoot, url, candidate = false, all = false, staticOrigin = false, sourceRevision } = {}) {
  const remote = deploymentUrl(url, staticOrigin);
  if (candidate && remote && !LOOPBACK.has(remote.hostname)) {
    throw new Error("公网校验需要正式产物和对应源码包");
  }
  const { manifest, manifestBytes, read, sourceFiles } = await readWebRelease(root, candidate, sourceRevision);
  const count = await verifyReleaseFiles(manifest.files, read);
  const [version, html, worker, database] = await Promise.all(
    [WEB_RELEASE_FILE, "index.html", "sw.js", ASTRODATA_PAGE].map(name => read(name).then(bytes => bytes.toString("utf8"))),
  );
  const entrypoints = checkReleaseEntrypoints(manifest, JSON.parse(version), html, worker, database);
  const manifestFile = describeReleaseFile(manifestBytes);
  const site = siteRoot ? await readSiteRelease(siteRoot, manifestBytes) : undefined;
  const { deployed, deployedSite } = remote
    ? await verifyDeployedRelease(remote, { manifest, manifestFile, entrypoints, site, all, staticOrigin })
    : { deployed: 0, deployedSite: 0 };
  const manifestSha256 = { web: manifestFile.sha256, ...(site ? { site: site.manifestFile.sha256 } : {}) };
  const result = { version: manifest.version, count, deployed, candidate, manifestSha256 };
  if (sourceFiles !== undefined) result.sourceFiles = sourceFiles;
  if (sourceRevision !== undefined) result.sourceRevision = sourceRevision;
  if (remote) result.readback = { url: remote.href, scope: all ? "all" : "critical", staticOrigin };
  return site ? { ...result, site: { count: site.count, routes: site.routes, deployed: deployedSite } } : result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: {
      root: { type: "string" }, "site-root": { type: "string" }, url: { type: "string" },
      candidate: { type: "boolean" }, all: { type: "boolean" }, "static-origin": { type: "boolean" },
      "source-revision": { type: "string" },
    } });
    if (values.all && !values.url) throw new Error("--all 只用于逐项校验远端 URL");
    const { "site-root": siteRoot, "static-origin": staticOrigin, "source-revision": sourceRevision, ...options } = values;
    const result = await verifyPublicRelease({ siteRoot: siteRoot ?? (values.root ? undefined : SITE_ROOT), staticOrigin, sourceRevision, ...options });
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error("公网发布校验失败：" + error.message);
    process.exitCode = 1;
  }
}
