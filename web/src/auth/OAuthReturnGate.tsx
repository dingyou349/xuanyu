import { Button } from "@/components/ui/button";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ApiError,
  PublicTransportError,
  approveOAuthReturn,
  finishOAuth,
  getSessionGeneration,
  setSession,
  type OAuthEmailProof,
} from "../api";
import { reloadAccountAvatar } from "./accountAvatarStore";
import { resolveThemeId } from "../design/theme";
import { applyPaperTone, readPaperTone } from "../shell/appearance";
import { applyThemeCssVariables, getThemeTokens } from "../theme";
import { OAuthEmailRegistration, ProviderMark, type OAuthEmailRegistrationFlow } from "./OAuthControls";
import { oauthProviders } from "./oauthProviders";
import {
  clearOAuthReturnHash,
  consumePendingSameTabOAuth,
  deliverOAuthReturnToOpener,
  saveOAuthFlashNotice,
  type OAuthReturnPayload,
  type PendingSameTabOAuth,
} from "./oauthReturnChannel";
import { emailAuthFailure, useEmailAuthStatus, validEmailCode } from "./useEmailAuth";
import { oauthFailureMessage } from "./useOAuth";

type GateView =
  | { kind: "processing"; message: string }
  | { kind: "handed-off" }
  | { kind: "confirm"; submitting?: "approve" | "cancel"; error?: string }
  | { kind: "approved" }
  | { kind: "cancelled" }
  | {
      kind: "email-verification";
      pending: PendingSameTabOAuth;
      returnTicket: string;
      stage: "email-verification" | "verifying-email";
      error?: string;
      emailCodeInvalid?: true;
    }
  | { kind: "error"; message: string };

export interface OAuthReturnGateProps {
  payload: OAuthReturnPayload;
  onDone: () => void;
}

function tryCloseTab() {
  try {
    window.close();
  } catch { /* Browser may refuse closing a non-script-opened tab. */ }
}

/**
 * Handles `#oauth-return=<provider>.<attemptId>.(<returnTicket>|cancelled)` before the
 * full workbench boots:
 * 1) Same-tab redirect fallback (`sessionStorage` match) -> finishes inline & enters app;
 * 2) Same-browser popup (`BroadcastChannel` / `storage` ACK) -> hands ticket to opener & closes;
 * 3) Cross-browser isolation (no ACK within 650ms) -> renders 1-click approve / cancel card.
 */
