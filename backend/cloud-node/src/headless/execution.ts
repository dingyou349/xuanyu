import { createHash, randomUUID } from "node:crypto";
import { ensureCollection, type LocalStore } from "./store.js";
import { HeadlessError, type LocalTool, type ToolArgs, type ToolContext } from "./toolTypes.js";

type Failure = { code: string; message: string; retryable: boolean; hint?: string; retryAfterMs?: number };
export type Outcome = { status: number; body: { ok: boolean; text: string; data?: unknown; error?: Failure; assumptions?: string[] } };
export type Progress = { progress: number; total?: number; message: string };
export type CallMeta = { clientName: string; requestId?: string; idempotencyKey?: string; timeoutMs?: number;
  clock?: Date; timezone?: string; noSettings?: boolean; signal?: AbortSignal; progress?: (event: Progress) => void };

type Approval = { id: string; name: string; title: string; args: ToolArgs; clientName: string; createdAt: number;
  state: "pending" | "running" | "settled" | "rejected"; timeoutMs?: number; clock?: string; timezone?: string;
  noSettings?: boolean; slot?: string; result?: Outcome };
type Receipt = { fingerprint: string; approvalId?: string; result?: Outcome };

export function isObject(input: unknown): input is ToolArgs {
  return typeof input === "object" && input !== null && !Array.isArray(input);
}

export function toolNameAllowed(name: unknown): name is string {
  return typeof name === "string" && /^[a-z][a-z0-9_]{0,47}$/.test(name) &&
    !/^ext_|delete|remove|purge|clear|reset|overwrite|update|rename|import|export|restore|undo/.test(name);
}

export function invalid(status: number, code: string, message: string, data?: unknown): Outcome {
  const error = { code, message, retryable: status === 429 || status === 503 || status === 504 };
  return { status, body: { ok: false, text: JSON.stringify({ ...error, ...(data === undefined ? {} : { data }) }),
    error, ...(data === undefined ? {} : { data }) } };
}

export function failure(error: unknown): Outcome {
  return error instanceof HeadlessError
    ? invalid(error.status, error.code, error.message, error.data)
    : invalid(500, "INTERNAL", "本地工具未完成");
}

function toolResult(value: unknown): Outcome {
  if (isObject(value) && value.ok === false) {
    const code = typeof value.code === "string" ? value.code : "E_TOOL_FAILED";
    const status = code === "E_TOOL_TIMEOUT" ? 504 : code === "E_LIMIT" && value.retryable === true ? 429 : 422;
    const message = typeof value.message === "string" ? value.message : "工具未完成";
    const error: Failure = { code, message, retryable: value.retryable === true,
      ...(typeof value.hint === "string" ? { hint: value.hint } : {}),
      ...(Number.isSafeInteger(value.retryAfterMs) && Number(value.retryAfterMs) >= 0 ? { retryAfterMs: Number(value.retryAfterMs) } : {}) };
    const data = value.data;
    return { status, body: { ok: false, text: JSON.stringify({ ...error, ...(data === undefined ? {} : { data }) }),
      error, ...(data === undefined ? {} : { data }) } };
  }
  const data = isObject(value) && value.ok === true && Object.hasOwn(value, "data") ? value.data : value;
  const summary = isObject(value) && value.ok === true && typeof value.summary === "string" ? value.summary : "";
  const assumptions = isObject(value) && Array.isArray(value.assumptions) ? value.assumptions.filter((item): item is string => typeof item === "string") : [];
  const text = JSON.stringify({ ok: true, ...(summary ? { message: summary } : {}),
    ...(assumptions.length ? { assumptions } : {}), data, untrusted: true });
  return { status: 200, body: { ok: true, text, ...(data === undefined ? {} : { data }), ...(assumptions.length ? { assumptions } : {}) } };
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(stableJson).join(",") + "]";
  if (!isObject(value)) return JSON.stringify(value) ?? "null";
  return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + stableJson(value[key])).join(",") + "}";
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function approvalRequired(id: string) {
  return invalid(422, "E_APPROVAL_REQUIRED", "请在本机人工确认此操作", { approvalId: id });
}

type ContextFactory = (meta: CallMeta, signal: AbortSignal, invoke: ToolContext["invokeTool"]) => ToolContext;
type VerifyArguments = (tool: LocalTool, args: unknown) => ToolArgs;

