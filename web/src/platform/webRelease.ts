import type { BrowserAsset, BrowserAssetDelta, BrowserCalculationAssets } from "./browserCalculationAssets";

export const WEB_RELEASE_META = "xuanyu-web-release";
/** 保留品牌切换前的旧版 meta 名称，确保旧缓存壳在执行刷新前校验时可识别并升级到新版。 */
export const LEGACY_WEB_RELEASE_META = "horosa-web-release";
export const WEB_RELEASE_FILE = "version.json";
export const WEB_RELEASE_QUERY = "_xuanyu_release";

export interface WebReleaseCheckResult {
  version: string;
  engine?: BrowserCalculationAssets;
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

  const rawWasm = obj.wasm as Record<string, unknown>;
  let deltas: BrowserAssetDelta[] | undefined;
  if (Array.isArray(rawWasm.deltas)) {
    const validDeltas = rawWasm.deltas.map(parseAssetDelta).filter((d): d is BrowserAssetDelta => d !== null);
    if (validDeltas.length > 0) deltas = validDeltas;
  }

  return {
    wasm: deltas ? { ...wasmBase, deltas } : wasmBase,
    ephemeris,
    engineVersion: typeof obj.engineVersion === "string" ? obj.engineVersion : undefined,
    catalogVersion: typeof obj.catalogVersion === "string" ? obj.catalogVersion : undefined,
  };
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
  const data: { version?: unknown; engine?: unknown } | null = await response.json();
  if (!validVersion(data?.version)) return null;
  const engine = parseReleaseEngine(data?.engine);
  return engine ? { version: data.version, engine } : { version: data.version };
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
