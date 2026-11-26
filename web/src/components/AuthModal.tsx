import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TabNavigation } from "@/components/ui/tab-navigation";
import { Eye, EyeOff } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, authenticateAccount, completeEmailAuth } from "../api";
import type { Session } from "../types";
import { EmailCodeField, RegistrationEmailGuide } from "../auth/EmailCodeField";
import { OAuthSignIn } from "../auth/OAuthControls";
import { oauthProviders, requiresOAuthRegistrationEmail } from "../auth/oauthProviders";
import { emailAuthFailure, useEmailAuthFlow, useEmailAuthStatus, validEmailCode } from "../auth/useEmailAuth";
import { useOAuth } from "../auth/useOAuth";
import { GlassFormDialog } from "./GlassFormDialog";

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
type FormError = { field?: "email" | "code" | "displayName" | "password" | "confirmation"; message: string };

function AccountForm(props: AccountFormProps) {
  const service = useEmailAuthStatus(false);
  return <AccountDialog key={service.generation} {...props} {...service} />;
}

function AccountDialog({ mode, onClose, onAuthenticated, onToggleMode, generation, status }: AccountFormProps & ReturnType<typeof useEmailAuthStatus>) {
  const register = mode === "register";
  const [method, setMethod] = useState<LoginMethod>("password");
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [requireRegistrationCode, setRequireRegistrationCode] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const stage = register ? "register" : method;
  const reset = stage === "reset";
  const newPassword = register || reset;
  const showMethods = !register && !reset && status?.enabled === true;
  const needsCode = stage === "login" || reset || (register && (status?.registrationRequiresCode || requireRegistrationCode));
  const normalizedEmail = email.trim().toLowerCase();
  const flow = useEmailAuthFlow(stage, normalizedEmail, generation);
  const oauth = useOAuth("login", !reset, (session) => onAuthenticated(session, mode));
  const emailOAuthProvider = oauth.active && oauth.provider && requiresOAuthRegistrationEmail(oauth.provider) ? oauth.provider : null;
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
  }, [stage, emailOAuthProvider]);

  useLayoutEffect(() => {
    if (formBusy || !error?.field || error.field === "code") return;
    const input = form.current?.elements.namedItem(error.field);
    if (input instanceof HTMLInputElement) input.focus();
  }, [error, formBusy]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formBusy) return;
    oauth.cancel();
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email") ?? "").trim().toLowerCase();
    const code = String(fields.get("code") ?? "");
    const password = String(fields.get("password") ?? "");
    const displayName = String(fields.get("displayName") ?? "").trim();
    if (register && !displayName) {
      setError({ field: "displayName", message: "请输入昵称。" });
      return;
    }
    if (newPassword) {
      if ([...password].length < 8 || new TextEncoder().encode(password).length > 72) {
        setError({ field: "password", message: "密码至少 8 个字符，最多 72 个 UTF-8 字节。" });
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
    setError(null);
    await flow.run("submitting", (signal) => {
      if (stage === "login") return completeEmailAuth({ purpose: stage, email, code }, signal);
      if (reset) return completeEmailAuth({ purpose: stage, email, code, password }, signal);
      if (register && needsCode) return completeEmailAuth({ purpose: "register", email, code, password, displayName }, signal);
      return authenticateAccount(mode, { email, password, ...(register ? { displayName } : {}) }, signal);
    }, (next) => onAuthenticated(next, mode), (failure) => {
      if (stage === "password" && failure instanceof ApiError && failure.status === 401) {
        setError({ field: "password", message: "邮箱或密码不正确，请重试。" });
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
    setError(null);
    flow.send(focusCode);
  }

  function changeMethod(next: LoginMethod) {
    if (formBusy || next === method) return;
    setError(null);
    setShowPassword(false);
    setMethod(next);
  }

  function useExistingAccount(address: string) {
    oauth.cancel();
    setEmail(address);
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

  return (
    <GlassFormDialog className="auth-modal" titleId="auth-title" onClose={close}>
      <Button unstyled type="button" className="close quiet" onClick={close} aria-label="关闭登录">×</Button>
      <h2 id="auth-title">{emailOAuthProvider ? `${oauthProviders[emailOAuthProvider].name} 登录` : register ? "创建你的账号" : reset ? "重置密码" : "欢迎回来"}</h2>
      {showMethods && !emailOAuthProvider && <TabNavigation aria-label="登录方式" value={method === "login" ? "login" : "password"}
        onValueChange={changeMethod} items={[
          { value: "password", label: "密码登录", id: `${id}-password`, controlsId: panelId, disabled: formBusy },
          { value: "login", label: "验证码登录", id: `${id}-login`, controlsId: panelId, disabled: formBusy },
        ]} />}
      <div id={panelId} hidden={Boolean(emailOAuthProvider)} className={showMethods ? "mt-3" : undefined}
        role={showMethods ? "tabpanel" : undefined} aria-labelledby={showMethods ? `${id}-${method}` : undefined}>
        <form className="grid gap-3" ref={form} onSubmit={submit} aria-busy={formBusy}>
          {register && (
            <Label className="grid gap-1.5">昵称
              <Input name="displayName" autoComplete="nickname" maxLength={40} required disabled={formBusy}
                aria-invalid={error?.field === "displayName" || undefined} aria-describedby={error?.field === "displayName" ? errorId : undefined}
                onChange={() => setError(null)} />
            </Label>
          )}
          <Label className="grid gap-1.5">邮箱
            <Input ref={emailField} name="email" type="email" value={email} autoComplete={stage === "login" ? "email" : "username"}
              autoCapitalize="none" spellCheck={false} onChange={(event) => { setEmail(event.target.value); setError(null); }}
              maxLength={254} required disabled={formBusy} aria-invalid={error?.field === "email" || undefined}
              aria-describedby={error?.field === "email" ? errorId : undefined} />
          </Label>
          {register && needsCode && <RegistrationEmailGuide disabled={formBusy} onLogin={() => useExistingAccount(email)} />}
          {needsCode && <EmailCodeField recipientKey={`${stage}:${normalizedEmail}`} flow={flow} disabled={formBusy}
            error={error?.field === "code" ? error.message : undefined} onSend={sendCode} onEdit={() => setError(null)} />}
          {stage !== "login" && (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
              <Label className="grid gap-1.5">{reset ? "新密码" : "密码"}
                <Input key={stage} name="password" type={showPassword ? "text" : "password"}
                  autoComplete={newPassword ? "new-password" : "current-password"} aria-describedby={passwordMessage}
                  aria-invalid={error?.field === "password" || undefined} required disabled={formBusy} onChange={() => setError(null)} />
              </Label>
              <Button type="button" variant="outline" size="icon" aria-label={showPassword ? "隐藏密码" : "显示密码"}
                aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)} disabled={formBusy}>
                {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </Button>
            </div>
          )}
          {newPassword && <>
            <Label className="grid gap-1.5">{reset ? "确认新密码" : "确认密码"}
              <Input key={stage} name="confirmation" type={showPassword ? "text" : "password"}
                autoComplete="new-password" required disabled={formBusy} onChange={() => setError(null)}
                aria-invalid={error?.field === "confirmation" || undefined} aria-describedby={error?.field === "confirmation" ? errorId : undefined} />
            </Label>
            <p id={`${id}-password-help`} className="help">密码至少 8 个字符，最多 72 个 UTF-8 字节。</p>
          </>}
          {showMethods && stage === "password" && (
            <Button ref={forgotPassword} type="button" variant="link" size="sm" className="justify-self-end" disabled={formBusy}
              onClick={() => { nextFocus.current = "email"; changeMethod("reset"); }}>
              忘记密码？
            </Button>
          )}
          {error && error.field !== "code" && <p id={errorId} className="danger" role="alert">{error.message}</p>}
          <Button type="submit" className="w-full" disabled={formBusy}>{submitting ? submittingLabel : submitLabel}</Button>
        </form>
      </div>
      {!reset && <OAuthSignIn oauth={oauth} disabled={flow.pending !== null} onUseExistingAccount={useExistingAccount} onStart={provider => {
        if (formBusy) return;
        setError(null);
        void oauth.begin(provider);
      }} />}
      {!emailOAuthProvider && !(register && needsCode) && <Button unstyled type="button" className="quiet wide" disabled={formBusy} onClick={() => {
        if (reset) {
          nextFocus.current = "forgot";
          changeMethod("password");
        } else {
          setError(null);
          setShowPassword(false);
          setMethod("password");
          nextFocus.current = "email";
          onToggleMode(register ? "login" : "register");
        }
      }}>
        {register ? "已有账号？去登录" : reset ? "返回登录" : "没有账号？立即注册"}
      </Button>}
    </GlassFormDialog>
  );
}

export default AuthModal;
