import { BrandMark } from "@/components/shared/BrandMark";
import { Button } from "@/components/ui/button";
import { TabNavigation } from "@/components/ui/tab-navigation";
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import {
  ApiError,
  authenticateAccount,
  completeEmailAuth,
  getPreferredSessionPersistence,
  setPreferredSessionPersistence,
} from "../api";
import type { Session } from "../types";
import { AuthIdentityFields } from "../auth/AuthIdentityFields";
import { EmailCodeField, RegistrationEmailGuide } from "../auth/EmailCodeField";
import { OAuthSignIn } from "../auth/OAuthControls";
import { oauthProviders } from "../auth/oauthProviders";
import { PasswordInput } from "../auth/PasswordInput";
import { PasswordStrengthMeter } from "../auth/PasswordStrengthMeter";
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
type LoginMethod = "password" | "login" | "reset";
type FormError = { field?: "email" | "code" | "displayName" | "password" | "confirmation" | "turnstile"; message: string };

function AccountForm(props: AccountFormProps) {
  const service = useEmailAuthStatus(false);
  return <AccountDialog key={service.generation} {...props} {...service} />;
}

function AccountDialog({ mode, onClose, onAuthenticated, onToggleMode, generation, status }: AccountFormProps & ReturnType<typeof useEmailAuthStatus>) {
  const register = mode === "register";
  const [method, setMethod] = useState<LoginMethod>("password");
  const [email, setEmail] = useState("");
  const [passwordDraft, setPasswordDraft] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(() => getPreferredSessionPersistence() !== "ephemeral");
  const [requireRegistrationCode, setRequireRegistrationCode] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [error, setError] = useState<FormError | null>(null);

  const stage = register ? "register" : method;
  const reset = !register && stage === "reset";
  const newPassword = register || reset;
  const showLoginMethods = !register && !reset && status?.enabled === true;
  const needsCode = (!register && (stage === "login" || reset)) || (register && (status?.registrationRequiresCode || requireRegistrationCode));
  const turnstileSiteKey = status?.turnstileRequired && status.turnstileSiteKey ? status.turnstileSiteKey : undefined;
  const turnstileAction = needsCode
    ? "auth_email_code"
    : register
      ? "auth_register"
      : null;
  const normalizedEmail = email.trim().toLowerCase();
  const flow = useEmailAuthFlow(stage, normalizedEmail, generation);
  const oauth = useOAuth("login", !reset, (session) => {
    setPreferredSessionPersistence(rememberDevice ? "persistent" : "ephemeral");
    onAuthenticated(session, mode);
  });
  const emailOAuthProvider = oauth.active && oauth.provider && (oauth.stage === "email-verification" || oauth.stage === "verifying-email")
    ? oauth.provider
    : null;
  const formBusy = flow.pending !== null || oauth.active;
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
    setError(null);
    setPreferredSessionPersistence(rememberDevice ? "persistent" : "ephemeral");
    await flow.run("submitting", (signal) => {
      if (!register && stage === "login") return completeEmailAuth({ purpose: "login", email: emailValue, code }, signal);
      if (reset) return completeEmailAuth({ purpose: "reset", email: emailValue, code, password }, signal);
      if (register && needsCode) {
        return completeEmailAuth({
          purpose: "register",
          email: emailValue,
          code,
          password,
          ...(displayName ? { displayName } : {}),
        }, signal);
      }
      if (register) {
        return authenticateAccount(
          "register",
          {
            email: emailValue,
            password,
            ...(displayName ? { displayName } : {}),
            ...(turnstileToken ? { turnstileToken } : {}),
          },
          signal,
        );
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
        const field = failure instanceof ApiError && failure.code === "EMAIL_CODE_INVALID" ? "code" : undefined;
        setError({ field, message: emailAuthFailure(failure) });
      }
    });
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
    setError(null);
    const tokenForSend = turnstileToken ?? undefined;
    if (requiresCodeTurnstile) resetTurnstile();
    flow.send(focusCode, {
      turnstileToken: tokenForSend,
      onFailure: () => { if (requiresCodeTurnstile) resetTurnstile(); },
    });
  }

  function changeMethod(next: LoginMethod) {
    if (formBusy || next === method) return;
    setError(null);
    setPasswordDraft("");
    setShowPassword(false);
    resetTurnstile();
    setMethod(next);
  }

  function switchToExistingAccount(address: string) {
    oauth.cancel();
    setEmail(address);
    setPasswordDraft("");
    setError(null);
    setShowPassword(false);
    setMethod("password");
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
  const passwordMessage = error?.field === "password" ? errorId : newPassword ? `${id}-password-help` : undefined;
  const activeTabControlId = showLoginMethods ? `${id}-${method}` : undefined;

  const authSubtitle = emailOAuthProvider
    ? "验证常用邮箱后即可继续使用你的玄语账号"
    : register
      ? "创建你的玄语账号，云端同步命盘与生辰档案"
      : reset
        ? "验证邮箱后即可为你的账号设置新密码"
        : "登录你的玄语账号，跨设备同步命盘与档案";

  return (
    <GlassFormDialog className="auth-modal" titleId="auth-title" onClose={close}>
      <Button type="button" variant="ghost" size="icon-sm" className="absolute top-3.5 right-3.5 z-10 rounded-full text-xy-text-muted hover:text-xy-text" onClick={close} aria-label="关闭登录">
        <Icon name="close" size={16} />
      </Button>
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
      {showLoginMethods && !emailOAuthProvider && (
        <TabNavigation
          aria-label="登录方式"
          value={method === "login" ? "login" : "password"}
          onValueChange={changeMethod}
          items={[
            { value: "password", label: "密码登录", id: `${id}-password`, controlsId: panelId, disabled: formBusy },
            { value: "login", label: "验证码登录", id: `${id}-login`, controlsId: panelId, disabled: formBusy },
          ]}
        />
      )}
      <div
        id={panelId}
        hidden={Boolean(emailOAuthProvider)}
        className={showLoginMethods ? "mt-3.5" : undefined}
        role={activeTabControlId ? "tabpanel" : undefined}
        aria-labelledby={activeTabControlId}
      >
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
            <PasswordInput
              label={reset ? "新密码" : "密码"}
              name="password"
              showPassword={showPassword}
              onToggleShowPassword={() => setShowPassword((value) => !value)}
              autoComplete={newPassword ? "new-password" : "current-password"}
              enterKeyHint={newPassword ? "next" : "done"}
              aria-describedby={passwordMessage}
              aria-invalid={error?.field === "password" || undefined}
              required
              disabled={formBusy}
              onChange={(event) => {
                if (newPassword) setPasswordDraft(event.target.value);
                setError(null);
              }}
            />
          )}
          {newPassword && <PasswordStrengthMeter password={passwordDraft} />}
          {newPassword && (
            <>
              <PasswordInput
                label={reset ? "确认新密码" : "确认密码"}
                name="confirmation"
                showPassword={showPassword}
                hideToggle
                autoComplete="new-password"
                enterKeyHint="done"
                required
                disabled={formBusy}
                onChange={() => setError(null)}
                aria-invalid={error?.field === "confirmation" || undefined}
                aria-describedby={error?.field === "confirmation" ? errorId : undefined}
              />
              <p id={`${id}-password-help`} className="help">密码至少 8 位，需包含字母与数字或符号中的两种。</p>
            </>
          )}
          {showLoginMethods && stage === "password" && (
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
          <label className="xy-auth-remember">
            <span className="xy-auth-remember-copy">
              <span className="xy-auth-remember-title">在此设备保持登录（90 天）</span>
              <span className="xy-auth-remember-desc">
                {rememberDevice
                  ? "日常使用自动保持在线，无需频繁重新登录"
                  : "公共设备模式：关闭浏览器后自动退出登录"}
              </span>
            </span>
            <span className="xy-auth-remember-control">
              <input
                type="checkbox"
                className="xy-auth-remember-input"
                checked={rememberDevice}
                disabled={formBusy}
                onChange={(event) => toggleRememberDevice(event.target.checked)}
              />
              <span className="xy-auth-remember-track" aria-hidden="true">
                <span className="xy-auth-remember-thumb" />
              </span>
            </span>
          </label>
          {error && error.field !== "code" && <p id={errorId} className="danger text-xs leading-relaxed" role="alert">{error.message}</p>}
          <Button type="submit" className="w-full" disabled={formBusy}>{submitting ? submittingLabel : submitLabel}</Button>
        </form>
      </div>
      {!reset && (
        <OAuthSignIn
          oauth={oauth}
          disabled={flow.pending !== null}
          turnstileSiteKey={turnstileSiteKey}
          onUseExistingAccount={switchToExistingAccount}
          onStart={(provider) => {
            if (formBusy) return;
            setPreferredSessionPersistence(rememberDevice ? "persistent" : "ephemeral");
            setError(null);
            void oauth.begin(provider);
          }}
        />
      )}
      {!emailOAuthProvider && !(register && needsCode) && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-2 w-full text-xy-text-muted hover:text-xy-text"
          disabled={formBusy}
          onClick={() => {
            if (reset) {
              nextFocus.current = "forgot";
              changeMethod("password");
            } else {
              setError(null);
              setPasswordDraft("");
              setShowPassword(false);
              resetTurnstile();
              setMethod("password");
              nextFocus.current = "email";
              onToggleMode(register ? "login" : "register");
            }
          }}
        >
          {register ? "已有账号？去登录" : reset ? "返回登录" : "没有账号？立即注册"}
        </Button>
      )}
    </GlassFormDialog>
  );
}
