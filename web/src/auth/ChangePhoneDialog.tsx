import { useId, useMemo, useRef, useState } from "react";
import { ApiError, completeSmsAuth, setSession } from "../api";
import { GlassFormDialog } from "../components/GlassFormDialog";
import { cnPhoneSchema, createChangePhoneFormSchema } from "../components/shared/form/schemas";
import { focusFirstInvalidField, useAppForm, validateWithSchema } from "../components/shared/form/xuanyuForm";
import { Button } from "../components/ui/button";
import { Icon } from "../design/icons";
import { PasswordInput } from "./PasswordInput";
import { SmsCodeField, SmsPhoneInput } from "./SmsLoginFields";
import { smsAuthFailure, useSmsAuthFlow } from "./useSmsAuth";

export function ChangePhoneDialog({
  generation,
  currentPhone,
  hasPassword,
  disabled,
  onClose,
  onCompleted,
}: {
  generation: number;
  currentPhone: string;
  hasPassword: boolean;
  disabled: boolean;
  onClose: () => void;
  onCompleted: (message: string) => void;
}) {
  const isBinding = !currentPhone;
  const purpose = isBinding ? "bind-phone" : "change-phone";
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<{ field?: "phone" | "password" | "code"; message: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const phoneInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const lastAutoSubmitted = useRef<string | null>(null);
  const flow = useSmsAuthFlow(purpose, phone, generation);
  const id = useId();
  const titleId = `${id}-title`;
  const errorId = `${id}-error`;
  const formBusy = disabled || flow.pending !== null;
  const requirePassword = !isBinding && hasPassword;

  const submitSchema = useMemo(() => createChangePhoneFormSchema(requirePassword), [requirePassword]);

  function submitCode(code: string) {
    if (formBusy) return;
    const password = passwordInput.current?.value ?? "";
    const check = validateWithSchema(submitSchema, { phone, code, password });
    if (!check.ok) {
      const field = check.firstField as "phone" | "password" | "code" | undefined;
      setError({ field, message: check.firstMessage });
      focusFirstInvalidField(formRef.current, field ? [field === "code" ? "smsCode" : field] : undefined);
      return;
    }
    setError(null);
    void flow.run(
      "submitting",
      (signal) => completeSmsAuth({ purpose, phone: check.output.phone, code: check.output.code }, signal),
      (nextSession) => {
        setSession(nextSession);
        onCompleted(
          isBinding
            ? "手机号已绑定成功，后续可直接使用短信验证码快捷登录。"
            : "绑定手机号已更换，其他设备登录会话已自动退出。",
        );
      },
      (failure) => {
        if (
          failure instanceof ApiError &&
          (failure.code === "SMS_CODE_INVALID" || failure.code === "SMS_CODE_LOCKED")
        ) {
          setError({ field: "code", message: smsAuthFailure(failure) });
          return;
        }
        setError({ message: smsAuthFailure(failure) });
      },
    );
  }

  const form = useAppForm({
    defaultValues: { password: "", phone: "", code: "" },
    onSubmit: () => {
      if (!formRef.current) return;
      const fields = new FormData(formRef.current);
      submitCode(String(fields.get("smsCode") ?? ""));
    },
  });

  function close() {
    flow.cancel();
    onClose();
  }

  function handleSendCode(focusCode: () => void) {
    if (formBusy) return;
    const phoneCheck = validateWithSchema(cnPhoneSchema, phone);
    if (!phoneCheck.ok) {
      setError({ field: "phone", message: phoneCheck.firstMessage });
      phoneInput.current?.focus();
      return;
    }
    const password = passwordInput.current?.value ?? "";
    if (requirePassword && !password) {
      setError({ field: "password", message: "请先输入当前账号密码。" });
      passwordInput.current?.focus();
      return;
    }
    setError(null);
    lastAutoSubmitted.current = null;
    flow.send(focusCode, {
      ...(requirePassword ? { password } : {}),
      onInvalidPassword: () => setError({ field: "password", message: "当前账号密码不正确，请重试。" }),
    });
  }

  function handleCodeComplete(digits: string) {
    if (formBusy || !validateWithSchema(cnPhoneSchema, phone).ok) return;
    const key = `${phone}:${digits}`;
    if (lastAutoSubmitted.current === key) return;
    lastAutoSubmitted.current = key;
    submitCode(digits);
  }

  return (
    <GlassFormDialog className="auth-modal" titleId={titleId} onClose={close}>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="absolute top-3.5 right-3.5 z-10 rounded-full text-xy-text-muted hover:text-xy-text"
        onClick={close}
        aria-label={isBinding ? "关闭绑定手机号" : "关闭更换手机号"}
      >
        <Icon name="close" size={16} />
      </Button>
      <h2 id={titleId}>{isBinding ? "绑定手机号" : "更换手机号"}</h2>
      <p className="help mb-3">
        {isBinding
          ? "绑定中国大陆手机号后，你可随时通过短信验证码一键登录当前账号。"
          : `当前已绑定手机号 ${currentPhone}。更换后其他已登录设备将自动退出，请确保新手机号可正常接收短信。`}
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
        {requirePassword && (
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
        <SmsPhoneInput
          label={isBinding ? "手机号" : "新手机号"}
          value={phone}
          disabled={formBusy}
          invalid={error?.field === "phone"}
          describedBy={error?.field === "phone" ? errorId : undefined}
          inputRef={phoneInput}
          onChange={(digits) => {
            setPhone(digits);
            form.setFieldValue("phone", digits);
            lastAutoSubmitted.current = null;
            setError(null);
          }}
        />
        <SmsCodeField
          recipientKey={`${purpose}:${phone}`}
          flow={flow}
          disabled={formBusy}
          error={error?.field === "code" ? error.message : undefined}
          onSend={handleSendCode}
          onEdit={(digits) => {
            form.setFieldValue("code", digits);
            if (digits.length < 6) lastAutoSubmitted.current = null;
            setError(null);
          }}
          onComplete={handleCodeComplete}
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
              : "正在更换…"
            : isBinding
              ? "确认绑定手机号"
              : "确认更换手机号"}
        </Button>
      </form>
    </GlassFormDialog>
  );
}
