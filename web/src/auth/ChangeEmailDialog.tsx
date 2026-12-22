import { useId, useMemo, useRef, useState } from "react";
import { ApiError, completeAccountEmailChange, setSession } from "../api";
import { GlassFormDialog } from "../components/GlassFormDialog";
import { createChangeEmailFormSchema, emailSchema } from "../components/shared/form/schemas";
import { focusFirstInvalidField, useAppForm, validateWithSchema } from "../components/shared/form/xuanyuForm";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Icon } from "../design/icons";
import { EmailCodeField } from "./EmailCodeField";
import { PasswordInput } from "./PasswordInput";
import { emailAuthFailure, useEmailAuthFlow } from "./useEmailAuth";

export function ChangeEmailDialog({
  generation,
  currentEmail,
  hasPassword,
  disabled,
  onClose,
  onCompleted,
}: {
  generation: number;
  currentEmail: string;
  hasPassword: boolean;
  disabled: boolean;
  onClose: () => void;
  onCompleted: (message: string) => void;
}) {
  const [nextEmail, setNextEmail] = useState("");
  const [error, setError] = useState<{ field?: "email" | "password" | "code"; message: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const normalizedNext = nextEmail.trim().toLowerCase();
  const flow = useEmailAuthFlow("change-email", normalizedNext, generation);
  const id = useId();
  const titleId = `${id}-title`;
  const errorId = `${id}-error`;
  const formBusy = disabled || flow.pending !== null;
  const isBinding = !currentEmail;

  const submitSchema = useMemo(
    () => createChangeEmailFormSchema(currentEmail, hasPassword),
    [currentEmail, hasPassword],
  );

  const form = useAppForm({
    defaultValues: { password: "", email: "", code: "" },
    onSubmit: async () => {
      if (formBusy || !formRef.current) return;
      const fields = new FormData(formRef.current);
      const email = String(fields.get("email") ?? "")
        .trim()
        .toLowerCase();
      const code = String(fields.get("code") ?? "");
      const password = String(fields.get("password") ?? "");
      const check = validateWithSchema(submitSchema, { email, code, password });
      if (!check.ok) {
        const field = check.firstField as "email" | "password" | "code" | undefined;
        setError({ field, message: check.firstMessage });
        focusFirstInvalidField(formRef.current, field ? [field] : undefined);
        return;
      }
      setError(null);
      await flow.run(
        "submitting",
        (signal) => completeAccountEmailChange(check.output.email, check.output.code, signal),
        (nextSession) => {
          setSession(nextSession);
          onCompleted(
            isBinding ? "邮箱已绑定成功，现在支持邮箱验证码登录与密码找回。" : "绑定邮箱已更换，原邮箱将收到安全提醒。",
          );
        },
        (failure) => {
          if (failure instanceof ApiError && failure.code === "EMAIL_CODE_INVALID") {
            setError({ field: "code", message: emailAuthFailure(failure) });
            return;
          }
          setError({ message: emailAuthFailure(failure) });
        },
      );
    },
  });

  function close() {
    flow.cancel();
    onClose();
  }

  function handleSendCode(focusCode: () => void) {
    if (formBusy) return;
    const emailCheck = validateWithSchema(emailSchema, normalizedNext);
    if (!emailCheck.ok) {
      setError({ field: "email", message: isBinding ? "请输入有效的邮箱地址。" : "请输入有效的新邮箱地址。" });
      emailInput.current?.focus();
      return;
    }
    if (currentEmail && emailCheck.output === currentEmail.toLowerCase()) {
      setError({ field: "email", message: "新邮箱不能与当前绑定邮箱相同。" });
      emailInput.current?.focus();
      return;
    }
    const password = passwordInput.current?.value ?? "";
    if (hasPassword && !password) {
      setError({ field: "password", message: "请先输入当前账号密码。" });
      passwordInput.current?.focus();
      return;
    }
    setError(null);
    flow.send(focusCode, {
      ...(hasPassword ? { password } : {}),
      onInvalid: () => setError({ field: "password", message: "当前账号密码不正确，请重试。" }),
    });
  }

  return (
    <GlassFormDialog className="auth-modal" titleId={titleId} onClose={close}>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="absolute top-3.5 right-3.5 z-10 rounded-full text-xy-text-muted hover:text-xy-text"
        onClick={close}
        aria-label={isBinding ? "关闭绑定邮箱" : "关闭换绑邮箱"}
      >
        <Icon name="close" size={16} />
      </Button>
      <h2 id={titleId}>{isBinding ? "绑定邮箱" : "更换绑定邮箱"}</h2>
      <p className="help mb-3">
        {isBinding
          ? "绑定后可用于验证码登录、找回密码及接收安全提醒。"
          : `当前邮箱为 ${currentEmail}。换绑后原邮箱会收到安全变更提醒，其他设备登录会话将自动退出。`}
      </p>
      <form
        ref={formRef}
        noValidate
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
        aria-busy={formBusy}
      >
        {hasPassword && (
          <PasswordInput
            ref={passwordInput}
            label="当前账号密码"
            name="password"
            autoComplete="current-password"
            enterKeyHint="next"
            required
            disabled={formBusy}
            aria-invalid={error?.field === "password" || undefined}
            aria-describedby={error?.field === "password" ? errorId : undefined}
            onChange={(event) => {
              form.setFieldValue("password", event.target.value);
              setError(null);
            }}
          />
        )}
        <Label className="grid gap-1.5">
          {isBinding ? "邮箱地址" : "新邮箱地址"}
          <Input
            ref={emailInput}
            name="email"
            type="email"
            value={nextEmail}
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            enterKeyHint="next"
            spellCheck={false}
            maxLength={254}
            required
            disabled={formBusy}
            aria-invalid={error?.field === "email" || undefined}
            aria-describedby={error?.field === "email" ? errorId : undefined}
            onChange={(event) => {
              setNextEmail(event.target.value);
              form.setFieldValue("email", event.target.value);
              setError(null);
            }}
          />
        </Label>
        <EmailCodeField
          recipientKey={`change-email:${normalizedNext}`}
          flow={flow}
          disabled={formBusy}
          error={error?.field === "code" ? error.message : undefined}
          onSend={handleSendCode}
          onEdit={() => setError(null)}
        />
        {error && error.field !== "code" && (
          <p id={errorId} className="danger" role="alert">
            {error.message}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={formBusy}>
          {flow.pending === "submitting"
            ? isBinding
              ? "正在绑定…"
              : "正在换绑…"
            : isBinding
              ? "确认绑定邮箱"
              : "确认更换邮箱"}
        </Button>
      </form>
    </GlassFormDialog>
  );
}
