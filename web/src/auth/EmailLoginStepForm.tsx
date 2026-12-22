import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, ChevronDown, Loader2 } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { ApiError, completeEmailAuth, setPreferredSessionPersistence } from "../api";
import { emailOtpCodeSchema, emailSchema } from "../components/shared/form/schemas";
import { useAppForm, validateWithSchema } from "../components/shared/form/xuanyuForm";
import { TurnstileWidget } from "../components/TurnstileWidget";
import type { Session } from "../types";
import { OtpCodeInput } from "./OtpCodeInput";
import { RememberDeviceToggle } from "./RememberDeviceToggle";
import { emailAuthFailure, type useEmailAuthFlow } from "./useEmailAuth";
import "./auth-surface.css";

export interface EmailLoginStepFormProps {
  email: string;
  emailField: RefObject<HTMLInputElement | null>;
  flow: ReturnType<typeof useEmailAuthFlow>;
  disabled: boolean;
  turnstileSiteKey?: string;
  rememberDevice: boolean;
  onEmailChange: (value: string) => void;
  onToggleRememberDevice: (checked: boolean) => void;
  onStepChange?: (step: "input" | "verify") => void;
  onBeforeSubmit?: () => void;
  requireConsent?: (action: () => void) => void;
  onAuthenticated: (session: Session) => void;
}

