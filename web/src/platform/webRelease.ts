import type { BrowserAsset, BrowserAssetDelta, BrowserCalculationAssets, DataPackAsset } from "./browserCalculationAssets";
import type { DianjiReleaseAssets, DianjiReleaseFile } from "./dianjiReleaseAssets";

export const WEB_RELEASE_META = "xuanyu-web-release";
/** 保留品牌切换前的旧版 meta 名称，确保旧缓存壳在执行刷新前校验时可识别并升级到新版。 */
export const LEGACY_WEB_RELEASE_META = "horosa-web-release";
export const WEB_RELEASE_FILE = "version.json";
export const WEB_RELEASE_QUERY = "_xuanyu_release";

export interface WebReleaseCheckResult {
  version: string;
  engine?: BrowserCalculationAssets;
  dianji?: DianjiReleaseAssets;
}

const validVersion = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{24}$/.test(value);
const validSha256 = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const validAssetUrl = (value: unknown, sha256: string): value is string =>
  typeof value === "string" &&
  /^engine\/[a-f0-9]{24}-[a-zA-Z0-9_.-]+$/.test(value) &&
  value.startsWith(`engine/${sha256.slice(0, 24)}-`);

function parseBrowserAsset(raw: unknown): BrowserAsset | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  if (!validSha256(item.sha256) || !validAssetUrl(item.url, item.sha256)) return null;
  if (typeof item.size !== "number" || !Number.isSafeInteger(item.size) || item.size <= 0) return null;
  return { url: item.url, size: item.size, sha256: item.sha256 };
}

function parseAssetDelta(raw: unknown): BrowserAssetDelta | null {
  const base = parseBrowserAsset(raw);
  if (!base) return null;
  const item = raw as Record<string, unknown>;
  if (!validSha256(item.fromSha256)) return null;
  if (typeof item.fromSize !== "number" || !Number.isSafeInteger(item.fromSize) || item.fromSize <= 0) return null;
  return { ...base, fromSha256: item.fromSha256, fromSize: item.fromSize };
}

function parseDataPackAsset(raw: unknown): DataPackAsset | null {
  const base = parseBrowserAsset(raw);
  if (!base) return null;
  const item = raw as Record<string, unknown>;
  if (typeof item.id !== "string" || !item.id.trim() || !Array.isArray(item.files)) return null;
  const files: { name: string; offset: number; size: number }[] = [];
  for (const entry of item.files) {
    if (!entry || typeof entry !== "object") return null;
    const f = entry as Record<string, unknown>;
    if (
      typeof f.name !== "string" ||
      !f.name.trim() ||
      typeof f.offset !== "number" ||
      !Number.isSafeInteger(f.offset) ||
      f.offset < 0 ||
      typeof f.size !== "number" ||
      !Number.isSafeInteger(f.size) ||
      f.size < 0
    ) {
      return null;
    }
    files.push({ name: f.name, offset: f.offset, size: f.size });
  }
  return { ...base, id: item.id, files };
}

function parseReleaseEngine(raw: unknown): BrowserCalculationAssets | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as Record<string, unknown>;
  const wasmBase = parseBrowserAsset(obj.wasm);
  if (!wasmBase || !Array.isArray(obj.ephemeris)) return undefined;

  const ephemeris: (BrowserAsset & { name: string })[] = [];
  for (const entry of obj.ephemeris) {
    const parsed = parseBrowserAsset(entry);
    const name = entry && typeof entry === "object" ? (entry as Record<string, unknown>).name : undefined;
    if (!parsed || typeof name !== "string" || !name.trim()) return undefined;
    ephemeris.push({ ...parsed, name });
  }

  let dataPacks: DataPackAsset[] | undefined;
  if (Array.isArray(obj.dataPacks)) {
    const parsedPacks = obj.dataPacks.map(parseDataPackAsset);
    if (parsedPacks.some((p) => p === null)) return undefined;
    if (parsedPacks.length > 0) dataPacks = parsedPacks as DataPackAsset[];
  }

  const rawWasm = obj.wasm as Record<string, unknown>;
  let deltas: BrowserAssetDelta[] | undefined;
  if (Array.isArray(rawWasm.deltas)) {
    const validDeltas = rawWasm.deltas.map(parseAssetDelta).filter((d): d is BrowserAssetDelta => d !== null);
    if (validDeltas.length > 0) deltas = validDeltas;
  }

  return {
    wasm: deltas ? { ...wasmBase, deltas } : wasmBase,
    ephemeris,
    ...(dataPacks ? { dataPacks } : {}),
    engineVersion: typeof obj.engineVersion === "string" ? obj.engineVersion : undefined,
    catalogVersion: typeof obj.catalogVersion === "string" ? obj.catalogVersion : undefined,
  };
}

