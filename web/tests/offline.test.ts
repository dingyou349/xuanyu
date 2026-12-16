import { afterEach, expect, it, vi } from "vitest";
import {
  isShellRequest,
  registerOfflineShell,
  shellWorkerSource,
} from "../src/offline";
afterEach(() => vi.unstubAllGlobals());
const root = "https://xuanyu.test/app/",
  assets = [
    "https://xuanyu.test/app/assets/app-abc.js",
    "https://xuanyu.test/app/assets/app-def.css",
  ];
it("cache policy whitelists shell/assets and bypasses API, account, AI, payment and non-GET", () => {
  expect(isShellRequest(root, "GET", root, assets)).toBe(true);
  expect(isShellRequest(root + "#history", "GET", root, assets)).toBe(true);
  expect(isShellRequest(root + "index.html#chart/input", "GET", root, assets)).toBe(true);
  expect(isShellRequest(root + "index.html", "GET", root, assets)).toBe(true);
  expect(isShellRequest(assets[0], "GET", root, assets)).toBe(true);
  for (const url of [
    "https://xuanyu.test/api/v1/health",
    "https://xuanyu.test/api/v1/charts/calculate",
    root + "auth/login",
    root + "ai/jobs",
    root + "orders",
    root + "?private=1#history",
    root + "index.html?private=1#chart/input",
    assets[0] + "?private=1",
    "https://evil.test/app/assets/app-abc.js",
  ])
    expect(isShellRequest(url, "GET", root, assets)).toBe(false);
  expect(isShellRequest(assets[0], "POST", root, assets)).toBe(false);
});
it("only the matching offline shell may serve an explicit versioned navigation", () => {
  const versioned = { key: "_xuanyu_release", version: "current" };
  expect(isShellRequest(root + "?theme=paper&_xuanyu_release=current#history", "GET", root, assets, versioned)).toBe(true);
  expect(isShellRequest(root + "index.html?_xuanyu_release=next#history", "GET", root, assets, versioned)).toBe(false);
  expect(isShellRequest(root + "version.json?_xuanyu_release=current", "GET", root, assets, versioned)).toBe(false);
  expect(isShellRequest(assets[0] + "?_xuanyu_release=current", "GET", root, assets, versioned)).toBe(false);
  expect(isShellRequest(root + "?_xuanyu_release=current&_xuanyu_release=next", "GET", root, assets, versioned)).toBe(false);
  expect(isShellRequest(root + "version.json", "GET", root, assets)).toBe(false);
  expect(isShellRequest(root + "version.json?check=1", "GET", root, assets)).toBe(false);
});
it("generated worker installs before deleting only this scope's older app caches and ignores API events", async () => {
  const listeners: Record<string, (event: any) => void> = {};
  const deleted: string[] = [];
  const added: string[][] = [];
  const cache = {
    addAll: async (paths: string[]) => {
      added.push(paths);
    },
    match: async () => undefined,
    put: async () => {},
  };
  const self = {
    registration: { scope: root },
    addEventListener: (name: string, fn: any) => {
      listeners[name] = fn;
    },
    skipWaiting: vi.fn(async () => {}),
    clients: { claim: vi.fn(async () => {}) },
  };
  const caches = {
    open: async () => cache,
    keys: async () => [
      "xuanyu-shell-%2Fapp%2F-old",
      "horosa-shell-%2Fapp%2F-legacy",
      "xuanyu-shell-%2Fother%2F-old",
      "horosa-shell-%2Fother%2F-legacy",
      "third-party",
    ],
    delete: async (name: string) => {
      deleted.push(name);
      return true;
    },
  };
  new Function(
    "self",
    "caches",
    "fetch",
    shellWorkerSource("new", ["index.html", "assets/app-abc.js"]),
  )(self, caches, vi.fn());
  let wait!: Promise<void>;
  listeners.install({
    waitUntil: (p: Promise<void>) => {
      wait = p;
    },
  });
  await wait;
  expect(added[0]).toEqual([root + "index.html", assets[0]]);
  // An update must wait until the old worker no longer controls any pages.
  expect(self.skipWaiting).not.toHaveBeenCalled();
  listeners.activate({
    waitUntil: (p: Promise<void>) => {
      wait = p;
    },
  });
  await wait;
  expect(deleted).toEqual(["xuanyu-shell-%2Fapp%2F-old", "horosa-shell-%2Fapp%2F-legacy"]);
  // Do not take over an uncontrolled document that might be an older build.
  expect(self.clients.claim).not.toHaveBeenCalled();
  for (const request of [
    { url: "https://xuanyu.test/api/v1/charts", method: "GET" },
    { url: "https://xuanyu.test/api/v1/health", method: "GET" },
    { url: assets[0], method: "POST" },
    { url: "https://evil.test/app/assets/app-abc.js", method: "GET" },
    { url: root + "ai/jobs", method: "GET" },
    { url: root + "orders", method: "GET" },
  ]) {
    const respond = vi.fn();
    listeners.fetch({ request, respondWith: respond });
    expect(respond).not.toHaveBeenCalled();
  }
});
it("registration is production browser only, skipping native bridges and debug flag", async () => {
  const register = vi.fn(async () => ({}));
  vi.stubGlobal("navigator", { serviceWorker: { register } });
  await registerOfflineShell(false);
  expect(register).not.toHaveBeenCalled();
  for (const flag of [
    "XuanyuNative",
    "XuanyuBridge",
    "XUANYU_NATIVE_DEBUG",
    "XUANYU_API_BASE_URL",
  ]) {
    (window as any)[flag] = false;
    await registerOfflineShell(true);
    delete (window as any)[flag];
  }
  expect(register).not.toHaveBeenCalled();
  await registerOfflineShell(true);
  expect(register).toHaveBeenCalledTimes(1);
});

