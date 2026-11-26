import { pathToFileURL } from "node:url";
import { createExternalServer } from "./server.js";
import { DEFAULT_EXTERNAL_CORE_URL } from "./publicReferenceTools.js";
import { defaultStateFile, ExternalError, readAdminToken } from "./workflow.js";
import { resolve } from "node:path";

export interface CliOptions { env?: NodeJS.ProcessEnv; write?: (text: string) => void; writeError?: (text: string) => void; request?: (url: string, init: RequestInit) => Promise<Response> }
type ToolResult = { ok?: boolean; text?: string; data?: unknown; message?: string };

export async function runExternalCli(args: string[], options: CliOptions = {}): Promise<number> {
  const env = options.env ?? process.env;
  const write = options.write ?? ((text: string) => process.stdout.write(text + "\n"));
  const command = args[0] || "help";
  const dataOnly = command === "call" && args.includes("--data");
  const writeError = options.writeError ?? ((text: string) => process.stderr.write(text + "\n"));
  const issue = dataOnly ? writeError : write;
  if (["help", "--help", "-h"].includes(command)) {
    write("Horosa Mobile 外部连接（v3.12 MCP / REST / 终端）\nserve · status · tools · records · tasks · call <工具名> '<JSON对象>'\ncall 可加 --idempotency-key <键> --request-id <请求标识> --client-id <客户端> --progress；cancel <请求标识> 取消执行。\nproposals · actions；proposals accept <提案ID> --fields name,notes --yes；proposals reject|revert <提案ID> --yes；actions undo <操作ID> --yes。\nadmin-token 在本机显示独立管理员凭据；管理命令读取 HOROSA_EXTERNAL_ADMIN_TOKEN 或本机凭据文件。提案只支持姓名与备注，采纳和撤销均需人工明确确认。\n服务端账号令牌：HOROSA_ACCESS_TOKEN；接口地址：HOROSA_EXTERNAL_URL（缺省 http://127.0.0.1:39981）。\nMCP HTTP 地址：http://127.0.0.1:39981/mcp（同一 Bearer 令牌）；REST / CLI 共用全部真实计算模块与账号工具。\nserve 的上游：HOROSA_API_BASE_URL（缺省 http://127.0.0.1:8091）。HOROSA_EXTERNAL_STATE_FILE 指定提案与幂等状态文件；浏览器本机档案不通过此接口读取。");
    write(`call --data 只输出一行 JSON 数据，进度和错误写入标准错误。\n本机历法、参考表与玄史服务地址由 HOROSA_EXTERNAL_CORE_URL 设置，默认 ${DEFAULT_EXTERNAL_CORE_URL}。`);
    return 0;
  }
  const stateFile = env.HOROSA_EXTERNAL_STATE_FILE ? resolve(env.HOROSA_EXTERNAL_STATE_FILE) : defaultStateFile();
  if (command === "admin-token") {
    if (args.length !== 1) { write("admin-token 不接受参数。"); return 2; }
    try { write(env.HOROSA_EXTERNAL_ADMIN_TOKEN || await readAdminToken(stateFile)); return 0; }
    catch { write("无法读取本机管理员凭据文件。"); return 3; }
  }
  if (command === "serve") {
    if (args.length !== 1) { write("serve 不接受其它参数；端口使用 HOROSA_EXTERNAL_PORT。"); return 2; }
    const port = Number(env.HOROSA_EXTERNAL_PORT || 39981);
    if (!Number.isSafeInteger(port) || port < 1 || port > 65535) { write("HOROSA_EXTERNAL_PORT 必须为 1–65535。"); return 2; }
    let app: Awaited<ReturnType<typeof createExternalServer>> | undefined;
    try {
      app = await createExternalServer({ upstreamBaseUrl: env.HOROSA_API_BASE_URL || "http://127.0.0.1:8091",
        stateFile, adminToken: env.HOROSA_EXTERNAL_ADMIN_TOKEN, referenceBaseUrl: env.HOROSA_EXTERNAL_CORE_URL });
      await app.listen({ host: "127.0.0.1", port });
      const running = app;
      const shutdown = () => { void running.close(); };
      process.once("SIGINT", shutdown); process.once("SIGTERM", shutdown);
      write(`外部 REST：http://127.0.0.1:${port}/api/v1；MCP HTTP：http://127.0.0.1:${port}/mcp（沿用服务端账号令牌）`);
      return 0;
    } catch (error) {
      await app?.close();
      write(error instanceof ExternalError && error.code === "EXTERNAL_STATE_LOCKED" ? error.message : "外部 REST 启动失败，请检查端口与上游地址。");
      return 3;
    }
  }
  let path: string;
  let body: unknown;
  let admin = false, progress = false, yes = false;
  let fields = "", idempotencyKey = "", requestId = "", clientId = "";
  const positional: string[] = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]!;
    if (arg === "--data" && dataOnly) continue;
    if (arg === "--yes") yes = true;
    else if (arg === "--progress") progress = true;
    else if (["--fields", "--idempotency-key", "--request-id", "--client-id"].includes(arg)) {
      const value = args[++index];
      if (!value || value.startsWith("--") || value.length > 128) { issue("选项缺少有效值（最多 128 字符）。"); return 2; }
      if (arg === "--fields") fields = value;
      else if (arg === "--idempotency-key") idempotencyKey = value;
      else if (arg === "--request-id") requestId = value;
      else clientId = value;
    } else if (arg.startsWith("--")) { issue("未知选项。"); return 2; }
    else positional.push(arg);
  }
  if (["status", "tools", "records", "tasks"].includes(command)) {
    if (positional.length !== 1 || progress || yes || fields || idempotencyKey || requestId || clientId) { write("此命令不接受参数。"); return 2; }
    path = command === "status" ? "" : `/${command}`;
  } else if (command === "call" && positional[1] && /^[a-z][a-z0-9_]{0,47}$/.test(positional[1]) && positional.length <= 3 && !yes && !fields) {
    try {
      body = JSON.parse(positional[2] || "{}");
      if (!body || typeof body !== "object" || Array.isArray(body)) throw Error();
    } catch { issue("工具参数必须是有效的 JSON 对象。"); return 2; }
    path = `/tools/${positional[1]}`;
    if (progress) path += "?stream=1";
  } else if (["proposals", "actions"].includes(command) && positional.length === 1 && !yes && !fields && !progress && !idempotencyKey && !requestId && !clientId) {
    path = `/admin/${command}`; admin = true;
  } else if ((command === "proposals" && ["accept", "reject", "revert"].includes(positional[1] || "") || command === "actions" && positional[1] === "undo") && positional.length === 3 && yes && !progress && !idempotencyKey && !requestId && !clientId) {
    if (positional[1] === "accept") {
      const selected = fields.split(",");
      if (!selected.length || selected.some((field) => !["name", "notes"].includes(field)) || new Set(selected).size !== selected.length) { write("采纳需使用 --fields name、notes 或 name,notes 逐字段选择。"); return 2; }
      body = { fields: selected };
    } else { if (fields) { write("此操作不接受 --fields。"); return 2; } body = {}; }
    path = `/admin/${command}/${encodeURIComponent(positional[2]!)}/${positional[1]}`; admin = true;
  } else if (command === "cancel" && positional.length === 2 && !yes && !fields && !progress && !idempotencyKey && !requestId) {
    path = `/requests/${encodeURIComponent(positional[1]!)}/cancel`; body = {};
  } else { issue("未知命令；运行 help 查看支持范围。"); return 2; }
  const token = env.HOROSA_ACCESS_TOKEN || "";
  if (!token || /[\s\x00-\x1f\x7f]/.test(token)) { issue("请先设置 HOROSA_ACCESS_TOKEN（服务端账号访问令牌）。"); return 4; }
  const printResult = (result: ToolResult, ok: boolean) => {
    if (!dataOnly) write(JSON.stringify(result, null, 2));
    else if (ok) write(JSON.stringify(result.data === undefined ? result.text ?? "" : result.data));
    else writeError(JSON.stringify(result));
  };
  try {
    const url = new URL(env.HOROSA_EXTERNAL_URL || "http://127.0.0.1:39981");
    if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || !["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash || !["", "/", "/api/v1", "/api/v1/"].includes(url.pathname)) { issue("外部连接地址必须为本机回环 HTTP(S)，路径只允许 /api/v1。"); return 2; }
    const headers: Record<string, string> = { authorization: `Bearer ${token}`, "content-type": "application/json" };
    if (admin) headers["x-horosa-admin-token"] = env.HOROSA_EXTERNAL_ADMIN_TOKEN || await readAdminToken(stateFile);
    if (idempotencyKey) headers["idempotency-key"] = idempotencyKey;
    if (requestId) headers["x-request-id"] = requestId;
    if (clientId) headers["x-horosa-client-id"] = clientId;
    if (progress) headers.accept = "text/event-stream";
    const response = await (options.request ?? fetch)(url.origin + "/api/v1" + path, { method: body === undefined ? "GET" : "POST", headers, redirect: "error", signal: AbortSignal.timeout(45000), ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    if (progress && response.headers.get("content-type")?.includes("text/event-stream")) {
      let terminal: ToolResult | undefined;
      const reader = response.body?.getReader(); if (!reader) throw Error("missing stream");
      const decoder = new TextDecoder(); let buffer = "";
      while (true) {
        const chunk = await reader.read(); buffer += decoder.decode(chunk.value, { stream: !chunk.done }).replace(/\r\n/g, "\n");
        let boundary: number;
        while ((boundary = buffer.indexOf("\n\n")) >= 0) {
          const frame = buffer.slice(0, boundary); buffer = buffer.slice(boundary + 2);
          const event = frame.split("\n").find((line) => line.startsWith("event:"))?.slice(6).trim();
          const data = frame.split("\n").filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
          if (!data) continue;
          const value = JSON.parse(data) as ToolResult;
          if (event === "progress") issue(value.message || data);
          if (event === "result") terminal = value;
        }
        if (chunk.done) break;
      }
      const ok = response.ok && terminal?.ok === true;
      if (terminal) printResult(terminal, ok);
      else if (dataOnly) writeError("外部接口未返回工具结果。");
      return ok ? 0 : 1;
    }
    const result = await response.json() as ToolResult;
    const ok = response.ok && result.ok !== false;
    printResult(result, ok);
    return response.status === 401 || response.status === 403 ? 4 : ok ? 0 : 1;
  } catch { issue("外部接口不可达或未返回 JSON，请启动 REST 服务并检查地址。"); return 3; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await runExternalCli(process.argv.slice(2));