function parseDianjiFile(raw: unknown, allowUrl: (url: string, sha256: string) => boolean): DianjiReleaseFile | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  if (!validSha256(item.sha256) || typeof item.url !== "string" || !allowUrl(item.url, item.sha256)) return null;
  if (typeof item.size !== "number" || !Number.isSafeInteger(item.size) || item.size <= 0) return null;
  return { url: item.url, size: item.size, sha256: item.sha256 };
}

export function parseReleaseDianji(raw: unknown): DianjiReleaseAssets | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as Record<string, unknown>;
  const db = parseDianjiFile(
    obj.db,
    (url, sha256) =>
      /^dianji\/[a-f0-9]{24}-dianji\.sqlite$/.test(url) &&
      url === `dianji/${sha256.slice(0, 24)}-dianji.sqlite`,
  );
  const worker = parseDianjiFile(obj.worker, (url) => url === "dianji/dianji-worker.js");
  if (!db || !worker || !Array.isArray(obj.runtime) || obj.runtime.length === 0) return undefined;

  const runtime: DianjiReleaseFile[] = [];
  for (const entry of obj.runtime) {
    const parsed = parseDianjiFile(entry, (url) => /^astrodata\/vendor\/[a-zA-Z0-9_.-]+$/.test(url));
    if (!parsed) return undefined;
    runtime.push(parsed);
  }
  const computedTotal = db.size + worker.size + runtime.reduce((sum, item) => sum + item.size, 0);
  const totalBytes =
    typeof obj.totalBytes === "number" && Number.isSafeInteger(obj.totalBytes) && obj.totalBytes === computedTotal
      ? obj.totalBytes
      : computedTotal;
  const booksVersion =
    typeof obj.booksVersion === "string" && /^[a-f0-9]{16}$/.test(obj.booksVersion)
      ? obj.booksVersion
      : db.sha256.slice(0, 16);
  return { booksVersion, db, worker, runtime, totalBytes };
}

export const webReleaseStamp = (version: string) => `<meta name="${WEB_RELEASE_META}" content="${version}">`;
export const webReleaseLegacyStamp = (version: string) => `<meta name="${LEGACY_WEB_RELEASE_META}" content="${version}">`;
export const webReleaseHtmlStamps = (version: string) => `${webReleaseStamp(version)}\n    ${webReleaseLegacyStamp(version)}`;

export function readWebRelease(document: Document) {
  const value =
    document.querySelector<HTMLMetaElement>(`meta[name="${WEB_RELEASE_META}"]`)?.content
    ?? document.querySelector<HTMLMetaElement>(`meta[name="${LEGACY_WEB_RELEASE_META}"]`)?.content;
  return validVersion(value) ? value : null;
}

const requestOptions: RequestInit = { cache: "no-store", credentials: "same-origin", redirect: "error" };

export async function checkWebReleaseInfo(root: URL, signal: AbortSignal): Promise<WebReleaseCheckResult | null> {
  const url = new URL(WEB_RELEASE_FILE, root);
  // 保持无随机查询串以便 Cloudflare 边缘短 TTL 折叠海量并发检查；浏览器侧仍以 no-store 绕过本地缓存。
  const response = await fetch(url, { ...requestOptions, signal });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return null;
  const data: { version?: unknown; engine?: unknown; dianji?: unknown } | null = await response.json();
  if (!validVersion(data?.version)) return null;
  const engine = parseReleaseEngine(data?.engine);
  const dianji = parseReleaseDianji(data?.dianji);
  return {
    version: data.version,
    ...(engine ? { engine } : {}),
    ...(dianji ? { dianji } : {}),
  };
}

export async function checkWebRelease(root: URL, signal: AbortSignal) {
  const info = await checkWebReleaseInfo(root, signal);
  return info ? info.version : null;
}

export async function prepareWebReleaseRefresh(href: string, version: string, signal: AbortSignal) {
  const url = new URL(href);
  url.searchParams.set(WEB_RELEASE_QUERY, version);
  const response = await fetch(url, { ...requestOptions, signal });
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) return null;
  const html = new DOMParser().parseFromString(await response.text(), "text/html");
  return readWebRelease(html) === version ? url.href : null;
}
