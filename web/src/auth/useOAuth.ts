import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ApiError, PublicTransportError, finishOAuth, getOAuthStatus, getSessionGeneration,
  isSessionCurrent, startOAuth, subscribeSession, type DesktopOAuthReturn, type OAuthEmailProof, type OAuthIntent,
} from "../api";
import { isMobileDevice } from "../platform/tauriBridge";
import type { Session } from "../types";
import {
  cancelDesktopOAuthReturn, closeOAuthAuthorizationTab, isOAuthAuthorizationUrl, openOAuthAuthorization,
  reserveDesktopOAuthReturn, reserveOAuthAuthorizationTab, takeDesktopOAuthReturn,
} from "./openOAuthAuthorization";
import { oauthProviders, requiresOAuthRegistrationEmail, type OAuthProviderName } from "./oauthProviders";
import { reloadAccountAvatar } from "./accountAvatarStore";
import { emailAuthFailure, validEmailCode } from "./useEmailAuth";

type Status = {
  stage: "idle" | "starting" | "ready" | "opening" | "waiting" | "confirmation" | "submitting" | "email-verification" | "verifying-email";
  error?: string;
  offline?: true;
  emailCodeInvalid?: true;
};
type Attempt = {
  provider: OAuthProviderName;
  controller: AbortController;
  generation: number;
  browserSignIn: boolean;
  desktopReturn?: DesktopOAuthReturn;
  completionCode?: string;
  tab?: Window | null;
  authorization?: { id: string; url: string; verifier: string; deadline: number };
  expiryTimer?: ReturnType<typeof setTimeout>;
  pollTimer?: ReturnType<typeof setTimeout>;
  opening?: boolean;
  polling?: boolean;
  confirming?: boolean;
  needsEmail?: boolean;
  emailOptional?: true;
  submitting?: boolean;
};

const expiredMessage = (provider: OAuthProviderName) => `${oauthProviders[provider].name} 授权已过期，请重新开始。`;
const browserError = "无法打开浏览器，请允许打开授权页面后重试。";
const confirmationCodePattern = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/;
const pollInterval = 2500;
const idle: Status = { stage: "idle" };

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function failureMessage(failure: unknown, intent: OAuthIntent, provider: OAuthProviderName): string {
  const label = oauthProviders[provider].name;
  if (failure instanceof ApiError) {
    switch (failure.code) {
      case "OAUTH_ATTEMPT_EXPIRED": return expiredMessage(provider);
      case "OAUTH_CANCELLED": return `已取消 ${label} 授权。`;
      case "OAUTH_PROVIDER_FAILED": return `${label} 暂时无法完成授权，请稍后重试。`;
      case "EMAIL_ADDRESS_INVALID": return `请先用有效的常用邮箱注册玄语，再在「我的」中绑定 ${label}。`;
      case "EMAIL_DISPOSABLE": return `暂不支持用临时邮箱注册。请先用常用邮箱注册玄语，再在「我的」中绑定 ${label}。`;
      case "OAUTH_VERIFIED_EMAIL_REQUIRED": return provider === "google" || requiresOAuthRegistrationEmail(provider)
        ? `请先用邮箱注册玄语，再在「我的」中绑定 ${label}。`
        : `请先在 ${label} 验证邮箱，再重新授权。`;
      case "OAUTH_ACCOUNT_CONFLICT": return intent === "login"
        ? `${label} 账号或邮箱已有对应账号。请先登录原账号，再在「我的」中绑定。`
        : `此 ${label} 账号无法绑定到当前账号，请检查选择的账号。`;
      case "OAUTH_LINK_PASSWORD_INVALID": return "当前账号密码不正确，请重试。";
    }
    if (failure.status === 401) return "账号验证已失效，请重新登录后操作。";
    if (failure.status === 429) return "授权请求过于频繁，请稍后重试。";
  }
  if (failure instanceof PublicTransportError && (failure.failure === "unreachable" || failure.failure === "timeout"))
    return "无法连接账号服务，请检查网络后重试。";
  return `${label} 授权失败，请重试。`;
}

