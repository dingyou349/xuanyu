import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ApiError, PublicTransportError, finishOAuth, getOAuthStatus, getSessionGeneration,
  isSessionCurrent, startOAuth, subscribeSession, unlinkOAuthProvider, type DesktopOAuthReturn, type OAuthEmailProof, type OAuthIntent,
} from "../api";
import { isMobileDevice } from "../platform/tauriBridge";
import { stripAppBasepath } from "../routes/appRoute";
import type { Session } from "../types";
import {
  cancelDesktopOAuthReturn, closeOAuthAuthorizationTab, isOAuthAuthorizationUrl, navigateSameTabOAuthAuthorization,
  openOAuthAuthorization, reserveDesktopOAuthReturn, reserveOAuthAuthorizationTab, takeDesktopOAuthReturn,
} from "./openOAuthAuthorization";
import { oauthProviders, type OAuthProviderName } from "./oauthProviders";
import {
  clearPendingSameTabOAuth, currentWebReturnUrl, isProofToken, savePendingSameTabOAuth, subscribeOAuthReturn,
} from "./oauthReturnChannel";
import { reloadAccountAvatar } from "./accountAvatarStore";
import { emailAuthFailure, validEmailCode } from "./useEmailAuth";

type Status = {
  stage: "idle" | "starting" | "ready" | "opening" | "waiting" | "email-verification" | "verifying-email";
  error?: string;
  offline?: true;
  emailCodeInvalid?: true;
};

type Attempt = {
  provider: OAuthProviderName;
  controller: AbortController;
  generation: number;
  webReturnUrl?: string;
  desktopReturn?: DesktopOAuthReturn;
  returnTicket?: string;
  tab?: Window | null;
  authorization?: { id: string; url: string; verifier: string; deadline: number };
  unsubscribeReturn?: () => void;
  expiryTimer?: ReturnType<typeof setTimeout>;
  pollTimer?: ReturnType<typeof setTimeout>;
  opening?: boolean;
  polling?: boolean;
  pollInFlight?: boolean;
  immediatePoll?: boolean;
  needsEmail?: boolean;
  submitting?: boolean;
};

const expiredMessage = (provider: OAuthProviderName) => `${oauthProviders[provider].name} 授权已过期，请重新开始。`;
const browserError = "无法打开浏览器，请允许打开授权页面后重试。";
const pollInterval = 2500;
const idle: Status = { stage: "idle" };

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function oauthFailureMessage(failure: unknown, intent: OAuthIntent, provider: OAuthProviderName): string {
  const label = oauthProviders[provider].name;
  if (failure instanceof ApiError) {
    switch (failure.code) {
      case "OAUTH_ATTEMPT_EXPIRED": return expiredMessage(provider);
      case "OAUTH_RETURN_INVALID": return "该验证链接已失效，请返回玄语重试。";
      case "OAUTH_CANCELLED": return `已取消 ${label} 授权。`;
      case "OAUTH_PROVIDER_FAILED": return `${label} 暂时无法完成授权，请稍后重试。`;
      case "OAUTH_NOT_CONFIGURED": return `${label} 登录暂未启用。`;
      case "AUTH_THROTTLE_UNAVAILABLE": return "账号服务暂不可用，请稍后重试。";
      case "ACCOUNT_DISABLED": return "该账号已被停用或状态异常，无法登录。";
      case "EMAIL_ADDRESS_INVALID": return `请先用有效的常用邮箱注册玄语，再在「我的」中绑定 ${label}。`;
      case "EMAIL_DISPOSABLE": return `暂不支持用临时邮箱注册。请先用常用邮箱注册玄语，再在「我的」中绑定 ${label}。`;
      case "EMAIL_AUTH_DISABLED": return `邮箱验证服务暂未启用，无法为未提供邮箱的 ${label} 账号注册绑定，请先使用邮箱注册。`;
      case "OAUTH_VERIFIED_EMAIL_REQUIRED": return `未从 ${label} 获取到已验证邮箱，请先用邮箱注册玄语，再在「我的」中绑定 ${label}。`;
      case "OAUTH_ACCOUNT_CONFLICT": return intent === "login"
        ? `${label} 账号或邮箱已有对应账号。请先登录原账号，再在「我的」中绑定。`
        : `此 ${label} 账号无法绑定到当前账号，请检查选择的账号。`;
      case "OAUTH_LINK_PASSWORD_INVALID":
      case "CURRENT_PASSWORD_INVALID": return "当前账号密码不正确，请重试。";
      case "OAUTH_LAST_CREDENTIAL": return "不能解绑唯一的登录方式，请先设置密码或绑定其他登录方式。";
      case "OAUTH_REAUTH_REQUIRED": return "当前登录时间较长，请重新登录后再操作第三方账号绑定或解绑。";
    }
    if (failure.status === 401) return "账号验证已失效，请重新登录后操作。";
    if (failure.status === 429) return "授权请求过于频繁，请稍后重试。";
  }
  if (failure instanceof PublicTransportError && (failure.failure === "unreachable" || failure.failure === "timeout")) {
    return "无法连接账号服务，请检查网络后重试。";
  }
  return `${label} 授权失败，请重试。`;
}

