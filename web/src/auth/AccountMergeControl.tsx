import { useId, useRef, useState, type FormEvent } from "react";
import { ApiError, authenticateAccount, completeEmailAuth, confirmAccountMerge, previewAccountMerge, setSession } from "../api";
import { GlassFormDialog } from "../components/GlassFormDialog";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { TabNavigation } from "../components/ui/tab-navigation";
import { Icon } from "../design/icons";
import type { Session } from "../types";
import { EmailCodeField } from "./EmailCodeField";
import { oauthProviders } from "./oauthProviders";
import { PasswordInput } from "./PasswordInput";
import { emailAuthFailure, useEmailAuthFlow, validEmailCode } from "./useEmailAuth";

type Preview = Awaited<ReturnType<typeof previewAccountMerge>>;

export function AccountMergeControl({
  generation,
  disabled,
  emailOtpEnabled = true,
}: {
  generation: number;
  disabled: boolean;
  emailOtpEnabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setOpen(true)}>
        关联已有邮箱账号
      </Button>
      {open && <AccountMergeDialog generation={generation} emailOtpEnabled={emailOtpEnabled} onClose={() => setOpen(false)} />}
    </>
  );
}

function AccountMergeDialog({
  generation,
  emailOtpEnabled,
  onClose,
}: {
  generation: number;
  emailOtpEnabled: boolean;
  onClose: () => void;
}) {
  const id = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const [method, setMethod] = useState<"password" | "login">("password");
  const [email, setEmail] = useState("");
  const address = email.trim().toLowerCase();
  const [verified, setVerified] = useState<{ session: Session; preview: Preview } | null>(null);
  const [error, setError] = useState("");
  const effectiveMethod = emailOtpEnabled ? method : "password";
  const flow = useEmailAuthFlow(effectiveMethod, address, generation);
  const busy = flow.pending !== null;

  function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const code = String(fields.get("code") ?? "");
    if (effectiveMethod === "login" && !validEmailCode(code)) {
      setError("请输入原账号邮箱收到的 6 位验证码。");
      return;
    }
    const password = String(fields.get("password") ?? "");
    setError("");
    void flow.run("submitting", async (signal) => {
      const session = effectiveMethod === "password"
        ? await authenticateAccount("login", { email: address, password }, signal)
        : await completeEmailAuth({ purpose: "login", email: address, code }, signal);
      const preview = await previewAccountMerge(session.accessToken, signal);
      return { session, preview };
    }, setVerified, (failure) => setError(failure instanceof ApiError && failure.status === 401
      ? "无法验证原账号或当前登录已失效，请核对后重试。" : emailAuthFailure(failure)));
  }

  function confirm() {
    if (!verified || busy) return;
    setError("");
    void flow.run("submitting",
      (signal) => confirmAccountMerge(verified.session.accessToken, verified.preview.confirmation, signal),
      () => {
        setSession(verified.session);
        onClose();
      },
      (failure) => {
        setError(emailAuthFailure(failure));
        if (failure instanceof ApiError && failure.code === "ACCOUNT_MERGE_PREVIEW_CHANGED") setVerified(null);
      });
  }

  function close() {
    flow.cancel();
    onClose();
  }

  function changeMethod(value: "password" | "login") {
    setMethod(value);
    setError("");
  }

  return (
    <GlassFormDialog className="auth-modal" titleId={id} onClose={close}>
      <Button type="button" variant="ghost" size="icon-sm" className="absolute top-3.5 right-3.5 z-10 rounded-full text-xy-text-muted hover:text-xy-text" onClick={close} aria-label="关闭关联已有邮箱账号">
        <Icon name="close" size={16} />
      </Button>
      <h2 id={id}>关联已有邮箱账号</h2>
      {verified ? (
        <div className="grid gap-3" aria-busy={busy}>
          <p className="help break-all">保留账号 {verified.preview.email}</p>
          <dl className="grid gap-1 text-sm">
            <dt>迁入的第三方登录方式</dt>
            <dd>{verified.preview.providers.map((provider) => oauthProviders[provider].name).join("、")}</dd>
            <dt>迁入的云档案</dt>
            <dd>{verified.preview.archives} 份云档案</dd>
          </dl>
          {verified.preview.sourceEmail && <p className="help break-all">合并后请使用保留账号的邮箱或已关联的第三方方式登录。</p>}
          <p className="help">确认后会切换到保留的账号。</p>
          {error && <p className="danger" role="alert">{error}</p>}
          <Button type="button" disabled={busy} onClick={confirm}>{busy ? "正在合并…" : "确认合并"}</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={close}>取消</Button>
        </div>
      ) : (
        <div className="grid gap-3">
          <p className="help">验证原账号后，可先核对登录方式和云档案的合并范围。</p>
          {emailOtpEnabled && (
            <TabNavigation aria-label="原账号验证方式" value={effectiveMethod} onValueChange={changeMethod} items={[
              { value: "password", label: "原密码", disabled: busy },
              { value: "login", label: "邮箱验证码", disabled: busy },
            ]} />
          )}
          <form className="grid gap-3" onSubmit={verify} aria-busy={busy}>
            <Label className="grid gap-1.5">原账号邮箱
              <Input ref={emailRef} name="email" type="email" value={email} autoComplete="email" autoCapitalize="none" autoCorrect="off"
                enterKeyHint="next" spellCheck={false} maxLength={254} required disabled={busy}
                onChange={(event) => { setEmail(event.target.value); setError(""); }} />
            </Label>
            {effectiveMethod === "password" ? (
              <PasswordInput
                label="原账号密码"
                name="password"
                autoComplete="current-password"
                enterKeyHint="done"
                required
                disabled={busy}
              />
            ) : (
              <EmailCodeField flow={flow} disabled={busy} recipientKey={address}
                onSend={(focusCode) => { if (emailRef.current?.reportValidity()) flow.send(focusCode); }}
                onEdit={() => setError("")} />
            )}
            {error && <p className="danger" role="alert">{error}</p>}
            <Button type="submit" disabled={busy}>{busy ? "正在验证…" : "验证并预览合并"}</Button>
          </form>
          <Button type="button" variant="outline" disabled={busy} onClick={close}>取消</Button>
        </div>
      )}
    </GlassFormDialog>
  );
}
