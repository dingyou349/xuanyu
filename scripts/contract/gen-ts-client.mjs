#!/usr/bin/env node
// 从 docs/contract/openapi.v1.json 生成前端契约客户端（零运行时依赖）。
//
// 产物：web/src/platform/contract/api.v1.ts
//   · 类型：ApiOperationId / 请求体与响应体的按 operation 分派类型 / ApiErrorBody
//   · 路径常量：API_PATHS（含 {id} 占位模板）
//   · typed helper：resolveApiPath / apiRequest（不抛 HTTP 错误，返回 status+data）/ apiJson（4xx/5xx 抛 ApiContractError）
//
// 从维护中的 OpenAPI 契约生成客户端；check:contract 会检查客户端是否过期。
//
// 用法：
//   node scripts/contract/gen-ts-client.mjs            # 生成/覆盖 web/src/platform/contract/api.v1.ts
//   node scripts/contract/gen-ts-client.mjs --check     # 只校验：与仓库内文件一致，否则 exit 1
//   node scripts/contract/gen-ts-client.mjs --stdout    # 打印，不落盘

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SPEC_FILE = join(ROOT, "docs", "contract", "openapi.v1.json");
const OUT_FILE = join(ROOT, "web", "src", "platform", "contract", "api.v1.ts");
const MODE = process.argv.includes("--check") ? "check" : process.argv.includes("--stdout") ? "stdout" : "write";

const HEADER = [
  "/**",
  " * 自动生成文件 —— **请勿手改**（手改会被 check:contract 判为 stale）。",
  " *",
  " * 生成链：docs/contract/openapi.v1.json",
  " *   → node scripts/contract/gen-ts-client.mjs → 本文件",
  " *",
  " * 请求通过项目统一传输层发送。",
  " * 响应形状多为 opaque，本客户端不臆造字段；",
  " * 需要字段级类型时，在业务层用 zod 之类的校验器从 OpaqueJson 收窄。",
  " */",
  "",
  "import { apiOrigin, sendApiRequest } from \"../apiTransport\";",
  "",
];

function loadSpec() {
  if (!existsSync(SPEC_FILE)) {
    throw new Error("缺少维护中的契约 " + relative(ROOT, SPEC_FILE));
  }
  return JSON.parse(readFileSync(SPEC_FILE, "utf8"));
}

/** 把 openapi.paths 摊平成 [{ id, method, path, summary, tags, auth, body, produces, source, status }]，按 id 排序。 */
function flattenOperations(spec) {
  const operations = [];
  for (const [path, item] of Object.entries(spec.paths)) {
    for (const [method, op] of Object.entries(item)) {
      const parameters = op.parameters || [];
      const authParam = parameters.find((p) => p.in === "header" && p.name === "Authorization");
      const bodyMedia = op.requestBody ? Object.keys(op.requestBody.content || {})[0] : null;
      const body = !op.requestBody
        ? "none"
        : bodyMedia && bodyMedia.startsWith("text/")
          ? "text"
          : "json";
      const responseMedia = Object.keys(((op.responses || {})["200"] || {}).content || {});
      const response = responseMedia.some((media) => media.startsWith("text/")) ? "text" : "json";
      const successCodes = Object.keys(op.responses || {}).filter((code) => code.startsWith("2"));
      operations.push({
        id: op.operationId,
        method: method.toUpperCase(),
        path,
        summary: op.summary,
        tags: op.tags || [],
        auth: authParam ? (authParam.required ? "required" : "optional") : "none",
        body,
        response,
        successCode: successCodes[0] || "200",
        source: op["x-source"] ? op["x-source"].file + ":" + op["x-source"].line : "",
      });
    }
  }
  return operations.sort((a, b) => a.id.localeCompare(b.id));
}

function literalUnion(values) {
  return values.length ? values.map((value) => JSON.stringify(value)).join(" | ") : "never";
}

