import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { RefObject } from "react";

export interface AuthIdentityFieldsProps {
  register: boolean;
  stage: "password" | "login" | "reset" | "register";
  reset: boolean;
  email: string;
  formBusy: boolean;
  errorField?: string;
  errorId: string;
  emailField: RefObject<HTMLInputElement | null>;
  onEmailChange: (value: string) => void;
  onClearError: () => void;
}

export function AuthIdentityFields({
  register,
  stage,
  reset,
  email,
  formBusy,
  errorField,
  errorId,
  emailField,
  onEmailChange,
  onClearError,
}: AuthIdentityFieldsProps) {
  if (register) {
    return (
      <>
        <Label className="grid gap-1.5">邮箱
          <Input
            key="reg-email"
            ref={emailField}
            name="email"
            type="email"
            value={email}
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            enterKeyHint="next"
            spellCheck={false}
            onChange={(event) => { onEmailChange(event.target.value); onClearError(); }}
            maxLength={254}
            required
            disabled={formBusy}
            aria-invalid={errorField === "email" || undefined}
            aria-describedby={errorField === "email" ? errorId : undefined}
          />
        </Label>
        <Label className="grid gap-1.5">昵称（选填）
          <Input
            key="reg-email-display"
            name="displayName"
            autoComplete="nickname"
            enterKeyHint="next"
            placeholder="不填则默认使用邮箱前缀，登录后可自定义用户名"
            maxLength={40}
            disabled={formBusy}
            aria-invalid={errorField === "displayName" || undefined}
            aria-describedby={errorField === "displayName" ? errorId : undefined}
            onChange={onClearError}
          />
        </Label>
      </>
    );
  }
  return (
    <>
      <Label className="grid gap-1.5">邮箱
        <Input
          key="login-email"
          ref={emailField}
          name="email"
          type="email"
          value={email}
          autoComplete={stage === "password" ? "username" : "email"}
          autoCapitalize="none"
          autoCorrect="off"
          enterKeyHint="next"
          spellCheck={false}
          onChange={(event) => { onEmailChange(event.target.value); onClearError(); }}
          maxLength={254}
          required
          disabled={formBusy}
          aria-invalid={errorField === "email" || undefined}
          aria-describedby={errorField === "email" ? errorId : undefined}
        />
      </Label>
      {reset && (
        <p className="help">
          请输入已绑定并验证的邮箱以接收重置验证码。
        </p>
      )}
    </>
  );
}
