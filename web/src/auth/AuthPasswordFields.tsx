import { PasswordInput } from "./PasswordInput";
import { PasswordStrengthMeter } from "./PasswordStrengthMeter";

export function AuthPasswordFields({
  reset,
  newPassword,
  showPassword,
  passwordDraft,
  formBusy,
  errorField,
  errorId,
  passwordHelpId,
  onToggleShowPassword,
  onPasswordChange,
  onClearError,
}: {
  reset: boolean;
  newPassword: boolean;
  showPassword: boolean;
  passwordDraft: string;
  formBusy: boolean;
  errorField?: string;
  errorId: string;
  passwordHelpId: string;
  onToggleShowPassword: () => void;
  onPasswordChange: (value: string) => void;
  onClearError: () => void;
}) {
  const passwordMessage = errorField === "password" ? errorId : newPassword ? passwordHelpId : undefined;
  return (
    <>
      <PasswordInput
        label={reset ? "新密码" : "密码"}
        name="password"
        showPassword={showPassword}
        onToggleShowPassword={onToggleShowPassword}
        autoComplete={newPassword ? "new-password" : "current-password"}
        enterKeyHint={newPassword ? "next" : "done"}
        aria-describedby={passwordMessage}
        aria-invalid={errorField === "password" || undefined}
        required
        disabled={formBusy}
        onChange={(event) => {
          if (newPassword) onPasswordChange(event.target.value);
          onClearError();
        }}
      />
      {newPassword && <PasswordStrengthMeter password={passwordDraft} />}
      {newPassword && (
        <>
          <PasswordInput
            label={reset ? "确认新密码" : "确认密码"}
            name="confirmation"
            showPassword={showPassword}
            hideToggle
            autoComplete="new-password"
            enterKeyHint="done"
            required
            disabled={formBusy}
            onChange={onClearError}
            aria-invalid={errorField === "confirmation" || undefined}
            aria-describedby={errorField === "confirmation" ? errorId : undefined}
          />
          <p id={passwordHelpId} className="help">密码至少 8 位，需包含字母与数字或符号中的两种。</p>
        </>
      )}
    </>
  );
}
