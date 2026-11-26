import type { FastifyInstance, FastifyRequest } from "fastify";

import type { HttpMethod } from "../contract.js";
import { apiErrors } from "../errors.js";
import { parseJsonBody } from "../lib/jsonRaw.js";
import type { RawBodyRouteHandler, RouteHandler } from "../routes/contract.js";
import { registerRawBodyRoute } from "./paymentBody.js";

/**
 * 域内 POST/PATCH 的"原始 JSON 字节"通道（B8-4）。
 *
 * 与支付回调（src/http/paymentBody.ts）同机制：封装作用域内把 content-type 覆盖成 buffer，
 * 但这里只认 application/json（其余 → 415，与 Spring 口径一致），体限沿用全局 8MiB。
 *
 * 为什么这些端点也要原文：/predict/*、/charts/calculate、POST /charts 都要把客户端 params
 * 原样（含数字写法）回显或上送核心（见 src/lib/jsonRaw.ts 头注释）。Fastify 默认 JSON parser
 * 会先 JSON.parse，1.0 直接变 1，无法补救。
 */

export const JSON_BODY_CONTENT_TYPES = ["application/json"] as const;

/** 8MiB —— 与 Limits.JSON_BYTES / CloudConfig.bodyLimitBytes 默认值一致（设计文档 §9.2）。 */
export const DEFAULT_JSON_BODY_LIMIT_BYTES = 8 * 1024 * 1024;

/** 把处理器包装成"原始 JSON 体"路由条目，交给 buildServer({ implemented }) 即可。 */
export function rawJsonRoute(handler: RouteHandler, limitBytes: number = DEFAULT_JSON_BODY_LIMIT_BYTES): RawBodyRouteHandler {
  return { handler, rawBodyLimitBytes: limitBytes, rawBodyContentTypes: JSON_BODY_CONTENT_TYPES };
}

/** 注册单个原始 JSON 路由（测试夹具直接用；生产走 contract.ts 的统一注册）。 */
export function registerRawJsonRoute(app: FastifyInstance, options: {
  readonly method: HttpMethod;
  readonly url: string;
  readonly handler: RouteHandler;
  readonly limitBytes?: number;
}): void {
  registerRawBodyRoute(app, {
    method: options.method,
    url: options.url,
    handler: options.handler,
    limitBytes: options.limitBytes,
    contentTypes: JSON_BODY_CONTENT_TYPES,
  });
}

/** Fastify 在 buffer parser 下把 body 交给 handler；这里取原文。 */
export function rawBodyText(request: FastifyRequest): string {
  const body = request.body;
  if (Buffer.isBuffer(body)) return body.toString("utf8");
  if (typeof body === "string") return body;
  return "";
}

/**
 * 读取请求体并解析成保数字面量的树；空体或非法 JSON 一律 400（Jackson 语义）。
 * 注意：本函数不判断 content-type —— 那是 Fastify parser 层（415）的职责。
 */
export function readJsonBody(request: FastifyRequest): unknown {
  const text = rawBodyText(request);
  // Spring 的 @RequestBody 是必填的：空体在 Jackson 层就是 HttpMessageNotReadableException → 400 INVALID_INPUT。
  if (text.trim() === "") throw apiErrors.invalidInput();
  return parseJsonBody(text);
}