function render(spec, operations) {
  const counts = spec["x-contract"].counts;
  const lines = [...HEADER];
  const push = (...text) => lines.push(...text);

  push(
    "/** 契约版本（openapi.v1.json info.version）。 */",
    "export const CONTRACT_VERSION = " + JSON.stringify(spec.info.version) + " as const;",
    "/** 契约声明的本机网关地址（OpenAPI servers[0].url）。 */",
    "export const CONTRACT_SERVER = " + JSON.stringify(spec.servers[0].url) + " as const;",
    "/** /api/v1 自有路由条数（按 method+path 展开，= x-contract.counts.operations）。 */",
    "export const CONTRACT_OPERATION_COUNT = " + counts.operations + " as const;",
    "/** 旧 PC 核心冻结面条数（.artifacts/endpoint-coverage.json 基准）。 */",
    "export const CONTRACT_BASELINE_ENDPOINTS = " + counts.baselineEndpoints + " as const;",
    "",
  );

  // ── JSON 基础类型 ──
  push(
    "/** JSON 值（opaque 体的通用形状）。 */",
    "export type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject;",
    "/** JSON 对象。 */",
    "export interface JsonObject {",
    "  readonly [key: string]: JsonValue;",
    "}",
    "/** 契约未细化字段的自由 JSON（OpenAPI 里 $ref: OpaqueJson）。 */",
    "export type OpaqueJson = JsonValue;",
    "/** 统一错误体。 */",
    "export interface ApiErrorBody {",
    "  readonly code: string;",
    "  readonly message: string;",
    "}",
    "",
    "export type HttpMethod = " + literalUnion([...new Set(operations.map((op) => op.method))]) + ";",
    "",
  );

  // ── 操作元数据 ──
  push(
    "/** 单个 operation 的静态元数据（与 openapi.v1.json 一一对应）。 */",
    "export interface ApiOperation {",
    "  readonly id: string;",
    "  readonly method: HttpMethod;",
    "  /** 路径模板，含 {name} 占位符。 */",
    "  readonly path: string;",
    "  /** 历史操作说明，不代表当前实现位置。 */",
    "  readonly summary: string;",
    "  readonly tags: readonly string[];",
    "  /** Authorization 头的约束：none（不需要）/ optional（可带）/ required。 */",
    "  readonly auth: \"none\" | \"optional\" | \"required\";",
    "  readonly body: \"none\" | \"text\" | \"json\";",
    "  readonly response: \"json\" | \"text\";",
    "  /** 成功状态码（多数 200；POST /api/v1/ai/analyses 为 202）。 */",
    "  readonly successCode: string;",
    "  /** 最初提取契约时的历史源码出处，不指向当前实现。 */",
    "  readonly source: string;",
    "}",
    "",
    "/** 全部 /api/v1 操作（键 = operationId）。 */",
    "export const API_OPERATIONS = {",
  );
  for (const op of operations) {
    push(
      "  " + op.id + ": {",
      "    id: " + JSON.stringify(op.id) + ",",
      "    method: " + JSON.stringify(op.method) + ",",
      "    path: " + JSON.stringify(op.path) + ",",
      "    summary: " + JSON.stringify(op.summary) + ",",
      "    tags: [" + op.tags.map((tag) => JSON.stringify(tag)).join(", ") + "],",
      "    auth: " + JSON.stringify(op.auth) + ",",
      "    body: " + JSON.stringify(op.body) + ",",
      "    response: " + JSON.stringify(op.response) + ",",
      "    successCode: " + JSON.stringify(op.successCode) + ",",
      "    source: " + JSON.stringify(op.source) + ",",
      "  },",
    );
  }
  push("} as const satisfies Record<string, ApiOperation>;", "");

  push(
    "/** operationId 字面量联合。 */",
    "export type ApiOperationId = keyof typeof API_OPERATIONS;",
    "",
    "/** 路径模板常量（{name} 需由 resolveApiPath 填充）。 */",
    "export const API_PATHS = {",
  );
  for (const op of operations) push("  " + op.id + ": " + JSON.stringify(op.path) + ",");
  push("} as const satisfies Record<ApiOperationId, \`/\${string}\`>;", "");

  const jsonBody = operations.filter((op) => op.body === "json").map((op) => op.id);
  const textBody = operations.filter((op) => op.body === "text").map((op) => op.id);
  const noBody = operations.filter((op) => op.body === "none").map((op) => op.id);
  const textResponse = operations.filter((op) => op.response === "text").map((op) => op.id);
  const authRequired = operations.filter((op) => op.auth === "required").map((op) => op.id);

  push(
    "/** 需要 JSON 请求体的 operationId。 */",
    "export type JsonBodyOperationId = " + literalUnion(jsonBody) + ";",
    "/** 需要原始文本请求体的 operationId（第三方回调报文）。 */",
    "export type TextBodyOperationId = " + literalUnion(textBody) + ";",
    "/** 无请求体的 operationId。 */",
    "export type NoBodyOperationId = " + literalUnion(noBody) + ";",
    "/** 返回 text/plain 的 operationId（支付宝回调回 \"success\"）。 */",
    "export type TextResponseOperationId = " + literalUnion(textResponse) + ";",
    "/** 强制要求 Authorization 的 operationId（当前实现全部 required=false，故为空集合）。 */",
    "export type AuthRequiredOperationId = " + literalUnion(authRequired) + ";",
    "",
    "/** 按 operationId 分派请求体类型。 */",
    "export type ApiRequestBodyOf<P extends ApiOperationId> = P extends JsonBodyOperationId",
    "  ? OpaqueJson",
    "  : P extends TextBodyOperationId",
    "    ? string",
    "    : undefined;",
    "",
    "/** 按 operationId 分派成功响应体类型。 */",
    "export type ApiResponseBodyOf<P extends ApiOperationId> = P extends TextResponseOperationId ? string : OpaqueJson;",
    "",
  );

  // ── 错误类型 ──
  push(
    "/** HTTP 非 2xx（apiJson）或契约违规（缺路径参数/缺必需请求体）时抛出。 */",
    "export class ApiContractError extends Error {",
    "  readonly operationId: string;",
    "  readonly status: number;",
    "  readonly body: unknown;",
    "",
    "  constructor(operationId: string, status: number, body: unknown, message?: string) {",
    "    super(message ?? \"API \" + operationId + \" 失败（HTTP \" + status + \"）\");",
    "    this.name = \"ApiContractError\";",
    "    this.operationId = operationId;",
    "    this.status = status;",
    "    this.body = body;",
    "  }",
    "}",
    "",
  );

  // ── 路径与请求 ──
  push(
    "/** 路径参数（{name} 占位符的值）。 */",
    "export type ApiPathParams = Readonly<Record<string, string | number | boolean>>;",
    "",
    "/** 用参数填充路径模板；缺失参数直接抛错（不发出半成品请求）。 */",
    "export function resolveApiPath(id: ApiOperationId, params: ApiPathParams = {}): string {",
    "  const template: string = API_PATHS[id];",
    "  return template.replace(/\\{([^}]+)\\}/g, (_match: string, key: string) => {",
    "    const value = params[key];",
    "    if (value === undefined) throw new ApiContractError(id, 0, null, \"缺少路径参数 \" + key + \"（\" + id + \"）\");",
    "    return encodeURIComponent(String(value));",
    "  });",
    "}",
    "",
    "export interface ApiRequestInit<P extends ApiOperationId> {",
    "  /** 服务地址；默认使用统一 API 配置。 */",
    "  readonly baseUrl?: string;",
    "  /** Bearer 令牌（不带前缀，只传 token 本体）。 */",
    "  readonly token?: string | null;",
    "  /** 路径参数。 */",
    "  readonly params?: ApiPathParams;",
    "  /** 查询串参数（undefined 会被丢弃）。 */",
    "  readonly query?: Readonly<Record<string, string | number | boolean | undefined>>;",
    "  /** 请求体：按 operationId 分派（JSON 体 / 文本体 / 无体）。 */",
    "  readonly body?: ApiRequestBodyOf<P>;",
    "  readonly signal?: AbortSignal;",
    "  readonly headers?: Readonly<Record<string, string>>;",
    "}",
    "",
    "export interface ApiResponseResult<P extends ApiOperationId> {",
    "  readonly operationId: P;",
    "  readonly status: number;",
    "  readonly ok: boolean;",
    "  readonly headers: Headers;",
    "  readonly data: ApiResponseBodyOf<P>;",
    "}",
    "",
    "function buildUrl<P extends ApiOperationId>(id: P, init: ApiRequestInit<P>): string {",
    "  const base = (init.baseUrl ?? apiOrigin()).replace(/\\/+$/, \"\");",
    "  const path = resolveApiPath(id, init.params);",
    "  const search = new URLSearchParams();",
    "  const query = init.query ?? {};",
    "  for (const key of Object.keys(query)) {",
    "    const value = query[key];",
    "    if (value !== undefined) search.append(key, String(value));",
    "  }",
    "  const suffix = search.toString() === \"\" ? \"\" : \"?\" + search.toString();",
    "  return base + path + suffix;",
    "}",
    "",
    "/**",
    " * 按契约发一次请求。**不因 HTTP 4xx/5xx 抛错**（交给调用方判断 status）；",
    " * 只在契约违规（缺路径参数、GET 带了 body）时抛 ApiContractError。",
    " */",
    "export async function apiRequest<P extends ApiOperationId>(",
    "  id: P,",
    "  init: ApiRequestInit<P> = {},",
    "): Promise<ApiResponseResult<P>> {",
    "  const operation = API_OPERATIONS[id];",
    "  const headers: Record<string, string> = { ...(init.headers ?? {}) };",
    "  if (init.token) headers.Authorization = \"Bearer \" + init.token;",
    "",
    "  let body: BodyInit | undefined;",
    "  if (operation.body === \"json\") {",
    "    if (init.body === undefined) throw new ApiContractError(id, 0, null, \"缺少请求体（\" + id + \"）\");",
    "    headers[\"Content-Type\"] = headers[\"Content-Type\"] ?? \"application/json\";",
    "    body = JSON.stringify(init.body);",
    "  } else if (operation.body === \"text\") {",
    "    if (typeof init.body !== \"string\") throw new ApiContractError(id, 0, null, \"请求体必须是字符串（\" + id + \"）\");",
    "    headers[\"Content-Type\"] = headers[\"Content-Type\"] ?? \"text/plain;charset=UTF-8\";",
    "    body = init.body;",
    "  }",
    "",
    "  const response = await sendApiRequest(buildUrl(id, init), {",
    "    method: operation.method,",
    "    headers,",
    "    body,",
    "    signal: init.signal,",
    "  });",
    "",
    "  const raw = await response.text();",
    "  const isJson = (response.headers.get(\"Content-Type\") ?? \"\").includes(\"json\");",
    "  let data: unknown = raw;",
    "  if (isJson && raw !== \"\") {",
    "    try {",
    "      data = JSON.parse(raw);",
    "    } catch {",
    "      data = raw;",
    "    }",
    "  }",
    "  return {",
    "    operationId: id,",
    "    status: response.status,",
    "    ok: response.ok,",
    "    headers: response.headers,",
    "    data: data as ApiResponseBodyOf<P>,",
    "  };",
    "}",
    "",
    "/**",
    " * 语义化封装：2xx 返回 data；否则抛 ApiContractError（body 为错误体，通常是 ApiErrorBody）。",
    " */",
    "export async function apiJson<P extends ApiOperationId>(",
    "  id: P,",
    "  init: ApiRequestInit<P> = {},",
    "): Promise<ApiResponseBodyOf<P>> {",
    "  const result = await apiRequest(id, init);",
    "  if (!result.ok)",
    "    throw new ApiContractError(id, result.status, result.data, \"API \" + id + \" 失败（HTTP \" + result.status + \"）\");",
    "  return result.data;",
    "}",
    "",
  );

  return lines.join("\n") + "\n";
}

