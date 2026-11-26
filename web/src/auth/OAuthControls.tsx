import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Terminal } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { getSession } from "../api";
import { GlassFormDialog } from "../components/GlassFormDialog";
import { useOAuth } from "./useOAuth";
import { oauthProviders, requiresOAuthRegistrationEmail, type OAuthProviderName } from "./oauthProviders";
import discordMark from "./discord-mark.svg";
import googleMark from "./google-mark.png";
import qqMark from "./qq-mark.png";
import { EmailCodeField, RegistrationEmailGuide } from "./EmailCodeField";
import { useEmailAuthFlow } from "./useEmailAuth";
import "./google-sign-in.css";

type OAuth = ReturnType<typeof useOAuth>;

function GitHubMark() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 16 16" fill="currentColor" data-icon="inline-start">
      <path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656" />
    </svg>
  );
}

const providerMarks = { discord: discordMark, google: googleMark, qq: qqMark };

function ProviderMark({ provider }: { provider: OAuthProviderName }) {
  if (provider === "linuxdo") return <Terminal aria-hidden="true" data-icon="inline-start" />;
  const size = provider === "qq" ? 24 : 18;
  return provider === "github"
    ? <GitHubMark />
    : <img src={providerMarks[provider]} alt="" width={size} height={size} data-icon="inline-start" className="shrink-0 object-contain" />;
}

function OAuthEmailRegistration({ oauth, providerName, onUseExistingAccount }: {
  oauth: OAuth;
  providerName: string;
  onUseExistingAccount: (email: string) => void;
}) {
  const [email, setEmail] = useState("");
  const address = email.trim().toLowerCase();
  const field = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const flow = useEmailAuthFlow("register", address, oauth.generation);
  const verifying = oauth.stage === "verifying-email";
  const busy = flow.pending !== null || verifying;
  useLayoutEffect(() => { field.current?.focus(); }, []);

  function sendCode(focusCode: () => void) {
    if (busy || !field.current?.reportValidity()) return;
    oauth.clearEmailError();
    flow.send(focusCode);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const code = String(new FormData(event.currentTarget).get("code") ?? "");
    void oauth.finishRegistration({ emailRegistration: { email: address, code } });
  }

  return (
    <form className="grid gap-3" onSubmit={submit} aria-busy={busy}>
      {oauth.canContinueWithoutEmail && (
        <Button type="button" disabled={busy} onClick={() => void oauth.finishRegistration({ continueWithoutEmail: true })}>
          直接登录
        </Button>
      )}
      <Label className="grid gap-1.5">邮箱
        <Input ref={field} name="email" type="email" value={email} autoComplete="email" autoCapitalize="none"
          spellCheck={false} maxLength={254} required disabled={busy} aria-describedby={oauth.error && !oauth.emailCodeInvalid ? errorId : undefined}
          onChange={event => { setEmail(event.target.value); oauth.clearEmailError(); }} />
      </Label>
      <RegistrationEmailGuide disabled={busy} providerName={providerName} onLogin={() => onUseExistingAccount(address)} />
      <EmailCodeField recipientKey={address} flow={flow} disabled={busy}
        error={oauth.emailCodeInvalid ? oauth.error : undefined} onSend={sendCode} onEdit={oauth.clearEmailError} />
      {oauth.error && !oauth.emailCodeInvalid && <p id={errorId} className="danger" role="alert">{oauth.error}</p>}
      <Button type="submit" variant={oauth.canContinueWithoutEmail ? "outline" : "default"} disabled={busy}>
        {verifying ? "正在验证…" : "验证邮箱并登录"}
      </Button>
    </form>
  );
}