it.each([
  { title: "moves only allowlisted calculation assets before discarding a retired shell", blocked: false, exclusive: false },
  { title: "waits for an exclusive calculation-cache lock before moving assets", blocked: false, exclusive: true },
  { title: "keeps the retired shell available when copying calculation assets fails", blocked: true, exclusive: false },
])("$title", async ({ blocked, exclusive }) => {
  const shellName = "xuanyu-shell-%2Fapp%2F-old";
  const otherScope = "xuanyu-shell-%2Fapp%2F-nested%2F-old";
  const engineName = "xuanyu-engine-%2Fapp%2F";
  const engine = root + "engine/verified.wasm";
  const legacy = root + "engine/extended-ephemeris.bin";
  const engineEntries = new Map([[engine, new Response("verified engine")]]);
  const stores = new Map<string, Map<string, Response>>([
    [engineName, engineEntries],
    [shellName, new Map([
      [engine, new Response("old engine entry")],
      [legacy, new Response("previous history")],
      [legacy + "?private=1", new Response("query response")],
      [root + "engine/unlisted.bin", new Response("unlisted resource")],
      [root + "api/charts", new Response("private response")],
    ])],
    [otherScope, new Map()],
  ]);
  const caches = {
    open: async (name: string) => {
      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);
      return {
        match: async (url: string) => store.get(url)?.clone(),
        put: async (url: string, response: Response) => {
          if (blocked) throw new Error("storage limit");
          store.set(url, response.clone());
        },
      };
    },
    keys: async () => Array.from(stores.keys()),
    delete: async (name: string) => stores.delete(name),
  };
  const listeners: Record<string, (event: any) => void> = {};
  let releaseLock!: () => void;
  const held = new Promise<void>(resolve => { releaseLock = resolve; });
  const requestLock = vi.fn(async (_key: string, _options: object, run: () => Promise<void>) => {
    await held;
    await run();
  });
  const self = {
    registration: { scope: root },
    navigator: exclusive ? { locks: { request: requestLock } } : undefined,
    addEventListener: (type: string, listener: (event: any) => void) => {
      listeners[type] = listener;
    },
  };
  new Function("self", "caches", "fetch", shellWorkerSource(
    "new", ["index.html"], ["engine/verified.wasm", "engine/extended-ephemeris.bin"],
  ))(self, caches, vi.fn());
  let pending!: Promise<void>;
  listeners.activate({ waitUntil: (promise: Promise<void>) => { pending = promise; } });
  if (exclusive) {
    try {
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(stores.has(shellName)).toBe(true);
      expect(engineEntries.has(legacy)).toBe(false);
      expect(requestLock).toHaveBeenCalledWith(engineName, { mode: "exclusive" }, expect.any(Function));
    } finally {
      releaseLock();
    }
  }
  await pending;

  expect(stores.has(shellName)).toBe(blocked);
  expect(stores.get(engineName)).toBe(engineEntries);
  expect(Array.from(engineEntries.keys())).toEqual(blocked ? [engine] : [engine, legacy]);
  expect(await engineEntries.get(engine)?.text()).toBe("verified engine");
  if (!blocked) expect(await engineEntries.get(legacy)?.text()).toBe("previous history");
  expect(stores.has(otherScope)).toBe(true);
  for (const url of [engine, legacy, root + "engine/current-bundle.bin"]) {
    const respondWith = vi.fn();
    listeners.fetch({ request: { url, method: "GET" }, respondWith });
    expect(respondWith).not.toHaveBeenCalled();
  }
});

