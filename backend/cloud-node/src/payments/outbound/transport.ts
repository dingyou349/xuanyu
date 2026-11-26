import { apiErrors } from "../../errors.js";

/**
 * 出站 HTTP 传输接缝（B8-3c）。
 *
 * 为什么要接口：ProviderGateway.java:315-358 / :360-397 / :399-455 都是"组包 + 签名 + 发请求 + 验响应"，
 * 其中只有"发请求"需要网络。把网络收敛成 HttpTransport 后：
 * - 生产用 createFetchTransport()（Node 内置 fetch，见 app.ts 的零网络约束）；
 * - 测试与对拍用记录型 fake，断言 URL/header/body 与签名**逐字节**相等，全程不联网；
 * - 传输层异常统一收敛成 502 PAYMENT_PROVIDER_UNAVAILABLE（ProviderGateway.java:311-313 的
 *   catch (Exception e) → unavailable() 口径），不泄漏底层错误。
 *
 * 注意：本模块**不**判断业务状态码，2xx 判定由调用方做（Java 在 wechatRequest:349 与
 * alipay execute 里各自判定），这样两条渠道的错误语义可以分别对拍。
 */

export interface HttpRequestSpec {
  readonly method: "GET" | "POST";
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

export interface HttpResponseSpec {
  /** HTTP 状态码（未做 2xx 归一化） */
  readonly status: number;
  /** 响应头（小写键由传输层决定，调用方按大小写不敏感读取） */
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

export interface HttpTransport {
  send(request: HttpRequestSpec, timeoutMs: number): Promise<HttpResponseSpec>;
}

/** ProviderGateway.java:335 微信侧 10 秒；:222-223 支付宝 SDK connect 5s / read 10s。 */
export const DEFAULT_OUTBOUND_TIMEOUT_MS = 10_000;

/** 真正可用的 fetch 形态（只声明用到的成员，便于注入 fake，避免引入 DOM 类型）。 */
export type FetchLike = (
  url: string,
  init: {
    readonly method: string;
    readonly headers: Readonly<Record<string, string>>;
    readonly body?: string;
    readonly redirect: "manual";
    readonly signal: AbortSignal;
  },
) => Promise<{
  readonly status: number;
  readonly headers: { forEach(callback: (value: string, key: string) => void): void };
  text(): Promise<string>;
}>;

export function isSuccessStatus(status: number): boolean {
  return status >= 200 && status < 300;
}

/**
 * 生产传输：Node 22 内置 fetch。
 * - fetchImpl 缺省时在 send 内**惰性**读取 globalThis.fetch：冷启动/单测把 fetch 换成抛错桩时，
 *   只要没真的调用出站方法就不会触碰网络（test/cold-start.test.ts 的零网络断言依赖这一点）。
 * - redirect: "manual" 对齐 Java HttpClient.followRedirects(NEVER)（ProviderGateway.java:42）。
 */
export function createFetchTransport(fetchImpl?: FetchLike): HttpTransport {
  return {
    async send(request: HttpRequestSpec, timeoutMs: number): Promise<HttpResponseSpec> {
      const target = fetchImpl ?? (globalThis.fetch as unknown as FetchLike | undefined);
      if (typeof target !== "function") throw apiErrors.paymentProviderUnavailable();
      let response: Awaited<ReturnType<FetchLike>>;
      try {
        response = await target(request.url, {
          method: request.method,
          headers: { ...request.headers },
          body: request.method === "GET" ? undefined : request.body,
          redirect: "manual",
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        // Java: catch (Exception e) { throw unavailable(); }（网络/超时/DNS 全走 502）
        throw apiErrors.paymentProviderUnavailable();
      }
      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key] = value;
      });
      return { status: response.status, headers, body: await response.text() };
    },
  };
}
