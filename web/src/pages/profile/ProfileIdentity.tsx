import { Button as ShadcnButton } from "@/components/ui/button";
import { Check, Copy, Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { getSessionPersistenceMode } from "../../api";
import { resolveRefreshTokenExpiryMs } from "../../auth/sessionKeepalive";
import type { Session } from "../../types";
import type { UserProfile } from "../../profile/profileManager";
import { Icon } from "../../design/icons";
import { cloudArchivesEnabled } from "../../cloudCapabilities";
import { AccountSecurityControls } from "../../auth/AccountSecurityControls";
import { OAuthAccountLinks } from "../../auth/OAuthControls";
import { AccountAvatar, AccountAvatarControl } from "../../auth/AccountAvatar";
import { DisplayNameDialog } from "../../auth/DisplayNameDialog";
import { useEmailAuthStatus } from "../../auth/useEmailAuth";
import { ConfirmDialog } from "@/components/ui/adaptive-dialog";
import "../../auth/auth-surface.css";

function formatExpiryBadge(session: Session): string {
  if (getSessionPersistenceMode() === "ephemeral") {
    return "公共设备 · 仅本次有效";
  }
  const expMs = resolveRefreshTokenExpiryMs(session);
  if (!expMs || expMs <= Date.now()) {
    return "本机长期保持登录";
  }
  const date = new Date(expMs);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `保持登录至 ${date.getFullYear()}-${month}-${day}`;
}

export function ProfileIdentity({
  session,
  activeProfile: _activeProfile,
  busy,
  onLogin,
  onLogout,
  onOpenMember,
  onOpenMore,
}: {
  session: Session | null;
  activeProfile: UserProfile;
  busy: boolean;
  onLogin: () => void;
  onLogout: () => void;
  onOpenMember?: () => void;
  onOpenMore?: () => void;
}) {
  const authStatus = useEmailAuthStatus(true, Boolean(session));
  const [notice, setNotice] = useState("");
  const [copiedId, setCopiedId] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [openEmailRequest, setOpenEmailRequest] = useState<{ kind: "email"; nonce: number } | null>(null);
  const accountId = session?.user.id ?? "";
  const username = session?.user.username ?? "";
  const phone = session?.user.phone ?? "";

  useEffect(() => {
    if (!copiedId) return;
    const timer = setTimeout(() => setCopiedId(false), 1800);
    return () => clearTimeout(timer);
  }, [copiedId]);

  async function copyAccountId() {
    if (!accountId) return;
    try {
      await navigator.clipboard?.writeText(accountId);
      setCopiedId(true);
    } catch {
      setNotice(`用户 ID：${accountId}`);
    }
  }

  const name =
    session?.user.displayName ||
    (username ? `@${username}` : session?.user.email || phone) ||
    "本地档案模式";
  const subtitle = session
    ? [username ? `@${username}` : "", session.user.email, !session.user.email ? phone : ""].filter(Boolean).join(" · ")
    : "数据默认保存在此设备，无需登录即可使用";
  const needsEmailBindNudge = Boolean(
    session &&
    session.user.role !== "ADMIN" &&
    !session.user.email &&
    authStatus.status?.enabled === true &&
    authStatus.status?.canChangeEmail === true,
  );

  return (
    <div className="xy-settings-account-stack">
      <section className="xy-profile-card xy-aw-identity-card" aria-label="账号与存储模式">
        <div className="xy-aw-identity-header">
          <div className="xy-aw-identity-top">
            {session
              ? <AccountAvatarControl userId={session.user.id} name={name} disabled={busy} />
              : <AccountAvatar className="xy-profile-avatar" fallback={<Icon name="user" size={22} />} />}
            <div className="xy-profile-copy min-w-0 flex-1">
              <div className="xy-aw-identity-name-row">
                <h2 className="truncate">{name}</h2>
                {session && (
                  <ShadcnButton
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="xy-aw-edit-name-btn"
                    disabled={busy}
                    aria-label="修改显示昵称"
                    title="修改显示昵称"
                    onClick={() => { setNotice(""); setEditingName(true); }}
                  >
                    <Pencil className="size-3.5" aria-hidden="true" />
                  </ShadcnButton>
                )}
              </div>
              {subtitle && <p className="break-words">{subtitle}</p>}
              <div className="xy-profile-badges mt-2">
                <span className="xy-profile-badge">{session ? "云端已登录" : "本地优先"}</span>
                {session && (
                  <span className="xy-profile-badge tabular-nums">{formatExpiryBadge(session)}</span>
                )}
                {accountId && (
                  <ShadcnButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="xy-profile-badge h-auto gap-1 px-2 py-0.5 text-xs font-mono tabular-nums"
                    aria-label={copiedId ? "已复制用户 ID" : `复制用户 ID ${accountId}`}
                    title={`点击复制完整用户 ID：${accountId}`}
                    onClick={() => void copyAccountId()}
                  >
                    <span className="max-w-[160px] truncate">ID: {accountId}</span>
                    {copiedId ? <Check className="size-3 text-xy-accent" aria-hidden="true" /> : <Copy className="size-3 opacity-70" aria-hidden="true" />}
                    {copiedId && <span className="text-[11px] text-xy-accent">已复制</span>}
                  </ShadcnButton>
                )}
              </div>
            </div>
          </div>

          <div className="xy-profile-actions xy-aw-identity-actions">
            {!session && (
              <ShadcnButton variant="default" size="sm" type="button" onClick={onLogin}>
                <Icon name="cloud" size={15} /> {cloudArchivesEnabled() ? "登录使用云端档案" : "登录使用云模型"}
              </ShadcnButton>
            )}
            {onOpenMember ? (
              <ShadcnButton variant="outline" size="sm" type="button" onClick={onOpenMember}>
                <Icon name="wallet" size={15} /> 会员与订阅
              </ShadcnButton>
            ) : null}
            {session ? (
              <ShadcnButton variant="outline" size="sm" type="button" disabled={busy} onClick={() => setConfirmLogout(true)}>
                退出登录
              </ShadcnButton>
            ) : null}
            {onOpenMore ? (
              <ShadcnButton variant="ghost" size="sm" type="button" onClick={onOpenMore}>
                <Icon name="settings" size={15} /> 更多设置
              </ShadcnButton>
            ) : null}
          </div>
        </div>

        {needsEmailBindNudge && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-xy-border bg-xy-surface-subtle px-3 py-2 text-xs text-xy-text-secondary">
            <span>
              {username && !phone
                ? "当前为纯用户名账号，建议绑定常用邮箱以便找回密码与接收安全提醒。"
                : "当前账号尚未绑定邮箱，建议绑定常用邮箱以便找回密码与接收安全提醒。"}
            </span>
            <ShadcnButton
              type="button"
              variant="link"
              size="sm"
              className="h-auto p-0 text-xs"
              disabled={busy}
              onClick={() => setOpenEmailRequest((prev) => ({ kind: "email", nonce: (prev?.nonce ?? 0) + 1 }))}
            >
              立即绑定邮箱
            </ShadcnButton>
          </div>
        )}
        {notice && (
          <p className="text-xs text-xy-accent" role="status">
            {notice}
          </p>
        )}
        <ConfirmDialog
        open={confirmLogout}
        busy={busy}
        title="退出当前账号"
        description="退出后仅清除当前设备的登录状态，本机保存的生辰档案与命盘不受影响。"
        confirmLabel="确认退出"
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => { setConfirmLogout(false); onLogout(); }}
      />
    </section>

      {session && (
        <AccountSecurityControls
          key={`security:${session.user.id}`}
          userId={session.user.id}
          email={session.user.email}
          username={username}
          phone={phone}
          role={session.user.role}
          disabled={busy}
          sharedStatus={authStatus}
          openDialogRequest={openEmailRequest}
          onNotice={setNotice}
        />
      )}

      {session && (
        <OAuthAccountLinks
          key={session.user.id}
          disabled={busy}
          userId={session.user.id}
          hasPassword={authStatus.loaded ? authStatus.status?.hasPassword : undefined}
          onNotice={setNotice}
        />
      )}

      {editingName && session && (
        <DisplayNameDialog
          key={`display-name:${session.user.id}:${session.user.displayName}`}
          currentName={session.user.displayName || ""}
          disabled={busy}
          onClose={() => setEditingName(false)}
          onCompleted={(nextName) => {
            setEditingName(false);
            setNotice(`显示昵称已更新为“${nextName}”。`);
          }}
        />
      )}
    </div>
  );
}
