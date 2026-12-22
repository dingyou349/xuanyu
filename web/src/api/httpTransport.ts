import type { Session } from "../types";
import { utf8Bytes } from "../archive/types";
import { CLOUD_ARCHIVE_REQUEST_LIMIT_BYTES, isCloudArchiveWrite } from "../../../shared/api/cloud-archive.mjs";
import {
  apiFetch,
  trySendBrowserJsonRequest,
  type BrowserJsonRequestOptions,
} from "../platform/apiTransport";
import { ApiError, PublicTransportError, type PublicTransportFailure } from "./errors";

export type AccountCredentials = "omit" | "include";

export async function rawApiRequest(
  path: string,
  method: string,
  session: Session | null,
  body: unknown | undefined,
  signal: AbortSignal | undefined,
  origin: string,
  accountRequest = false,
  accountCredentials: AccountCredentials = "omit",
  extraHeaders?: Record<string, string>,
  browserCalcOptions?: BrowserJsonRequestOptions,
): Promise<{ response: Response; data: unknown }> {
  if (signal?.aborted) throw new PublicTransportError("请求已取消", "cancelled");
  const controller = new AbortController();
  const isFastAiProbe =
    method.toUpperCase() === "GET" &&
    (path === "/ai/mode" || path.startsWith("/ai/models") || path.startsWith("/ai/status"));
  const timeout = setTimeout(() => controller.abort(), isFastAiProbe ? 12000 : 45000);
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  let onAbort!: () => void;
  let receivedHttp = false;
  const aborted = new Promise<never>((_resolve, reject) => {
    onAbort = () =>
      reject(new DOMException("Request deadline exceeded", "AbortError"));
    controller.signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([
      (async () => {
        const bodyJson = body === undefined ? undefined : JSON.stringify(body);
        if (
          bodyJson !== undefined &&
          accountRequest &&
          origin.endsWith("/api/v1") &&
          isCloudArchiveWrite(method.toUpperCase(), path.split("?", 1)[0]) &&
          utf8Bytes(bodyJson) > CLOUD_ARCHIVE_REQUEST_LIMIT_BYTES
        ) {
          throw new ApiError("档案内容超出单次上传限制", 413, "BODY_TOO_LARGE");
        }
        const requestInit: RequestInit = {
          signal: controller.signal,
          method,
          ...(accountRequest ? ({ cache: "no-store", credentials: accountCredentials } as const) : {}),
          headers: {
            ...(body === undefined ? {} : { "Content-Type": "application/json" }),
            ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
            ...(extraHeaders ?? {}),
          },
          ...(body === undefined ? {} : { body: bodyJson }),
        };
        const directBrowserJson = !accountRequest
          ? trySendBrowserJsonRequest(path, requestInit, origin, browserCalcOptions)
          : null;
        if (directBrowserJson) {
          const reply = await directBrowserJson;
          receivedHttp = true;
          const headers = new Headers({ "Content-Type": "application/json" });
          const response = {
            ok: reply.status >= 200 && reply.status < 300,
            status: reply.status,
            headers,
          } as Response;
          return { response, data: reply.data };
        }
        const response = await apiFetch(path, requestInit, origin);
        receivedHttp = true;
        let data: unknown;
        if (response.status !== 204) {
          try {
            data = await response.json();
          } catch (error) {
            if (error instanceof SyntaxError) {
              if (response.ok) throw error;
              data = null;
            } else throw error;
          }
        }
        return { response, data };
      })(),
      aborted,
    ]);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const failure: PublicTransportFailure = controller.signal.aborted
      ? signal?.aborted
        ? "cancelled"
        : "timeout"
      : error instanceof SyntaxError
        ? "invalid-data"
        : !receivedHttp && error instanceof TypeError
          ? "unreachable"
          : "unexpected";
    throw new PublicTransportError(
      controller.signal.aborted
        ? signal?.aborted
          ? "请求已取消"
          : "请求超时，请检查网络后重试"
        : error instanceof SyntaxError
          ? "服务返回了无效数据，请重试"
          : "无法连接服务，请检查网络后重试",
      failure,
    );
  } finally {
    clearTimeout(timeout);
    controller.signal.removeEventListener("abort", onAbort);
    signal?.removeEventListener("abort", cancel);
  }
}
