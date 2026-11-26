import { createInterface } from "node:readline";
import { createInterface as createPrompt } from "node:readline/promises";
import { Readable } from "node:stream";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  HeadlessCommandError, object, objectArgument, optionInteger, runHeadlessBatch, usageError,
  type CastControls, type HeadlessCommandIO, type JsonObject, type ToolResult,
} from "./batch.js";
import { runHeadlessVerify } from "./verify.js";
import { createCelebrityStore } from "./tools/celebrities.js";
import { HEADLESS_VERSION } from "./version.js";

const EXIT = { success: 0, tool: 1, usage: 2, notRunning: 3, auth: 4, failed: 5, confirmation: 6, interrupted: 130 };
const DEFAULT_URL = "http://127.0.0.1:39981";
const TOOL_NAME = /^[a-z][a-z0-9_]{0,47}$/;
const TOKEN = /^[\x21-\x7e]{1,8192}$/;
const HELP = [
  "Horosa Mobile 无头模式",
  "serve [--port N] [--no-rest] · mcp · doctor · status · tools · describe <工具>",
  "call <工具> [JSON对象 | k=v | k:=JSON | -] [--data | --json] [--timeout 秒] [--progress]",
  "call 可使用 --idempotency-key、--request-id 和 --client-id。cancel <请求ID> 取消当前客户端请求。",
  "records [关键词] · materials [关键词] · tasks · context · proposals · actions · config · ai status",
  "resources [--cursor] · templates · read <地址> · prompts [--cursor] · prompt <名称> [参数]",
  "用 batch --help 查看批量排盘，用 verify --help 或 --explain 查看命题校验。",
  "审批用 proposals accept|reject|revert、approvals accept|reject、actions undo，均需明确确认。",
  "管理任务用 tasks pause|cancel|resume|start|run。允许执行的 resume、start 和 run 需明确确认。",
  "工具令牌 HOROSA_HEADLESS_TOKEN，独立管理令牌 HOROSA_HEADLESS_ADMIN_TOKEN。连接地址 HOROSA_HEADLESS_URL 默认为 " + DEFAULT_URL + "。",
  "--local 用本地进程执行，--server 使用 HTTP。非交互审批需要 --yes 和 HOROSA_ALLOW_UNATTENDED_APPROVAL=1。",
].join("\n");

export interface HeadlessCliOptions {
  env?: NodeJS.ProcessEnv;
  request?: (url: string, init: RequestInit) => Promise<Response>;
  write?: (text: string) => void;
  writeError?: (text: string) => void;
  input?: AsyncIterable<Uint8Array | string>;
  cwd?: string;
  signal?: AbortSignal;
  confirm?: (message: string) => Promise<boolean>;
  celebrities?: HeadlessCommandIO["celebrities"];
}

type RequestOptions = CastControls & {
  admin?: boolean;
  data?: boolean;
  progress?: boolean;
  idempotencyKey?: string;
  requestId?: string;
  clientId?: string;
};
type CliFlags = RequestOptions & {
  json?: boolean;
  yes?: boolean;
  local?: boolean;
  help?: boolean;
  version?: boolean;
  cursor?: string;
  port?: string;
  noRest?: boolean;
  fields?: string;
};

function endpoint(value: string) {
  let url: URL;
  try { url = new URL(value); }
  catch { throw new HeadlessCommandError(EXIT.auth, "无头服务地址无效。"); }
  if (!["http:", "https:"].includes(url.protocol) ||
    !["127.0.0.1", "[::1]", "localhost"].includes(url.hostname) ||
    url.username || url.password || url.search || url.hash || !["/", "/api/v1", "/api/v1/", "/mcp"].includes(url.pathname)) {
    throw new HeadlessCommandError(EXIT.auth, "无头服务地址须为本机回环地址。");
  }
  return url.origin;
}

function headerText(value: string, max: number, label: string): string {
  const trimmed = value.trim();
  if (!trimmed || Array.from(trimmed).length > max || /[\x00-\x1f\x7f]/.test(trimmed)) usageError(label + " 的值无效。");
  return trimmed;
}

