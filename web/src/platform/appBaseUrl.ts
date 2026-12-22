/**
 * Pure (non-React) app root URL & basepath resolver for Browser History SPA routing.
 * Ensures nested routes like `/chart/input/auxchart/horary` or `/app/lidian/astrodata`
 * always resolve static assets, Service Worker scope, and WASM engine files against
 * the app root rather than the current deep route pathname.
 */

const KNOWN_NATIVE_PREFIXES = ["/assets/web/", "/web/", "/app/"];

/**
 * Returns the normalized app base path with a trailing slash (e.g. `"/"` or `"/app/"`).
 */
export function resolveAppBasePath(pathname?: string): string {
  const envBase =
    typeof import.meta !== "undefined" &&
    (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL;
  if (typeof envBase === "string" && envBase.startsWith("/") && envBase !== "/") {
    return envBase.endsWith("/") ? envBase : `${envBase}/`;
  }
  const currentPath =
    pathname ??
    (typeof window !== "undefined" && window.location?.pathname ? window.location.pathname : "/");
  for (const prefix of KNOWN_NATIVE_PREFIXES) {
    const trimmed = prefix.slice(0, -1);
    if (currentPath === trimmed || currentPath.startsWith(prefix)) {
      return prefix;
    }
  }
  if (typeof envBase === "string" && envBase.startsWith("/")) {
    return envBase.endsWith("/") ? envBase : `${envBase}/`;
  }
  return "/";
}

/**
 * Returns the TanStack Router `basepath` without a trailing slash (except `"/"`).
 */
export function resolveRouterBasepath(pathname?: string): string {
  const base = resolveAppBasePath(pathname);
  return base.length > 1 ? base.slice(0, -1) : "/";
}

/**
 * Returns the absolute app root URL with a trailing slash (e.g. `"https://xuanyu.app/app/"` or `"http://127.0.0.1:5173/"`).
 */
export function resolveAppRootUrl(): string {
  if (typeof window !== "undefined" && window.location?.origin && window.location.origin !== "null") {
    return `${window.location.origin}${resolveAppBasePath(window.location.pathname)}`;
  }
  if (typeof document !== "undefined" && document.baseURI) {
    try {
      const url = new URL(document.baseURI);
      return `${url.origin}${resolveAppBasePath(url.pathname)}`;
    } catch {
      /* fallback below */
    }
  }
  return resolveAppBasePath("/");
}

/**
 * Resolves a relative app asset path (e.g. `"engine/core.wasm"`, `"sw.js"`, `"dianji/dianji-worker.js"`)
 * against the app root URL.
 */
export function resolveAppAssetUrl(path: string): string {
  if (!path) return "";
  if (/^https?:\/\//i.test(path) || path.startsWith("data:") || path.startsWith("blob:")) {
    return path;
  }
  const clean = path.replace(/^\/+/, "");
  const root = resolveAppRootUrl();
  if (/^https?:\/\//i.test(root)) {
    return new URL(clean, root).href;
  }
  return `${root}${clean}`;
}