export function useOAuth(intent: OAuthIntent, enabled: boolean, onSignedIn?: (session: Session) => void) {
  const generation = useSyncExternalStore(subscribeSession, getSessionGeneration, getSessionGeneration);
  const [capability, setCapability] = useState<Awaited<ReturnType<typeof getOAuthStatus>> | null>(null);
  const [status, setStatus] = useState<Status>(idle);
  const live = useRef<Attempt | null>(null);

  function release(attempt: Attempt) {
    if (live.current !== attempt) return;
    live.current = null;
    clearTimeout(attempt.expiryTimer);
    clearTimeout(attempt.pollTimer);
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
    return () => { if (live.current) release(live.current); };
  }, [enabled, generation, intent]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    // StrictMode's mounted-effect probe gets cleaned up before making a request.
    queueMicrotask(() => {
      if (controller.signal.aborted || !isSessionCurrent(generation)) return;
      void getOAuthStatus(intent, controller.signal).then((result) => {
        if (!controller.signal.aborted && isSessionCurrent(generation)) setCapability(result);
      }).catch(() => { /* Password login remains available when discovery fails. */ });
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
      setCapability(value => value ? { ...value, linked: { ...value.linked, [attempt.provider]: true } } : value);
      reloadAccountAvatar();
    }
  }

  function requireEmail(attempt: Attempt, emailOptional?: true, completionCode?: string) {
    if (completionCode) attempt.completionCode = completionCode;
    attempt.confirming = false;
    attempt.needsEmail = true;
    attempt.emailOptional = emailOptional;
    setStatus({ stage: "email-verification" });
  }

  async function begin(provider: OAuthProviderName, password?: string) {
    if (!enabled || !capability?.providers.includes(provider) || capability.linked[provider] || live.current || !isSessionCurrent(generation)) return;
    if (intent === "link" && !password) return;
    if (!globalThis.crypto?.subtle) {
      setStatus({ stage: "idle", error: "此环境无法生成安全授权凭据，请使用受支持的应用或浏览器。" });
      return;
    }
    const browserOrigin = capability.oauthBrowserOrigin ?? (provider === "google" ? capability.googleBrowserOrigin : undefined);
    const browserSignIn = intent === "login" && browserOrigin === window.location.origin;
    const attempt: Attempt = { provider, controller: new AbortController(), generation, browserSignIn, tab: reserveOAuthAuthorizationTab(provider) };
    live.current = attempt;
    setStatus({ stage: "starting" });
    try {
      const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
      const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
      if (!owns(attempt)) return;
      const challenge = base64Url(new Uint8Array(bytes));
      if (intent === "login" && capability.desktopOAuthReturn && !browserSignIn) {
        const desktopReturn = await reserveDesktopOAuthReturn(base64Url(crypto.getRandomValues(new Uint8Array(32))));
        if (!owns(attempt)) {
          if (desktopReturn) void cancelDesktopOAuthReturn(desktopReturn.token);
          return;
        }
        attempt.desktopReturn = desktopReturn;
      }
      const options = { challenge, ...(provider === "qq" && isMobileDevice() ? { display: "mobile" as const } : {}) };
      const started = await startOAuth(provider, intent === "link"
        ? { ...options, intent, password: password! }
        : { ...options, intent, desktopReturn: attempt.desktopReturn }, attempt.controller.signal, attempt.browserSignIn);
      if (!owns(attempt)) return;
      if (!isOAuthAuthorizationUrl(provider, started.authorizationUrl)) {
        fail(attempt, `账号服务返回了无效的 ${oauthProviders[provider].name} 授权链接。`);
        return;
      }
      const expiry = started.expiresIn * 1000;
      attempt.authorization = { id: started.attemptId, url: started.authorizationUrl, verifier, deadline: Date.now() + expiry };
      attempt.expiryTimer = setTimeout(() => fail(attempt, expiredMessage(attempt.provider)), expiry);
      await openAuthorization();
    } catch (failure) {
      fail(attempt, failureMessage(failure, intent, attempt.provider));
    }
  }

  async function poll(attempt: Attempt, authorization: NonNullable<Attempt["authorization"]>) {
    if (!owns(attempt)) return;
    if (Date.now() >= authorization.deadline) { fail(attempt, expiredMessage(attempt.provider)); return; }
    try {
      if (attempt.desktopReturn && !attempt.completionCode) {
        const receipt = await takeDesktopOAuthReturn(attempt.desktopReturn.token);
        if (!owns(attempt)) return;
        if (receipt && receipt[0] === authorization.id && confirmationCodePattern.test(receipt[1])) attempt.completionCode = receipt[1];
      }
      const result = await finishOAuth(attempt.provider, intent, {
        attemptId: authorization.id, verifier: authorization.verifier, completionCode: attempt.completionCode,
      }, attempt.controller.signal, attempt.browserSignIn);
      if (!owns(attempt)) return;
      if (Date.now() >= authorization.deadline) { fail(attempt, expiredMessage(attempt.provider)); return; }
      if (result.status === "signed-in") {
        complete(attempt, result.session);
        return;
      }
      if (result.status === "email-verification-required") {
        requireEmail(attempt, result.emailOptional);
        return;
      }
      if (result.status === "confirmation-required" && !attempt.desktopReturn) {
        attempt.confirming = true;
        setStatus({ stage: "confirmation" });
        return;
      }
      setStatus((current) => current.offline ? { stage: "waiting" } : current);
    } catch (failure) {
      if (!owns(attempt)) return;
      if (!(failure instanceof PublicTransportError) || (failure.failure !== "unreachable" && failure.failure !== "timeout")) {
        fail(attempt, failureMessage(failure, intent, attempt.provider));
        return;
      }
      setStatus({ stage: "waiting", offline: true });
    }
    attempt.pollTimer = setTimeout(() => void poll(attempt, authorization), pollInterval);
  }

  async function confirm(value: string) {
    const attempt = live.current;
    const authorization = attempt?.authorization;
    if (!attempt || !authorization || !attempt.confirming || attempt.submitting || !owns(attempt)) return;
    if (Date.now() >= authorization.deadline) { fail(attempt, expiredMessage(attempt.provider)); return; }
    const completionCode = value.replace(/[-\s]/g, "").replace(/[a-z]/g, (letter) => letter.toUpperCase());
    if (!confirmationCodePattern.test(completionCode)) {
      setStatus({ stage: "confirmation", error: "请输入 12 位确认码，字母和数字以授权页显示为准。" });
      return;
    }
    attempt.submitting = true;
    setStatus({ stage: "submitting" });
    try {
      const result = await finishOAuth(attempt.provider, intent, { attemptId: authorization.id, verifier: authorization.verifier, completionCode },
        attempt.controller.signal, attempt.browserSignIn);
      if (!owns(attempt)) return;
      if (Date.now() >= authorization.deadline) { fail(attempt, expiredMessage(attempt.provider)); return; }
      if (result.status === "pending" || result.status === "confirmation-required") {
        setStatus({ stage: "confirmation", error: "尚未确认授权，请核对确认码后重试。" });
        return;
      }
      if (result.status === "email-verification-required") {
        requireEmail(attempt, result.emailOptional, completionCode);
        return;
      }
      complete(attempt, result.status === "signed-in" ? result.session : undefined);
    } catch (failure) {
      if (!owns(attempt)) return;
      if (failure instanceof ApiError && failure.code === "OAUTH_CONFIRMATION_INVALID") {
        setStatus({ stage: "confirmation", error: `确认码不正确，请核对 ${oauthProviders[attempt.provider].name} 授权页后重试。` });
      } else if (failure instanceof PublicTransportError && (failure.failure === "unreachable" || failure.failure === "timeout")) {
        setStatus({ stage: "confirmation", error: failureMessage(failure, intent, attempt.provider) });
      } else {
        fail(attempt, failureMessage(failure, intent, attempt.provider));
      }
    } finally {
      attempt.submitting = false;
    }
  }

  async function finishRegistration(proof: { emailRegistration: OAuthEmailProof } | { continueWithoutEmail: true }) {
    const attempt = live.current;
    const authorization = attempt?.authorization;
    if (!attempt || !authorization || !attempt.needsEmail || attempt.submitting || !owns(attempt)) return;
    if (Date.now() >= authorization.deadline) { fail(attempt, expiredMessage(attempt.provider)); return; }
    if ("continueWithoutEmail" in proof && !attempt.emailOptional) return;
    if ("emailRegistration" in proof && !validEmailCode(proof.emailRegistration.code)) {
      setStatus({ stage: "email-verification", emailCodeInvalid: true, error: "请输入 6 位邮箱验证码。" });
      return;
    }
    attempt.submitting = true;
    setStatus({ stage: "verifying-email" });
    try {
      const result = await finishOAuth(attempt.provider, intent, {
        attemptId: authorization.id, verifier: authorization.verifier, completionCode: attempt.completionCode, ...proof,
      }, attempt.controller.signal, attempt.browserSignIn);
      if (!owns(attempt)) return;
      if (result.status === "signed-in") complete(attempt, result.session);
      else fail(attempt, `${oauthProviders[attempt.provider].name} 授权已失效，请重新开始。`);
    } catch (failure) {
      if (!owns(attempt)) return;
      if (failure instanceof ApiError && (failure.status === 401 || failure.status === 410 || failure.code?.startsWith("OAUTH_"))) {
        fail(attempt, failureMessage(failure, intent, attempt.provider));
        return;
      }
      const emailCodeInvalid = failure instanceof ApiError && failure.code === "EMAIL_CODE_INVALID";
      const error = failure instanceof ApiError && failure.code === "EMAIL_EXISTS"
        ? `此邮箱已有玄语账号。请登录原账号后，在「我的」中绑定 ${oauthProviders[attempt.provider].name}。`
        : failure instanceof PublicTransportError ? failureMessage(failure, intent, attempt.provider) : emailAuthFailure(failure);
      setStatus({ stage: "email-verification", error, ...(emailCodeInvalid ? { emailCodeInvalid: true } : {}) });
    } finally {
      attempt.submitting = false;
    }
  }

  function clearEmailError() {
    setStatus(current => current.stage === "email-verification" && current.error ? { stage: "email-verification" } : current);
  }

  async function openAuthorization() {
    const attempt = live.current;
    const authorization = attempt?.authorization;
    if (!attempt || !authorization || attempt.opening || attempt.confirming || attempt.needsEmail || !owns(attempt)) return;
    if (Date.now() >= authorization.deadline) { fail(attempt, expiredMessage(attempt.provider)); return; }
    attempt.opening = true;
    if (!attempt.polling) setStatus({ stage: "opening" });
    const tab = attempt.tab;
    let opened: boolean;
    try { opened = await (tab ? openOAuthAuthorization(attempt.provider, authorization.url, tab) : openOAuthAuthorization(attempt.provider, authorization.url)); }
    catch { opened = false; }
    if (!owns(attempt)) return;
    if (!opened) closeOAuthAuthorizationTab(tab);
    attempt.tab = null;
    attempt.opening = false;
    if (attempt.confirming || attempt.needsEmail) return;
    if (!opened) {
      setStatus({ stage: attempt.polling ? "waiting" : "ready", error: browserError });
      return;
    }
    setStatus({ stage: "waiting" });
    if (!attempt.polling) {
      attempt.polling = true;
      void poll(attempt, authorization);
    }
  }

  return {
    ...status, generation, available: enabled ? capability?.providers ?? [] : [], linked: capability?.linked,
    provider: live.current?.provider,
    canContinueWithoutEmail: live.current?.emailOptional === true,
    browserSignIn: live.current?.browserSignIn,
    automaticSignIn: Boolean(live.current?.browserSignIn || live.current?.desktopReturn),
    active: status.stage !== "idle", begin, openAuthorization, confirm, finishRegistration, clearEmailError, cancel,
  };
}