function flagsOf(argv: string[]) {
  const flags: CliFlags = {};
  const args: string[] = [];
  const tokens = argv.flatMap(arg => {
    const pair = /^(--[a-z-]+)=(.*)$/s.exec(arg);
    return pair ? [pair[1]!, pair[2]!] : [arg];
  });
  let literal = false;
  for (let i = 0; i < tokens.length; i++) {
    const arg = tokens[i]!;
    if (literal) { args.push(arg); continue; }
    if (arg === "--") { literal = true; continue; }
    const take = () => {
      const value = tokens[++i];
      if (value === undefined || value.startsWith("--")) usageError(arg + " 后需要一个值。");
      return value;
    };
    switch (arg) {
      case "--json": flags.json = true; break;
      case "--data": flags.data = true; break;
      case "--yes": case "-y": flags.yes = true; break;
      case "--progress": flags.progress = true; break;
      case "--no-progress": case "--quiet": case "-q": flags.progress = false; break;
      case "--timeout": {
        const seconds = Number(take());
        if (!(seconds >= 1 && seconds <= 1800)) usageError("--timeout 应在 1 到 1800 秒之间。");
        flags.timeoutMs = Math.round(seconds * 1000);
        break;
      }
      case "--idempotency-key": flags.idempotencyKey = headerText(take(), 200, arg); break;
      case "--request-id": {
        flags.requestId = headerText(take(), 128, arg);
        if (!/^[A-Za-z0-9_.-]+$/.test(flags.requestId)) usageError("--request-id 含不支持的字符。");
        break;
      }
      case "--client-id": flags.clientId = headerText(take(), 64, arg); break;
      case "--fields": flags.fields = take(); break;
      case "--cursor": flags.cursor = take(); break;
      case "--port": flags.port = String(optionInteger(take(), 1, 65535, arg)); break;
      case "--local": flags.local = true; break;
      case "--server": flags.local = false; break;
      case "--no-rest": flags.noRest = true; break;
      case "-h": case "--help": flags.help = true; break;
      case "-V": case "--version": flags.version = true; break;
      default:
        if (arg.startsWith("--")) usageError("未知选项 " + arg);
        args.push(arg);
    }
  }
  if (flags.json && flags.data) usageError("--json 和 --data 不能同时使用。");
  return { flags, args };
}

async function argumentsOf(args: string[], input: HeadlessCommandIO["input"]): Promise<JsonObject> {
  const result: JsonObject = Object.create(null) as JsonObject;
  let usedStdin = false;
  for (const raw of args) {
    if (raw === "-") {
      if (usedStdin) usageError("只能读取一次标准输入。");
      usedStdin = true;
      continue;
    }
    if (raw.trimStart().startsWith("{")) {
      Object.assign(result, objectArgument(raw, "工具参数"));
      continue;
    }
    const entry = /^([a-zA-Z0-9_.-]+)(:?=)([\s\S]*)$/.exec(raw);
    if (!entry) usageError("工具参数应为 JSON 对象、k=v 或 k:=JSON。");
    try { result[entry[1]!] = entry[2] === ":=" ? JSON.parse(entry[3]!) : entry[3]!; }
    catch { usageError(entry[1]! + " 的值不是有效 JSON。"); }
  }
  if (usedStdin) {
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of input) {
      const bytes = Buffer.from(chunk);
      length += bytes.length;
      if (length > 8 * 1024 * 1024) usageError("标准输入中的工具参数过大。");
      chunks.push(bytes);
    }
    return Object.assign(Object.create(null), objectArgument(Buffer.concat(chunks).toString("utf8"), "标准输入"), result) as JsonObject;
  }
  return result;
}

