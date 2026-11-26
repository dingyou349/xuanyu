import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import { randomUUID } from "node:crypto";
import { CALCULATION_TOOLS } from "./calculationTools.js";
import { createExternalReferenceTransport, DEFAULT_EXTERNAL_CORE_URL, isPublicReferenceTool, PUBLIC_REFERENCE_TOOLS,
  readExternalReferenceTool, type ExternalReferenceTransport } from "./publicReferenceTools.js";
import { createWorkflow, defaultStateFile, readAdminToken, sameSecret, checkCancelled, cancelled, ExternalError, type EditableField } from "./workflow.js";

export interface ExternalRequest { path: string; method: "GET" | "POST" | "PATCH"; body?: unknown; authorization: string; signal?: AbortSignal }
export interface ExternalResponse { status: number; body: unknown }
const id = { type: "string", pattern: "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$" };
const sourceChartIds = { type: "array", minItems: 1, maxItems: 4, uniqueItems: true, items: id };
const object = (properties: Record<string, unknown> = {}, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
const ACCOUNT_TOOLS = [
  { name: "list_records", title: "列出服务端命盘存档", method: "GET", path: "/charts/summaries", inputSchema: object() },
  { name: "get_record", title: "读取一张服务端完整命盘", method: "GET", path: "/charts/{id}", inputSchema: object({ id }, ["id"]) },
  { name: "list_tasks", title: "列出 AI 分析任务", method: "GET", path: "/ai/analyses", inputSchema: object() },
  { name: "get_analysis", title: "读取 AI 分析任务及结果", method: "GET", path: "/ai/analyses/{id}", inputSchema: object({ id }, ["id"]) },
  { name: "preview_analysis", title: "预览将共享的命盘事实", method: "POST", path: "/ai/preview", inputSchema: object({ sourceChartIds }, ["sourceChartIds"]) },
  { name: "run_analysis", title: "按已确认的事实预览提交异步分析", method: "POST", path: "/ai/analyses", inputSchema: object({ sourceChartIds, question: { type: "string", minLength: 1, maxLength: 2000 }, template: { type: "string", enum: ["general", "focus"] }, previewHash: { type: "string", pattern: "^[a-fA-F0-9]{64}$" }, shareConfirmed: { type: "boolean" }, parentId: id }, ["sourceChartIds", "question", "template", "previewHash", "shareConfirmed"]) },
] as const;
const WORKFLOW_TOOLS = [
  { name: "propose_record_edit", title: "提出姓名或备注修改提案，等待人工逐字段采纳", method: "POST", path: "", inputSchema: object({ recordId: id, changes: { ...object({ name: { type: "string", maxLength: 80 }, notes: { type: "string", maxLength: 20000 } }), minProperties: 1 }, reason: { type: "string", minLength: 1, maxLength: 2000 } }, ["recordId", "changes", "reason"]) },
  { name: "list_proposals", title: "列出当前账号的修改提案", method: "GET", path: "", inputSchema: object() },
  { name: "list_actions", title: "列出当前账号的人工采纳与撤销记录", method: "GET", path: "", inputSchema: object() },
] as const;
export const EXTERNAL_TOOLS = [...ACCOUNT_TOOLS, ...CALCULATION_TOOLS, ...WORKFLOW_TOOLS, ...PUBLIC_REFERENCE_TOOLS] as const;
export const MCP_PROTOCOL_VERSIONS = ["2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25"];

export function validateUpstreamBaseUrl(raw: string): string {
  const url = new URL(raw);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(url.protocol === "http:" && local)) || url.username || url.password || url.search || url.hash || !["", "/", "/api/v1", "/api/v1/"].includes(url.pathname)) throw Error("服务地址必须为 HTTPS 或本机回环 HTTP，路径只允许 /api/v1");
  return url.origin + "/api/v1";
}

