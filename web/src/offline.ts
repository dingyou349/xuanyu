import { resolveAppAssetUrl, resolveAppRootUrl } from "./platform/appBaseUrl.ts";
import { calculationCacheName } from "./platform/browserCalculationAssets.ts";
import { WEB_RELEASE_QUERY, webReleaseStamp } from "./platform/webRelease.ts";

/** Exact same-origin shell/asset allowlist plus Browser History SPA navigation fallback. */
export function isShellRequest(
  rawUrl: string,
  method: string,
  root: string,
  assets: string[],
  release?: { key: string; version: string },
  mode?: string,
): boolean {
  const url = new URL(rawUrl);
  url.hash = "";
  const scope = new URL(root);
  const shell = new URL("index.html", root).href;
  if (method !== "GET" || url.origin !== scope.origin || url.pathname.startsWith("/api/")) return false;
  const scopePath = scope.pathname.endsWith("/") ? scope.pathname : `${scope.pathname}/`;
  const isRootOrShell = `${url.origin}${url.pathname}` === root || `${url.origin}${url.pathname}` === shell;
  const relativePath = url.pathname.startsWith(scopePath) ? url.pathname.slice(scopePath.length) : null;
  const isSpaNavigation =
    mode === "navigate" &&
    relativePath !== null &&
    !relativePath.startsWith("api/") &&
    !relativePath.startsWith("assets/") &&
    !relativePath.startsWith("engine/") &&
    !relativePath.startsWith("astrodata/") &&
    !relativePath.startsWith("dianji/") &&
    !relativePath.includes(".") &&
    !url.searchParams.has("native_shell");
  if (url.search) {
    if (release) {
      const requested = url.searchParams.getAll(release.key);
      if (requested.length === 1 && requested[0] === release.version) {
        return isRootOrShell || isSpaNavigation;
      }
      if (requested.length > 0) return false;
    }
    return isSpaNavigation;
  }
  return isRootOrShell || isSpaNavigation || assets.includes(url.href);
}
/** Build-time source, shared with executable policy tests; identity includes actual built content. */
export function shellWorkerSource(id: string, assets: string[], legacyEngineFiles: string[] = [], publicRelease = false): string {
  return `"use strict";
const root = self.registration.scope;
const files = ${JSON.stringify(assets)}.map(path => new URL(path, root).href);
const legacyEngineFiles = ${JSON.stringify(legacyEngineFiles)}.map(path => new URL(path, root).href);
const shell = new URL("index.html", root).href;
const prefix = "xuanyu-shell-" + encodeURIComponent(new URL(root).pathname) + "-";
const cacheName = prefix + ${JSON.stringify(id)};
const engineCacheName = (${calculationCacheName.toString()})(root);
const eligible = ${isShellRequest.toString()};
const release = ${JSON.stringify(publicRelease ? { key: WEB_RELEASE_QUERY, version: id } : null)};
self.addEventListener("install", event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  if (release) {
    const response = await fetch(shell, {cache: "no-store"});
    if (!response.ok || !(await response.clone().text()).includes(${JSON.stringify(webReleaseStamp(id))})) {
      throw new Error("Offline shell version does not match the published HTML");
    }
    await cache.addAll(files.filter(url => url !== shell));
    await cache.put(shell, response);
  } else {
    await cache.addAll(files);
  }
  // A new build waits until every page controlled by the previous worker has
  // closed or left this scope, so its unopened lazy chunks stay available.
})()));
async function retirePreviousShells(previousShells) {
  let engineCache;
  for (const name of previousShells) {
    if (legacyEngineFiles.length) {
      try {
        const previous = await caches.open(name);
        for (const url of legacyEngineFiles) {
          const response = await previous.match(url);
          if (!response?.ok) continue;
          if (!engineCache) engineCache = await caches.open(engineCacheName);
          if (!(await engineCache.match(url))) await engineCache.put(url, response);
        }
      } catch {
        // Keep the source cache if storing a migrated response fails.
        continue;
      }
    }
    await caches.delete(name);
  }
}
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    // The last hyphen separates the encoded scope from the shell build hash.
    const previous = (await caches.keys()).filter(name => {
      if (name === cacheName) return false;
      const base = name.slice(0, name.lastIndexOf("-") + 1);
      return base === prefix;
    });
    if (!previous.length) return;
    const retire = () => retirePreviousShells(previous);
    const locks = self.navigator?.locks;
    if (legacyEngineFiles.length && locks) await locks.request(engineCacheName, { mode: "exclusive" }, retire);
    else await retire();
  })());
  // Uncontrolled pages may be older; they identify their shell resources first.
});
const identified = new Map();
self.addEventListener("message", event => {
  if (event.data?.type !== "xuanyu-shell-client") return;
  event.waitUntil((async () => {
    const source = event.source;
    if (!source || typeof source.id !== "string") return;
    const all = (await self.clients.matchAll({type: "window", includeUncontrolled: true}))
      .filter(client => client.url.startsWith(root));
    if (!all.some(client => client.id === source.id)) return;
    const resources = event.data.resources;
    identified.set(source.id, Array.isArray(resources) && resources.length > 0 &&
      resources.some(value => typeof value === "string" && value.endsWith(".js")) &&
      resources.every(value => typeof value === "string" && files.includes(value)));
    const controlled = new Set((await self.clients.matchAll({type: "window"})).map(client => client.id));
    const uncontrolled = all.filter(client => !controlled.has(client.id));
    for (const client of uncontrolled) {
      if (!identified.has(client.id)) client.postMessage({type: "xuanyu-shell-identify"});
    }
    if (uncontrolled.length && uncontrolled.every(client => identified.get(client.id) === true)) {
      identified.clear();
      await self.clients.claim();
    }
  })());
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (!eligible(request.url, request.method, root, files, request.mode === "navigate" ? release : undefined, request.mode)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const normalized = new URL(request.url);
    normalized.hash = "";
    normalized.search = "";
    const isDocument = request.mode === "navigate" || normalized.href === root || normalized.href === shell;
    const key = isDocument ? shell : normalized.href;
    // An installed shell and its hashed assets form one version. Never replace its HTML
    // with a later deployment's HTML before that deployment's entire shell is installed.
    const stored = await cache.match(key);
    if (stored) return stored;
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(key, response.clone());
      return response;
    } catch (error) {
      const stored = await cache.match(key);
      if (stored) return stored;
      throw error;
    }
  })());
});`;
}
export async function registerOfflineShell(
  production = import.meta.env.PROD,
): Promise<void> {
  const native = window as unknown as Record<string, unknown>;
  if (!("serviceWorker" in navigator)) return;
  const worker = navigator.serviceWorker;
  if (!production || native.__TAURI_INTERNALS__ || native.__TAURI__) {
    try {
      // A production preview can leave this worker on the development origin;
      // old native builds could install it too. Remove only our registration.
      // Local storage, IndexedDB and cached data are untouched.
      const root = resolveAppRootUrl();
      const expectedScript = resolveAppAssetUrl("sw.js");
      const registration = await worker.getRegistration(root);
      const scripts = [registration?.active, registration?.waiting, registration?.installing]
        .filter((entry): entry is ServiceWorker => Boolean(entry));
      if (registration?.scope === root && scripts.length > 0 &&
          scripts.every((entry) => entry.scriptURL === expectedScript)) {
        await registration.unregister();
      }
    } catch {
      // A failed cleanup must never install a worker in development or native shells.
    }
    return;
  }
  if (
    [
      "XuanyuNative",
      "XuanyuBridge",
      "XUANYU_NATIVE_DEBUG",
      "XUANYU_API_BASE_URL",
    ].some((flag) => flag in native)
  )
    return;
  try {
    await worker.register(resolveAppAssetUrl("sw.js"), { scope: resolveAppRootUrl() });
    const scripts = Array.from(document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]'));
    const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"][href], link[rel~="modulepreload"][href]'));
    if (!scripts.length || worker.controller) return;
    const resources = [...scripts.map(script => script.src), ...links.map(link => link.href)];
    // On a first install the current page is uncontrolled. Claim it only if
    // every uncontrolled page belongs to this worker's build. Retry if an
    // older page was open and later leaves; no page reload is needed.
    const identify = () => {
      void worker.ready.then(registration => {
        registration.active?.postMessage({type: "xuanyu-shell-client", resources});
      }).catch(() => {});
    };
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "xuanyu-shell-identify") identify();
    };
    const timer = window.setInterval(identify, 10000);
    const cleanup = () => {
      window.clearInterval(timer);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("controllerchange", cleanup);
    };
    worker.addEventListener("message", onMessage);
    worker.addEventListener("controllerchange", cleanup);
    identify();
  } catch {
    /* Local IDB still works; network status never promises a cached shell. */
  }
}