async function consumeEvents(response: Response, render: (event: string, data: JsonObject) => void): Promise<JsonObject> {
  if (!response.body) throw new HeadlessCommandError(EXIT.failed, "服务没有返回事件流。");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let terminal: JsonObject | undefined;
  let buffer = "";
  try {
    for (;;) {
      const item = await reader.read();
      buffer += decoder.decode(item.value, { stream: !item.done });
      let frame = /\r?\n\r?\n/.exec(buffer);
      while (frame) {
        const lines = buffer.slice(0, frame.index).split(/\r?\n/);
        buffer = buffer.slice(frame.index + frame[0].length);
        const event = lines.find(line => line.startsWith("event:"))?.slice(6).trim() ?? "message";
        const text = lines.filter(line => line.startsWith("data:")).map(line => line.slice(5).replace(/^ /, "")).join("\n");
        if (text) {
          const data: unknown = JSON.parse(text);
          if (!object(data)) throw new HeadlessCommandError(EXIT.failed, "服务事件数据格式无效。");
          if (event === "error" || event === "result") terminal = data;
          else render(event, data);
        }
        frame = /\r?\n\r?\n/.exec(buffer);
      }
      if (item.done) break;
    }
  } finally { reader.releaseLock(); }
  if (!terminal) throw new HeadlessCommandError(EXIT.failed, "服务事件流没有终止结果。");
  return terminal;
}

