import { BrandMark } from "@/components/shared/BrandMark";
import { Button } from "@/components/ui/button";
import { TabNavigation } from "@/components/ui/tab-navigation";
import { useCallback, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import {
  ApiError,
  authenticateAccount,
  completeEmailAuth,
  getPreferredSessionPersistence,
  setPreferredSessionPersistence,
} from "../api";
import type { Session } from "../types";
import { AuthIdentityFields } from "../auth/AuthIdentityFields";
import { AuthLegalCheckbox, AuthLegalOverlays } from "../auth/AuthLegalAgreement";
import { AuthPasswordFields } from "../auth/AuthPasswordFields";
import { useAuthLegalConsent } from "../auth/authConsentStore";
import { EmailCodeField, RegistrationEmailGuide } from "../auth/EmailCodeField";
import { EmailLoginStepForm } from "../auth/EmailLoginStepForm";
import { OAuthSignIn } from "../auth/OAuthControls";
import { oauthProviders } from "../auth/oauthProviders";
import { RememberDeviceToggle } from "../auth/RememberDeviceToggle";
import { SmsLoginForm } from "../auth/SmsLoginForm";
import { emailAuthFailure, useEmailAuthFlow, useEmailAuthStatus, validateNewPassword, validEmailCode } from "../auth/useEmailAuth";
import { useOAuth } from "../auth/useOAuth";
import { Icon } from "../design/icons";
import { GlassFormDialog } from "./GlassFormDialog";
import { TurnstileWidget } from "./TurnstileWidget";
import "../auth/auth-surface.css";

type AuthMode = "login" | "register";

export interface AuthModalProps {
  auth: AuthMode | null;
  onClose: () => void;
  onAuthenticated: (session: Session, mode: AuthMode) => void;
  onToggleMode: (mode: AuthMode) => void;
}

export function AuthModal({ auth, ...props }: AuthModalProps) {
  return auth ? <AccountForm {...props} mode={auth} /> : null;
}

type AccountFormProps = Omit<AuthModalProps, "auth"> & { mode: AuthMode };
type LoginMethod = "sms" | "password" | "login" | "reset";
type FormError = { field?: "email" | "code" | "displayName" | "password" | "confirmation" | "turnstile"; message: string };

function AccountForm(props: AccountFormProps) {
  const service = useEmailAuthStatus(false);
  return <AccountDialog key={service.generation} {...props} {...service} />;
}

function AccountDialog({ mode, onClose, onAuthenticated, onToggleMode, generation, status }: AccountFormProps & ReturnType<typeof useEmailAuthStatus>) {
  const register = mode === "register";
  const [selectedMethod, setSelectedMethod] = useState<LoginMethod | null>(null);
  const [smsBusy, setSmsBusy] = useState(false);
  const [focusedOtpStep, setFocusedOtpStep] = useState(false);
  const [email, setEmail] = useState("");
  const [passwordDraft, setPasswordDraft] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(() => getPreferredSessionPersistence() !== "ephemeral");
  const [requireRegistrationCode, setRequireRegistrationCode] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [error, setError] = useState<FormError | null>(null);

  const smsEnabled = status?.smsEnabled === true;
  const emailEnabled = status?.enabled === true;
  const method: LoginMethod = selectedMethod ?? (smsEnabled ? "sms" : "password");
  const isSmsStage = !register && method === "sms" && smsEnabled;
  const stage = register ? "register" : method === "sms" ? "password" : method;
  const isEmailOtpStage = !register && !isSmsStage && stage === "login" && emailEnabled;
  const reset = !register && stage === "reset";
  const newPassword = register || reset;
  const showLoginMethods = !register && !reset && (smsEnabled || emailEnabled);
  const needsCode = (!register && !isSmsStage && (stage === "login" || reset)) || (register && (status?.registrationRequiresCode || requireRegistrationCode));
  const turnstileSiteKey = status?.turnstileRequired && status.turnstileSiteKey ? status.turnstileSiteKey : undefined;
  const turnstileAction = needsCode
    ? "auth_email_code"
    : register
      ? "auth_register"
      : null;
  const normalizedEmail = email.trim().toLowerCase();
  const legal = useAuthLegalConsent();
  const flow = useEmailAuthFlow(stage, normalizedEmail, generation);
  const oauth = useOAuth("login", !reset, (session) => {
    setPreferredSessionPersistence(rememberDevice ? "persistent" : "ephemeral");
    onAuthenticated(session, mode);
  });
  const emailOAuthProvider = oauth.active && oauth.provider && (oauth.stage === "email-verification" || oauth.stage === "verifying-email")
    ? oauth.provider
    : null;
  const formBusy = flow.pending !== null || smsBusy || oauth.active;
  const form = useRef<HTMLFormElement>(null);
  const emailField = useRef<HTMLInputElement>(null);
  const forgotPassword = useRef<HTMLButtonElement>(null);
  const nextFocus = useRef<"email" | "password" | "forgot" | null>(null);
  const id = useId();
  const panelId = `${id}-panel`;
  const errorId = `${id}-error`;

  useLayoutEffect(() => {
    if (nextFocus.current === "email") emailField.current?.focus();
    if (nextFocus.current === "password") {
      const input = form.current?.elements.namedItem("password");
      if (input instanceof HTMLInputElement) input.focus();
    }
    if (nextFocus.current === "forgot") forgotPassword.current?.focus();
    nextFocus.current = null;
  }, [mode, stage, emailOAuthProvider]);

  useLayoutEffect(() => {
    if (formBusy || !error?.field || error.field === "code" || error.field === "turnstile") return;
    const input = form.current?.elements.namedItem(error.field);
    if (input instanceof HTMLInputElement) input.focus();
  }, [error, formBusy]);

  const resetTurnstile = () => {
    setTurnstileToken(null);
    setTurnstileResetKey((value) => value + 1);
  };

  function toggleRememberDevice(checked: boolean) {
    setRememberDevice(checked);
    setPreferredSessionPersistence(checked ? "persistent" : "ephemeral");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formBusy) return;
    oauth.cancel();
    const fields = new FormData(event.currentTarget);
    const emailValue = String(fields.get("email") ?? "").trim().toLowerCase();
    const code = String(fields.get("code") ?? "");
    const password = String(fields.get("password") ?? "");
    const displayName = String(fields.get("displayName") ?? "").trim();

    if (!emailValue) {
      setError({ field: "email", message: "请输入邮箱地址。" });
      return;
    }

    if (newPassword) {
      const passwordProblem = validateNewPassword(password);
      if (passwordProblem) {
        setError({ field: "password", message: passwordProblem });
        return;
      }
      if (password !== fields.get("confirmation")) {
        setError({ field: "confirmation", message: "两次输入的密码不一致。" });
        return;
      }
    }
    if (needsCode && !validEmailCode(code)) {
      setError({ field: "code", message: "请输入 6 位邮箱验证码。" });
      return;
    }
    const requiresRegisterTurnstile = Boolean(turnstileSiteKey && turnstileAction === "auth_register");
    if (requiresRegisterTurnstile && !turnstileToken) {
      setError({ field: "turnstile", message: "请先完成人机安全验证后再注册。" });
      return;
    }
    const executeSubmit = async () => {
      setError(null);
      setPreferredSessionPersistence(rememberDevice ? "persistent" : "ephemeral");
      await flow.run("submitting", (signal) => {
        if (reset) return completeEmailAuth({ purpose: "reset", email: emailValue, code, password }, signal);
        if (register && needsCode) {
          return completeEmailAuth({ purpose: "register", email: emailValue, code, password, ...(displayName ? { displayName } : {}) }, signal);
        }
        if (register) {
          return authenticateAccount("register", { email: emailValue, password, ...(displayName ? { displayName } : {}), ...(turnstileToken ? { turnstileToken } : {}) }, signal);
        }
        return authenticateAccount("login", { email: emailValue, password }, signal);
      }, (next) => onAuthenticated(next, mode), (failure) => {
        if (requiresRegisterTurnstile) resetTurnstile();
        if (!register && stage === "password" && failure instanceof ApiError && failure.status === 401) {
          setError({ field: "password", message: "邮箱或密码不正确，请重试。" });
        } else if (newPassword && failure instanceof ApiError && failure.code === "PASSWORD_TOO_WEAK") {
          setError({ field: "password", message: emailAuthFailure(failure) });
        } else if (register && failure instanceof ApiError && failure.code === "EMAIL_CODE_REQUIRED") {
          setRequireRegistrationCode(true);
          setError({ message: "请发送验证码并完成邮箱验证。" });
        } else {
          setError({ field: failure instanceof ApiError && failure.code === "EMAIL_CODE_INVALID" ? "code" : undefined, message: emailAuthFailure(failure) });
        }
      });
    };
    if (reset) await executeSubmit();
    else legal.requireConsent(() => { void executeSubmit(); });
  }

  function sendCode(focusCode: () => void) {
    if (formBusy) return;
    if (!emailField.current?.validity.valid) {
      setError({ field: "email", message: "请输入有效的邮箱地址。" });
      return;
    }
    const requiresCodeTurnstile = Boolean(turnstileSiteKey && turnstileAction === "auth_email_code");
    if (requiresCodeTurnstile && !turnstileToken) {
      setError({ field: "turnstile", message: "请先完成人机安全验证后再发送验证码。" });
      return;
    }
    const executeSend = () => {
      setError(null);
      const tokenForSend = turnstileToken ?? undefined;
      if (requiresCodeTurnstile) resetTurnstile();
      flow.send(focusCode, {
        turnstileToken: tokenForSend,
        onFailure: () => { if (requiresCodeTurnstile) resetTurnstile(); },
      });
    };
    if (reset) executeSend();
    else legal.requireConsent(executeSend);
  }

  const handleOtpStepChange = useCallback((nextStep: "input" | "verify") => {
    setFocusedOtpStep(nextStep === "verify");
  }, []);

  function changeMethod(next: LoginMethod) {
    if (formBusy || next === method) return;
    setFocusedOtpStep(false);
    setError(null);
    setPasswordDraft("");
    setShowPassword(false);
    resetTurnstile();
    setSelectedMethod(next);
  }

  function switchToExistingAccount(address: string) {
    oauth.cancel();
    setFocusedOtpStep(false);
    setEmail(address);
    setPasswordDraft("");
    setError(null);
    setShowPassword(false);
    setSelectedMethod("password");
    nextFocus.current = address ? "password" : "email";
    if (register) onToggleMode("login");
  }

  const close = () => {
    flow.cancel();
    oauth.cancel();
    onClose();
  };

  const submitting = flow.pending === "submitting";
  const submitLabel = register ? "注册并登录" : reset ? "重置密码并登录" : "登录";
  const submittingLabel = register ? "正在注册…" : reset ? "正在重置密码…" : "正在登录…";
  const loginTabItems: { value: LoginMethod; label: string; id: string; controlsId: string; disabled: boolean }[] = [];
  if (smsEnabled) loginTabItems.push({ value: "sms", label: "手机验证码", id: `${id}-sms`, controlsId: panelId, disabled: formBusy });
  loginTabItems.push({ value: "password", label: "密码登录", id: `${id}-password`, controlsId: panelId, disabled: formBusy });
  if (emailEnabled) loginTabItems.push({ value: "login", label: smsEnabled ? "邮箱验证码" : "验证码登录", id: `${id}-login`, controlsId: panelId, disabled: formBusy });
  const activeTabValue: LoginMethod = isSmsStage ? "sms" : method === "login" && emailEnabled ? "login" : "password";
  const activeTabControlId = showLoginMethods ? `${id}-${activeTabValue}` : undefined;

  const authSubtitle = emailOAuthProvider
    ? "验证常用邮箱后即可继续使用你的玄语账号"
    : register
      ? "创建你的玄语账号，云端同步命盘与生辰档案"
      : reset
        ? "验证邮箱后即可为你的账号设置新密码"
        : isSmsStage
          ? "使用中国大陆手机号快速登录或自动注册玄语账号"
          : "登录你的玄语账号，跨设备同步命盘与档案";

  const hasLegalOverlay = legal.confirmOpen || legal.readerDoc !== null;
  const hideChrome = focusedOtpStep && (isSmsStage || isEmailOtpStage) && !emailOAuthProvider;
  return (
    <>
    <GlassFormDialog className="auth-modal" titleId="auth-title" disablePointerDismissal={hasLegalOverlay} onClose={() => { if (!hasLegalOverlay) close(); }}>
      <Button type="button" variant="ghost" size="icon-sm" className="absolute top-3.5 right-3.5 z-10 rounded-full text-xy-text-muted hover:text-xy-text" onClick={close} aria-label="关闭登录">
        <Icon name="close" size={16} />
      </Button>
      {!hideChrome && (
        <div className="xy-auth-header">
          <div className="xy-auth-brand-row">
            <BrandMark />
            <span>玄语账号</span>
          </div>
          <h2 id="auth-title" className="xy-auth-title">
            {emailOAuthProvider ? `${oauthProviders[emailOAuthProvider].name} 绑定邮箱` : register ? "邮箱注册" : reset ? "重置密码" : "欢迎回来"}
          </h2>
          <p className="xy-auth-subtitle">{authSubtitle}</p>
        </div>
      )}
      {showLoginMethods && !emailOAuthProvider && !hideChrome && (
        <TabNavigation aria-label="登录方式" value={activeTabValue} onValueChange={changeMethod} items={loginTabItems} />
      )}
      <div
        id={panelId}
        hidden={Boolean(emailOAuthProvider)}
        className={showLoginMethods && !hideChrome ? "mt-3.5" : undefined}
        role={activeTabControlId && !hideChrome ? "tabpanel" : undefined}
        aria-labelledby={activeTabControlId && !hideChrome ? activeTabControlId : undefined}
      >
        {isSmsStage ? (
          <SmsLoginForm
            generation={generation} disabled={oauth.active} turnstileSiteKey={turnstileSiteKey}
            rememberDevice={rememberDevice} onToggleRememberDevice={toggleRememberDevice}
            onBusyChange={setSmsBusy} onStepChange={handleOtpStepChange} onBeforeSubmit={() => oauth.cancel()}
            requireConsent={legal.requireConsent} onAuthenticated={(session) => onAuthenticated(session, "login")}
          />
        ) : isEmailOtpStage ? (
          <EmailLoginStepForm
            email={email} emailField={emailField} flow={flow} disabled={oauth.active}
            turnstileSiteKey={turnstileSiteKey} rememberDevice={rememberDevice}
            onEmailChange={setEmail} onToggleRememberDevice={toggleRememberDevice}
            onStepChange={handleOtpStepChange} onBeforeSubmit={() => oauth.cancel()}
            requireConsent={legal.requireConsent} onAuthenticated={(session) => onAuthenticated(session, "login")}
          />
        ) : (
        <form className="grid gap-3.5" ref={form} onSubmit={submit} aria-busy={formBusy}>
          <AuthIdentityFields
            register={register}
            stage={stage}
            reset={reset}
            email={email}
            formBusy={formBusy}
            errorField={error?.field}
            errorId={errorId}
            emailField={emailField}
            onEmailChange={setEmail}
            onClearError={() => setError(null)}
          />
          {register && needsCode && <RegistrationEmailGuide disabled={formBusy} onLogin={() => switchToExistingAccount(email)} />}
          {turnstileSiteKey && turnstileAction && (
            <TurnstileWidget
              siteKey={turnstileSiteKey}
              action={turnstileAction}
              resetKey={turnstileResetKey}
              compactStatus
              onToken={(tok) => {
                setTurnstileToken(tok);
                if (tok && error?.field === "turnstile") setError(null);
              }}
            />
          )}
          {needsCode && (
            <EmailCodeField
              recipientKey={`${stage}:${normalizedEmail}`}
              flow={flow}
              disabled={formBusy}
              error={error?.field === "code" ? error.message : undefined}
              onSend={sendCode}
              onEdit={() => setError(null)}
            />
          )}
          {(register || stage !== "login") && (
            <AuthPasswordFields
              reset={reset}
              newPassword={newPassword}
              showPassword={showPassword}
              passwordDraft={passwordDraft}
              formBusy={formBusy}
              errorField={error?.field}
              errorId={errorId}
              passwordHelpId={`${id}-password-help`}
              onToggleShowPassword={() => setShowPassword((value) => !value)}
              onPasswordChange={setPasswordDraft}
              onClearError={() => setError(null)}
            />
          )}
          {showLoginMethods && emailEnabled && stage === "password" && (
            <div className="flex justify-end -mt-1">
              <Button
                ref={forgotPassword}
                type="button"
                variant="link"
                size="sm"
                className="h-auto px-0 py-0.5 text-xs"
                disabled={formBusy}
                onClick={() => {
                  nextFocus.current = "email";
                  changeMethod("reset");
                }}
              >
                忘记密码？
              </Button>
            </div>
          )}
          <RememberDeviceToggle checked={rememberDevice} disabled={formBusy} onChange={toggleRememberDevice} />
          {error && error.field !== "code" && <p id={errorId} className="danger text-xs leading-relaxed" role="alert">{error.message}</p>}
          <Button type="submit" className="w-full" disabled={formBusy}>{submitting ? submittingLabel : submitLabel}</Button>
        </form>
        )}
      </div>
      {!reset && !emailOAuthProvider && !hideChrome && (
        <AuthLegalCheckbox
          checked={legal.agreed}
          disabled={formBusy}
          onChange={legal.setConsentAgreed}
          onOpenDoc={legal.openReader}
        />
      )}
      {!reset && !hideChrome && (
        <OAuthSignIn
          oauth={oauth}
          disabled={flow.pending !== null || smsBusy}
          turnstileSiteKey={turnstileSiteKey}
          onUseExistingAccount={switchToExistingAccount}
          onStart={(provider) => {
            if (formBusy) return;
            legal.requireConsent(() => {
              setPreferredSessionPersistence(rememberDevice ? "persistent" : "ephemeral");
              setError(null);
              void oauth.begin(provider);
            });
          }}
        />
      )}
      {!emailOAuthProvider && !(register && needsCode) && !hideChrome && (
        <Button type="button" variant="ghost" size="sm" className="mt-2 w-full text-xy-text-muted hover:text-xy-text" disabled={formBusy} onClick={() => {
          setFocusedOtpStep(false);
          if (reset) { nextFocus.current = "forgot"; changeMethod("password"); return; }
          setError(null); setPasswordDraft(""); setShowPassword(false); resetTurnstile(); setSelectedMethod(null);
          nextFocus.current = "email"; onToggleMode(register ? "login" : "register");
        }}>
          {register ? "已有账号？去登录" : reset ? "返回登录" : smsEnabled ? "使用邮箱注册新账号" : "没有账号？立即注册"}
        </Button>
      )}
    </GlassFormDialog>
    <AuthLegalOverlays consent={legal} />
    </>
  );
}
