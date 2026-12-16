import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { getSession, type OAuthEmailProof } from "../api";
import { GlassFormDialog } from "../components/GlassFormDialog";
import { TurnstileWidget } from "../components/TurnstileWidget";
import { Icon } from "../design/icons";
import { useOAuth } from "./useOAuth";
import { oauthProviders, type OAuthProviderName } from "./oauthProviders";
import { consumeOAuthFlashNotice } from "./oauthReturnChannel";
import { PasswordInput } from "./PasswordInput";
import discordMark from "./discord-mark.svg";
import googleMark from "./google-mark.png";
import linuxdoMark from "./linuxdo-mark.svg";
import qqMark from "./qq-mark.png";
import { EmailCodeField, RegistrationEmailGuide } from "./EmailCodeField";
import { useEmailAuthFlow } from "./useEmailAuth";
import "./google-sign-in.css";

type OAuth = ReturnType<typeof useOAuth>;

export interface OAuthEmailRegistrationFlow {
  generation: number;
  stage: string;
  error?: string;
  emailCodeInvalid?: true;
  clearEmailError: () => void;
  finishRegistration: (proof: { emailRegistration: OAuthEmailProof }) => Promise<void> | void;
}

function GitHubMark() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 16 16" fill="currentColor" data-icon="inline-start">
      <path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656" />
    </svg>
  );
}

const providerMarks = { discord: discordMark, google: googleMark, linuxdo: linuxdoMark, qq: qqMark };

export function ProviderMark({ provider }: { provider: OAuthProviderName }) {
  const size = provider === "qq" ? 24 : 18;
  return provider === "github"
    ? <GitHubMark />
    : <img src={providerMarks[provider]} alt="" width={size} height={size} data-icon="inline-start" className="shrink-0 object-contain" />;
}