type HttpReply = { status: number; value: JsonObject };
async function makeClient(env: NodeJS.ProcessEnv, flags: CliFlags, options: HeadlessCliOptions, writeError: (text: string) => void) {
  const origin = endpoint(!flags.local && env.HOROSA_HEADLESS_URL || DEFAULT_URL);
  let token = env.HOROSA_HEADLESS_TOKEN;
  let send = options.request ?? fetch;
  let close: () => Promise<void> = () => Promise.resolve();
  if (flags.local && !options.request) {
    const { createHeadlessFromEnv } = await import("./bootstrap.js");
    const service = await createHeadlessFromEnv(env);
    token = service.toolToken;
    close = () => service.close();
    send = async (url, request) => {
      const target = new URL(url);
      const headers = { ...Object.fromEntries(new Headers(request.headers)), host: target.host };
      request.signal?.throwIfAborted();
      const result = await service.app.inject({
        method: request.method === "POST" ? "POST" : "GET", url: target.pathname + target.search,
        headers, ...(typeof request.body === "string" ? { payload: request.body } : {}),
      });
      request.signal?.throwIfAborted();
      const responseHeaders = new Headers();
      for (const [key, value] of Object.entries(result.headers)) {
        if (value !== undefined) responseHeaders.set(key, Array.isArray(value) ? value.join(",") : String(value));
      }
      return new Response(result.payload || null, { status: result.statusCode, headers: responseHeaders });
    };
  }
  const request = async (path: string, body?: JsonObject, controls: RequestOptions = {}): Promise<HttpReply> => {
    const requiredToken = controls.admin ? env.HOROSA_HEADLESS_ADMIN_TOKEN : token;
    if (!requiredToken || !TOKEN.test(requiredToken)) {
      throw new HeadlessCommandError(EXIT.auth, "请设置 " + (controls.admin ? "HOROSA_HEADLESS_ADMIN_TOKEN" : "HOROSA_HEADLESS_TOKEN") + "。");
    }
    const headers: Record<string, string> = { authorization: "Bearer " + requiredToken };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (controls.progress) headers.accept = "text/event-stream";
    if (controls.idempotencyKey) headers["idempotency-key"] = controls.idempotencyKey;
    if (controls.requestId) headers["x-request-id"] = controls.requestId;
    if (controls.clientId) headers["x-horosa-client-id"] = controls.clientId;
    if (controls.timeoutMs) headers["x-horosa-timeout-ms"] = String(controls.timeoutMs);
    if (controls.now) headers["x-horosa-now"] = controls.now;
    if (controls.timezone) headers["x-horosa-timezone"] = controls.timezone;
    if (controls.noSettings) headers["x-horosa-no-settings"] = "1";
    const deadline = AbortSignal.timeout((controls.timeoutMs ?? (path.startsWith("/api/v1/tools/") ? 1_800_000 : 120_000)) + 3_000);
    const signal = AbortSignal.any([deadline, ...[controls.signal, options.signal].filter((entry): entry is AbortSignal => Boolean(entry))]);
    let response;
    try {
      response = await send(origin + path, {
        method: body === undefined ? "GET" : "POST", headers, redirect: "error", signal,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      if (options.signal?.aborted || controls.signal?.aborted) throw new HeadlessCommandError(EXIT.interrupted, "已中断。");
      if (deadline.aborted) throw new HeadlessCommandError(EXIT.failed, "等待无头服务响应超时。");
      throw new HeadlessCommandError(EXIT.notRunning, "无法连接本机无头服务。");
    }
    if ([401, 403].includes(response.status)) throw new HeadlessCommandError(EXIT.auth, "无头服务拒绝了当前凭据。");
    let value: unknown;
    if (response.headers.get("content-type")?.toLowerCase().includes("text/event-stream")) {
      value = await consumeEvents(response, (event, data) => {
        if (event === "progress") writeError(typeof data.message === "string" ? data.message : JSON.stringify(data));
      });
    } else {
      try { value = await response.json(); }
      catch { throw new HeadlessCommandError(EXIT.failed, "无头服务没有返回 JSON。"); }
    }
    if (!object(value)) throw new HeadlessCommandError(EXIT.failed, "无头服务返回了无效结果。");
    return { status: typeof value.status === "number" ? value.status : response.status, value };
  };
  return { request, close };
}

function renderReply(reply: HttpReply, path: string, flags: CliFlags, io: Pick<HeadlessCommandIO, "write" | "writeError">): number {
  const { value, status } = reply;
  const ok = status >= 200 && status < 300 && value.ok !== false && (!object(value.result) || value.result.ok !== false);
  const isTool = path.startsWith("/api/v1/tools/") || Object.hasOwn(READ_ALIASES, path.slice("/api/v1/".length).split("?", 1)[0] ?? "");
  const toolResponse = typeof value.text === "string" ? value.text : JSON.stringify(value);
  if (flags.data) {
    if (ok) io.write(JSON.stringify(Object.hasOwn(value, "data") ? value.data : typeof value.text === "string" ? value.text.trim() : value));
    else io.writeError(toolResponse);
  } else if (flags.json) io.write(JSON.stringify(value, null, 2));
  else if (isTool) (ok ? io.write : io.writeError)(toolResponse);
  else io.write(JSON.stringify(value, null, 2));
  if (ok) return EXIT.success;
  const code = object(value.error) ? value.error.code : undefined;
  if (code === "NOT_READY") return EXIT.notRunning;
  return isTool && (code === "E_TOOL_DISABLED" || (typeof code === "string" && code.startsWith("E_")) || status === 422)
    ? EXIT.tool : EXIT.failed;
}

function callPath(name: string, controls: RequestOptions) {
  if (!TOOL_NAME.test(name)) usageError("工具名称无效。");
  const params = new URLSearchParams();
  if (controls.data) params.set("text", "0");
  if (controls.progress) params.set("stream", "1");
  return "/api/v1/tools/" + name + (params.size ? "?" + params.toString() : "");
}

async function approve(
  action: string, flags: CliFlags, env: NodeJS.ProcessEnv,
  confirm: HeadlessCliOptions["confirm"], review?: () => Promise<string>,
) {
  if (flags.yes && env.HOROSA_ALLOW_UNATTENDED_APPROVAL === "1") return;
  if (confirm && await confirm((await review?.() ?? "") + action)) return;
  if (!confirm && process.stdin.isTTY && process.stderr.isTTY) {
    const prompt = createPrompt({ input: process.stdin, output: process.stderr });
    try {
      if (/^(y|yes)$/i.test((await prompt.question((await review?.() ?? "") + action + "？[y/N] ")).trim())) return;
    } finally { prompt.close(); }
  }
  throw new HeadlessCommandError(EXIT.confirmation, "此操作需要本人确认 " + action);
}

function manualPath(command: string, args: string[]) {
  if (command === "undo" && args.length === 1) return { path: "/admin/actions/" + encodeURIComponent(args[0]!) + "/undo", confirm: true };
  if (!(args.length === 2 && args[1])) return undefined;
  const [operation, id] = [args[0]!, encodeURIComponent(args[1]!)];
  if (command === "proposals" && ["accept", "reject", "revert"].includes(operation) ||
    command === "approvals" && ["accept", "reject"].includes(operation) ||
    command === "actions" && operation === "undo") {
    return { path: "/admin/" + command + "/" + id + "/" + operation, confirm: true };
  }
  if (command === "tasks" && ["pause", "cancel", "resume", "start", "run"].includes(operation)) {
    return { path: "/admin/tasks/" + id + "/" + operation, confirm: !["pause", "cancel"].includes(operation) };
  }
  return undefined;
}

async function runStdio(env: NodeJS.ProcessEnv, io: Pick<HeadlessCommandIO, "input" | "write" | "writeError" | "signal">) {
  const { createHeadlessFromEnv } = await import("./bootstrap.js");
  const service = await createHeadlessFromEnv(env, { resident: true });
  const input = createInterface({ input: Readable.from(io.input), crlfDelay: Infinity });
  const pending = new Set<Promise<void>>();
  let session = "";
  let initialized: Promise<void> = Promise.resolve();
  async function handle(raw: string, handshake: boolean) {
    const response = await service.app.inject({
      method: "POST", url: "/mcp", payload: raw,
      headers: { authorization: "Bearer " + service.toolToken, "content-type": "application/json",
        accept: "application/json, text/event-stream", host: "127.0.0.1", ...(session ? { "mcp-session-id": session } : {}) },
    });
    if (handshake && typeof response.headers["mcp-session-id"] === "string") session = response.headers["mcp-session-id"];
    if (!response.payload) return;
    if (String(response.headers["content-type"]).includes("text/event-stream")) {
      for (const frame of response.payload.split(/\r?\n\r?\n/)) {
        const data = frame.split(/\r?\n/).filter((line: string) => line.startsWith("data:")).map((line: string) => line.slice(5).trimStart()).join("\n");
        if (data) io.write(JSON.stringify(JSON.parse(data)));
      }
    } else io.write(JSON.stringify(JSON.parse(response.payload)));
  }
  const stop = () => input.close();
  io.signal?.addEventListener("abort", stop, { once: true });
  try {
    for await (const raw of input) {
      if (!raw.trim() || io.signal?.aborted) continue;
      let handshake = false;
      try {
        const message: unknown = JSON.parse(raw);
        handshake = object(message) && message.method === "initialize";
      } catch { /* The same JSON-RPC parser produces the parse error. */ }
      const job = initialized.then(() => handle(raw, handshake)).catch(() => io.writeError("无头 MCP 请求未能完成。"));
      if (handshake) initialized = job;
      pending.add(job);
      void job.then(() => pending.delete(job));
    }
    await Promise.allSettled(pending);
    return io.signal?.aborted ? EXIT.interrupted : EXIT.success;
  } finally {
    io.signal?.removeEventListener("abort", stop);
    input.close();
    await service.close();
  }
}

async function serve(env: NodeJS.ProcessEnv, flags: CliFlags, io: Pick<HeadlessCommandIO, "write" | "signal">) {
  if (!env.HOROSA_HEADLESS_TOKEN || !TOKEN.test(env.HOROSA_HEADLESS_TOKEN)) throw new HeadlessCommandError(EXIT.auth, "请设置 HOROSA_HEADLESS_TOKEN。");
  const { serveHeadlessFromEnv } = await import("./bootstrap.js");
  const configured = { ...env, ...(flags.port ? { HOROSA_HEADLESS_PORT: flags.port } : {}),
    ...(flags.noRest ? { HOROSA_HEADLESS_NO_REST: "1" } : {}) };
  let service: Awaited<ReturnType<typeof serveHeadlessFromEnv>>;
  try { service = await serveHeadlessFromEnv(configured); }
  catch { throw new HeadlessCommandError(EXIT.notRunning, "无法启动本机无头服务。"); }
  io.write("无头服务已监听 " + service.address);
  const controller = new AbortController();
  const signal = io.signal ?? controller.signal;
  const interrupt = () => controller.abort();
  if (!io.signal) {
    process.once("SIGINT", interrupt);
    process.once("SIGTERM", interrupt);
  }
  try {
    if (!signal.aborted) await new Promise<void>(done => signal.addEventListener("abort", () => done(), { once: true }));
    return EXIT.interrupted;
  } finally {
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", interrupt);
    await service.close();
  }
}

const READ_ALIASES = { records: "list_records", tasks: "list_tasks", context: "get_current_context", proposals: "list_proposals",
  actions: "list_actions", materials: "search_materials" } as const;
const transportModes = new Set(["--local", "--server"]);

export async function runHeadlessCli(argv: string[], options: HeadlessCliOptions = {}): Promise<number> {
  const env = options.env ?? process.env;
  const write = options.write ?? (text => { process.stdout.write(text + "\n"); });
  const writeError = options.writeError ?? (text => { process.stderr.write(text + "\n"); });
  const io = { signal: options.signal, write, writeError, cwd: options.cwd ?? process.cwd(), input: options.input ?? process.stdin };
  let close: (() => Promise<void>) | undefined;
  try {
    const firstCommand = argv.find(word => !transportModes.has(word));
    const batch = firstCommand === "batch" || firstCommand === "verify";
    const parsed = batch ? { flags: flagsOf(argv.filter(word => transportModes.has(word))).flags,
      args: argv.filter(word => !transportModes.has(word)) } : flagsOf(argv);
    const { flags, args: [command = "help", ...args] } = parsed;
    if (flags.version || command === "version") { write("horosa " + HEADLESS_VERSION); return EXIT.success; }
    if (flags.help || command === "help") { write(HELP); return EXIT.success; }
    if (command === "serve") {
      if (args.length) usageError("serve 需要 --port 或 --no-rest 选项。");
      return await serve(env, flags, io);
    }
    if (command === "mcp") {
      if (args.length) usageError("mcp 无需参数。");
      return await runStdio(env, io);
    }
    const client = await makeClient(env, flags, options, writeError);
    close = client.close;
    const sendTool = async (name: string, params: JsonObject, controls: CastControls = {}): Promise<ToolResult> => {
      const { status, value } = await client.request(callPath(name, { data: true }), params, controls);
      if (status === 503 && object(value.error) && value.error.code === "NOT_READY") {
        throw new HeadlessCommandError(EXIT.notRunning, "本机计算服务未就绪。");
      }
      let envelope = value;
      if (typeof value.text === "string") {
        try { const text = JSON.parse(value.text) as unknown; if (object(text)) envelope = text; }
        catch { /* A successful tool may return plain text. */ }
      }
      return { ok: status >= 200 && status < 300 && value.ok === true,
        ...(typeof value.text === "string" ? { text: value.text } : {}), data: value.data,
        assumptions: value.assumptions ?? envelope.assumptions,
        ...(object(value.error) ? { error: value.error as ToolResult["error"] } : {}),
      };
    };
    if (batch) {
      const sample = !options.request && !options.celebrities ? createCelebrityStore(env.HOROSA_HEADLESS_ASSET_DIR ||
        fileURLToPath(new URL("../../../../web/public/", import.meta.url))) : undefined;
      const batchIO: HeadlessCommandIO = { ...io, call: sendTool, celebrities: options.celebrities ?? sample?.sample,
        engineVersion: async () => {
          const reply = await client.request("/api/v1");
          if (typeof reply.value.version !== "string" || reply.status >= 400) throw new HeadlessCommandError(EXIT.failed, "无法读取计算引擎版本。");
          return reply.value.version;
        } };
      try { return command === "batch" ? await runHeadlessBatch(args, batchIO) : await runHeadlessVerify(args, batchIO); }
      finally { await sample?.close(); }
    }
    const manual = manualPath(command, args);
    let path: string, body: JsonObject | undefined;
    let admin = false;
    if (manual) {
      const review = command === "proposals" ? async () => {
        try {
          const { value } = await client.request("/admin/proposals", undefined, { admin: true });
          const list = value.data ?? value.proposals;
          const matching = Array.isArray(list) ? list.find(proposal => object(proposal) && proposal.id === args[1]) : undefined;
          return matching ? JSON.stringify(matching, null, 2) + "\n" : "";
        } catch { return ""; }
      } : undefined;
      if (manual.confirm) await approve([command, ...args].join(" "), flags, env, options.confirm, review);
      path = manual.path;
      admin = true;
      body = {};
    } else if (command === "call") {
      const [name, ...tokens] = args;
      if (!name) usageError("call 需要工具名称。");
      path = callPath(name, flags);
      body = await argumentsOf(tokens, io.input);
    } else if (command === "doctor" && args.length === 0) {
      path = callPath("get_diagnostics", flags); body = {};
    } else if (command === "cancel" && args.length === 1) {
      path = "/api/v1/requests/" + encodeURIComponent(args[0]!) + "/cancel"; body = {};
    } else if (command === "describe" && args.length === 1) {
      const { value } = await client.request("/api/v1/tools", undefined, flags);
      const tools = value.tools ?? (object(value.data) ? value.data.tools : undefined);
      const match = Array.isArray(tools) ? tools.find(item => object(item) && item.name === args[0]) : undefined;
      if (!match) throw new HeadlessCommandError(EXIT.usage, "目录中没有该工具 " + args[0]);
      write(JSON.stringify(match, null, flags.json ? 2 : 0));
      return EXIT.success;
    } else if (Object.hasOwn(READ_ALIASES, command)) {
      const alias = command as keyof typeof READ_ALIASES;
      const tokens = ["proposals", "tasks"].includes(alias) && args[0] === "list" ? args.slice(1) : [...args];
      if ((alias === "records" || alias === "materials") && tokens[0] && !/^(?:-|\s*\{)|=/.test(tokens[0])) tokens[0] = "query=" + tokens[0];
      if (flags.fields && alias === "records") tokens.push("fields=" + flags.fields);
      const values = await argumentsOf(tokens, io.input);
      const query = new URLSearchParams();
      const entries = Object.entries(values);
      if (!flags.progress && !flags.timeoutMs && !flags.idempotencyKey && entries.every(([, value]) => typeof value === "string")) {
        for (const [key, value] of entries) query.set(key, String(value));
        if (flags.data) query.set("text", "0");
        path = "/api/v1/" + alias + (query.size ? "?" + query.toString() : "");
      } else { path = callPath(READ_ALIASES[alias], flags); body = values; }
    } else if (command === "status" && !args.length) path = "/api/v1";
    else if (["tools", "resources", "prompts"].includes(command) && !args.length) {
      path = "/api/v1/" + command + (flags.cursor ? "?cursor=" + encodeURIComponent(flags.cursor) : "");
    } else if (command === "templates" && !args.length) path = "/api/v1/resources/templates";
    else if (command === "read" && args.length === 1) path = "/api/v1/resources/read?uri=" + encodeURIComponent(args[0]!);
    else if (command === "prompt" && args[0]) {
      path = "/api/v1/prompts/" + encodeURIComponent(args[0]);
      body = await argumentsOf(args.slice(1), io.input);
    } else if ((command === "ai" && (!args.length || args.join(" ") === "status")) ||
      (["config", "approvals"].includes(command) && !args.length)) {
      path = "/admin/" + command;
      admin = true;
    } else usageError("命令或参数无效。运行 help 查看支持的命令。");
    const reply = await client.request(path, body, { ...flags, admin });
    return renderReply(reply, path, flags, io);
  } catch (error) {
    if (options.signal?.aborted) return EXIT.interrupted;
    writeError(error instanceof Error ? error.message : "无头命令未能执行。");
    return error instanceof HeadlessCommandError ? error.exitCode : EXIT.failed;
  } finally { await close?.(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try { process.exitCode = await runHeadlessCli(process.argv.slice(2), { signal: controller.signal }); }
  finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
}