export function useOAuth(intent: OAuthIntent, enabled: boolean, onSignedIn?: (session: Session) => void) {
  const generation = useSyncExternalStore(subscribeSession, getSessionGeneration, getSessionGeneration);
  const [capability, setCapability] = useState<Awaited<ReturnType<typeof getOAuthStatus>> | null>(null);
  const [status, setStatus] = useState<Status>(idle);
  const [unlinking, setUnlinking] = useState<OAuthProviderName | null>(null);
  const live = useRef<Attempt | null>(null);

  function release(attempt: Attempt) {
    if (live.current !== attempt) return;
    live.current = null;
    clearTimeout(attempt.expiryTimer);
    clearTimeout(attempt.pollTimer);
    attempt.unsubscribeReturn?.();
    attempt.unsubscribeReturn = undefined;
    closeOAuthAuthorizationTab(attempt.tab);
    attempt.controller.abort();
    if (attempt.desktopReturn) void cancelDesktopOAuthReturn(attempt.desktopReturn.token);
  }

  function owns(attempt: Attempt): boolean {
    return live.current === attempt && !attempt.controller.signal.aborted && isSessionCurrent(attempt.generation);
  }

  useLayoutEffect(() => {
    setCapability(null);
    setStatus(idle);
    setUnlinking(null);
    return () => { if (live.current) release(live.current); };
  }, [enabled, generation, intent]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted || !isSessionCurrent(generation)) return;
      void getOAuthStatus(intent, controller.signal).then((result) => {
        if (!controller.signal.aborted && isSessionCurrent(generation)) setCapability(result);
      }).catch(() => { /* Password/email login remains available when discovery fails. */ });
    });
    return () => controller.abort();
  }, [enabled, generation, intent]);

  function cancel() {
    if (live.current) release(live.current);
    setStatus(idle);
  }

  function fail(attempt: Attempt, error: string) {
    if (!owns(attempt)) return;
    release(attempt);
    setStatus({ stage: "idle", error });
  }

  function complete(attempt: Attempt, session?: Session) {
    release(attempt);
    setStatus(idle);
    if (session) onSignedIn?.(session);
    else {
      setCapability((value) => (value ? { ...value, linked: { ...value.linked, [attempt.provider]: true } } : value));
      reloadAccountAvatar();
    }
  }

  function requireEmail(attempt: Attempt) {
    clearTimeout(attempt.pollTimer);
    attempt.needsEmail = true;
    setStatus({ stage: "email-verification" });
  }

  function scheduleNextPoll(attempt: Attempt, authorization: NonNullable<Attempt["authorization"]>, delayMs: number) {
    clearTimeout(attempt.pollTimer);
    attempt.pollTimer = setTimeout(() => void poll(attempt, authorization), delayMs);
  }

  async function begin(provider: OAuthProviderName, password?: string) {
    if (!enabled || !capability?.providers.includes(provider) || capability.linked[provider] || live.current || !isSessionCurrent(generation)) return;
    if (!globalThis.crypto?.subtle) {
      setStatus({ stage: "idle", error: "此环境无法完成安全授权验证，请使用受支持的应用或浏览器。" });
      return;
    }
    const webReturnUrl = currentWebReturnUrl();
    const attempt: Attempt = {
      provider,
      controller: new AbortController(),
      generation,
      webReturnUrl,
      tab: reserveOAuthAuthorizationTab(provider),
    };
    live.current = attempt;
    setStatus({ stage: "starting" });
    try {
      const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
      const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
      if (!owns(attempt)) return;
      const challenge = base64Url(new Uint8Array(bytes));
      if (capability.desktopOAuthReturn) {
        const desktopReturn = await reserveDesktopOAuthReturn(base64Url(crypto.getRandomValues(new Uint8Array(32))));
        if (!owns(attempt)) {
          if (desktopReturn) void cancelDesktopOAuthReturn(desktopReturn.token);
          return;
        }
        attempt.desktopReturn = desktopReturn;
      }
      const shared = {
        challenge,
        ...(provider === "qq" && isMobileDevice() ? { display: "mobile" as const } : {}),
        ...(attempt.desktopReturn
          ? { desktopReturn: attempt.desktopReturn }
          : webReturnUrl
            ? { webReturnUrl }
            : {}),
      };
      const started = await startOAuth(
        provider,
        intent === "link"
          ? { ...shared, intent, ...(password ? { password } : {}) }
          : { ...shared, intent },
        attempt.controller.signal,
      );
      if (!owns(attempt)) return;
      if (!isOAuthAuthorizationUrl(provider, started.authorizationUrl)) {
        fail(attempt, `账号服务返回了无效的 ${oauthProviders[provider].name} 授权链接。`);
        return;
      }
      const expiry = started.expiresIn * 1000;
      const authorization = { id: started.attemptId, url: started.authorizationUrl, verifier, deadline: Date.now() + expiry };
      attempt.authorization = authorization;
      attempt.expiryTimer = setTimeout(() => fail(attempt, expiredMessage(attempt.provider)), expiry);

      if (webReturnUrl && !attempt.desktopReturn) {
        attempt.unsubscribeReturn = subscribeOAuthReturn(authorization.id, (payload) => {
          if (!owns(attempt)) return;
          if ("cancelled" in payload) {
            fail(attempt, `已取消 ${oauthProviders[attempt.provider].name} 授权。`);
            return;
          }
          attempt.returnTicket = payload.returnTicket;
          if (attempt.needsEmail) return;
          if (attempt.pollInFlight) {
            attempt.immediatePoll = true;
          } else {
            attempt.polling = true;
            scheduleNextPoll(attempt, authorization, 0);
          }
        });
      }

      // Seamless same-tab redirect when popup opening was blocked on Web.
      if (webReturnUrl && !attempt.desktopReturn && !attempt.tab) {
        const localPath = stripAppBasepath(window.location.pathname);
        const returnPath =
          intent === "link"
            ? "/profile"
            : localPath !== "/" && localPath !== "/index.html"
              ? `${localPath}${window.location.search}`
              : "/home";
        savePendingSameTabOAuth({
          provider,
          intent,
          attemptId: authorization.id,
          verifier,
          deadline: authorization.deadline,
          returnPath,
        });
        if (navigateSameTabOAuthAuthorization(provider, authorization.url)) {
          setStatus({ stage: "waiting" });
          return;
        }
        clearPendingSameTabOAuth();
      }

      await openAuthorization();
    } catch (failure) {
      fail(attempt, oauthFailureMessage(failure, intent, attempt.provider));
    }
  }

  async function poll(attempt: Attempt, authorization: NonNullable<Attempt["authorization"]>) {
    if (!owns(attempt) || attempt.needsEmail) return;
    if (Date.now() >= authorization.deadline) { fail(attempt, expiredMessage(attempt.provider)); return; }
    attempt.pollInFlight = true;
    attempt.immediatePoll = false;
    try {
      if (attempt.desktopReturn && !attempt.returnTicket) {
        try {
          const receipt = await takeDesktopOAuthReturn(attempt.desktopReturn.token);
          if (!owns(attempt)) return;
          if (receipt && receipt[0] === authorization.id && isProofToken(receipt[1])) {
            attempt.returnTicket = receipt[1];
          }
        } catch { /* Native loopback poll error is non-fatal; cross-browser approve remains available. */ }
      }
      const result = await finishOAuth(attempt.provider, intent, {
        attemptId: authorization.id,
        verifier: authorization.verifier,
        ...(attempt.returnTicket ? { returnTicket: attempt.returnTicket } : {}),
      }, attempt.controller.signal);
      if (!owns(attempt)) return;
      if (Date.now() >= authorization.deadline) { fail(attempt, expiredMessage(attempt.provider)); return; }
      if (result.status === "signed-in") {
        complete(attempt, result.session);
        return;
      }
      if (result.status === "linked") {
        complete(attempt);
        return;
      }
      if (result.status === "email-verification-required") {
        requireEmail(attempt);
        return;
      }
      setStatus((current) => (current.offline ? { stage: "waiting" } : current));
    } catch (failure) {
      if (!owns(attempt)) return;
      if (!(failure instanceof PublicTransportError) || (failure.failure !== "unreachable" && failure.failure !== "timeout")) {
        fail(attempt, oauthFailureMessage(failure, intent, attempt.provider));
        return;
      }
      setStatus({ stage: "waiting", offline: true });
    } finally {
      attempt.pollInFlight = false;
    }
    if (!owns(attempt) || attempt.needsEmail) return;
    scheduleNextPoll(attempt, authorization, attempt.immediatePoll ? 0 : pollInterval);
  }

  async function finishRegistration(proof: { emailRegistration: OAuthEmailProof }) {
    const attempt = live.current;
    const authorization = attempt?.authorization;
    if (!attempt || !authorization || !attempt.needsEmail || attempt.submitting || !owns(attempt)) return;
    if (Date.now() >= authorization.deadline) { fail(attempt, expiredMessage(attempt.provider)); return; }
    if (!validEmailCode(proof.emailRegistration.code)) {
      setStatus({ stage: "email-verification", emailCodeInvalid: true, error: "请输入 6 位邮箱验证码。" });
      return;
    }
    attempt.submitting = true;
    setStatus({ stage: "verifying-email" });
    try {
      const result = await finishOAuth(attempt.provider, intent, {
        attemptId: authorization.id,
        verifier: authorization.verifier,
        ...(attempt.returnTicket ? { returnTicket: attempt.returnTicket } : {}),
        ...proof,
      }, attempt.controller.signal);
      if (!owns(attempt)) return;
      if (result.status === "signed-in") complete(attempt, result.session);
      else fail(attempt, `${oauthProviders[attempt.provider].name} 授权已失效，请重新开始。`);
    } catch (failure) {
      if (!owns(attempt)) return;
      if (failure instanceof ApiError && (failure.status === 401 || failure.status === 410 || failure.code?.startsWith("OAUTH_"))) {
        fail(attempt, oauthFailureMessage(failure, intent, attempt.provider));
        return;
      }
      const emailCodeInvalid = failure instanceof ApiError && failure.code === "EMAIL_CODE_INVALID";
      const error = failure instanceof ApiError && failure.code === "EMAIL_EXISTS"
        ? `此邮箱已有玄语账号。请登录原账号后，在「我的」中绑定 ${oauthProviders[attempt.provider].name}。`
        : failure instanceof PublicTransportError ? oauthFailureMessage(failure, intent, attempt.provider) : emailAuthFailure(failure);
      setStatus({ stage: "email-verification", error, ...(emailCodeInvalid ? { emailCodeInvalid: true } : {}) });
    } finally {
      attempt.submitting = false;
    }
  }

  async function unlink(provider: OAuthProviderName, currentPassword?: string): Promise<{ ok: true } | { ok: false; error: string }> {
    if (!enabled || !capability?.linked[provider] || unlinking || !isSessionCurrent(generation)) {
      return { ok: false, error: "当前无法解绑此账号。" };
    }
    setUnlinking(provider);
    try {
      await unlinkOAuthProvider(provider, currentPassword);
      if (isSessionCurrent(generation)) {
        setCapability((value) => (value ? { ...value, linked: { ...value.linked, [provider]: false } } : value));
        reloadAccountAvatar();
      }
      return { ok: true };
    } catch (failure) {
      return { ok: false, error: oauthFailureMessage(failure, "link", provider) };
    } finally {
      setUnlinking(null);
    }
  }

  function clearEmailError() {
    setStatus((current) => (current.stage === "email-verification" && current.error ? { stage: "email-verification" } : current));
  }

  async function openAuthorization() {
    const attempt = live.current;
    const authorization = attempt?.authorization;
    if (!attempt || !authorization || attempt.opening || attempt.needsEmail || !owns(attempt)) return;
    if (Date.now() >= authorization.deadline) { fail(attempt, expiredMessage(attempt.provider)); return; }
    attempt.opening = true;
    if (!attempt.polling) setStatus({ stage: "opening" });
    const tab = attempt.tab;
    let opened: boolean;
    try {
      opened = await (tab
        ? openOAuthAuthorization(attempt.provider, authorization.url, tab)
        : openOAuthAuthorization(attempt.provider, authorization.url));
    } catch {
      opened = false;
    }
    if (!owns(attempt)) return;
    if (!opened) closeOAuthAuthorizationTab(tab);
    attempt.tab = null;
    attempt.opening = false;
    if (attempt.needsEmail) return;
    if (!opened) {
      if (attempt.webReturnUrl && !attempt.desktopReturn) {
        const localPath = stripAppBasepath(window.location.pathname);
        const returnPath =
          intent === "link"
            ? "/profile"
            : localPath !== "/" && localPath !== "/index.html"
              ? `${localPath}${window.location.search}`
              : "/home";
        savePendingSameTabOAuth({
          provider: attempt.provider,
          intent,
          attemptId: authorization.id,
          verifier: authorization.verifier,
          deadline: authorization.deadline,
          returnPath,
        });
        if (navigateSameTabOAuthAuthorization(attempt.provider, authorization.url)) {
          setStatus({ stage: "waiting" });
          return;
        }
        clearPendingSameTabOAuth();
      }
      setStatus({ stage: attempt.polling ? "waiting" : "ready", error: browserError });
      return;
    }
    setStatus({ stage: "waiting" });
    if (!attempt.polling) {
      attempt.polling = true;
      void poll(attempt, authorization);
    }
  }

  const linkedCount = capability ? Object.values(capability.linked).filter(Boolean).length : 0;

  return {
    available: enabled ? capability?.providers ?? [] : [],
    linked: capability?.linked,
    linkedCount,
    generation,
    provider: live.current?.provider,
    active: status.stage !== "idle",
    unlinking,
    ...status,
    begin,
    openAuthorization,
    finishRegistration,
    unlink,
    clearEmailError,
    cancel,
  };
}
