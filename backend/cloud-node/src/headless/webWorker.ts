import { readFile, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { corePathAllowed, createCoreClient } from "./coreClient.js";
import type { ToolArgs } from "./toolTypes.js";
import { HeadlessError } from "./toolTypes.js";

type Job = { id: string; operation: string; args: ToolArgs; records: Record<string, ToolArgs>; clock?: string; timezone?: string };
if (!process.send) throw Error("无界面计算进程需要由本机服务启动");
const send = process.send.bind(process);
process.once("disconnect", () => process.exit(0));
const config = JSON.parse(process.argv[2] ?? "{}") as { coreOrigin: string; assetsPath: string; bundle: string };
const core = createCoreClient(config.coreOrigin);
const rawFetch = fetch;
const NativeDate = Date;
let clock: number | undefined;
let currentSignal: AbortSignal | undefined;
const running = new Map<string, AbortController>();
const permitted = new Set(["getHeadlessTechniques", "castTechnique", "resolvePlace", "scriptMatch",
  "skyAt", "castAcg", "rectifyIndia", "searchRizi", "scanElectionMoments", "castFengshui",
  "renderHeadlessDocument", "validateHeadlessSkillTriggers", "buildRandomCase", "headlessHelp", "headlessBuiltinSkill", "castRelative"]);

class HeadlessStorage {
  private readonly values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(String(key)) ?? null; }
  setItem(key: string, value: string) { this.values.set(String(key), String(value)); }
  removeItem(key: string) { this.values.delete(String(key)); }
  clear() { this.values.clear(); }
}
const storage = new HeadlessStorage();
const sessionStorage = new HeadlessStorage();
const events = new EventTarget();
const assetsDirectory = await realpath(config.assetsPath);

function Clock(this: unknown, ...args: unknown[]) {
  if (!new.target) return new NativeDate(clock ?? NativeDate.now()).toString();
  return Reflect.construct(NativeDate, args.length ? args : [clock ?? NativeDate.now()], new.target);
}
Object.setPrototypeOf(Clock, NativeDate);
Clock.prototype = NativeDate.prototype;
Object.defineProperty(Clock, "now", { value: () => clock ?? NativeDate.now() });

async function webFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : String(input), core.base);
  if (url.origin !== core.base || url.username || url.password || url.hash) throw new HeadlessError(403, "FORBIDDEN", "无界面计算只使用本机资料");
  if (corePathAllowed(url.pathname)) {
    const request = new Request(url, input instanceof Request ? input : init);
    const headers = new Headers(request.headers);
    for (const name of ["authorization", "cookie", "proxy-authorization", "x-horosa-admin-token"]) headers.delete(name);
    const signal = currentSignal ? AbortSignal.any([request.signal, currentSignal]) : request.signal;
    return rawFetch(new Request(request, { headers, redirect: "error", signal }));
  }
  if (!/^\/(?:data|fonts|astrodata|assets)\/[A-Za-z0-9_./%-]+\.(?:json|csv|woff2?|otf|ttf|gz|bin|txt)$/.test(url.pathname) ||
      (init?.method && init.method !== "GET") || (input instanceof Request && input.method !== "GET")) {
    throw new HeadlessError(403, "FORBIDDEN", "未开放此本机资料路径");
  }
  try {
    const path = await realpath(resolve(assetsDirectory, "." + decodeURIComponent(url.pathname)));
    const within = relative(assetsDirectory, path);
    if (!within || within === ".." || within.startsWith(".." + sep) || isAbsolute(within)) throw Error();
    return new Response(await readFile(path), { headers: { "content-type": path.endsWith(".json") ? "application/json" : "application/octet-stream" } });
  } catch {
    return new Response(null, { status: 404 });
  }
}
const window = Object.assign(events, {
  // The Web transport is deliberately pointed at the verified local core. Its cloud API is unavailable here.
  location: new URL(core.base), HOROSA_API_BASE_URL: core.base, HOROSA_CLOUD_API_BASE_URL: "", HOROSA_NATIVE_DEBUG: true,
  console, localStorage: storage, sessionStorage, fetch: webFetch, setTimeout, clearTimeout, setInterval, clearInterval,
  crypto: globalThis.crypto, Date: Clock,
});
Object.defineProperties(globalThis, {
  Date: { value: Clock, writable: true, configurable: true },
  window: { value: window, configurable: true },
  localStorage: { value: storage, configurable: true },
  sessionStorage: { value: sessionStorage, configurable: true },
  fetch: { value: webFetch, configurable: true },
});

type Entry = Record<string, (args: ToolArgs, ctx: {
  signal: AbortSignal; now(): Date; progress(message: string, done?: number, total?: number): void;
  core(operation: string, params: ToolArgs): Promise<unknown>;
  requestCore(path: string, body?: ToolArgs): Promise<unknown>; readRecord(id: string): ToolArgs | undefined;
}) => unknown>;
const module = import(pathToFileURL(config.bundle).href) as Promise<Entry>;
let queued: Promise<void> = Promise.resolve();

process.on("message", (message: Job | { type: "cancel"; id: string }) => {
  if ("type" in message) {
    running.get(message.id)?.abort(new HeadlessError(409, "CANCELLED", "已取消请求"));
    return;
  }
  const { id } = message;
  const control = new AbortController();
  running.set(id, control);
  queued = queued.then(async () => {
    const oldZone = process.env.TZ;
    try {
      control.signal.throwIfAborted();
      if (message.timezone) process.env.TZ = message.timezone;
      clock = message.clock ? NativeDate.parse(message.clock) : undefined;
      currentSignal = control.signal;
      storage.clear();
      sessionStorage.clear();
      if (!permitted.has(message.operation)) throw new HeadlessError(422, "E_OP_UNSUPPORTED", "未提供此计算操作");
      const compiled = await module;
      const operation = compiled[message.operation];
      if (!operation) throw new HeadlessError(503, "NOT_READY", "无界面计算接口与构建版本不一致");
      const value = await operation(message.args, {
        signal: control.signal, now: () => new NativeDate(clock ?? NativeDate.now()),
        progress: (text, progress = 0, total) => send({ id, type: "progress", event: { message: text, progress, total } }),
        core: (operation, params) => core.core(operation, params, control.signal),
        requestCore: (path, body) => core.requestCore(path, body, control.signal),
        readRecord: id => Object.hasOwn(message.records, id) ? message.records[id] : undefined,
      });
      control.signal.throwIfAborted();
      send({ id, type: "result", value });
    } catch (error) {
      const detail = error instanceof HeadlessError ? { status: error.status, code: error.code, message: error.message }
        : { message: error instanceof Error ? error.message : "本机无界面计算失败" };
      send({ id, type: "error", ...detail });
    } finally {
      running.delete(id);
      clock = undefined;
      currentSignal = undefined;
      if (oldZone === undefined) delete process.env.TZ; else process.env.TZ = oldZone;
    }
  });
});
