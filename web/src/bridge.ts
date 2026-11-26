import { isOAuthAuthorizationUrl } from "./auth/openOAuthAuthorization";
import { oauthProviderNames, oauthProviders, type OAuthProviderName } from "./auth/oauthProviders";

const bridgeOperations = [
  "getPlatform", "pay", "openExternal", "archiveExportStart", "archiveWrite", "archiveFinish",
  "archiveImportStart", "archiveRead", "archiveCancel",
] as const;
type AuthorizationOperation = (typeof oauthProviders)[OAuthProviderName]["native"];
type MessageType = (typeof bridgeOperations)[number] | AuthorizationOperation;
const hosts = new Set([
  "mapi.alipay.com",
  "mclient.alipay.com",
  "openapi.alipay.com",
  "qr.alipay.com",
  "cashier.alipay.com",
  "render.alipay.com",
  "wx.tenpay.com",
  "pay.weixin.qq.com",
]);
export function trustedPaymentUrl(value: string) {
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      (u.port === "" || u.port === "443") &&
      hosts.has(u.hostname)
    );
  } catch {
    return false;
  }
}
const pending = new Map<
  string,
  {
    resolve: (value: unknown) => void;
    reject: (reason: Error) => void;
    timer: ReturnType<typeof setTimeout>;
    cleanup: () => void;
  }
>();
function receive(raw: unknown) {
  try {
    const value = typeof raw === "string" ? JSON.parse(raw) : raw;
    const r = value as {
      id: string;
      ok: boolean;
      data?: unknown;
      error?: unknown;
    };
    const task = pending.get(r.id);
    if (!task) return;
    clearTimeout(task.timer);
    task.cleanup();
    pending.delete(r.id);
    if (r.ok) task.resolve(r.data);
    else
      task.reject(
        Error(
          typeof r.error === "string"
            ? r.error
            : (r.error as any)?.message || "原生操作不可用",
        ),
      );
  } catch {}
}
(window as any).horosaReceive = receive;
window.addEventListener("horosa:native-response", (event) =>
  receive((event as CustomEvent).detail),
);
export function hasNative() {
  return !!(
    (window as any).HorosaNative?.postMessage ||
    (window as any).HorosaBridge?.postMessage
  );
}
export function bridgeCall(
  type: MessageType,
  payload: unknown = {},
  options: { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<unknown> {
  const oauthProvider = oauthProviderNames.find((provider) => oauthProviders[provider].native === type);
  if (!oauthProvider && !(bridgeOperations as readonly string[]).includes(type))
    return Promise.reject(Error("不支持的原生操作"));
  const bridge = (window as any).HorosaNative || (window as any).HorosaBridge;
  if (!bridge?.postMessage)
    return Promise.reject(Error("当前环境没有原生桥接"));
  if (type === "openExternal" && !trustedPaymentUrl((payload as any)?.url))
    return Promise.reject(Error("支付链接不受信任"));
  if (oauthProvider && !isOAuthAuthorizationUrl(oauthProvider, (payload as { url?: unknown } | null)?.url))
    return Promise.reject(Error("授权链接不受信任"));
  if (options.signal?.aborted) return Promise.reject(Error("备份操作已取消。"));
  bridge.onmessage = (event: any) => receive(event.data);
  return new Promise((resolve, reject) => {
    const id =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
            byte.toString(16).padStart(2, "0"),
          ).join("");
    const archive = type.startsWith("archive");
    const cancelNative = () => {
      if (!archive || type === "archiveCancel") return;
      try { bridge.postMessage(JSON.stringify({ id: id + "-cancel", type: "archiveCancel", payload: { requestId: id, handle: (payload as any)?.handle } })); } catch {}
    };
    const cleanup = () => options.signal?.removeEventListener("abort", abort);
    const rejectOperation = (message: string) => {
      clearTimeout(timer); cleanup();
      pending.delete(id);
      cancelNative(); reject(Error(message));
    };
    const abort = () => rejectOperation("备份操作已取消。");
    const timer = setTimeout(() => rejectOperation(archive ? "备份操作超时，请重新选择文件。" : type === "pay" ? "原生操作超时，请检查订单状态" : "原生操作超时，请重试。"), options.timeoutMs ?? (archive ? (type.endsWith("Start") ? 130000 : 65000) : 60000));
    pending.set(id, { resolve, reject, timer, cleanup });
    options.signal?.addEventListener("abort", abort, { once: true });
    try {
      const raw = JSON.stringify({ id, type, payload });
      if (raw.length > 65536) throw Error("oversized");
      bridge.postMessage(raw);
    } catch {
      rejectOperation("原生桥接启动失败");
    }
  });
}
