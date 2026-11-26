import type { FastifyInstance } from "fastify";

import type { HttpMethod } from "../contract.js";
import { DEFAULT_PAYMENT_BODY_LIMIT_BYTES } from "../lib/paymentBodyLimit.js";
import type { RouteHandler } from "../routes/contract.js";

/**
 * 支付回调的原始字节通道（B8-2 关键设计，见 docs/architecture/2026-10-23-b8-2-payments.md）。
 *
 * 为什么需要它：Spring 侧两条回调都是"拿到原文再自己验签"——
 * - 微信：OrderController.java:77 @RequestBody String body，验签串拼的是**原始请求体**；
 * - 支付宝：OrderController.java:88-99 用 getParameterMap() 自己重拼 canonical 串。
 * 如果在根作用域注册 JSON parser，Fastify 会先把 body 反序列化，验签就会因重排/丢精度失败。
 *
 * 做法：在**封装插件作用域**里把三种 content-type 覆盖成 parseAs:"buffer"（body 原样 Buffer 交给 handler），
 * 并在该路由上设路由级 bodyLimit（默认 256KiB，可用 HOROSA_PAYMENT_BODY_LIMIT_BYTES 覆盖；见 src/lib/paymentBodyLimit.ts）。
 * fastify/lib/content-type-parser.js:245-287
 * 在 parser 之前就按 Content-Length / 流式累计判定超限并抛 FST_ERR_CTP_BODY_TOO_LARGE（413），
 * 因此天然满足"先限长、后验签"（chunked 传输同样受限）。
 */

/** 回调端点需要原样字节的 3 种 content-type：微信 v3 = application/json；支付宝 = form；兼容 text/plain。 */
export const RAW_BODY_CONTENT_TYPES = [
  "application/json",
  "text/plain",
  "application/x-www-form-urlencoded",
] as const;

export interface RawBodyRouteOptions {
  readonly method: HttpMethod;
  readonly url: string;
  readonly handler: RouteHandler;
  readonly limitBytes?: number;
  /**
   * 需要原样字节的 content-type 集合；默认回调的三种（json/text/form）。
   * B8-4 的普通 JSON 端点只传 ["application/json"]（见 src/http/jsonBody.ts）。
   */
  readonly contentTypes?: readonly string[];
}

export function registerRawBodyRoute(app: FastifyInstance, options: RawBodyRouteOptions): void {
  const limitBytes = options.limitBytes ?? DEFAULT_PAYMENT_BODY_LIMIT_BYTES;
  const contentTypes = options.contentTypes ?? RAW_BODY_CONTENT_TYPES;
  // 封装插件：parser 覆盖只作用于本作用域，不影响其它契约端点（它们仍走 Fastify 默认 JSON 解析）。
  app.register(async (scope) => {
    for (const contentType of contentTypes) {
      scope.addContentTypeParser(contentType, { parseAs: "buffer" }, (_request, body, done) => {
        done(null, body);
      });
    }
    scope.route({
      method: options.method,
      url: options.url,
      // 与契约严格 1:1：不生成 HEAD 影子路由
      exposeHeadRoute: false,
      // 路由级体限：默认 256KiB（Spring 全局 8MiB 的有意收紧，可用 HOROSA_PAYMENT_BODY_LIMIT_BYTES 覆盖）
      bodyLimit: limitBytes,
      handler: options.handler,
    });
  });
}