function main() {
  const spec = loadSpec();
  const operations = flattenOperations(spec);
  const rendered = render(spec, operations);
  const log = (message) => process.stdout.write("[client] " + message + "\n");

  if (MODE === "stdout") {
    process.stdout.write(rendered);
    return;
  }

  const exists = existsSync(OUT_FILE);
  const previous = exists ? readFileSync(OUT_FILE, "utf8") : null;

  if (MODE === "check") {
    if (!exists) {
      log("✗ " + relative(ROOT, OUT_FILE) + " 不存在，请先运行 node scripts/contract/gen-ts-client.mjs");
      process.exitCode = 1;
      return;
    }
    if (previous !== rendered) {
      log("✗ 仓库内 api.v1.ts 与 openapi.v1.json 不一致（stale）");
      const a = previous.split("\n");
      const b = rendered.split("\n");
      let shown = 0;
      for (let i = 0; i < Math.max(a.length, b.length) && shown < 12; i++) {
        if (a[i] !== b[i]) {
          log("  第 " + (i + 1) + " 行");
          log("    - " + (a[i] === undefined ? "(EOF)" : JSON.stringify(a[i])).slice(0, 240));
          log("    + " + (b[i] === undefined ? "(EOF)" : JSON.stringify(b[i])).slice(0, 240));
          shown++;
        }
      }
      log("修复：node scripts/contract/gen-ts-client.mjs");
      process.exitCode = 1;
      return;
    }
    log("✓ 一致：" + relative(ROOT, OUT_FILE) + "（operations=" + operations.length + "）");
    return;
  }

  mkdirSync(dirname(OUT_FILE), { recursive: true });
  writeFileSync(OUT_FILE, rendered, "utf8");
  log(
    (previous === rendered ? "✓ 未变化：" : "✓ 已写入：") + relative(ROOT, OUT_FILE) +
      "（operations=" + operations.length + "，行数=" + rendered.split("\n").length + "）",
  );
}

main();
