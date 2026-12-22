import { Button } from "@/components/ui/button";
import { ArrowLeft, ChevronDown, Loader2 } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ApiError, completeSmsAuth, setPreferredSessionPersistence } from "../api";
import { cnPhoneSchema, smsOtpCodeSchema } from "../components/shared/form/schemas";
import { useAppForm, validateWithSchema } from "../components/shared/form/xuanyuForm";
import { TurnstileWidget } from "../components/TurnstileWidget";
import type { Session } from "../types";
import { maskChinaMobile, OtpCodeInput } from "./OtpCodeInput";
import { RememberDeviceToggle } from "./RememberDeviceToggle";
import { SmsPhoneInput } from "./SmsLoginFields";
import { smsAuthFailure, useSmsAuthFlow } from "./useSmsAuth";
import "./auth-surface.css";

export interface SmsLoginFormProps {
  generation: number;
  disabled: boolean;
  turnstileSiteKey?: string;
  rememberDevice: boolean;
  onToggleRememberDevice: (checked: boolean) => void;
  onBusyChange?: (busy: boolean) => void;
  onStepChange?: (step: "input" | "verify") => void;
  onAuthenticated: (session: Session) => void;
  onBeforeSubmit?: () => void;
  requireConsent?: (action: () => void) => void;
}