export function createExternalTransport(baseUrl: string): (request: ExternalRequest) => Promise<ExternalResponse> {
  const base = validateUpstreamBaseUrl(baseUrl);
  return async (request) => {
    const response = await fetch(base + request.path, { method: request.method, redirect: "error", signal: request.signal ? AbortSignal.any([request.signal, AbortSignal.timeout(45000)]) : AbortSignal.timeout(45000), headers: { authorization: request.authorization, "content-type": "application/json" }, ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }) });
    return { status: response.status, body: await response.json() };
  };
}

function failed(status: number, value: unknown) {
  const body = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const detail = body.error && typeof body.error === "object" ? body.error as Record<string, unknown> : body;
  return { status: [401, 403, 404, 429, 503, 504].includes(status) ? status : 422, body: { ok: false, text: "工具调用未完成", error: { code: typeof detail.code === "string" ? detail.code : "UPSTREAM_ERROR", message: typeof detail.message === "string" ? detail.message : "服务未返回可用结果" } } };
}

/** Separate loopback facade; the frozen cloud API remains untouched. */
export async function createExternalServer(options: { upstream?: (request: ExternalRequest) => Promise<ExternalResponse>; upstreamBaseUrl?: string;
  stateFile?: string; adminToken?: string; referenceTransport?: ExternalReferenceTransport; referenceBaseUrl?: string } = {}) {
  const upstream = options.upstream ?? createExternalTransport(options.upstreamBaseUrl || "http://127.0.0.1:8091");
  const reference = options.referenceTransport ?? createExternalReferenceTransport(options.referenceBaseUrl || DEFAULT_EXTERNAL_CORE_URL);
  const stateFile = options.stateFile ?? defaultStateFile();
  const workflow = await createWorkflow(upstream, stateFile);
  let adminSecret: Promise<string> | undefined;
  const app = Fastify({ bodyLimit: 32768, ajv: { customOptions: { removeAdditional: false, coerceTypes: false, useDefaults: false } } });
  app.addHook("onClose", async () => { await workflow.close(); });
  try { await app.register(cors, { origin(origin, callback) {
    if (!origin) { callback(null, false); return; }
    try { callback(null, ["localhost", "127.0.0.1", "[::1]", "tauri.localhost"].includes(new URL(origin).hostname)); }
    catch { callback(null, false); }
  }, credentials: false, allowedHeaders: ["Authorization", "Content-Type", "MCP-Protocol-Version", "X-Horosa-Admin-Token", "Idempotency-Key", "X-Horosa-Client-Id", "X-Request-Id"], exposedHeaders: ["X-Request-Id"], methods: ["GET", "POST", "OPTIONS"] }); }
  catch (error) { await workflow.close(); throw error; }
  app.addHook("preHandler", async (request, reply) => {
    if (!/^Bearer [^\s\x00-\x1f\x7f]{1,8192}$/.test(request.headers.authorization || "")) return reply.code(401).send({ ok: false, error: { code: "UNAUTHORIZED", message: "需要服务端账号访问令牌" } });
  });
  const catalog = EXTERNAL_TOOLS.map(({ name, title, inputSchema }) => ({ name, title, description: title, inputSchema,
    annotations: { readOnlyHint: !["run_analysis", "propose_record_edit"].includes(name), destructiveHint: false, idempotentHint: !["run_analysis", "propose_record_edit"].includes(name), openWorldHint: false } }));
  const active = new Map<string, AbortController>();
  const scope = (accountId: string, clientId: string, requestId: string) => JSON.stringify([accountId, clientId, requestId]);
  const header = (request: FastifyRequest, name: string) => typeof request.headers[name] === "string" ? String(request.headers[name]) : "";
  const clientIdentity = (request: FastifyRequest, meta?: unknown) => {
    const supplied = meta && typeof meta === "object" && !Array.isArray(meta) ? (meta as Record<string, unknown>).clientId : undefined;
    return (typeof supplied === "string" ? supplied : header(request, "x-horosa-client-id")) || "default";
  };
  const success = (data: unknown): ExternalResponse => ({ status: 200, body: { ok: true, text: JSON.stringify(data), data } });
  const errorResult = (error: unknown): ExternalResponse => error instanceof ExternalError ? { status: error.status, body: { ok: false, error: { code: error.code, message: error.message } } } : { status: 503, body: { ok: false, error: { code: "SERVICE_UNAVAILABLE", message: "无法连接服务端，请检查服务与地址" } } };
  type Progress = (value: { requestId: string; progress: number; total: number; message: string }) => void;
  async function executeTool(tool: typeof EXTERNAL_TOOLS[number], args: Record<string, unknown>, request: FastifyRequest,
    reply: FastifyReply, progress?: Progress, mcp?: { requestId: string; accountId: string }) {
    const authorization = request.headers.authorization!;
    const requestId = mcp?.requestId ?? (header(request, "x-request-id") || randomUUID());
    const idempotencyKey = header(request, "idempotency-key");
    const client = clientIdentity(request);
    if (requestId.length > 128 || idempotencyKey.length > 128 || client.length > 128) return errorResult(new ExternalError(400, "INVALID_PARAMS", "请求标识长度不能超过 128"));
    reply.header("X-Request-Id", requestId);
    const controller = new AbortController();
    const onDisconnect = () => { if (!reply.raw.writableEnded) controller.abort(cancelled()); };
    reply.raw.once("close", onDisconnect);
    let registered: string | undefined;
    const emit = (step: number, message: string) => progress?.({ requestId, progress: step, total: 3, message });
    try {
      emit(0, "正在校验请求");
      const name = tool.name;
      const localReference = isPublicReferenceTool(name);
      const stateful = WORKFLOW_TOOLS.some((item) => item.name === name);
      const needsRequestScope = stateful || Boolean(idempotencyKey || progress || mcp || header(request, "x-request-id"));
      const needsIdentity = needsRequestScope || localReference || "fixedKind" in tool;
      const accountId = mcp?.accountId ?? (needsIdentity ? await workflow.identity(authorization, controller.signal) : "");
      if (needsRequestScope) {
        registered = scope(accountId, client, requestId);
        if (active.has(registered)) throw new ExternalError(409, "REQUEST_ID_CONFLICT", "当前账号的同一客户端已有相同请求标识在执行");
        active.set(registered, controller);
      }
      emit(1, "已验证账号，正在读取与计算");
      const operation = async (): Promise<ExternalResponse> => {
        checkCancelled(controller.signal);
        if (tool.name === "propose_record_edit") { const data = await workflow.stage(accountId, authorization, args, controller.signal); emit(2, "提案已暂存，等待人工选择字段"); return success(data); }
        if (tool.name === "list_proposals") return success(workflow.listProposals(accountId));
        if (tool.name === "list_actions") return success(workflow.listActions(accountId));
        if (localReference) {
          const data = await readExternalReferenceTool(name, args, reference, controller.signal);
          emit(2, "本机参考资料已返回");
          return success(data);
        }
        const path = tool.path.replace("{id}", encodeURIComponent(String(args.id || "")));
        const body = "fixedKind" in tool && tool.path === "/charts/calculate" ? { name: "外部排盘", ...args, ...(tool.fixedKind ? { kind: tool.fixedKind } : {}) } : args;
        const result = await upstream({ method: tool.method, path, authorization, signal: controller.signal, ...(tool.method === "POST" ? { body } : {}) });
        // A completed remote write remains recorded even if cancellation arrived with its response.
        if (tool.method !== "POST" || tool.path === "/charts/calculate") checkCancelled(controller.signal);
        emit(2, "服务端已返回结果");
        return result.status >= 400 ? failed(result.status, result.body) : success(result.body);
      };
      const result = idempotencyKey ? await workflow.once(accountId, client, tool.name, idempotencyKey, args, operation) : await operation();
      emit(3, "请求已完成"); return result;
    } catch (error) { return errorResult(controller.signal.aborted ? cancelled() : error); }
    finally { if (registered && active.get(registered) === controller) active.delete(registered); reply.raw.off("close", onDisconnect); }
  }
  const openStream = (request: FastifyRequest, reply: FastifyReply) => {
    reply.raw.statusCode = 200;
    reply.header("content-type", "text/event-stream; charset=utf-8").header("cache-control", "no-cache").header("connection", "keep-alive");
    for (const [name, value] of Object.entries(reply.getHeaders())) if (value !== undefined) reply.raw.setHeader(name, value);
    reply.hijack(); reply.raw.flushHeaders();
    const write = (event: string, value: unknown) => { if (!reply.raw.destroyed) reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`); };
    const heartbeat = setInterval(() => { if (!reply.raw.destroyed) reply.raw.write(": keepalive\n\n"); }, 15000);
    request.raw.once("aborted", () => clearInterval(heartbeat));
    return { write, end: () => { clearInterval(heartbeat); reply.raw.end(); } };
  };
  async function requireAdmin(request: FastifyRequest) {
    const accountId = await workflow.identity(request.headers.authorization!);
    adminSecret ??= Promise.resolve(options.adminToken || process.env.HOROSA_EXTERNAL_ADMIN_TOKEN || "").then((token) => token || readAdminToken(stateFile));
    if (!sameSecret(await adminSecret, header(request, "x-horosa-admin-token"))) throw new ExternalError(403, "ADMIN_REQUIRED", "需要独立的本机管理员凭据");
    return accountId;
  }
  for (const kind of ["proposals", "actions"] as const) app.get(`/api/v1/admin/${kind}`, async (request, reply) => {
    try { const accountId = await requireAdmin(request); return { ok: true, data: kind === "proposals" ? workflow.listProposals(accountId) : workflow.listActions(accountId) }; }
    catch (error) { const result = errorResult(error); return reply.code(result.status).send(result.body); }
  });
  for (const operation of ["accept", "reject", "revert", "check"] as const) app.post(`/api/v1/admin/proposals/:id/${operation}`, {
    schema: { body: operation === "accept" ? object({ fields: { type: "array", minItems: 1, maxItems: 2, uniqueItems: true, items: { type: "string", enum: ["name", "notes"] } } }, ["fields"]) : operation === "reject" ? object({ note: { type: "string", maxLength: 2000 } }) : object() },
  }, async (request, reply) => {
    try {
      const accountId = await requireAdmin(request), id = (request.params as { id: string }).id, body = request.body as { fields?: EditableField[]; note?: string };
      const data = operation === "accept" ? await workflow.accept(accountId, request.headers.authorization!, id, body.fields!) : operation === "reject" ? await workflow.reject(accountId, id, body.note) : operation === "revert" ? await workflow.revert(accountId, request.headers.authorization!, id) : await workflow.check(accountId, request.headers.authorization!, id);
      return { ok: true, data };
    } catch (error) { const result = errorResult(error); return reply.code(result.status).send(result.body); }
  });
  app.post("/api/v1/admin/actions/:id/undo", { schema: { body: object() } }, async (request, reply) => {
    try { const accountId = await requireAdmin(request); return { ok: true, data: await workflow.revert(accountId, request.headers.authorization!, (request.params as { id: string }).id, true) }; }
    catch (error) { const result = errorResult(error); return reply.code(result.status).send(result.body); }
  });
  app.post("/api/v1/requests/:id/cancel", { schema: { body: object() } }, async (request, reply) => {
    try {
      const accountId = await workflow.identity(request.headers.authorization!), id = (request.params as { id: string }).id;
      const controller = active.get(scope(accountId, clientIdentity(request), id));
      if (!controller) throw new ExternalError(404, "NOT_FOUND", "未找到当前账号的执行中请求");
      controller.abort(cancelled()); return { ok: true, data: { requestId: id, cancelled: true } };
    } catch (error) { const result = errorResult(error); return reply.code(result.status).send(result.body); }
  });
  app.get("/api/v1", async (request) => {
    await workflow.identity(request.headers.authorization!);
    return { name: "horosa-mobile-external", compatibility: "Horosa v3.12 MCP/REST tool facade", transports: ["mcp-http", "rest", "cli"], scope: "authenticated-server-account", tools: "/api/v1/tools", mcp: "/mcp", workflow: { proposals: "/api/v1/admin/proposals", actions: "/api/v1/admin/actions", editableFields: ["name", "notes"], manualAcceptance: true, progress: "?stream=1", cancellation: "/api/v1/requests/{requestId}/cancel", idempotencyTtlSeconds: 1800 }, limitations: ["计算使用现有核心模块，档案与分析任务属于服务端当前账号；不访问浏览器本机档案", "当前档案 API 只支持修改姓名和备注；出生参数、归档和设置不在提案范围内", "提案采纳、拒绝与撤销只由人工管理界面或显式终端命令执行"] };
  });
  app.get("/api/v1/tools", async (request) => {
    await workflow.identity(request.headers.authorization!);
    return { tools: catalog };
  });
  app.get("/api/v1/openapi.json", async (request) => {
    await workflow.identity(request.headers.authorization!);
    const adminSecurity = [{ bearer: [], localAdmin: [] }];
    const pathId = { name: "id", in: "path", required: true, schema: { type: "string" } };
    const adminPost = (operationId: string, summary: string, schema: unknown = object()) => ({ post: { operationId, summary, security: adminSecurity, parameters: [pathId], requestBody: { required: true, content: { "application/json": { schema } } }, responses: { "200": { description: "人工操作已保存" }, "403": { description: "缺少独立本机审批凭据" }, "404": { description: "当前账号无此提案或操作" }, "409": { description: "提案或档案版本冲突，未覆盖后续修改" } } } });
    return { openapi: "3.1.0", info: { title: "Horosa Mobile external REST and MCP tools", version: "3.12.0" }, servers: [{ url: "/api/v1" }], security: [{ bearer: [] }], components: { securitySchemes: { bearer: { type: "http", scheme: "bearer" }, localAdmin: { type: "apiKey", in: "header", name: "X-Horosa-Admin-Token", description: "仅限人工审批；外部工具不获取或使用此凭据" } } }, paths: {
      ...Object.fromEntries(catalog.map((tool) => [`/tools/${tool.name}`, { post: { operationId: tool.name, summary: tool.title, parameters: [
        { name: "stream", in: "query", schema: { type: "string", enum: ["1"] }, description: "通过 SSE 返回 progress 与终止 result" },
        ...["Idempotency-Key", "X-Horosa-Client-Id", "X-Request-Id"].map((name) => ({ name, in: "header", schema: { type: "string", maxLength: 128 } })),
      ], requestBody: { required: true, content: { "application/json": { schema: tool.inputSchema } } }, responses: { "200": { description: "工具成功，data 为工具结果；stream=1 时为 SSE" }, "409": { description: "幂等参数冲突、取消或先前操作完成状态不确定" }, "422": { description: "工具失败" } } } }])),
      ...Object.fromEntries(["proposals", "actions"].map((kind) => [`/admin/${kind}`, { get: { operationId: `admin_list_${kind}`, summary: "人工查看当前账号提案或操作记录", security: adminSecurity, responses: { "200": { description: "账号隔离的提案或操作列表" } } } }])),
      "/admin/proposals/{id}/accept": adminPost("admin_accept_proposal", "人工采纳明确选择的提案字段", object({ fields: { type: "array", minItems: 1, maxItems: 2, uniqueItems: true, items: { type: "string", enum: ["name", "notes"] } } }, ["fields"])),
      "/admin/proposals/{id}/reject": adminPost("admin_reject_proposal", "人工拒绝提案", object({ note: { type: "string", maxLength: 2000 } })),
      "/admin/proposals/{id}/revert": adminPost("admin_revert_proposal", "人工撤销已采纳字段"),
      "/admin/proposals/{id}/check": adminPost("admin_check_uncertain_proposal", "读取当前档案状态；不自动解除结果未确认的操作"),
      "/admin/actions/{id}/undo": adminPost("admin_undo_action", "人工按操作记录撤销"),
      "/requests/{id}/cancel": { post: { operationId: "cancel_request", summary: "取消当前账号的执行中请求", parameters: [pathId], requestBody: { required: true, content: { "application/json": { schema: object() } } }, responses: { "200": { description: "取消信号已发送" }, "404": { description: "当前账号无此执行中请求" } } } },
    } };
  });
  for (const tool of EXTERNAL_TOOLS) {
    app.post(`/api/v1/tools/${tool.name}`, { schema: { body: tool.inputSchema } }, async (request, reply) => {
      const args = request.body as Record<string, unknown>;
      if ((request.query as Record<string, unknown>).stream === "1") {
        request.headers["x-request-id"] ||= randomUUID();
        reply.header("X-Request-Id", request.headers["x-request-id"]);
        const stream = openStream(request, reply);
        try { const result = await executeTool(tool, args, request, reply, (event) => stream.write("progress", event)); stream.write("result", { ...result.body as object, status: result.status }); }
        finally { stream.end(); }
        return;
      }
      const result = await executeTool(tool, args, request, reply);
      return reply.code(result.status).send(result.body);
    });
  }
  const rpcError = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
  app.post("/mcp", async (request, reply) => {
    const message = request.body as Record<string, unknown> | null;
    if (!message || Array.isArray(message) || message.jsonrpc !== "2.0" || typeof message.method !== "string") return rpcError(message?.id, -32600, "invalid request");
    const accountId = await workflow.identity(request.headers.authorization!);
    if (!Object.prototype.hasOwnProperty.call(message, "id")) {
      if (message.method === "notifications/cancelled") {
        const params = message.params as Record<string, unknown> | undefined;
        if (typeof params?.requestId === "string" || typeof params?.requestId === "number") {
          active.get(scope(accountId, clientIdentity(request, params._meta), String(params.requestId)))?.abort(cancelled());
        }
      }
      return reply.code(202).send();
    }
    const id = message.id;
    if (id !== null && typeof id !== "number" && typeof id !== "string") return rpcError(null, -32600, "invalid request id");
    if (message.params !== undefined && (!message.params || typeof message.params !== "object" || Array.isArray(message.params))) return rpcError(id, -32602, "params must be an object");
    const params = (message.params || {}) as Record<string, unknown>;
    const result = (value: unknown) => ({ jsonrpc: "2.0", id, result: value });
    if (message.method === "initialize") return result({ protocolVersion: MCP_PROTOCOL_VERSIONS.includes(String(params.protocolVersion)) ? params.protocolVersion : MCP_PROTOCOL_VERSIONS.at(-1),
      capabilities: { tools: { listChanged: false }, resources: { subscribe: false, listChanged: false }, prompts: { listChanged: false }, logging: {} }, serverInfo: { name: "horosa-mobile", version: "3.12.0" },
      instructions: "本机 MCP、REST 与终端共用真实工具。计算工具只返回结果、不保存档案；档案与 AI 任务属于服务端当前账号。分析需先预览事实并明确确认。姓名和备注修改仅创建提案，必须人工逐字段采纳；工具不能自行采纳或撤销。支持 progressToken 进度、notifications/cancelled 取消，以及 _meta.idempotencyKey 幂等重试。" });
    if (message.method === "ping" || message.method === "logging/setLevel") return result({});
    if (message.method === "resources/list") return result({ resources: [] });
    if (message.method === "resources/templates/list") return result({ resourceTemplates: [] });
    if (message.method === "prompts/list") return result({ prompts: [] });
    if (message.method === "tools/list") return params.cursor ? rpcError(id, -32602, "unknown cursor") : result({ tools: catalog });
    if (message.method !== "tools/call") return rpcError(id, -32601, `method not found: ${message.method}`);
    const tool = EXTERNAL_TOOLS.find((tool) => tool.name === params.name);
    if (!tool) return rpcError(id, -32602, "unknown tool");
    const args = params.arguments ?? {};
    if (!args || typeof args !== "object" || Array.isArray(args)) return rpcError(id, -32602, "arguments must be an object");
    // Both transports use this exact schema and executor.
    const validate = request.getValidationFunction(tool.inputSchema) ?? request.compileValidationSchema(tool.inputSchema);
    if (!validate(args)) return rpcError(id, -32602, "arguments do not match the tool schema");
    const meta = params._meta && typeof params._meta === "object" && !Array.isArray(params._meta) ? params._meta as Record<string, unknown> : {};
    const context = { requestId: String(id), accountId };
    if (typeof meta.idempotencyKey === "string") request.headers["idempotency-key"] = meta.idempotencyKey;
    if (typeof meta.clientId === "string") request.headers["x-horosa-client-id"] = meta.clientId;
    const formatResult = (called: ExternalResponse) => {
      const body = called.body as Record<string, unknown>;
      return result({ content: [{ type: "text", text: body.ok ? String(body.text) : JSON.stringify(body.error || body) }], structuredContent: body, isError: body.ok !== true });
    };
    if ((typeof meta.progressToken === "string" || typeof meta.progressToken === "number") && header(request, "accept").includes("text/event-stream")) {
      reply.header("X-Request-Id", String(id));
      const stream = openStream(request, reply);
      try {
        const called = await executeTool(tool, args as Record<string, unknown>, request, reply, ({ requestId: _requestId, ...event }) => stream.write("message", { jsonrpc: "2.0", method: "notifications/progress", params: { ...event, progressToken: meta.progressToken } }), context);
        stream.write("message", formatResult(called));
      } finally { stream.end(); }
      return;
    }
    return formatResult(await executeTool(tool, args as Record<string, unknown>, request, reply, undefined, context));
  });
  app.get("/mcp", async (_request, reply) => reply.code(405).header("Allow", "POST").send());
  for (const [alias, path] of [["records", "/charts/summaries"], ["tasks", "/ai/analyses"]]) {
    app.get(`/api/v1/${alias}`, async (request, reply) => {
      if (Object.keys(request.query as object).length) return reply.code(400).send({ ok: false, error: { code: "INVALID_PARAMS", message: "此子集不支持查询参数" } });
      const result = await upstream({ method: "GET", path: path!, authorization: request.headers.authorization! });
      if (result.status >= 400) { const error = failed(result.status, result.body); return reply.code(error.status).send(error.body); }
      return { ok: true, text: JSON.stringify(result.body), data: result.body };
    });
  }
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ ok: false, error: { code: "METHOD_NOT_FOUND", message: "本服务未提供此工具或路由" } }));
  app.setErrorHandler((error, request, reply) => {
    if (request.url === "/mcp" && error && typeof error === "object" && "code" in error && error.code === "FST_ERR_CTP_INVALID_JSON_BODY") return reply.code(400).send(rpcError(null, -32700, "invalid JSON"));
    if (error instanceof ExternalError) { const result = errorResult(error); return reply.code(result.status).send(result.body); }
    const invalid = Boolean(error && typeof error === "object" && "validation" in error);
    return reply.code(invalid ? 400 : 503).send({ ok: false, error: { code: invalid ? "INVALID_PARAMS" : "SERVICE_UNAVAILABLE", message: invalid ? "参数不符合工具契约" : "无法连接服务端，请检查服务与地址" } });
  });
  return app;
}
