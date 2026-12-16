import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, getSession, verifyAccountEmail } from "../api";
import { GlassFormDialog } from "../components/GlassFormDialog";
import { Button } from "../components/ui/button";
import { Icon } from "../design/icons";
import { EmailCodeField } from "./EmailCodeField";
import { AccountMergeControl } from "./AccountMergeControl";
import { PasswordInput } from "./PasswordInput";
import type { SharedEmailAuthStatus } from "./AccountSecurityControls";
import { emailAuthFailure, useEmailAuthFlow, useEmailAuthStatus, validEmailCode } from "./useEmailAuth";

type ErrorField = "password" | "code" | "form";

export function EmailAccountVerification({
  userId,
  email,
  disabled,
  sharedStatus,
  showMerge = true,
}: {
  userId: string;
  email: string;
  disabled: boolean;
  sharedStatus?: SharedEmailAuthStatus;
  showMerge?: boolean;
}) {
  const currentAccount = getSession()?.user.id === userId;
  const fallbackStatus = useEmailAuthStatus(true, !sharedStatus && currentAccount);
  const { generation, status, refresh } = sharedStatus ?? fallbackStatus;
  if (!status) return null;
  return (
    <>
      {status.enabled && Boolean(email) && status.emailVerified !== undefined && (
        <VerificationControl
          key={generation}
          email={email}
          generation={generation}
          alreadyVerified={status.emailVerified}
          disabled={disabled}
          onVerified={refresh}
        />
      )}
      {showMerge && status.accountMergeAvailable && (
        <AccountMergeControl
          key={`merge:${generation}`}
          generation={generation}
          disabled={disabled}
          emailOtpEnabled={status.enabled}
        />
      )}
    </>
  );
}

function VerificationControl({ generation, email, alreadyVerified, disabled, onVerified }: {
  generation: number;
  email: string;
  alreadyVerified: boolean;
  disabled: boolean;
  onVerified?: () => void;
}) {
  const [complete, setComplete] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<{ field: ErrorField; message: string } | null>(null);
  const verified = alreadyVerified || complete;
  const flow = useEmailAuthFlow(verified ? "password" : "verify", email, generation);
  const formBusy = disabled || flow.pending !== null;
  const id = useId();
  const titleId = `${id}-title`;
  const passwordHelp = `${id}-password-help`;
  const passwordError = `${id}-password-error`;
  const trigger = useRef<HTMLButtonElement>(null);
  const badge = useRef<HTMLSpanElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const wasOpen = useRef(false);

  useLayoutEffect(() => {
    if (wasOpen.current && !open) (verified ? badge.current : trigger.current)?.focus();
    wasOpen.current = open;
  }, [open, verified]);

  useLayoutEffect(() => {
    if (!formBusy && error?.field === "password") password.current?.focus();
  }, [error, formBusy]);

  function close() {
    flow.cancel();
    setError(null);
    setOpen(false);
  }

  function sendCode(focusCode: () => void) {
    if (formBusy) return;
    const value = password.current?.value;
    if (!value) {
      setError({ field: "password", message: "请输入当前账号密码。" });
      return;
    }
    setError(null);
    flow.send(focusCode, {
      password: value,
      onInvalid: () => setError({ field: "password", message: "当前账号密码不正确，请重试。" }),
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formBusy) return;
    const code = String(new FormData(event.currentTarget).get("code") ?? "");
    if (!validEmailCode(code)) {
      setError({ field: "code", message: "请输入 6 位邮箱验证码。" });
      return;
    }
    setError(null);
    void flow.run("submitting", (signal) => verifyAccountEmail(code, signal), () => {
      setComplete(true);
      setOpen(false);
      onVerified?.();
    }, (failure) => setError({
      field: failure instanceof ApiError && failure.code === "EMAIL_CODE_INVALID" ? "code" : "form",
      message: emailAuthFailure(failure),
    }));
  }

  if (verified) return <span ref={badge} className="xy-profile-badge self-center" tabIndex={-1} role="status">邮箱已验证</span>;

  return (
    <>
      <Button ref={trigger} type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setOpen(true)}>
        验证邮箱
      </Button>
      {open && (
        <GlassFormDialog className="auth-modal" titleId={titleId} onClose={close}>
          <Button type="button" variant="ghost" size="icon-sm" className="absolute top-3.5 right-3.5 z-10 rounded-full text-xy-text-muted hover:text-xy-text" onClick={close} aria-label="关闭验证邮箱">
            <Icon name="close" size={16} />
          </Button>
          <h2 id={titleId}>验证邮箱</h2>
          <p className="mb-3 break-all text-sm text-xy-text-secondary">{email}</p>
          <form className="grid gap-3" onSubmit={submit} aria-busy={formBusy}>
            <PasswordInput
              ref={password}
              label="当前账号密码"
              name="password"
              autoComplete="current-password"
              enterKeyHint="next"
              disabled={formBusy}
              aria-invalid={error?.field === "password" || undefined}
              aria-describedby={error?.field === "password" ? passwordError : passwordHelp}
              onChange={() => { if (error?.field === "password") setError(null); }}
            />
            {error?.field === "password"
              ? <p id={passwordError} className="danger" role="alert">{error.message}</p>
              : <p id={passwordHelp} className="help">发送验证码前需确认账号密码。</p>}
            <EmailCodeField flow={flow} error={error?.field === "code" ? error.message : undefined}
              disabled={formBusy} onSend={sendCode} onEdit={() => { if (error?.field !== "password") setError(null); }} />
            {error?.field === "form" && <p className="danger" role="alert">{error.message}</p>}
            <Button type="submit" className="w-full" disabled={formBusy}>
              {flow.pending === "submitting" ? "正在验证…" : "确认验证"}
            </Button>
          </form>
          <Button type="button" variant="ghost" className="mt-2 w-full" onClick={close}>取消</Button>
        </GlassFormDialog>
      )}
    </>
  );
}