export function SmsLoginForm({
  generation,
  disabled,
  turnstileSiteKey,
  rememberDevice,
  onToggleRememberDevice,
  onBusyChange,
  onStepChange,
  onAuthenticated,
  onBeforeSubmit,
  requireConsent,
}: SmsLoginFormProps) {
  const [step, setStep] = useState<"input" | "verify">("input");
  const [motionDir, setMotionDir] = useState<"none" | "forward" | "back">("none");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [error, setError] = useState<{ field?: "phone" | "code" | "turnstile"; message: string; seq: number } | null>(null);
  const phoneInput = useRef<HTMLInputElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const lastAutoSubmitted = useRef<string | null>(null);
  const errorSeq = useRef(0);
  const flow = useSmsAuthFlow("login", phone, generation);
  const cancelFlowRef = useRef(flow.cancel);
  cancelFlowRef.current = flow.cancel;
  const id = useId();
  const codeId = `${id}-code`;
  const messageId = `${id}-message`;
  const formBusy = disabled || flow.pending !== null;
  const sending = flow.pending === "sending";
  const submitting = flow.pending === "submitting";

  useEffect(() => {
    onBusyChange?.(flow.pending !== null);
  }, [flow.pending, onBusyChange]);

  useEffect(() => {
    onStepChange?.(step);
  }, [step, onStepChange]);

  useEffect(() => () => {
    cancelFlowRef.current();
    onBusyChange?.(false);
    onStepChange?.("input");
  }, [onBusyChange, onStepChange]);

  useLayoutEffect(() => {
    setCode("");
    lastAutoSubmitted.current = null;
  }, [phone]);

  const setFieldError = (field: "phone" | "code" | "turnstile" | undefined, message: string) => {
    errorSeq.current += 1;
    setError({ field, message, seq: errorSeq.current });
  };

  const resetTurnstile = () => {
    setTurnstileToken(null);
    setTurnstileResetKey((value) => value + 1);
  };

  function enterVerifyStep() {
    const phoneCheck = validateWithSchema(cnPhoneSchema, phone);
    if (!phoneCheck.ok) {
      setFieldError("phone", phoneCheck.firstMessage);
      phoneInput.current?.focus();
      return;
    }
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
    queueMicrotask(() => phoneInput.current?.focus());
  }

  function triggerSend(inVerifyStep: boolean) {
    if (formBusy) return;
    const phoneCheck = validateWithSchema(cnPhoneSchema, phone);
    if (!phoneCheck.ok) {
      setFieldError("phone", phoneCheck.firstMessage);
      phoneInput.current?.focus();
      return;
    }
    if (turnstileSiteKey && !turnstileToken) {
      setFieldError("turnstile", "请先完成人机安全验证后再获取短信验证码。");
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

  async function executeSubmitCode(digits: string) {
    if (formBusy) return;
    onBeforeSubmit?.();
    setError(null);
    setPreferredSessionPersistence(rememberDevice ? "persistent" : "ephemeral");
    await flow.run(
      "submitting",
      (signal) => completeSmsAuth({ purpose: "login", phone, code: digits }, signal),
      (session) => onAuthenticated(session),
      (failure) => {
        const isCodeField =
          failure instanceof ApiError &&
          (failure.code === "SMS_CODE_INVALID" || failure.code === "SMS_CODE_LOCKED");
        setFieldError(isCodeField ? "code" : undefined, smsAuthFailure(failure));
      },
    );
  }

  function submitCode(digits: string, fromAuto = false) {
    if (formBusy) return;
    const phoneCheck = validateWithSchema(cnPhoneSchema, phone);
    if (!phoneCheck.ok) {
      setFieldError("phone", phoneCheck.firstMessage);
      return;
    }
    const codeCheck = validateWithSchema(smsOtpCodeSchema, digits);
    if (!codeCheck.ok) {
      setFieldError("code", codeCheck.firstMessage);
      codeInput.current?.focus();
      return;
    }
    const run = () => {
      if (fromAuto) lastAutoSubmitted.current = `${phoneCheck.output}:${codeCheck.output}`;
      void executeSubmitCode(codeCheck.output);
    };
    if (requireConsent) requireConsent(run);
    else run();
  }

  const step1Form = useAppForm({
    defaultValues: { phone },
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
    if (formBusy || !validateWithSchema(cnPhoneSchema, phone).ok) return;
    const key = `${phone}:${digits}`;
    if (lastAutoSubmitted.current === key) return;
    submitCode(digits, true);
  }

  const hasActiveReceipt = Boolean(
    validateWithSchema(cnPhoneSchema, phone).ok &&
      (flow.resendSeconds > 0 || (flow.delivery?.expiresAt && !flow.expired)),
  );
  const deliveryAlert = flow.delivery?.error;
  const step1Alert = error?.message || deliveryAlert;
  const step2Alert = error?.message || deliveryAlert;
  const sendLabel = sending
    ? "正在发送…"
    : flow.resendSeconds > 0
      ? `${flow.resendSeconds} 秒后重发`
      : flow.delivery?.expiresAt
        ? "重新获取验证码"
        : "获取验证码";

  if (step === "verify") {
    const statusNote = !step2Alert && flow.expired ? "短信验证码已过期，请重新获取。" : undefined;
    return (
      <form
        key="sms-step-verify"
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
            <span>修改手机号</span>
          </button>
          <h2 id="auth-title" className="xy-auth-title">输入短信验证码</h2>
          <p className="xy-auth-subtitle">
            验证码已发送至 <span className="xy-otp-step-target">+86 {maskChinaMobile(phone)}</span>，5 分钟内有效
          </p>
        </div>

        <OtpCodeInput
          id={codeId}
          name="smsCode"
          ariaLabel="短信验证码"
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
            action="auth_sms_code"
            resetKey={turnstileResetKey}
            compactStatus
            onToken={(tok) => {
              setTurnstileToken(tok);
              if (tok && error?.field === "turnstile") setError(null);
            }}
          />
        )}

        <div className="xy-otp-step-meta">
          <span>输满 6 位后自动校验登录</span>
          <button
            type="button"
            data-slot="otp-resend"
            className="xy-otp-resend-link"
            disabled={formBusy || flow.resendSeconds > 0}
            onClick={() => triggerSend(true)}
          >
            {sendLabel}
          </button>
        </div>

        {!flow.expired && (
          <details className="xy-otp-help">
            <summary>
              <span>没收到短信？</span>
              <ChevronDown className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
            </summary>
            <ul>
              <li>请确认输入的 11 位中国大陆手机号无误，且手机处于正常接收信号状态。</li>
              <li>请查看短信拦截箱或安全软件过滤记录，验证码通常在 5–30 秒内送达。</li>
              <li>每条验证码 5 分钟内有效，请勿将验证码告知他人。</li>
            </ul>
          </details>
        )}

        <Button type="submit" className="w-full" disabled={formBusy}>
          {submitting ? "正在验证…" : "验证并登录"}
        </Button>
      </form>
    );
  }

  return (
    <form
      key="sms-step-input"
      noValidate
      className={`xy-auth-step-pane ${motionDir === "back" ? "is-back" : ""}`.trim()}
      onSubmit={(event) => {
        event.preventDefault();
        void step1Form.handleSubmit();
      }}
      aria-busy={formBusy}
    >
      <SmsPhoneInput
        value={phone}
        disabled={formBusy}
        invalid={error?.field === "phone"}
        describedBy={step1Alert ? messageId : undefined}
        inputRef={phoneInput}
        onChange={(digits) => {
          setPhone(digits);
          lastAutoSubmitted.current = null;
          flow.clearDeliveryError?.();
          setError(null);
        }}
      />

      {turnstileSiteKey && (
        <TurnstileWidget
          siteKey={turnstileSiteKey}
          action="auth_sms_code"
          resetKey={turnstileResetKey}
          compactStatus
          onToken={(tok) => {
            setTurnstileToken(tok);
            if (tok && error?.field === "turnstile") setError(null);
          }}
        />
      )}

      <p className="help -mt-1">未注册手机号在通过短信验证后将自动为你创建玄语账号。</p>

      <RememberDeviceToggle checked={rememberDevice} disabled={formBusy} onChange={onToggleRememberDevice} />

      {step1Alert ? (
        <p id={messageId} className="danger text-xs leading-relaxed" role="alert">{step1Alert}</p>
      ) : flow.expired ? (
        <p id={messageId} className="xy-otp-status" role="status">短信验证码已过期，请重新获取。</p>
      ) : null}

      <Button type="submit" className="w-full" disabled={formBusy || flow.resendSeconds > 0}>
        {sendLabel}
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
