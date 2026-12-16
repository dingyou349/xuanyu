import type { OAuthIntent } from "../api";
import { isTauri } from "../platform/tauriBridge";
import { isOAuthProviderName, type OAuthProviderName } from "./oauthProviders";

const OAUTH_RETURN_PREFIX = "#oauth-return=";
const OAUTH_CHANNEL_NAME = "xuanyu-oauth-return-v1";
const OAUTH_STORAGE_KEY = "xuanyu_oauth_return_msg_v1";
const PENDING_SAME_TAB_KEY = "xuanyu_oauth_pending_v1";
const FLASH_NOTICE_KEY = "xuanyu_oauth_flash_notice_v1";

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const PROOF_RE = /^[A-Za-z0-9_-]{43}$/;

export type OAuthReturnPayload =
  | { provider: OAuthProviderName; attemptId: string; returnTicket: string }
  | { provider: OAuthProviderName; attemptId: string; cancelled: true };

export interface PendingSameTabOAuth {
  provider: OAuthProviderName;
  intent: OAuthIntent;
  attemptId: string;
  verifier: string;
  deadline: number;
  returnHash: string;
}

type ChannelMessage =
  | { type: "return"; provider: OAuthProviderName; attemptId: string; returnTicket: string; nonce: string }
  | { type: "cancelled"; provider: OAuthProviderName; attemptId: string; nonce: string }
  | { type: "ack"; attemptId: string; nonce: string };

export function isProofToken(value: unknown): value is string {
  return typeof value === "string" && PROOF_RE.test(value);
}

function isNativeBridgeShell(): boolean {
  if (typeof window === "undefined") return true;
  if (isTauri()) return true;
  const shell = window as Window & { XuanyuNative?: unknown; XuanyuBridge?: unknown };
  return Boolean(shell.XuanyuNative || shell.XuanyuBridge);
}

/**
 * Returns the canonical same-origin web return URL (e.g. `http://127.0.0.1:5173/` or
 * `https://xuanyu.app/app/`) for normal browser contexts, or `undefined` in native shells
 * whose virtual origins cannot be navigated to from an external browser.
 */
export function currentWebReturnUrl(): string | undefined {
  if (typeof window === "undefined" || isNativeBridgeShell()) return undefined;
  const { protocol, hostname, origin, pathname } = window.location;
  if (protocol !== "http:" && protocol !== "https:") return undefined;
  const host = hostname.toLowerCase();
  if (host === "tauri.localhost" || host === "appassets.androidplatform.net" || host === "xuanyu.local") {
    return undefined;
  }
  let normalizedPath = pathname;
  if (normalizedPath === "/index.html" || normalizedPath === "") normalizedPath = "/";
  else if (normalizedPath === "/app/index.html") normalizedPath = "/app/";
  if (normalizedPath !== "/" && normalizedPath !== "/app" && normalizedPath !== "/app/") {
    return undefined;
  }
  const candidate = `${origin}${normalizedPath}`;
  return candidate.length <= 128 ? candidate : undefined;
}

/** Parses `#oauth-return=<provider>.<attemptId>.(<returnTicket>|cancelled)`. */
export function parseOAuthReturnHash(hash: string): OAuthReturnPayload | null {
  if (!hash.startsWith(OAUTH_RETURN_PREFIX)) return null;
  const body = hash.slice(OAUTH_RETURN_PREFIX.length);
  const parts = body.split(".");
  if (parts.length !== 3) return null;
  const [providerRaw, attemptId, tokenOrCancel] = parts;
  if (!isOAuthProviderName(providerRaw) || !UUID_V4_RE.test(attemptId)) return null;
  if (tokenOrCancel === "cancelled") {
    return { provider: providerRaw, attemptId, cancelled: true };
  }
  if (!PROOF_RE.test(tokenOrCancel)) return null;
  return { provider: providerRaw, attemptId, returnTicket: tokenOrCancel };
}

