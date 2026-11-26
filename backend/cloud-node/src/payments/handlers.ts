import type { FastifyReply, FastifyRequest } from "fastify";

import { apiErrors, ApiError } from "../errors.js";
import { respondJson } from "../lib/rawJson.js";
import { alipayNotice } from "./alipay.js";
import type { AlipaySettings, WechatSettings } from "./config.js";
import type { PaymentSink } from "./types.js";
import { wechatNotice } from "./wechat.js";

/**
 * 两条支付回调的 wire 层（逐条对齐 OrderController.java:77-99）：
 * - POST /api/v1/payments/wechat/notify  → 成功 200 application/json {"code":"SUCCESS","message":"成功"}
 * - POST /api/v1/payments/alipay/notify  → 成功 200 text/plain;charset=UTF-8 "success"
 * 失败一律走 ErrorAdvice 口径（ApiError → {code,message}），由 app.ts 的统一 errorHandler 输出。
 */

export interface PaymentHandlerOptions {
  readonly wechatSettings: WechatSettings;
  readonly alipaySettings: AlipaySettings;
  readonly sink: PaymentSink;
  /** 单测注入固定时钟（秒）；默认取真实时间（与 Spring Instant.now() 等价） */
  readonly nowSeconds?: () => number;
}

/** OrderController.java:92-96：单个参数值超过 100000 字符 → 400。 */
const MAX_PARAM_VALUE_LENGTH = 100000;

/**
 * BodyLimitFilter.java:21-23,97-102 —— server.tomcat.max-parameter-count 默认 10000：
 * query 参数值数 + body 的 & 分段数合计超过 10000 → 400 INVALID_INPUT「请求参数不正确」。
 * 这是 Servlet filter 层的门，**先于**验签；下面的单值超长 / 同名多值（PAYMENT_VERIFICATION_FAILED）在参数收集时才判。
 * 两者不能合并成同一个错误码，否则与 Spring 行为不一致。
 */
const MAX_FORM_PARAMETER_COUNT = 10000;

export function createWechatNotifyHandler(
  options: PaymentHandlerOptions,
): (request: FastifyRequest, reply: FastifyReply) => Promise<void> {
  return async (request, reply) => {
    const nowSeconds = (options.nowSeconds ?? defaultNowSeconds)();
    const confirmation = wechatNotice(
      flattenHeaders(request.headers),
      rawBodyText(request.body),
      options.wechatSettings,
      nowSeconds,
    );
    await options.sink.confirm(confirmation);
    // OrderController.java:83-85：Map.of("code","SUCCESS","message","成功")，走 Jackson → JSON
    respondJson(reply, { code: "SUCCESS", message: "成功" });
  };
}

export function createAlipayNotifyHandler(
  options: PaymentHandlerOptions,
): (request: FastifyRequest, reply: FastifyReply) => Promise<void> {
  return async (request, reply) => {
    // OrderController.java:88-99：getParameterMap()（query + urlencoded body 合并）→ alipayNotice
    const params = collectAlipayParams(request);
    const confirmation = alipayNotice(params, options.alipaySettings);
    await options.sink.confirm(confirmation);
    // produces = "text/plain;charset=UTF-8"，返回字符串 "success"（不是 JSON）
    reply.code(200).type("text/plain;charset=UTF-8").send("success");
  };
}

function defaultNowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

/**
 * HttpServletRequest#getParameterMap() 的等价实现：
 * - urlencoded body（仅 application/x-www-form-urlencoded，与 Servlet 语义一致）先入；
 * - 再合并 query（同名多值会被 Servlet 合成一个数组）；
 * - 参数条数门（BodyLimitFilter.java:97-102）：query 值数 + body & 分段数 > 10000 → 400 INVALID_INPUT，先于验签；
 * - 再判任一键多值或单值超长 → 400（OrderController.java:92-96，PAYMENT_VERIFICATION_FAILED）。
 * 口径：每个参数值计 1（同名双值 = 2 条），空 & 段不计（StringTokenizer 跳过空 token，与 URLSearchParams 一致）。
 */
function collectAlipayParams(request: FastifyRequest): Record<string, string> {
  const values = new Map<string, string[]>();
  // 与 BodyLimitFilter 一致：先统计，任何一次 append 让总数越界就立刻抛
  let parameterCount = 0;
  const append = (key: string, value: string): void => {
    parameterCount += 1;
    if (parameterCount > MAX_FORM_PARAMETER_COUNT) throw apiErrors.invalidInput();
    const bucket = values.get(key);
    if (bucket === undefined) values.set(key, [value]);
    else bucket.push(value);
  };

  const contentType = headerText(request.headers["content-type"]);
  if (contentType !== undefined && contentType.toLowerCase().includes("application/x-www-form-urlencoded")) {
    const body = rawBodyText(request.body);
    for (const [key, value] of new URLSearchParams(body)) append(key, value);
  }

  const query = request.query;
  if (typeof query === "object" && query !== null) {
    for (const [key, value] of Object.entries(query as Record<string, unknown>)) {
      if (typeof value === "string") {
        append(key, value);
      } else if (Array.isArray(value)) {
        for (const entry of value) {
          if (typeof entry === "string") append(key, entry);
        }
      } else if (value !== undefined && value !== null) {
        append(key, String(value));
      }
    }
  }

  const params: Record<string, string> = {};
  for (const [key, bucket] of values) {
    const value = bucket[0] ?? "";
    if (bucket.length !== 1 || value.length > MAX_PARAM_VALUE_LENGTH) {
      throw apiErrors.paymentVerificationFailed();
    }
    params[key] = value;
  }
  return params;
}

function rawBodyText(body: unknown): string {
  if (Buffer.isBuffer(body)) return body.toString("utf8");
  if (typeof body === "string") return body;
  return "";
}

/** Headers → 大小写不敏感的单值视图（等价 HttpServletRequest#getHeader：多值取第一个）。 */
function flattenHeaders(headers: FastifyRequest["headers"]): Record<string, string | undefined> {
  const flattened: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (typeof value === "string") flattened[key] = value;
    else if (Array.isArray(value)) flattened[key] = value[0];
  }
  return flattened;
}

function headerText(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

/** 仅导出给类型层使用，避免 noUnusedLocals 误伤（ApiError 由 errorHandler 消费）。 */
export type PaymentHandlerError = ApiError;