it("activates a first shell without waiting for an active calculation download", async () => {
  const listeners: Record<string, (event: any) => void> = {};
  const self = {
    registration: { scope: root },
    navigator: { locks: { request: async () => { throw new Error("cache lock held"); } } },
    addEventListener: (type: string, listener: (event: any) => void) => { listeners[type] = listener; },
  };
  const caches = { keys: async () => ["xuanyu-shell-%2Fapp%2F-first", "xuanyu-engine-%2Fapp%2F"] };
  new Function("self", "caches", "fetch", shellWorkerSource(
    "first", ["index.html"], ["engine/extended-ephemeris.bin"],
  ))(self, caches, vi.fn());
  let pending!: Promise<void>;
  listeners.activate({ waitUntil: (promise: Promise<void>) => { pending = promise; } });
  await expect(pending).resolves.toBeUndefined();
});

it("a first-install page identifies its shell resources and stops retrying when controlled", async () => {
  vi.useFakeTimers();
  const listeners = new Map<string, (event?: any) => void>();
  const postMessage = vi.fn();
  const worker = {
    controller: null as object | null,
    register: vi.fn(async () => ({})),
    ready: Promise.resolve({active: {postMessage}}),
    addEventListener: (type: string, listener: (event?: any) => void) => listeners.set(type, listener),
    removeEventListener: (type: string) => listeners.delete(type),
  };
  vi.stubGlobal("navigator", {serviceWorker: worker});
  const script = document.createElement("script");
  script.type = "module";
  script.src = "/assets/app-abc.js";
  document.head.appendChild(script);
  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = "/assets/app-def.css";
  document.head.appendChild(stylesheet);
  try {
    await registerOfflineShell(true);
    await Promise.resolve();
    expect(postMessage).toHaveBeenCalledWith({type:"xuanyu-shell-client", resources:[script.src, stylesheet.href]});
    listeners.get("message")?.({data:{type:"xuanyu-shell-identify"}});
    await Promise.resolve();
    expect(postMessage).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(10000);
    expect(postMessage).toHaveBeenCalledTimes(3);
    worker.controller = {};
    listeners.get("controllerchange")?.();
    expect(listeners.size).toBe(0);
    await vi.advanceTimersByTimeAsync(10000);
    expect(postMessage).toHaveBeenCalledTimes(3);
  } finally {
    script.remove();
    stylesheet.remove();
    vi.useRealTimers();
  }
});
it("installed version serves the shell and hashed asset while offline without mixing new HTML", async () => {
  const listeners: Record<string, (event: any) => void> = {};
  const stored = new Map<string, Response>();
  const cache = {
    addAll: async (paths: string[]) => {
      for (const path of paths)
        stored.set(
          path,
          new Response(
            path.endsWith("index.html") ? "installed-shell" : "installed-asset",
          ),
        );
    },
    match: async (key: string) => stored.get(key)?.clone(),
    put: async (key: string, value: Response) => {
      stored.set(key, value);
    },
  };
  const self = {
    registration: { scope: root },
    addEventListener: (name: string, fn: any) => {
      listeners[name] = fn;
    },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  const fetcher = vi.fn(async () => {
    throw Error("offline");
  });
  new Function(
    "self",
    "caches",
    "fetch",
    shellWorkerSource("version", ["index.html", "assets/app-abc.js"]),
  )(
    self,
    { open: async () => cache, keys: async () => [], delete: async () => true },
    fetcher,
  );
  let pending!: Promise<void>;
  listeners.install({
    waitUntil: (p: Promise<void>) => {
      pending = p;
    },
  });
  await pending;
  for (const [url, expected] of [
    [root, "installed-shell"],
    [root + "#history", "installed-shell"],
    [root + "index.html#chart/input", "installed-shell"],
    [assets[0], "installed-asset"],
  ]) {
    let response!: Promise<Response>;
    listeners.fetch({
      request: { url, method: "GET" },
      respondWith: (p: Promise<Response>) => {
        response = p;
      },
    });
    expect(await (await response).text()).toBe(expected);
  }
  expect(fetcher).not.toHaveBeenCalled();
});

it("native shell unregisters only its old offline worker without registering a new one", async () => {
  const unregister = vi.fn(async () => true);
  const register = vi.fn(async () => ({}));
  const root = new URL(".", document.baseURI).href;
  const scriptURL = new URL("sw.js", root).href;
  const registration = { scope: root, active: { scriptURL }, waiting: null, installing: null, unregister };
  const getRegistration = vi.fn(async () => registration);
  vi.stubGlobal("navigator", { serviceWorker: { register, getRegistration } });
  vi.stubGlobal("__TAURI_INTERNALS__", {});

  await registerOfflineShell(true);
  expect(getRegistration).toHaveBeenCalledWith(root);
  expect(unregister).toHaveBeenCalledTimes(1);
  expect(register).not.toHaveBeenCalled();
});

it("development shell unregisters its old offline worker without clearing cached data", async () => {
  const unregister = vi.fn(async () => true);
  const register = vi.fn(async () => ({}));
  const deleteCache = vi.fn(async () => true);
  const root = new URL(".", document.baseURI).href;
  const scriptURL = new URL("sw.js", root).href;
  const getRegistration = vi.fn(async () => ({
    scope: root, active: { scriptURL }, waiting: null, installing: null, unregister,
  }));
  vi.stubGlobal("navigator", { serviceWorker: { register, getRegistration } });
  vi.stubGlobal("caches", { delete: deleteCache });

  await registerOfflineShell(false);
  expect(getRegistration).toHaveBeenCalledWith(root);
  expect(unregister).toHaveBeenCalledTimes(1);
  expect(register).not.toHaveBeenCalled();
  expect(deleteCache).not.toHaveBeenCalled();
});

it("development shell leaves unrelated workers registered", async () => {
  const unregister = vi.fn(async () => true);
  const root = new URL(".", document.baseURI).href;
  const getRegistration = vi.fn()
    .mockResolvedValueOnce({ scope: root, active: { scriptURL: new URL("other-sw.js", root).href }, unregister })
    .mockResolvedValueOnce({ scope: new URL("other/", root).href, active: { scriptURL: new URL("sw.js", root).href }, unregister });
  vi.stubGlobal("navigator", { serviceWorker: { getRegistration } });

  await registerOfflineShell(false);
  await registerOfflineShell(false);
  expect(unregister).not.toHaveBeenCalled();
});

it("native shell leaves an unrelated worker intact and fails closed if lookup fails", async () => {
  const unregister = vi.fn(async () => true);
  const register = vi.fn(async () => ({}));
  const root = new URL(".", document.baseURI).href;
  const getRegistration = vi.fn()
    .mockResolvedValueOnce({ scope: root, active: { scriptURL: new URL("other-sw.js", root).href }, unregister })
    .mockRejectedValueOnce(new Error("lookup unavailable"));
  vi.stubGlobal("navigator", { serviceWorker: { register, getRegistration } });
  vi.stubGlobal("__TAURI_INTERNALS__", {});

  await registerOfflineShell(true);
  await expect(registerOfflineShell(true)).resolves.toBeUndefined();
  expect(unregister).not.toHaveBeenCalled();
  expect(register).not.toHaveBeenCalled();
});

it("an isolated native startup URL bypasses the old cached shell", () => {
  expect(isShellRequest(root + "index.html?native_shell=123", "GET", root, assets)).toBe(false);
});
