import { useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import type { useEmailAuthFlow } from "./useEmailAuth";

export function RegistrationEmailGuide({ onLogin, disabled, providerName }: {
  onLogin: () => void;
  disabled: boolean;
  providerName?: string;
}) {
  return (
    <div className="grid gap-1">
      <p className="help">注册验证码只发送给尚未注册的邮箱。</p>
      {providerName && <p className="help">登录后可在「我的」绑定 {providerName}。</p>}
      <Button type="button" variant="link" size="sm" className="justify-self-start px-0" disabled={disabled} onClick={onLogin}>
        已有账号？去登录
      </Button>
    </div>
  );
}

export function EmailCodeField({ flow, disabled, error, recipientKey, onSend, onEdit }: {
  flow: Pick<ReturnType<typeof useEmailAuthFlow>, "pending" | "resendSeconds" | "expired" | "delivery">;
  disabled: boolean;
  error?: string;
  recipientKey?: string;
  onSend: (focusCode: () => void) => void;
  onEdit: () => void;
}) {
  const [code, setCode] = useState("");
  const id = useId();
  const messageId = `${id}-message`;
  const input = useRef<HTMLInputElement>(null);
  const focusAfterSend = useRef(false);
  useLayoutEffect(() => {
    setCode("");
    focusAfterSend.current = false;
  }, [recipientKey]);
  useLayoutEffect(() => {
    if (!disabled && (focusAfterSend.current || error)) {
      input.current?.focus();
      focusAfterSend.current = false;
    }
  }, [disabled, error]);

  const sending = flow.pending === "sending";
  const note = flow.expired ? "验证码已过期，请重新发送。" : flow.delivery?.note;
  const sendLabel = sending ? "正在发送…" : flow.resendSeconds > 0 ? `${flow.resendSeconds} 秒后重发` :
    flow.delivery?.expiresAt ? "重新发送验证码" : "发送验证码";

  return (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={id}>邮箱验证码</Label>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-stretch gap-2">
        <Input ref={input} id={id} name="code" type="text" inputMode="numeric" autoComplete="one-time-code"
          spellCheck={false} value={code} required disabled={disabled} aria-invalid={Boolean(error) || undefined}
          aria-describedby={error || note ? messageId : undefined} onChange={(event) => {
            setCode(event.target.value.replace(/[^0-9]/g, "").slice(0, 6));
            onEdit();
          }} />
        <Button type="button" variant="outline" size="sm" className="h-full tabular-nums" disabled={disabled || flow.resendSeconds > 0}
          onClick={() => onSend(() => { focusAfterSend.current = true; })}>
          {sendLabel}
        </Button>
      </div>
      {error
        ? <p id={messageId} className="danger" role="alert">{error}</p>
        : note && <p id={messageId} className="text-xs text-xy-text-secondary" role="status">{note}</p>}
    </div>
  );
}