export function createToolExecution(options: {
  store: LocalStore;
  tools: readonly LocalTool[];
  context: ContextFactory;
  verifyArguments: VerifyArguments;
  policy: "read-only" | "on-request" | "auto";
  canApprove: boolean;
  shutdownSignal?: AbortSignal;
}) {
  const { store } = options;
  const tools = new Map<string, LocalTool>();
  for (const tool of options.tools) {
    if (!toolNameAllowed(tool.name) || tools.has(tool.name)) throw Error("Invalid or duplicated headless tool: " + tool.name);
    tools.set(tool.name, tool);
  }
  const active = new Map<string, AbortController>();
  const neverAbort = new AbortController().signal;
  const unavailableUi = new Set(["read_current_page", "load_record_into_workspace", "ask_user", "set_chat_mount"]);

  function recordAction(draft: Parameters<typeof ensureCollection>[0], tool: LocalTool, clientName: string,
    outcome: Outcome, id: string = randomUUID()) {
    if (!outcome.body.ok) return;
    const data = isObject(outcome.body.data) ? outcome.body.data : {};
    ensureCollection(draft, "actions")[id] = { id, name: tool.name, title: tool.title, clientName, createdAt: Date.now(),
      ...(isObject(data.undo) ? { undo: data.undo } : {}) };
  }

  function permitted(tool: LocalTool, ctx: ToolContext, args?: ToolArgs): boolean {
    if (tool.enabled && !tool.enabled(ctx)) return false;
    if (tool.private === true && !ctx.privateRead) return false;
    if (args && typeof tool.private === "function" && tool.private(args) && !ctx.privateRead) return false;
    return tool.level !== "additive" || options.policy !== "read-only";
  }

  async function invoke<T>(meta: CallMeta, signal: AbortSignal, name: string, args: ToolArgs): Promise<T> {
    const tool = tools.get(name);
    const ctx = context(meta, signal);
    if (!tool || !permitted(tool, ctx, args) || tool.level === "additive") {
      throw new HeadlessError(422, "E_TOOL_DISABLED", "此工具不能在当前操作中调用");
    }
    const result = toolResult(await tool.run(options.verifyArguments(tool, args), ctx));
    if (!result.body.ok) throw new HeadlessError(result.status, result.body.error!.code, result.body.error!.message, result.body.data);
    return result.body.data as T;
  }

  function context(meta: CallMeta, signal: AbortSignal = neverAbort): ToolContext {
    return options.context(meta, signal, <T>(name: string, args: ToolArgs) => invoke<T>(meta, signal, name, args));
  }

  async function run(tool: LocalTool, args: ToolArgs, meta: CallMeta, signal: AbortSignal): Promise<Outcome> {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(new HeadlessError(504, "E_TOOL_TIMEOUT", "本地工具执行超时")),
      meta.timeoutMs ?? tool.timeoutMs ?? 120_000);
    const combined = AbortSignal.any([signal, stop.signal]);
    let onAbort: (() => void) | undefined;
    try {
      combined.throwIfAborted();
      const aborted = new Promise<never>((_, reject) => {
        onAbort = () => reject(combined.reason);
        combined.addEventListener("abort", onAbort, { once: true });
      });
      const work = Promise.resolve().then(() => tool.run(args, context(meta, combined)));
      return toolResult(await Promise.race([work, aborted]));
    } catch (error) {
      return failure(error);
    } finally {
      clearTimeout(timer);
      if (onAbort) combined.removeEventListener("abort", onAbort);
    }
  }

  function metadata(tool: LocalTool) {
    return { name: tool.name, title: tool.title, description: tool.description ?? null, inputSchema: tool.inputSchema,
      ...(tool.outputSchema ? { outputSchema: tool.outputSchema } : {}),
      annotations: { readOnlyHint: tool.level !== "additive", destructiveHint: false,
        idempotentHint: tool.level !== "additive", openWorldHint: tool.openWorld === true } };
  }

  function list() {
    const ctx = context({ clientName: "catalog" });
    return [...tools.values()].filter(tool => permitted(tool, ctx) && (!tool.approval || options.canApprove)).map(metadata);
  }

  async function call(name: unknown, raw: unknown, meta: CallMeta, verifyArgs = options.verifyArguments): Promise<Outcome> {
    if (!toolNameAllowed(name)) return invalid(400, "INVALID_PARAMS", "工具名不符合规范");
    if (unavailableUi.has(name)) return invalid(404, "NOT_FOUND", "此工具需要桌面应用");
    const tool = tools.get(name);
    if (!tool) return invalid(422, "E_TOOL_NOT_FOUND", "未找到工具");
    const scope = meta.requestId ? meta.clientName + "\0" + meta.requestId : null;
    if (active.size >= 16) return invalid(429, "E_LIMIT", "本地工具并发已满");
    if (scope && active.has(scope)) return invalid(409, "E_REQUEST_CONFLICT", "同一客户端已有相同请求标识");
    const controller = new AbortController();
    const signals = [controller.signal];
    if (meta.signal) signals.push(meta.signal);
    if (tool.level !== "additive" && options.shutdownSignal) signals.push(options.shutdownSignal);
    const signal = AbortSignal.any(signals);
    if (scope) active.set(scope, controller);
    try {
      signal.throwIfAborted();
      const args = verifyArgs(tool, raw);
      if (!permitted(tool, context(meta, signal), args)) return invalid(422, "E_TOOL_DISABLED", "此工具在本机策略中未启用");
      if (tool.level !== "additive") return await run(tool, args, meta, signal);

      const needsApproval = tool.approval || options.policy !== "auto";
      if (needsApproval && !options.canApprove) {
        return invalid(tool.approval ? 404 : 422, "E_TOOL_DISABLED", "此工具需要独立的本机人工确认入口");
      }
      const slot = meta.idempotencyKey ? hash(stableJson([meta.clientName, name, meta.idempotencyKey])) : undefined;
      const fingerprint = hash(stableJson([args, meta.clock?.toISOString(), meta.timezone, meta.noSettings]));
      const decision = await store.update(draft => {
        const receipts = ensureCollection(draft, "toolReceipts");
        const receipt = slot ? receipts[slot] as Receipt | undefined : undefined;
        if (receipt) {
          if (receipt.fingerprint !== fingerprint) return invalid(409, "E_IDEMPOTENCY_CONFLICT", "该幂等键已用于不同参数");
          if (receipt.result) return receipt.result;
          if (receipt.approvalId) return approvalRequired(receipt.approvalId);
          return invalid(409, "E_CALL_UNCERTAIN", "上一次写入尚未完成核对");
        }
        if (slot) receipts[slot] = { fingerprint };
        if (!needsApproval) return null;
        const id = randomUUID();
        const approval: Approval = { id, name, title: tool.title, args, clientName: meta.clientName,
          createdAt: Date.now(), state: "pending", ...(slot ? { slot } : {}), ...(meta.timeoutMs ? { timeoutMs: meta.timeoutMs } : {}),
          ...(meta.clock ? { clock: meta.clock.toISOString() } : {}), ...(meta.timezone ? { timezone: meta.timezone } : {}),
          ...(meta.noSettings ? { noSettings: true } : {}) };
        ensureCollection(draft, "toolApprovals")[id] = approval;
        if (slot) receipts[slot] = { fingerprint, approvalId: id };
        return approvalRequired(id);
      });
      if (decision) return decision;
      const result = await run(tool, args, meta, signal);
      await store.update(draft => {
        if (slot) ensureCollection(draft, "toolReceipts")[slot] = { fingerprint, result };
        recordAction(draft, tool, meta.clientName, result);
      });
      return result;
    } catch (error) {
      return failure(error);
    } finally {
      if (scope && active.get(scope) === controller) active.delete(scope);
    }
  }

  async function approve(id: string, decision: "accept" | "reject"): Promise<Outcome> {
    const claim = await store.update(draft => {
      const items = ensureCollection(draft, "toolApprovals");
      const item = items[id] as Approval | undefined;
      if (!item) return { result: invalid(404, "NOT_FOUND", "找不到待确认操作") };
      if (item.state === "running") return { result: invalid(409, "E_CALL_UNCERTAIN", "此操作正在执行或等待人工核对") };
      if (item.state !== "pending") return { result: item.result ?? invalid(409, "E_APPROVAL_CLOSED", "此操作已经处理") };
      if (decision === "reject") {
        const denied = invalid(422, "E_APPROVAL_REJECTED", "本机操作员拒绝了该操作");
        items[id] = { ...item, state: "rejected", result: denied };
        if (item.slot) {
          const receipts = ensureCollection(draft, "toolReceipts");
          receipts[item.slot] = { ...receipts[item.slot] as Receipt, result: denied };
        }
        return { result: toolResult({ id, state: "rejected" }) };
      }
      items[id] = { ...item, state: "running" };
      return { item };
    });
    if ("result" in claim) return claim.result!;
    const item = claim.item!;
    const tool = tools.get(item.name);
    const meta = { clientName: item.clientName, timeoutMs: item.timeoutMs, clock: item.clock ? new Date(item.clock) : undefined,
      timezone: item.timezone, noSettings: item.noSettings };
    const result = tool && permitted(tool, context(meta), item.args)
      ? await run(tool, item.args, meta, neverAbort)
      : invalid(422, "E_TOOL_DISABLED", "工具已经停用");
    await store.update(draft => {
      ensureCollection(draft, "toolApprovals")[id] = { ...item, state: "settled", result };
      if (item.slot) {
        const receipts = ensureCollection(draft, "toolReceipts");
        receipts[item.slot] = { ...receipts[item.slot] as Receipt, result };
      }
      if (tool) recordAction(draft, tool, item.clientName, result, id);
    });
    return result;
  }

  function cancel(clientName: string, requestId: string) {
    const request = active.get(clientName + "\0" + requestId);
    if (!request) return false;
    request.abort(new HeadlessError(409, "CANCELLED", "已取消请求"));
    return true;
  }

  return { list, call, approve, cancel };
}