function AuthorizationActions({ oauth, onCancel, onUseExistingAccount }: {
  oauth: OAuth;
  onCancel: () => void;
  onUseExistingAccount?: (email: string) => void;
}) {
  const authorize = useRef<HTMLButtonElement>(null);
  const waiting = useRef<HTMLParagraphElement>(null);
  const confirmationInput = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const errorId = useId();
  const providerName = oauth.provider ? oauthProviders[oauth.provider].name : "";
  const waitingMessage = oauth.automaticSignIn && oauth.provider && !requiresOAuthRegistrationEmail(oauth.provider)
    ? `请在 ${providerName} 完成授权，玄语会自动登录。` : "请在浏览器完成授权，然后返回这里。";
  const needsCode = oauth.stage === "confirmation" || oauth.stage === "submitting";
  const needsEmail = oauth.stage === "email-verification" || oauth.stage === "verifying-email";
  useLayoutEffect(() => {
    if (oauth.stage === "ready") authorize.current?.focus();
    if (oauth.stage === "waiting") waiting.current?.focus();
    if (oauth.stage === "confirmation") confirmationInput.current?.focus();
  }, [oauth.stage]);

  function submitConfirmation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void oauth.confirm(String(fields.get("confirmationCode") ?? ""));
  }

  return (
    <>
      {oauth.stage === "starting" && <p className="help" role="status">正在准备 {providerName} 授权…</p>}
      {oauth.stage === "waiting" && (
        <p className="help" ref={waiting} tabIndex={-1} role="status">
          {oauth.offline ? "网络暂不可用，连接恢复后会自动检查授权结果。" : waitingMessage}
        </p>
      )}
      {oauth.error && !needsCode && !needsEmail && <p className="danger" role="alert">{oauth.error}</p>}
      {(oauth.stage === "ready" || oauth.stage === "opening" || oauth.stage === "waiting") && (
        <Button ref={authorize} type="button" variant="outline" className="w-full" disabled={oauth.stage === "opening"}
          onClick={() => void oauth.openAuthorization()}>
          {oauth.stage === "waiting" ? "再次打开浏览器" : oauth.stage === "opening" ? "正在打开浏览器…" : "重试打开浏览器"}
        </Button>
      )}
      {needsCode && (
        <form onSubmit={submitConfirmation} aria-busy={oauth.stage === "submitting"}>
          <label>
            {providerName} 授权确认码
            <Input ref={confirmationInput} name="confirmationCode" type="text" autoComplete="off" autoCapitalize="characters"
              aria-describedby={oauth.error ? `${hintId} ${errorId}` : hintId} aria-invalid={Boolean(oauth.error)}
              spellCheck={false} maxLength={64} disabled={oauth.stage === "submitting"} />
          </label>
          <p id={hintId} className="help">
            输入浏览器授权完成页上显示的 12 位确认码。
            {oauth.browserSignIn && "若授权页已关闭或没有确认码，请取消授权后重试。"}
          </p>
          {oauth.error && <p id={errorId} className="danger" role="alert">{oauth.error}</p>}
          <Button type="submit" className="w-full" disabled={oauth.stage === "submitting"}>
            {oauth.stage === "submitting" ? "正在确认…" : "确认授权"}
          </Button>
        </form>
      )}
      {needsEmail && onUseExistingAccount && (
        <OAuthEmailRegistration oauth={oauth} providerName={providerName} onUseExistingAccount={onUseExistingAccount} />
      )}
      {oauth.active && <Button type="button" variant="ghost" className="w-full" onClick={onCancel}>取消授权</Button>}
    </>
  );
}


export function OAuthSignIn({ oauth, disabled, onStart, onUseExistingAccount }: {
  oauth: OAuth;
  disabled: boolean;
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
    <div className="mt-3 grid gap-2">
      {!oauth.active && providers.map(provider => (
        <Button key={provider} ref={element => { triggers.current[provider] = element; }} type="button" variant="outline"
          className={provider === "google" ? "w-full xy-google-sign-in" : "w-full"} disabled={disabled}
          onClick={() => { activated.current = provider; onStart(provider); }}>
          <ProviderMark provider={provider} />使用 {oauthProviders[provider].name} 登录
        </Button>
      ))}
      <AuthorizationActions oauth={oauth} onCancel={oauth.cancel} onUseExistingAccount={onUseExistingAccount} />
    </div>
  );
}

export function OAuthAccountLinks({ disabled, userId }: { disabled: boolean; userId: string }) {
  const oauth = useOAuth("link", getSession()?.user.id === userId);
  const [confirming, setConfirming] = useState<{ generation: number; provider: OAuthProviderName } | null>(null);
  const title = useId();
  const triggers = useRef<Partial<Record<OAuthProviderName, HTMLElement | null>>>({});
  const password = useRef<HTMLInputElement>(null);
  const previous = useRef<OAuthProviderName | null>(null);
  const activeProvider = confirming?.generation === oauth.generation && oauth.available.includes(confirming.provider) &&
    !oauth.linked?.[confirming.provider] ? confirming.provider : null;
  const providerName = activeProvider ? oauthProviders[activeProvider].name : "";
  useLayoutEffect(() => {
    if (activeProvider && !oauth.active) password.current?.focus();
    if (previous.current && !activeProvider) triggers.current[previous.current]?.focus();
    previous.current = activeProvider;
  }, [activeProvider, oauth.active]);

  function close() {
    oauth.cancel();
    setConfirming(null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeProvider) return;
    const fields = new FormData(event.currentTarget);
    void oauth.begin(activeProvider, String(fields.get("password") ?? ""));
  }

  return (
    <>
      {oauth.available.map(provider => oauth.linked?.[provider] ? (
        <span key={provider} ref={element => { triggers.current[provider] = element; }} className="xy-profile-badge self-center" tabIndex={-1} role="status">
          {oauthProviders[provider].name} 已绑定
        </span>
      ) : (
        <Button key={provider} ref={element => { triggers.current[provider] = element; }} type="button" variant="outline" size="sm" disabled={disabled}
          onClick={() => setConfirming({ generation: oauth.generation, provider })}>
          <ProviderMark provider={provider} />绑定 {oauthProviders[provider].name}
        </Button>
      ))}
      {activeProvider && (
        <GlassFormDialog className="auth-modal" titleId={title} onClose={close}>
          <h2 id={title}>绑定 {providerName}</h2>
          <p className="help">绑定后可用 {providerName} 登录当前账号。</p>
          <div className="mt-3 grid gap-2">
            {!oauth.active && <form onSubmit={submit}>
              <label>
                当前账号密码
                <Input ref={password} type="password" name="password" autoComplete="current-password" required />
              </label>
              <Button type="submit" className="w-full">确认绑定</Button>
            </form>}
            <AuthorizationActions oauth={oauth} onCancel={close} />
            {!oauth.active && <Button type="button" variant="ghost" onClick={close}>取消</Button>}
          </div>
        </GlassFormDialog>
      )}
    </>
  );
}
