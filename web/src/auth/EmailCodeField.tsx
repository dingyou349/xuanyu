import { ChevronDown } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "../components/ui/button";
import { Label } from "../components/ui/label";
import { OtpCodeInput } from "./OtpCodeInput";
import type { useEmailAuthFlow } from "./useEmailAuth";
import "./auth-surface.css";

export function RegistrationEmailGuide({ onLogin, disabled, providerName }: {
  onLogin: () => void;
  disabled: boolean;
  providerName?: string;
}) {
  return (
    <div className="grid gap-1">
      <p className="help">注册验证码只发送给尚未注册的邮箱。</p>
      {providerName && <p className="help">登录后可在「档案」中绑定 {providerName}。</p>}
      <Button type="button" variant="link" size="sm" className="justify-self-start px-0" disabled={disabled} onClick={onLogin}>
        已有账号？去登录
      </Button>
    </div>
  );
}

export function EmailCodeField({ flow, disabled, error, recipientKey, onSend, onEdit }: {
  flow: Pick<ReturnType<typeof useEmailAuthFlow>, "pending" | "resendSeconds" | "expired" | "delivery"> & { clearDeliveryError?: () => void };
  disabled: boolean;
  error?: string;
  recipientKey?: string;
  onSend: (focusCode: () => void) => void;
  onEdit: () => void;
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
    ? (flow.expired ? "验证码已过期，请重新发送。" : flow.delivery?.note)
    : undefined;
  const hasSent = Boolean(flow.delivery?.expiresAt || flow.delivery?.note);
  const revealed = manualReveal || hasSent || flow.resendSeconds > 0 || Boolean(error) || code.length > 0;
  const sendLabel = sending
    ? "正在发送…"
    : flow.resendSeconds > 0
      ? `${flow.resendSeconds} 秒后重发`
      : flow.delivery?.expiresAt
        ? "重新发送验证码"
        : "发送验证码";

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
        <Label htmlFor={revealed ? id : undefined} className="m-0">邮箱验证码</Label>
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
          <span>点击「发送验证码」后将展开 6 位验证码输入框</span>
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
              name="code"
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
                onEdit();
              }}
              onClear={() => {
                flow.clearDeliveryError?.();
                onEdit();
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
    </div>
  );
}