export function EmailLoginStepForm({
  email,
  emailField,
  flow,
  disabled,
  turnstileSiteKey,
  rememberDevice,
  onEmailChange,
  onToggleRememberDevice,
  onStepChange,
  onBeforeSubmit,
  requireConsent,
  onAuthenticated,
}: EmailLoginStepFormProps) {
  const [step, setStep] = useState<"input" | "verify">("input");
  const [motionDir, setMotionDir] = useState<"none" | "forward" | "back">("none");
  const [code, setCode] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [error, setError] = useState<{ field?: "email" | "code" | "turnstile"; message: string; seq: number } | null>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const lastAutoSubmitted = useRef<string | null>(null);
  const errorSeq = useRef(0);
  const id = useId();
  const emailId = `${id}-email`;
  const codeId = `${id}-code`;
  const messageId = `${id}-message`;
  const normalizedEmail = email.trim().toLowerCase();
  const formBusy = disabled || flow.pending !== null;
  const sending = flow.pending === "sending";
  const submitting = flow.pending === "submitting";

  useEffect(() => {
    onStepChange?.(step);
  }, [step, onStepChange]);

  useEffect(() => () => {
    onStepChange?.("input");
  }, [onStepChange]);

  useLayoutEffect(() => {
    setCode("");
    lastAutoSubmitted.current = null;
  }, [normalizedEmail]);

  const setFieldError = (field: "email" | "code" | "turnstile" | undefined, message: string) => {
    errorSeq.current += 1;
    setError({ field, message, seq: errorSeq.current });
  };

  const resetTurnstile = () => {
    setTurnstileToken(null);
    setTurnstileResetKey((value) => value + 1);
  };

  function enterVerifyStep() {
    setError(null);
    setMotionDir("forward");
    setStep("verify");
  }

  function returnToInputStep() {
    if (formBusy) return;
    setError(null);
    setCode("");
    lastAutoSubmitted.current = null;
    flow.clearDeliveryError?.();
    setMotionDir("back");
    setStep("input");
    queueMicrotask(() => emailField.current?.focus());
  }

  function triggerSend(inVerifyStep: boolean) {
    if (formBusy) return;
    const emailCheck = validateWithSchema(emailSchema, normalizedEmail);
    if (!emailCheck.ok) {
      setFieldError("email", emailCheck.firstMessage);
      if (!inVerifyStep) emailField.current?.focus();
      return;
    }
    if (turnstileSiteKey && !turnstileToken) {
      setFieldError("turnstile", "请先完成人机安全验证后再发送验证码。");
      return;
    }
    const executeSend = () => {
      setError(null);
      lastAutoSubmitted.current = null;
      const tokenForSend = turnstileToken ?? undefined;
      if (turnstileSiteKey) resetTurnstile();
      flow.send(
        () => {
          codeInput.current?.focus();
        },
        {
          turnstileToken: tokenForSend,
          onSent: () => {
            if (!inVerifyStep) {
              setMotionDir("forward");
              setStep("verify");
            }
          },
          onFailure: () => {
            if (turnstileSiteKey) resetTurnstile();
          },
        },
      );
    };
    if (requireConsent) requireConsent(executeSend);
    else executeSend();
  }

  async function executeSubmit(digits: string) {
    if (formBusy) return;
    onBeforeSubmit?.();
    setError(null);
    setPreferredSessionPersistence(rememberDevice ? "persistent" : "ephemeral");
    await flow.run(
      "submitting",
      (signal) => completeEmailAuth({ purpose: "login", email: normalizedEmail, code: digits }, signal),
      (session) => onAuthenticated(session),
      (failure) => {
        const isCode = failure instanceof ApiError && failure.code === "EMAIL_CODE_INVALID";
        setFieldError(isCode ? "code" : undefined, emailAuthFailure(failure));
      },
    );
  }

  function submitCode(digits: string, fromAuto = false) {
    if (formBusy) return;
    const codeCheck = validateWithSchema(emailOtpCodeSchema, digits);
    if (!codeCheck.ok) {
      setFieldError("code", codeCheck.firstMessage);
      codeInput.current?.focus();
      return;
    }
    const run = () => {
      if (fromAuto) lastAutoSubmitted.current = `${normalizedEmail}:${codeCheck.output}`;
      void executeSubmit(codeCheck.output);
    };
    if (requireConsent) requireConsent(run);
    else run();
  }

  const step1Form = useAppForm({
    defaultValues: { email },
    onSubmit: () => {
      triggerSend(false);
    },
  });

  const step2Form = useAppForm({
    defaultValues: { code },
    onSubmit: () => {
      submitCode(code);
    },
  });

  function handleCodeComplete(digits: string) {
    if (formBusy || !normalizedEmail) return;
    const key = `${normalizedEmail}:${digits}`;
    if (lastAutoSubmitted.current === key) return;
    submitCode(digits, true);
  }

  const hasActiveReceipt = Boolean(normalizedEmail && (flow.resendSeconds > 0 || (flow.delivery?.expiresAt && !flow.expired)));
  const deliveryAlert = flow.delivery?.error;
  const step1Alert = error?.message || deliveryAlert;
  const step2Alert = error?.message || deliveryAlert;
  const resendLabel = sending
    ? "正在发送…"
    : flow.resendSeconds > 0
      ? `${flow.resendSeconds} 秒后重发`
      : flow.delivery?.expiresAt
        ? "重新发送验证码"
        : "发送验证码";

  if (step === "verify") {
    const statusNote = !step2Alert
      ? (flow.expired ? "验证码已过期，请重新发送。" : flow.delivery?.note)
      : undefined;
    return (
      <form
        key="email-step-verify"
        noValidate
        className="xy-auth-step-pane is-forward"
        onSubmit={(event) => {
          event.preventDefault();
          void step2Form.handleSubmit();
        }}
        aria-busy={formBusy}
      >
        <div className="xy-otp-step-head">
          <button
            type="button"
            data-slot="otp-back"
            className="xy-otp-back-btn"
            disabled={formBusy}
            onClick={returnToInputStep}
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>修改邮箱</span>
          </button>
          <h2 id="auth-title" className="xy-auth-title">输入邮箱验证码</h2>
          <p className="xy-auth-subtitle">
            验证码已发送至 <span className="xy-otp-step-target">{normalizedEmail}</span>
          </p>
        </div>

        <OtpCodeInput
          id={codeId}
          name="code"
          ariaLabel="邮箱验证码"
          value={code}
          disabled={formBusy}
          verifying={submitting}
          error={step2Alert}
          errorSeq={error?.seq ?? 0}
          describedBy={step2Alert || statusNote ? messageId : undefined}
          inputRef={codeInput}
          autoFocus
          size="lg"
          animateReveal
          onChange={(digits) => {
            setCode(digits);
            if (digits.length < 6) lastAutoSubmitted.current = null;
            flow.clearDeliveryError?.();
            setError(null);
          }}
          onComplete={handleCodeComplete}
          onClear={() => {
            lastAutoSubmitted.current = null;
            flow.clearDeliveryError?.();
            setError(null);
          }}
        />

        {submitting ? (
          <p className="xy-otp-verifying-note" role="status">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            <span>正在验证并登录…</span>
          </p>
        ) : step2Alert ? (
          <p id={messageId} className="danger text-xs leading-relaxed" role="alert">{step2Alert}</p>
        ) : statusNote ? (
          <p id={messageId} className="xy-otp-status" role="status">{statusNote}</p>
        ) : null}

        {turnstileSiteKey && flow.resendSeconds === 0 && (
          <TurnstileWidget
            siteKey={turnstileSiteKey}
            action="auth_email_code"
            resetKey={turnstileResetKey}
            compactStatus
            onToken={(tok) => {
              setTurnstileToken(tok);
              if (tok && error?.field === "turnstile") setError(null);
            }}
          />
        )}

        <div className="xy-otp-step-meta">
          <span>输入 6 位后自动校验</span>
          <button
            type="button"
            data-slot="otp-resend"
            className="xy-otp-resend-link"
            disabled={formBusy || flow.resendSeconds > 0}
            onClick={() => triggerSend(true)}
          >
            {resendLabel}
          </button>
        </div>

        {!flow.expired && (
          <details className="xy-otp-help">
            <summary>
              <span>没收到验证码？</span>
              <ChevronDown className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
            </summary>
            <ul>
              <li>请检查收件箱中的「垃圾邮件」或「推广通知」文件夹，发件人为「玄语」。</li>
              <li>确认邮箱地址拼写无误，通常 10–30 秒内送达，10 分钟内有效。</li>
              <li>如果你之前仅使用密码注册且未验证邮箱，请先用密码登录并在「档案」中验证邮箱。</li>
            </ul>
          </details>
        )}

        <Button type="submit" className="w-full" disabled={formBusy}>
          {submitting ? "正在登录…" : "登录"}
        </Button>
      </form>
    );
  }

  return (
    <form
      key="email-step-input"
      noValidate
      className={`xy-auth-step-pane ${motionDir === "back" ? "is-back" : ""}`.trim()}
      onSubmit={(event) => {
        event.preventDefault();
        void step1Form.handleSubmit();
      }}
      aria-busy={formBusy}
    >
      <div className="grid gap-1.5">
        <Label htmlFor={emailId} className="m-0">邮箱</Label>
        <Input
          ref={emailField}
          id={emailId}
          name="email"
          type="email"
          value={email}
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          enterKeyHint="send"
          spellCheck={false}
          maxLength={254}
          placeholder="请输入常用邮箱地址"
          required
          disabled={formBusy}
          aria-invalid={error?.field === "email" || undefined}
          aria-describedby={step1Alert ? messageId : undefined}
          onChange={(event) => {
            onEmailChange(event.target.value);
            flow.clearDeliveryError?.();
            setError(null);
          }}
        />
      </div>

      {turnstileSiteKey && (
        <TurnstileWidget
          siteKey={turnstileSiteKey}
          action="auth_email_code"
          resetKey={turnstileResetKey}
          compactStatus
          onToken={(tok) => {
            setTurnstileToken(tok);
            if (tok && error?.field === "turnstile") setError(null);
          }}
        />
      )}

      <RememberDeviceToggle checked={rememberDevice} disabled={formBusy} onChange={onToggleRememberDevice} />

      {step1Alert ? (
        <p id={messageId} className="danger text-xs leading-relaxed" role="alert">{step1Alert}</p>
      ) : flow.expired ? (
        <p id={messageId} className="xy-otp-status" role="status">验证码已过期，请重新发送。</p>
      ) : null}

      <Button type="submit" className="w-full" disabled={formBusy || flow.resendSeconds > 0}>
        {resendLabel}
      </Button>

      {hasActiveReceipt && (
        <button
          type="button"
          data-slot="otp-direct"
          className="xy-otp-direct-link"
          disabled={formBusy}
          onClick={enterVerifyStep}
        >
          已收到验证码？直接输入
        </button>
      )}
    </form>
  );
}