export function OAuthReturnGate({ payload, onDone }: OAuthReturnGateProps) {
  const providerName = oauthProviders[payload.provider].name;
  const [view, setView] = useState<GateView>({
    kind: "processing",
    message: "请稍候…",
  });
  const startedRef = useRef(false);
  const returnHashRef = useRef("");
  const approveButtonRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const emailAuth = useEmailAuthStatus(false);

  useLayoutEffect(() => {
    try {
      const storedTheme = localStorage.getItem("xuanyu-theme");
      const siteTheme = localStorage.getItem("xuanyu-site-theme");
      const theme = storedTheme
        ? resolveThemeId(storedTheme)
        : siteTheme === "paper" || siteTheme === "snow"
          ? "paper"
          : "ink";
      const storedTone = localStorage.getItem("xuanyu.paper.tone");
      const tone = !storedTone && siteTheme === "snow" ? "snow" : readPaperTone();
      const scheme = getThemeTokens(theme).meta.isDark ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", theme);
      document.body.setAttribute("data-theme", theme);
      document.documentElement.setAttribute("data-horosa-appearance", scheme);
      document.documentElement.style.colorScheme = scheme;
      applyThemeCssVariables(theme);
      applyPaperTone(theme, tone);
    } catch { /* Ignore storage restrictions in private browsing. */ }
  }, []);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `玄语 · ${providerName} 登录`;
    return () => {
      document.title = previousTitle;
    };
  }, [providerName]);

  useLayoutEffect(() => {
    if (view.kind === "confirm") {
      approveButtonRef.current?.focus();
    } else if (view.kind === "approved" || view.kind === "cancelled" || view.kind === "handed-off" || view.kind === "error") {
      headingRef.current?.focus();
    }
  }, [view.kind]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const controller = new AbortController();

    const pending = consumePendingSameTabOAuth(payload.attemptId);
    if (pending) {
      returnHashRef.current = pending.returnHash;
      clearOAuthReturnHash(pending.returnHash);
    } else {
      clearOAuthReturnHash("");
    }

    async function run() {
      // Path 1: Same-tab redirect fallback (popup was blocked).
      if (pending) {
        if ("cancelled" in payload) {
          setView({ kind: "cancelled" });
          return;
        }
        if (Date.now() >= pending.deadline) {
          setView({ kind: "error", message: `${providerName} 验证已超时，请返回玄语重试。` });
          return;
        }
        try {
          const result = await finishOAuth(
            pending.provider,
            pending.intent,
            {
              attemptId: pending.attemptId,
              verifier: pending.verifier,
              returnTicket: payload.returnTicket,
            },
            controller.signal,
          );
          if (controller.signal.aborted) return;
          if (result.status === "signed-in") {
            setSession(result.session);
            onDone();
            return;
          }
          if (result.status === "linked") {
            reloadAccountAvatar();
            saveOAuthFlashNotice(`已绑定 ${providerName} 登录。`);
            onDone();
            return;
          }
          if (result.status === "email-verification-required") {
            setView({
              kind: "email-verification",
              pending,
              returnTicket: payload.returnTicket,
              stage: "email-verification",
            });
            return;
          }
          setView({ kind: "error", message: `${providerName} 验证尚未完成，请返回玄语重试。` });
        } catch (failure) {
          if (controller.signal.aborted) return;
          setView({ kind: "error", message: oauthFailureMessage(failure, pending.intent, pending.provider) });
        }
        return;
      }

      // Path 2: Same-browser popup / new tab -> deliver via BroadcastChannel + storage event.
      const acked = await deliverOAuthReturnToOpener(payload);
      if (controller.signal.aborted) return;
      if (acked) {
        if ("cancelled" in payload) {
          setView({ kind: "cancelled" });
        } else {
          setView({ kind: "handed-off" });
        }
        tryCloseTab();
        return;
      }

      // Path 3: Cross-browser isolation (no same-browser opener ACK).
      if ("cancelled" in payload) {
        setView({ kind: "cancelled" });
        tryCloseTab();
        return;
      }
      setView({ kind: "confirm" });
    }

    void run();
    return () => {
      controller.abort();
    };
  }, [onDone, payload, providerName]);

  async function handleCrossBrowserAction(action: "approve" | "cancel") {
    if ("cancelled" in payload || view.kind !== "confirm" || view.submitting) return;
    setView({ kind: "confirm", submitting: action });
    try {
      const result = await approveOAuthReturn(payload.provider, {
        attemptId: payload.attemptId,
        returnTicket: payload.returnTicket,
        action,
      });
      if (result === "approved") {
        setView({ kind: "approved" });
        tryCloseTab();
      } else {
        setView({ kind: "cancelled" });
        tryCloseTab();
      }
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === "OAUTH_ATTEMPT_EXPIRED") {
        setView({ kind: "error", message: "本次验证已完成或已超时，请返回玄语查看。" });
        return;
      }
      setView({
        kind: "confirm",
        error: oauthFailureMessage(failure, "login", payload.provider),
      });
    }
  }

  function handleContinueToApp() {
    clearOAuthReturnHash(returnHashRef.current);
    onDone();
  }

  async function handleSameTabEmailProof(proof: { emailRegistration: OAuthEmailProof }) {
    if (view.kind !== "email-verification" || view.stage === "verifying-email") return;
    if (Date.now() >= view.pending.deadline) {
      setView({ kind: "error", message: `${providerName} 验证已超时，请返回玄语重试。` });
      return;
    }
    if (!validEmailCode(proof.emailRegistration.code)) {
      setView({ ...view, emailCodeInvalid: true, error: "请输入 6 位邮箱验证码。" });
      return;
    }
    setView({ ...view, stage: "verifying-email", error: undefined, emailCodeInvalid: undefined });
    try {
      const result = await finishOAuth(view.pending.provider, "login", {
        attemptId: view.pending.attemptId,
        verifier: view.pending.verifier,
        returnTicket: view.returnTicket,
        ...proof,
      });
      if (result.status === "signed-in") {
        setSession(result.session);
        onDone();
        return;
      }
      setView({ kind: "error", message: `${providerName} 验证已失效，请返回玄语重试。` });
    } catch (failure) {
      if (failure instanceof ApiError && (failure.status === 401 || failure.status === 410 || failure.code?.startsWith("OAUTH_"))) {
        setView({ kind: "error", message: oauthFailureMessage(failure, "login", view.pending.provider) });
        return;
      }
      const emailCodeInvalid = failure instanceof ApiError && failure.code === "EMAIL_CODE_INVALID";
      const error = failure instanceof ApiError && failure.code === "EMAIL_EXISTS"
        ? `此邮箱已有玄语账号。请登录原账号后，在「我的」中绑定 ${providerName}。`
        : failure instanceof PublicTransportError
          ? oauthFailureMessage(failure, "login", view.pending.provider)
          : emailAuthFailure(failure);
      setView({
        ...view,
        stage: "email-verification",
        error,
        ...(emailCodeInvalid ? { emailCodeInvalid: true } : {}),
      });
    }
  }

  const emailFlow: OAuthEmailRegistrationFlow | null = view.kind === "email-verification"
    ? {
        generation: getSessionGeneration(),
        stage: view.stage,
        error: view.error,
        emailCodeInvalid: view.emailCodeInvalid,
        clearEmailError: () => {
          setView((current) =>
            current.kind === "email-verification" && current.error
              ? { ...current, error: undefined, emailCodeInvalid: undefined }
              : current,
          );
        },
        finishRegistration: handleSameTabEmailProof,
      }
    : null;

  const turnstileSiteKey = emailAuth.status?.turnstileRequired && emailAuth.status.turnstileSiteKey
    ? emailAuth.status.turnstileSiteKey
    : undefined;

  return (
    <main className="min-h-dvh flex items-center justify-center p-5 bg-xy-bg text-xy-text">
      <section
        className="card auth-modal w-full max-w-md grid gap-5 rounded-3xl border border-xy-border-strong p-7"
        data-liquid-glass="floating"
        aria-live="polite"
      >
        <div className="flex items-center gap-3">
          <span
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl border border-xy-border-strong bg-xy-surface"
            aria-hidden="true"
          >
            <ProviderMark provider={payload.provider} />
          </span>
          <div className="grid gap-0.5">
            <p className="m-0 text-xs font-medium text-xy-text-muted">玄语账号</p>
            <h1 ref={headingRef} tabIndex={-1} className="m-0 text-xl font-semibold tracking-[-0.02em] leading-tight text-xy-text">
              {view.kind === "processing" && `正在验证 ${providerName} 账号`}
              {view.kind === "handed-off" && "已完成验证"}
              {view.kind === "confirm" && `确认使用 ${providerName} 继续`}
              {view.kind === "approved" && "已确认"}
              {view.kind === "cancelled" && "已取消"}
              {view.kind === "email-verification" && "验证常用邮箱"}
              {view.kind === "error" && "验证未完成"}
            </h1>
          </div>
        </div>

        {view.kind === "processing" && (
          <p className="help" role="status">{view.message}</p>
        )}

        {view.kind === "handed-off" && (
          <div className="grid gap-3">
            <p className="help" role="status">
              正在返回玄语，你可以关闭此页面。
            </p>
            <div className="grid gap-2">
              <Button type="button" className="w-full" onClick={tryCloseTab}>关闭页面</Button>
              <Button type="button" variant="ghost" className="w-full" onClick={handleContinueToApp}>在此页打开玄语</Button>
            </div>
          </div>
        )}

        {view.kind === "confirm" && (
          <div className="grid gap-3">
            <p className="help">
              请确认这是你本人在玄语发起的操作。
            </p>
            {view.error && <p className="danger" role="alert">{view.error}</p>}
            <div className="grid gap-2">
              <Button
                ref={approveButtonRef}
                type="button"
                className="w-full"
                disabled={Boolean(view.submitting)}
                onClick={() => void handleCrossBrowserAction("approve")}
              >
                {view.submitting === "approve" ? "正在确认…" : "确认继续"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                disabled={Boolean(view.submitting)}
                onClick={() => void handleCrossBrowserAction("cancel")}
              >
                {view.submitting === "cancel" ? "正在取消…" : "不是本人，取消"}
              </Button>
            </div>
          </div>
        )}

        {view.kind === "approved" && (
          <div className="grid gap-3">
            <p className="help" role="status">
              请返回之前的玄语页面继续使用，此页面可以关闭。
            </p>
            <div className="grid gap-2">
              <Button type="button" className="w-full" onClick={tryCloseTab}>关闭页面</Button>
              <Button type="button" variant="ghost" className="w-full" onClick={handleContinueToApp}>在此页打开玄语</Button>
            </div>
          </div>
        )}

        {view.kind === "cancelled" && (
          <div className="grid gap-3">
            <p className="help" role="status">
              本次操作已取消，不会对你的玄语账号产生影响。
            </p>
            <div className="grid gap-2">
              <Button type="button" variant="outline" className="w-full" onClick={handleContinueToApp}>返回玄语</Button>
              <Button type="button" variant="ghost" className="w-full" onClick={tryCloseTab}>关闭页面</Button>
            </div>
          </div>
        )}

        {view.kind === "email-verification" && emailFlow && (
          <div className="grid gap-3">
            <OAuthEmailRegistration
              oauth={emailFlow}
              providerName={providerName}
              turnstileSiteKey={turnstileSiteKey}
              onUseExistingAccount={handleContinueToApp}
            />
            <Button type="button" variant="ghost" className="w-full" onClick={handleContinueToApp}>返回玄语</Button>
          </div>
        )}

        {view.kind === "error" && (
          <div className="grid gap-3">
            <p className="danger" role="alert">{view.message}</p>
            <Button type="button" className="w-full" onClick={handleContinueToApp}>返回玄语</Button>
          </div>
        )}
      </section>
    </main>
  );
}