/** Immediately strips `#oauth-return=...` from the URL so the one-time ticket does not stay in history. */
export function clearOAuthReturnHash(fallbackHash = ""): void {
  if (typeof window === "undefined") return;
  try {
    const safeHash = fallbackHash && fallbackHash.startsWith("#") && !fallbackHash.startsWith(OAUTH_RETURN_PREFIX)
      ? fallbackHash
      : "";
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${safeHash}`);
  } catch { /* Ignore restricted history contexts. */ }
}

export function savePendingSameTabOAuth(pending: PendingSameTabOAuth): void {
  try {
    window.sessionStorage.setItem(PENDING_SAME_TAB_KEY, JSON.stringify(pending));
  } catch { /* Ignore storage quota / private mode failures. */ }
}

export function clearPendingSameTabOAuth(): void {
  try {
    window.sessionStorage.removeItem(PENDING_SAME_TAB_KEY);
  } catch { /* Ignore storage access errors. */ }
}

export function consumePendingSameTabOAuth(attemptId: string): PendingSameTabOAuth | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_SAME_TAB_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingSameTabOAuth> | null;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      parsed.attemptId !== attemptId ||
      !isOAuthProviderName(parsed.provider) ||
      (parsed.intent !== "login" && parsed.intent !== "link") ||
      !isProofToken(parsed.verifier) ||
      typeof parsed.deadline !== "number"
    ) {
      return null;
    }
    window.sessionStorage.removeItem(PENDING_SAME_TAB_KEY);
    return {
      provider: parsed.provider,
      intent: parsed.intent,
      attemptId: parsed.attemptId,
      verifier: parsed.verifier,
      deadline: parsed.deadline,
      returnHash: typeof parsed.returnHash === "string" ? parsed.returnHash : "",
    };
  } catch {
    return null;
  }
}

export function saveOAuthFlashNotice(message: string): void {
  try {
    window.sessionStorage.setItem(FLASH_NOTICE_KEY, message);
  } catch { /* Ignore storage failures. */ }
}

export function consumeOAuthFlashNotice(): string | null {
  try {
    const msg = window.sessionStorage.getItem(FLASH_NOTICE_KEY);
    if (!msg) return null;
    window.sessionStorage.removeItem(FLASH_NOTICE_KEY);
    return msg;
  } catch {
    return null;
  }
}

function parseChannelMessage(raw: unknown): ChannelMessage | null {
  if (!raw || typeof raw !== "object") return null;
  const msg = raw as Record<string, unknown>;
  if (typeof msg.attemptId !== "string" || !UUID_V4_RE.test(msg.attemptId)) return null;
  if (typeof msg.nonce !== "string" || !msg.nonce) return null;
  if (msg.type === "ack") {
    return { type: "ack", attemptId: msg.attemptId, nonce: msg.nonce };
  }
  if (!isOAuthProviderName(msg.provider)) return null;
  if (msg.type === "cancelled") {
    return { type: "cancelled", provider: msg.provider, attemptId: msg.attemptId, nonce: msg.nonce };
  }
  if (msg.type === "return" && isProofToken(msg.returnTicket)) {
    return {
      type: "return",
      provider: msg.provider,
      attemptId: msg.attemptId,
      returnTicket: msg.returnTicket,
      nonce: msg.nonce,
    };
  }
  return null;
}

function emitChannelMessage(message: ChannelMessage, existingChannel?: BroadcastChannel | null): void {
  if (existingChannel) {
    try {
      existingChannel.postMessage(message);
    } catch { /* BroadcastChannel may be closed. */ }
  } else if (typeof BroadcastChannel !== "undefined") {
    try {
      const ch = new BroadcastChannel(OAUTH_CHANNEL_NAME);
      ch.postMessage(message);
      ch.close();
    } catch { /* Fallback to storage event below. */ }
  }
  try {
    window.localStorage.setItem(OAUTH_STORAGE_KEY, JSON.stringify(message));
    window.localStorage.removeItem(OAUTH_STORAGE_KEY);
  } catch { /* Storage may be disabled in strict environments. */ }
}

function randomNonce(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Subscribes the originating tab to receive the one-time returnTicket (or cancellation) from the return popup. */
export function subscribeOAuthReturn(
  attemptId: string,
  onReturn: (payload: OAuthReturnPayload) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  let delivered = false;
  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== "undefined") {
    try {
      channel = new BroadcastChannel(OAUTH_CHANNEL_NAME);
    } catch {
      channel = null;
    }
  }

  const handleMessage = (raw: unknown) => {
    const parsed = parseChannelMessage(raw);
    if (!parsed || parsed.attemptId !== attemptId || parsed.type === "ack") return;
    emitChannelMessage({ type: "ack", attemptId, nonce: randomNonce() }, channel);
    if (delivered) return;
    delivered = true;
    if (parsed.type === "cancelled") {
      onReturn({ provider: parsed.provider, attemptId: parsed.attemptId, cancelled: true });
    } else {
      onReturn({ provider: parsed.provider, attemptId: parsed.attemptId, returnTicket: parsed.returnTicket });
    }
  };

  const onBroadcast = (event: MessageEvent) => handleMessage(event.data);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== OAUTH_STORAGE_KEY || !event.newValue) return;
    try {
      handleMessage(JSON.parse(event.newValue));
    } catch { /* Ignore malformed storage values. */ }
  };

  channel?.addEventListener("message", onBroadcast);
  window.addEventListener("storage", onStorage);

  return () => {
    channel?.removeEventListener("message", onBroadcast);
    try { channel?.close(); } catch { /* Ignore close errors. */ }
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Broadcasts the return payload to an originating same-origin tab and awaits its ACK.
 * Resolves `true` if the originating tab claimed it; `false` after `timeoutMs` (cross-browser isolation).
 */
export function deliverOAuthReturnToOpener(payload: OAuthReturnPayload, timeoutMs = 650): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  return new Promise((resolve) => {
    let settled = false;
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(OAUTH_CHANNEL_NAME);
      } catch {
        channel = null;
      }
    }

    const cleanup = () => {
      clearTimeout(timer);
      clearTimeout(retryTimer);
      channel?.removeEventListener("message", onBroadcast);
      try { channel?.close(); } catch { /* Ignore. */ }
      window.removeEventListener("storage", onStorage);
    };

    const finish = (acked: boolean) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(acked);
    };

    const handleAck = (raw: unknown) => {
      const parsed = parseChannelMessage(raw);
      if (parsed?.type === "ack" && parsed.attemptId === payload.attemptId) {
        finish(true);
      }
    };

    const onBroadcast = (event: MessageEvent) => handleAck(event.data);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== OAUTH_STORAGE_KEY || !event.newValue) return;
      try {
        handleAck(JSON.parse(event.newValue));
      } catch { /* Ignore. */ }
    };

    channel?.addEventListener("message", onBroadcast);
    window.addEventListener("storage", onStorage);

    const buildMessage = (): ChannelMessage => (
      "cancelled" in payload
        ? { type: "cancelled", provider: payload.provider, attemptId: payload.attemptId, nonce: randomNonce() }
        : {
            type: "return",
            provider: payload.provider,
            attemptId: payload.attemptId,
            returnTicket: payload.returnTicket,
            nonce: randomNonce(),
          }
    );

    const timer = setTimeout(() => finish(false), timeoutMs);
    emitChannelMessage(buildMessage(), channel);
    const retryTimer = setTimeout(() => {
      if (!settled) emitChannelMessage(buildMessage(), channel);
    }, Math.min(120, Math.floor(timeoutMs / 3)));
  });
}
