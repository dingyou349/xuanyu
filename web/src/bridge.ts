import { isOAuthAuthorizationUrl } from "./auth/openOAuthAuthorization";
import { oauthProviderNames, oauthProviders, type OAuthProviderName } from "./auth/oauthProviders";

const bridgeOperations = [
  "getPlatform", "pay", "openExternal", "archiveExportStart", "archiveWrite", "archiveFinish",
  "archiveImportStart", "archiveRead", "archiveCancel",
  "updaterGetState", "updaterSetPreferences", "updaterCheckNow",
  "updaterDownloadAndStage", "updaterInstallStaged",
] as const;
type AuthorizationOperation = (typeof oauthProviders)[OAuthProviderName]["native"];
type MessageType = (typeof bridgeOperations)[number] | AuthorizationOperation;
export function trustedPaymentUrl(_value: string) {
  return false;
}
export function trustedAlipayLaunchUrl(value: string) {
  try {
    const u = new URL(value);
    return (
      u.protocol === "alipays:" &&
      u.hostname.toLowerCase() === "platformapi" &&
      u.pathname === "/startapp" &&
      !u.username &&
      !u.password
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
interface NativeBridge {
  postMessage: (message: string) => void;
  onmessage?: ((event: { data: unknown }) => void) | null;
}

interface BridgeWindow extends Window {
  xuanyuReceive?: (raw: unknown) => void;
  XuanyuNative?: NativeBridge;
  XuanyuBridge?: NativeBridge;
}

function readBridgeErrorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (message) return String(message);
  }
  return "当前客户端暂不支持此操作";
}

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
    else task.reject(Error(readBridgeErrorMessage(r.error)));
  } catch {}
}
(window as BridgeWindow).xuanyuReceive = receive;
window.addEventListener("xuanyu:native-response", (event) =>
  receive((event as CustomEvent).detail),
);
export function hasNative() {
  const bridgeWindow = window as BridgeWindow;
  return !!(
    bridgeWindow.XuanyuNative?.postMessage ||
    bridgeWindow.XuanyuBridge?.postMessage
  );
}
export function bridgeCall(
  type: MessageType,
  payload: unknown = {},
  options: { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<unknown> {
  const oauthProvider = oauthProviderNames.find((provider) => oauthProviders[provider].native === type);
  if (!oauthProvider && !(bridgeOperations as readonly string[]).includes(type))
    return Promise.reject(Error("当前客户端暂不支持此操作"));
  const bridgeWindow = window as BridgeWindow;
  const bridge = bridgeWindow.XuanyuNative || bridgeWindow.XuanyuBridge;
  if (!bridge?.postMessage)
    return Promise.reject(Error("当前环境暂不支持此客户端操作"));
  const payloadRecord = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
  if (type === "openExternal" && (typeof payloadRecord?.url !== "string" || !trustedPaymentUrl(payloadRecord.url)))
    return Promise.reject(Error("支付链接不受信任"));
  if (oauthProvider && !isOAuthAuthorizationUrl(oauthProvider, payloadRecord?.url))
    return Promise.reject(Error("授权链接不受信任"));
  if (options.signal?.aborted) return Promise.reject(Error("备份操作已取消。"));
  bridge.onmessage = (event: { data: unknown }) => receive(event.data);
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
      try { bridge.postMessage(JSON.stringify({ id: id + "-cancel", type: "archiveCancel", payload: { requestId: id, handle: payloadRecord?.handle } })); } catch {}
    };
    const cleanup = () => options.signal?.removeEventListener("abort", abort);
    const rejectOperation = (message: string) => {
      clearTimeout(timer); cleanup();
      pending.delete(id);
      cancelNative(); reject(Error(message));
    };
    const abort = () => rejectOperation("备份操作已取消。");
    const timer = setTimeout(() => rejectOperation(archive ? "备份操作超时，请重新选择文件。" : type === "pay" ? "支付操作响应超时，请先核对订单状态" : "操作响应超时，请稍后重试。"), options.timeoutMs ?? (archive ? (type.endsWith("Start") ? 130000 : 65000) : 60000));
    pending.set(id, { resolve, reject, timer, cleanup });
    options.signal?.addEventListener("abort", abort, { once: true });
    try {
      const raw = JSON.stringify({ id, type, payload });
      if (raw.length > 65536) throw Error("oversized");
      bridge.postMessage(raw);
    } catch {
      rejectOperation("客户端功能调用失败，请重试");
    }
  });
}
