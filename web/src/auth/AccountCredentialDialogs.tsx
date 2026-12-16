import { useId, useState, type FormEvent } from "react";
import {
  ApiError,
  changeAccountPassword,
  completeAccountPasswordSetup,
  getSession,
  setSession,
  updateAccountUsername,
} from "../api";
import { GlassFormDialog } from "../components/GlassFormDialog";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Icon } from "../design/icons";
import { EmailCodeField } from "./EmailCodeField";
import { PasswordInput } from "./PasswordInput";
import { PasswordStrengthMeter } from "./PasswordStrengthMeter";
import {
  emailAuthFailure,
  useEmailAuthFlow,
  validateNewPassword,
  validEmailCode,
  validUsername,
} from "./useEmailAuth";

export function UsernameDialog({
  generation,
  currentUsername,
  hasPassword,
  disabled,
  onClose,
  onCompleted,
}: {
  generation: number;
  currentUsername: string;
  hasPassword: boolean | undefined;
  disabled: boolean;
  onClose: () => void;
  onCompleted: (message: string) => void;
}) {
  const [nextUsername, setNextUsername] = useState(currentUsername);
  const [error, setError] = useState<{ field?: "username" | "currentPassword"; message: string } | null>(null);
  const needsPassword = Boolean(currentUsername) && hasPassword === true;
  const flow = useEmailAuthFlow("username", nextUsername.trim().toLowerCase(), generation);
  const id = useId();
  const titleId = `${id}-title`;
  const errorId = `${id}-error`;
  const formBusy = disabled || flow.pending !== null;

  function close() {
    flow.cancel();
    onClose();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formBusy) return;
    const fields = new FormData(event.currentTarget);
    const username = String(fields.get("username") ?? "").trim().toLowerCase();
    const currentPassword = String(fields.get("currentPassword") ?? "");

    if (!validUsername(username)) {
      setError({ field: "username", message: "用户名需为 3–24 位字母、数字、下划线或连字符，且以字母或数字开头。" });
      return;
    }
    if (currentUsername && username === currentUsername.toLowerCase()) {
      setError({ field: "username", message: "新用户名不能与当前用户名相同。" });
      return;
    }
    if (needsPassword && !currentPassword) {
      setError({ field: "currentPassword", message: "请输入当前账号密码以确认修改。" });
      return;
    }
    setError(null);
    void flow.run(
      "submitting",
      (signal) => updateAccountUsername(username, needsPassword ? currentPassword : undefined, signal),
      (updatedUser) => {
        const current = getSession();
        if (current && current.user.id === updatedUser.id) {
          setSession({ ...current, user: updatedUser });
        }
        if (currentUsername) {
          onCompleted(`用户名已修改为 @${updatedUser.username}。`);
          return;
        }
        onCompleted(`自定义用户名 @${updatedUser.username} 已保存。`);
      },
      (failure) => {
        if (failure instanceof ApiError && failure.code === "CURRENT_PASSWORD_INVALID") {
          setError({ field: "currentPassword", message: "当前账号密码不正确，请重试。" });
          return;
        }
        if (
          failure instanceof ApiError &&
          (failure.code === "USERNAME_EXISTS" || failure.code === "USERNAME_RESERVED" || failure.code === "USERNAME_UNCHANGED")
        ) {
          setError({ field: "username", message: emailAuthFailure(failure) });
          return;
        }
        setError({ message: emailAuthFailure(failure) });
      },
    );
  }

  return (
    <GlassFormDialog className="auth-modal" titleId={titleId} onClose={close}>
      <Button type="button" variant="ghost" size="icon-sm" className="absolute top-3.5 right-3.5 z-10 rounded-full text-xy-text-muted hover:text-xy-text" onClick={close} aria-label="关闭用户名设置">
        <Icon name="close" size={16} />
      </Button>
      <h2 id={titleId}>{currentUsername ? "修改用户名" : "设置用户名"}</h2>
      <p className="help mb-3">
        {currentUsername
          ? `当前自定义用户名为 @${currentUsername}。修改后旧用户名将释放，账号登录仍使用邮箱或已绑定的第三方账号。`
          : "设置专属的自定义用户名，用于个人展示与身份识别；账号登录仍使用邮箱或已绑定的第三方账号。"}
      </p>
      <form className="grid gap-3" onSubmit={submit} aria-busy={formBusy}>
        <Label className="grid gap-1.5">
          {currentUsername ? "新用户名" : "用户名"}
          <Input
            name="username"
            type="text"
            value={nextUsername}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            enterKeyHint={needsPassword ? "next" : "done"}
            spellCheck={false}
            placeholder="3–24 位字母、数字、_ 或 -"
            maxLength={24}
            required
            disabled={formBusy}
            aria-invalid={error?.field === "username" || undefined}
            onChange={(event) => {
              setNextUsername(event.target.value);
              setError(null);
            }}
          />
        </Label>
        <p className="help">3–24 位，以字母或数字开头，支持字母、数字、下划线（_）和连字符（-），不区分大小写。</p>
        {needsPassword && (
          <PasswordInput
            label="当前账号密码"
            name="currentPassword"
            autoComplete="current-password"
            enterKeyHint="done"
            required
            disabled={formBusy}
            aria-invalid={error?.field === "currentPassword" || undefined}
            onChange={() => setError(null)}
          />
        )}
        {error && (
          <p id={errorId} className="danger" role="alert">
            {error.message}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={formBusy}>
          {flow.pending === "submitting" ? "正在保存…" : currentUsername ? "确认修改用户名" : "确认设置用户名"}
        </Button>
      </form>
    </GlassFormDialog>
  );
}

export function PasswordSecurityDialog({
  generation,
  email,
  username,
  hasPassword,
  disabled,
  onClose,
  onCompleted,
}: {
  generation: number;
  email: string;
  username: string;
  hasPassword: boolean;
  disabled: boolean;
  onClose: () => void;
  onCompleted: (message: string) => void;
}) {
  const flow = useEmailAuthFlow(hasPassword ? "password" : "set-password", email, generation);
  const [showPassword, setShowPassword] = useState(false);
  const [newPasswordDraft, setNewPasswordDraft] = useState("");
  const [error, setError] = useState<{ field?: "currentPassword" | "password" | "confirmation" | "code"; message: string } | null>(null);
  const id = useId();
  const titleId = `${id}-title`;
  const errorId = `${id}-error`;
  const formBusy = disabled || flow.pending !== null;

  function close() {
    flow.cancel();
    onClose();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formBusy) return;
    const fields = new FormData(event.currentTarget);
    const currentPassword = String(fields.get("currentPassword") ?? "");
    const code = String(fields.get("code") ?? "");
    const password = String(fields.get("password") ?? "");
    const confirmation = String(fields.get("confirmation") ?? "");

    if (hasPassword && !currentPassword) {
      setError({ field: "currentPassword", message: "请输入当前账号密码。" });
      return;
    }
    if (!hasPassword && !validEmailCode(code)) {
      setError({ field: "code", message: "请输入 6 位邮箱验证码。" });
      return;
    }
    const passwordProblem = validateNewPassword(password);
    if (passwordProblem) {
      setError({ field: "password", message: passwordProblem });
      return;
    }
    if (password !== confirmation) {
      setError({ field: "confirmation", message: "两次输入的密码不一致。" });
      return;
    }
    if (hasPassword && currentPassword === password) {
      setError({ field: "password", message: "新密码不能与当前密码相同。" });
      return;
    }
    setError(null);
    void flow.run(
      "submitting",
      (signal) =>
        hasPassword
          ? changeAccountPassword(currentPassword, password, signal)
          : completeAccountPasswordSetup(code, password, signal),
      (nextSession) => {
        setSession(nextSession);
        onCompleted(
          hasPassword
            ? "密码已更新，其他设备会话已退出。"
            : username
              ? "密码已设置，现在可用邮箱或用户名登录。"
              : "密码已设置，现在可用邮箱和密码登录。",
        );
      },
      (failure) => {
        if (failure instanceof ApiError && failure.code === "CURRENT_PASSWORD_INVALID") {
          setError({ field: "currentPassword", message: "当前账号密码不正确，请重试。" });
          return;
        }
        if (failure instanceof ApiError && failure.code === "PASSWORD_TOO_WEAK") {
          setError({ field: "password", message: emailAuthFailure(failure) });
          return;
        }
        if (failure instanceof ApiError && failure.code === "EMAIL_CODE_INVALID") {
          setError({ field: "code", message: emailAuthFailure(failure) });
          return;
        }
        setError({ message: emailAuthFailure(failure) });
      },
    );
  }

  return (
    <GlassFormDialog className="auth-modal" titleId={titleId} onClose={close}>
      <Button type="button" variant="ghost" size="icon-sm" className="absolute top-3.5 right-3.5 z-10 rounded-full text-xy-text-muted hover:text-xy-text" onClick={close} aria-label="关闭密码设置">
        <Icon name="close" size={16} />
      </Button>
      <h2 id={titleId}>{hasPassword ? "修改登录密码" : "设置登录密码"}</h2>
      <p className="help mb-3">
        {hasPassword
          ? "验证当前密码后即可更新密码。更新后本设备自动保持登录，其他设备将自动退出。"
          : `向已验证邮箱 ${email} 发送 6 位验证码后，即可为当前账号设置密码。`}
      </p>
      <form className="grid gap-3" onSubmit={submit} aria-busy={formBusy}>
        {hasPassword ? (
          <PasswordInput
            label="当前密码"
            name="currentPassword"
            showPassword={showPassword}
            hideToggle
            autoComplete="current-password"
            enterKeyHint="next"
            required
            disabled={formBusy}
            aria-invalid={error?.field === "currentPassword" || undefined}
            onChange={() => setError(null)}
          />
        ) : (
          <EmailCodeField
            recipientKey={`set-password:${email}`}
            flow={flow}
            disabled={formBusy}
            error={error?.field === "code" ? error.message : undefined}
            onSend={(focusCode) => {
              setError(null);
              flow.send(focusCode);
            }}
            onEdit={() => setError(null)}
          />
        )}
        <PasswordInput
          label={hasPassword ? "新密码" : "设置密码"}
          name="password"
          showPassword={showPassword}
          onToggleShowPassword={() => setShowPassword((value) => !value)}
          autoComplete="new-password"
          enterKeyHint="next"
          required
          disabled={formBusy}
          aria-invalid={error?.field === "password" || undefined}
          onChange={(event) => {
            setNewPasswordDraft(event.target.value);
            setError(null);
          }}
        />
        <PasswordStrengthMeter password={newPasswordDraft} />
        <PasswordInput
          label="确认新密码"
          name="confirmation"
          showPassword={showPassword}
          hideToggle
          autoComplete="new-password"
          enterKeyHint="done"
          required
          disabled={formBusy}
          aria-invalid={error?.field === "confirmation" || undefined}
          onChange={() => setError(null)}
        />
        <p className="help">密码至少 8 位，需包含字母与数字或符号中的两种。</p>
        {error && error.field !== "code" && (
          <p id={errorId} className="danger" role="alert">
            {error.message}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={formBusy}>
          {flow.pending === "submitting" ? "正在保存…" : hasPassword ? "确认修改密码" : "确认设置密码"}
        </Button>
      </form>
    </GlassFormDialog>
  );
}
