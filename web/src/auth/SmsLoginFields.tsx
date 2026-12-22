import { ChevronDown } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { OtpCodeInput } from "./OtpCodeInput";
import { normalizeChinaMobileInput, type useSmsAuthFlow } from "./useSmsAuth";
import "./auth-surface.css";

export function SmsPhoneInput({
  label = "手机号",
  value,
  disabled,
  invalid,
  describedBy,
  inputRef,
  onChange,
}: {
  label?: string;
  value: string;
  disabled: boolean;
  invalid?: boolean;
  describedBy?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  onChange: (digits: string) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="m-0">{label}</Label>
      <div className={`xy-phone-field ${invalid ? "is-invalid" : ""} ${disabled ? "is-disabled" : ""}`.trim()}>
        <span className="xy-phone-prefix" aria-hidden="true">+86</span>
        <Input
          ref={inputRef}
          id={id}
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          enterKeyHint="next"
          placeholder="请输入 11 位中国大陆手机号"
          maxLength={14}
          value={value}
          required
          disabled={disabled}
          className="xy-phone-native-input border-0 bg-transparent shadow-none focus-visible:border-0 focus-visible:ring-0 aria-invalid:border-0 aria-invalid:ring-0"
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(normalizeChinaMobileInput(event.target.value))}
        />
      </div>
    </div>
  );
}

export function SmsCodeField({
  flow,
  disabled,
  error,
  recipientKey,
  onSend,
  onEdit,
  onComplete,
}: {
  flow: Pick<ReturnType<typeof useSmsAuthFlow>, "pending" | "resendSeconds" | "expired" | "delivery"> & {
    clearDeliveryError?: () => void;
  };
  disabled: boolean;
  error?: string;
  recipientKey?: string;
  onSend: (focusCode: () => void) => void;
  onEdit: (digits: string) => void;
  onComplete?: (code: string) => void;
}) {
  const [code, setCode] = useState("");
  const [manualReveal, setManualReveal] = useState(false);
  const id = useId();
  const messageId = `${id}-message`;
  const input = useRef<HTMLInputElement>(null);
  const focusAfterSend = useRef(false);

  const sending = flow.pending === "sending";
  const submitting = flow.pending === "submitting";
  const alertMessage = error || flow.delivery?.error;
  const note = !alertMessage
    ? (flow.expired ? "短信验证码已过期，请重新获取。" : flow.delivery?.note)
    : undefined;
  const hasSent = Boolean(flow.delivery?.expiresAt || flow.delivery?.note);
  const revealed = manualReveal || hasSent || flow.resendSeconds > 0 || Boolean(error) || code.length > 0;
  const sendLabel = sending
    ? "正在发送…"
    : flow.resendSeconds > 0
      ? `${flow.resendSeconds} 秒后重发`
      : flow.delivery?.expiresAt
        ? "重新获取验证码"
        : "获取验证码";

  useLayoutEffect(() => {
    setCode("");
    setManualReveal(false);
    focusAfterSend.current = false;
  }, [recipientKey]);

  useLayoutEffect(() => {
    if (revealed && !disabled && (focusAfterSend.current || error)) {
      input.current?.focus();
      focusAfterSend.current = false;
    }
  }, [revealed, disabled, error]);

  return (
    <div className="xy-otp-field">
      <div className="xy-otp-head">
        <Label htmlFor={revealed ? id : undefined} className="m-0">短信验证码</Label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="xy-otp-send-btn"
          disabled={disabled || flow.resendSeconds > 0}
          onClick={() => onSend(() => { focusAfterSend.current = true; })}
        >
          {sendLabel}
        </Button>
      </div>

      {!revealed && (
        <div className="xy-otp-collapsed-hint">
          <span>点击「获取验证码」后将展开 6 位验证码输入框</span>
          <button
            type="button"
            data-slot="otp-direct"
            className="xy-otp-direct-link"
            disabled={disabled}
            onClick={() => {
              focusAfterSend.current = true;
              setManualReveal(true);
            }}
          >
            已有验证码？
          </button>
        </div>
      )}

      <div className={`xy-otp-reveal-wrap ${revealed ? "is-open" : ""}`.trim()}>
        <div className="xy-otp-reveal-inner">
          {revealed && (
            <OtpCodeInput
              id={id}
              name="smsCode"
              value={code}
              disabled={disabled}
              verifying={submitting}
              error={alertMessage}
              describedBy={alertMessage || note ? messageId : undefined}
              inputRef={input}
              animateReveal
              onChange={(digits) => {
                setCode(digits);
                flow.clearDeliveryError?.();
                onEdit(digits);
              }}
              onComplete={onComplete}
              onClear={() => {
                flow.clearDeliveryError?.();
                onEdit("");
              }}
            />
          )}
        </div>
      </div>

      {alertMessage ? (
        <p id={messageId} className="danger text-xs leading-relaxed" role="alert">{alertMessage}</p>
      ) : note ? (
        <p id={messageId} className="xy-otp-status" role="status">{note}</p>
      ) : null}

      {hasSent && !flow.expired && (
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
    </div>
  );
}