export function OAuthEmailRegistration({ oauth, providerName, turnstileSiteKey, onUseExistingAccount }: {
  oauth: OAuthEmailRegistrationFlow;
  providerName: string;
  turnstileSiteKey?: string;
  onUseExistingAccount: (email: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [localError, setLocalError] = useState<string | null>(null);
  const address = email.trim().toLowerCase();
  const field = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const flow = useEmailAuthFlow("register", address, oauth.generation);
  const verifying = oauth.stage === "verifying-email";
  const busy = flow.pending !== null || verifying;
  useLayoutEffect(() => { field.current?.focus(); }, []);

  function sendCode(focusCode: () => void) {
    if (busy || !field.current?.reportValidity()) return;
    if (turnstileSiteKey && !turnstileToken) {
      setLocalError("请先完成人机安全验证后再发送验证码。");
      return;
    }
    setLocalError(null);
    oauth.clearEmailError();
    const tokenForSend = turnstileToken ?? undefined;
    if (turnstileSiteKey) {
      setTurnstileToken(null);
      setTurnstileResetKey((v) => v + 1);
    }
    flow.send(focusCode, {
      turnstileToken: tokenForSend,
      onFailure: () => {
        if (turnstileSiteKey) {
          setTurnstileToken(null);
          setTurnstileResetKey((v) => v + 1);
        }
      },
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const code = String(new FormData(event.currentTarget).get("code") ?? "");
    void oauth.finishRegistration({ emailRegistration: { email: address, code } });
  }

  const displayError = localError || (!oauth.emailCodeInvalid ? oauth.error : undefined);

  return (
    <form className="grid gap-3" onSubmit={submit} aria-busy={busy}>
      <p className="help">
        未从 {providerName} 获取到已验证邮箱，请先验证常用邮箱以完成注册并绑定 {providerName}。
      </p>
      <Label className="grid gap-1.5">邮箱
        <Input ref={field} name="email" type="email" value={email} autoComplete="email" autoCapitalize="none" autoCorrect="off"
          spellCheck={false} maxLength={254} required disabled={busy} aria-describedby={displayError ? errorId : undefined}
          onChange={(event) => { setEmail(event.target.value); setLocalError(null); oauth.clearEmailError(); }} />
      </Label>
      <RegistrationEmailGuide disabled={busy} providerName={providerName} onLogin={() => onUseExistingAccount(address)} />
      {turnstileSiteKey && (
        <TurnstileWidget
          siteKey={turnstileSiteKey}
          action="auth_email_code"
          resetKey={turnstileResetKey}
          compactStatus
          onToken={(tok) => {
            setTurnstileToken(tok);
            if (tok) setLocalError(null);
          }}
        />
      )}
      <EmailCodeField recipientKey={address} flow={flow} disabled={busy}
        error={oauth.emailCodeInvalid ? oauth.error : undefined} onSend={sendCode} onEdit={oauth.clearEmailError} />
      {displayError && <p id={errorId} className="danger" role="alert">{displayError}</p>}
      <Button type="submit" variant="default" disabled={busy}>
        {verifying ? "正在验证…" : "验证邮箱并登录"}
      </Button>
    </form>
  );
}

function AuthorizationActions({ oauth, turnstileSiteKey, onCancel, onUseExistingAccount }: {
  oauth: OAuth;
  turnstileSiteKey?: string;
  onCancel: () => void;
  onUseExistingAccount?: (email: string) => void;
}) {
  const authorize = useRef<HTMLButtonElement>(null);
  const waiting = useRef<HTMLParagraphElement>(null);
  const providerName = oauth.provider ? oauthProviders[oauth.provider].name : "";
  const waitingMessage = `请在新打开的 ${providerName} 页面完成确认，完成后将自动继续。`;
  const needsEmail = oauth.stage === "email-verification" || oauth.stage === "verifying-email";
  useLayoutEffect(() => {
    if (oauth.stage === "ready") authorize.current?.focus();
    if (oauth.stage === "waiting") waiting.current?.focus();
  }, [oauth.stage]);

  return (
    <>
      {oauth.stage === "starting" && <p className="help" role="status">正在准备 {providerName} 授权…</p>}
      {oauth.stage === "waiting" && (
        <p className="help" ref={waiting} tabIndex={-1} role="status">
          {oauth.offline ? "网络暂不可用，连接恢复后会自动检查授权结果。" : waitingMessage}
        </p>
      )}
      {oauth.error && !needsEmail && <p className="danger" role="alert">{oauth.error}</p>}
      {(oauth.stage === "ready" || oauth.stage === "opening" || oauth.stage === "waiting") && (
        <Button ref={authorize} type="button" variant="outline" className="w-full" disabled={oauth.stage === "opening"}
          onClick={() => void oauth.openAuthorization()}>
          {oauth.stage === "waiting" ? "再次打开授权页" : oauth.stage === "opening" ? "正在打开浏览器…" : "重试打开授权页"}
        </Button>
      )}
      {needsEmail && onUseExistingAccount && (
        <OAuthEmailRegistration oauth={oauth} providerName={providerName} turnstileSiteKey={turnstileSiteKey} onUseExistingAccount={onUseExistingAccount} />
      )}
      {oauth.active && <Button type="button" variant="ghost" className="w-full" onClick={onCancel}>取消授权</Button>}
    </>
  );
}

export function OAuthSignIn({ oauth, disabled, turnstileSiteKey, onStart, onUseExistingAccount }: {
  oauth: OAuth;
  disabled: boolean;
  turnstileSiteKey?: string;
  onStart: (provider: OAuthProviderName) => void;
  onUseExistingAccount: (email: string) => void;
}) {
  const triggers = useRef<Partial<Record<OAuthProviderName, HTMLButtonElement | null>>>({});
  const activated = useRef<OAuthProviderName | null>(null);
  const wasActive = useRef(false);
  useLayoutEffect(() => {
    if (wasActive.current && !oauth.active && activated.current) triggers.current[activated.current]?.focus();
    wasActive.current = oauth.active;
  }, [oauth.active]);

  const providers = oauth.available;
  if (!providers.length) return null;
  return (
    <div className="mt-4 grid gap-2.5">
      {!oauth.active && (
        <div className="xy-oauth-divider" role="separator">或使用第三方账号继续</div>
      )}
      {!oauth.active && (
        <div className="grid grid-cols-2 gap-2">
          {providers.map((provider) => (
            <Button key={provider} ref={(element) => { triggers.current[provider] = element; }} type="button" variant="outline" size="sm"
              className={provider === "google" ? "w-full min-h-(--xy-touch) sm:min-h-9 xy-google-sign-in" : "w-full min-h-(--xy-touch) sm:min-h-9"} disabled={disabled}
              aria-label={`使用 ${oauthProviders[provider].name} 登录`}
              onClick={() => { activated.current = provider; onStart(provider); }}>
              <ProviderMark provider={provider} /><span className="truncate">{oauthProviders[provider].name}</span>
            </Button>
          ))}
        </div>
      )}
      <AuthorizationActions oauth={oauth} turnstileSiteKey={turnstileSiteKey} onCancel={oauth.cancel} onUseExistingAccount={onUseExistingAccount} />
    </div>
  );
}

export function OAuthAccountLinks({
  disabled,
  userId,
  hasPassword,
  onNotice,
}: {
  disabled: boolean;
  userId: string;
  hasPassword?: boolean;
  onNotice?: (message: string) => void;
}) {
  const oauth = useOAuth("link", getSession()?.user.id === userId);
  const [dialog, setDialog] = useState<{ generation: number; action: "link" | "unlink"; provider: OAuthProviderName } | null>(null);
  const [unlinkError, setUnlinkError] = useState("");
  const title = useId();
  const triggers = useRef<Partial<Record<OAuthProviderName, HTMLElement | null>>>({});
  const password = useRef<HTMLInputElement>(null);
  const previous = useRef<OAuthProviderName | null>(null);

  const activeDialog = dialog && dialog.generation === oauth.generation && oauth.available.includes(dialog.provider)
    ? (dialog.action === "link" && !oauth.linked?.[dialog.provider]) || (dialog.action === "unlink" && oauth.linked?.[dialog.provider])
      ? dialog
      : null
    : null;
  const activeProvider = activeDialog?.provider ?? null;
  const providerName = activeProvider ? oauthProviders[activeProvider].name : "";
  const requiresPassword = hasPassword !== false;
  const canUnlinkAny = hasPassword === true || oauth.linkedCount > 1;

  useLayoutEffect(() => {
    if (activeProvider && !oauth.active && requiresPassword) password.current?.focus();
    if (previous.current && !activeProvider) triggers.current[previous.current]?.focus();
    previous.current = activeProvider;
  }, [activeProvider, oauth.active, requiresPassword]);

  function close() {
    oauth.cancel();
    setUnlinkError("");
    setDialog(null);
  }

  function submitLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeProvider) return;
    const fields = new FormData(event.currentTarget);
    const pw = requiresPassword ? String(fields.get("password") ?? "") : undefined;
    void oauth.begin(activeProvider, pw);
  }

  async function submitUnlink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeProvider || oauth.unlinking) return;
    const fields = new FormData(event.currentTarget);
    const pw = requiresPassword ? String(fields.get("currentPassword") ?? "") : undefined;
    setUnlinkError("");
    const result = await oauth.unlink(activeProvider, pw);
    if (result.ok) {
      setDialog(null);
      onNotice?.(`已解绑 ${oauthProviders[activeProvider].name} 登录。`);
    } else {
      setUnlinkError(result.error);
    }
  }

  useEffect(() => {
    const notice = consumeOAuthFlashNotice();
    if (notice) onNotice?.(notice);
  }, [onNotice]);

  if (oauth.available.length === 0) return null;

  return (
    <section className="xy-settings-section" aria-label="第三方登录绑定">
      <div className="xy-profile-section-title">
        <h2>第三方登录绑定</h2>
        <span className="xy-muted text-xs">绑定后可使用第三方账号快捷登录</span>
      </div>
      <div className="xy-settings-rows">
        {oauth.available.map((provider) => {
          const label = oauthProviders[provider].name;
          const isLinked = Boolean(oauth.linked?.[provider]);
          return (
            <div key={provider} className="xy-settings-row">
              <div className="xy-settings-row-main">
                <span className="xy-settings-row-icon xy-settings-provider-mark" aria-hidden="true">
                  <ProviderMark provider={provider} />
                </span>
                <div className="xy-settings-row-copy">
                  <strong className="xy-settings-row-label">{label}</strong>
                  {isLinked ? (
                    <span className="xy-settings-row-desc">可用于快捷登录当前账号</span>
                  ) : (
                    <span className="xy-settings-row-desc">未绑定</span>
                  )}
                </div>
              </div>
              <div className="xy-settings-row-actions">
                {isLinked ? (
                  <>
                    <span
                      ref={(element) => { triggers.current[provider] = element; }}
                      className="xy-profile-badge self-center"
                      tabIndex={-1}
                      role="status"
                    >
                      {label} 已绑定
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={disabled || !canUnlinkAny || oauth.unlinking !== null}
                      title={!canUnlinkAny ? "这是唯一登录方式，请先设置密码或绑定其他第三方后再解绑" : undefined}
                      onClick={() => {
                        setUnlinkError("");
                        setDialog({ generation: oauth.generation, action: "unlink", provider });
                      }}
                    >
                      解绑
                    </Button>
                  </>
                ) : (
                  <Button
                    ref={(element) => { triggers.current[provider] = element; }}
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={disabled}
                    aria-label={`绑定 ${label}`}
                    onClick={() => {
                      setUnlinkError("");
                      setDialog({ generation: oauth.generation, action: "link", provider });
                    }}
                  >
                    绑定
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {activeDialog?.action === "link" && (
        <GlassFormDialog className="auth-modal" titleId={title} onClose={close}>
          <Button type="button" variant="ghost" size="icon-sm" className="absolute top-3.5 right-3.5 z-10 rounded-full text-xy-text-muted hover:text-xy-text" onClick={close} aria-label={`关闭绑定 ${providerName}`}>
            <Icon name="close" size={16} />
          </Button>
          <h2 id={title}>绑定 {providerName}</h2>
          <p className="help">
            {requiresPassword
              ? `绑定后可用 ${providerName} 登录当前账号。`
              : `绑定后可用 ${providerName} 登录当前账号。当前为无密码账号，将校验近期登录状态直接发起绑定。`}
          </p>
          <div className="mt-3 grid gap-2">
            {!oauth.active && (
              <form className="grid gap-3" onSubmit={submitLink}>
                {requiresPassword && (
                  <PasswordInput
                    ref={password}
                    label="当前账号密码"
                    name="password"
                    autoFocus
                    autoComplete="current-password"
                    enterKeyHint="done"
                    required
                  />
                )}
                <Button type="submit" className="w-full">{requiresPassword ? "确认绑定" : `前往授权绑定 ${providerName}`}</Button>
              </form>
            )}
            <AuthorizationActions oauth={oauth} onCancel={close} />
            {!oauth.active && <Button type="button" variant="ghost" className="w-full" onClick={close}>取消</Button>}
          </div>
        </GlassFormDialog>
      )}
      {activeDialog?.action === "unlink" && (
        <GlassFormDialog className="auth-modal" titleId={title} onClose={close}>
          <Button type="button" variant="ghost" size="icon-sm" className="absolute top-3.5 right-3.5 z-10 rounded-full text-xy-text-muted hover:text-xy-text" onClick={close} aria-label={`关闭解绑 ${providerName}`}>
            <Icon name="close" size={16} />
          </Button>
          <h2 id={title}>解绑 {providerName}</h2>
          <p className="help">
            {requiresPassword
              ? `解绑后将无法再通过 ${providerName} 登录当前账号，请输入当前账号密码确认。`
              : `解绑后将无法再通过 ${providerName} 登录当前账号，确认后将立即解除关联。`}
          </p>
          <form className="mt-3 grid gap-3" onSubmit={(event) => void submitUnlink(event)} aria-busy={oauth.unlinking !== null}>
            {requiresPassword && (
              <PasswordInput
                ref={password}
                label="当前账号密码"
                name="currentPassword"
                autoFocus
                autoComplete="current-password"
                enterKeyHint="done"
                required
                disabled={oauth.unlinking !== null}
                onChange={() => setUnlinkError("")}
              />
            )}
            {unlinkError && <p className="danger" role="alert">{unlinkError}</p>}
            <Button type="submit" variant="destructive" className="w-full" disabled={oauth.unlinking !== null}>
              {oauth.unlinking ? "正在解绑…" : `确认解绑 ${providerName}`}
            </Button>
            <Button type="button" variant="ghost" className="w-full" disabled={oauth.unlinking !== null} onClick={close}>取消</Button>
          </form>
        </GlassFormDialog>
      )}
    </section>
  );
}
