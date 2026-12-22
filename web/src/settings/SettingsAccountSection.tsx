import { useEffect, useState } from "react";
import { Check, Copy, Laptop, LogIn, LogOut, Pencil } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { getSessionPersistenceMode } from "../api";
import { AccountAvatar, AccountAvatarControl } from "../auth/AccountAvatar";
import { AccountSecurityControls } from "../auth/AccountSecurityControls";
import { DeviceSessionsDialog } from "../auth/DeviceSessionsDialog";
import { DisplayNameDialog } from "../auth/DisplayNameDialog";
import { OAuthAccountLinks } from "../auth/OAuthControls";
import { resolveRefreshTokenExpiryMs } from "../auth/sessionKeepalive";
import { useEmailAuthStatus } from "../auth/useEmailAuth";
import { cloudAccountEnabled, cloudArchivesEnabled, commercialFeaturesEnabled } from "../cloudCapabilities";
import { Icon } from "../design/icons";
import { E2eeVaultSettingsPanel } from "../security/E2eeVaultSettingsPanel";
import type { Session } from "../types";
import { SettingsMembershipCard } from "./SettingsMembershipCard";
import "../auth/auth-surface.css";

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

export interface SettingsAccountSectionProps {
  session?: Session | null;
  onLogin?: () => void;
  onSignOut?: () => void;
  onOpenSubscription?: () => void;
  onNavigate?: (page: string) => void;
  onClose?: () => void;
}

export function SettingsAccountSection({
  session = null,
  onLogin,
  onSignOut,
  onOpenSubscription,
  onNavigate,
  onClose,
}: SettingsAccountSectionProps) {
  const cloudEnabled = cloudAccountEnabled();
  const commercial = commercialFeaturesEnabled();
  const user = session?.user;
  const authStatus = useEmailAuthStatus(true, Boolean(session));
  const [notice, setNotice] = useState("");
  const [copiedId, setCopiedId] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [deviceCountOverride, setDeviceCountOverride] = useState<number | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [openEmailRequest, setOpenEmailRequest] = useState<{ kind: "email"; nonce: number } | null>(null);

  useEffect(() => {
    if (!copiedId) return;
    const timer = window.setTimeout(() => setCopiedId(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedId]);

  const accountId = user?.id ?? "";
  const username = user?.username ?? "";
  const phone = user?.phone ?? "";
  const displayName =
    user?.displayName ||
    (username ? `@${username}` : user?.email || phone) ||
    "本地档案模式";
  const subtitle = user
    ? [username ? `@${username}` : "", user.email, !user.email ? phone : ""].filter(Boolean).join(" · ")
    : "数据默认保存在此设备，无需登录即可完整使用本机排盘与自定义模型";
  const liveDevices = deviceCountOverride ?? authStatus.status?.activeSessionCount ?? null;
  const needsEmailBindNudge = Boolean(
    user &&
      user.role !== "ADMIN" &&
      !user.email &&
      authStatus.status?.enabled === true &&
      authStatus.status?.canChangeEmail === true,
  );

  const copyAccountId = async () => {
    if (!accountId) return;
    try {
      await navigator.clipboard?.writeText(accountId);
      setCopiedId(true);
    } catch {
      setNotice(`用户 ID：${accountId}`);
    }
  };

  return (
    <div>
      <header className="xy-cgpt-settings-section-head">
        <h3 className="xy-cgpt-settings-section-title">账号与安全</h3>
        <p className="xy-cgpt-settings-section-desc">
          在此直接管理你的头像昵称、密码、邮箱手机、第三方绑定与已登录设备。
        </p>
      </header>

      <div className="flex flex-col gap-4 pt-3">
        {cloudEnabled ? (
          <div className="xy-cgpt-account-hero">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {session ? (
                <AccountAvatarControl userId={session.user.id} name={displayName} disabled={false} />
              ) : (
                <AccountAvatar
                  className="size-11 shrink-0"
                  fallback={<Icon name="user" size={20} />}
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <strong className="truncate text-sm font-semibold text-xy-text">{displayName}</strong>
                  {session ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="修改显示昵称"
                      title="修改显示昵称"
                      onClick={() => {
                        setNotice("");
                        setEditingName(true);
                      }}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
                <p className="m-0 mt-0.5 text-xs text-xy-text-muted">{subtitle}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="xy-cgpt-scope-badge">{session ? "云端已登录" : "本地优先"}</span>
                  {session ? (
                    <span className="xy-cgpt-scope-badge tabular-nums">{formatExpiryBadge(session)}</span>
                  ) : null}
                  {accountId ? (
                    <button
                      type="button"
                      className="xy-cgpt-scope-badge inline-flex cursor-pointer items-center gap-1 border-0 font-mono tabular-nums"
                      aria-label={copiedId ? "已复制用户 ID" : `复制用户 ID ${accountId}`}
                      onClick={() => void copyAccountId()}
                    >
                      <span className="max-w-[130px] truncate">ID: {accountId}</span>
                      {copiedId ? (
                        <Check className="size-3 text-xy-accent" aria-hidden="true" />
                      ) : (
                        <Copy className="size-3 opacity-70" aria-hidden="true" />
                      )}
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {!session && onLogin ? (
                <Button
                  type="button"
                  variant="default"
                  size="xs"
                  onClick={() => {
                    onClose?.();
                    onLogin();
                  }}
                >
                  <LogIn className="size-3.5" aria-hidden="true" />
                  <span>{cloudArchivesEnabled() ? "登录 / 注册" : "登录云模型"}</span>
                </Button>
              ) : null}
              {session && onSignOut ? (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setConfirmLogout(true)}
                >
                  <LogOut className="size-3.5" aria-hidden="true" />
                  <span>退出登录</span>
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        {needsEmailBindNudge ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-xy-hairline bg-xy-surface-sunken px-3 py-2 text-xs text-xy-text-secondary">
            <span>当前账号尚未绑定邮箱，建议绑定以便找回密码与接收安全提醒。</span>
            <Button
              type="button"
              variant="link"
              size="xs"
              className="h-auto p-0 text-xs"
              onClick={() =>
                setOpenEmailRequest((prev) => ({ kind: "email", nonce: (prev?.nonce ?? 0) + 1 }))
              }
            >
              立即绑定邮箱
            </Button>
          </div>
        ) : null}

        {notice ? (
          <p className="m-0 text-xs text-xy-accent" role="status">
            {notice}
          </p>
        ) : null}

        {commercial && (onOpenSubscription || onNavigate) ? (
          <SettingsMembershipCard
            session={session}
            onOpenSubscription={onOpenSubscription}
            onNavigate={onNavigate}
            onClose={onClose}
          />
        ) : null}

        <div className="xy-cgpt-row-list">
          {session ? (
            <div className="xy-cgpt-row">
              <div className="xy-cgpt-row-copy">
                <span className="xy-cgpt-row-label">
                  <Laptop className="size-4 text-xy-text-secondary" aria-hidden="true" />
                  <span>已登录设备管理</span>
                </span>
                <p className="xy-cgpt-row-hint">
                  {liveDevices !== null ? `当前共有 ${liveDevices} 台设备保持登录` : "查看或下线其他设备上的登录会话"}
                </p>
              </div>
              <div className="xy-cgpt-row-control">
                <Button type="button" variant="outline" size="xs" onClick={() => setDevicesOpen(true)}>
                  管理设备
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        <E2eeVaultSettingsPanel
          session={session}
          cloudEnabled={cloudEnabled}
          onNotice={setNotice}
        />

        {session ? (
          <>
            <AccountSecurityControls
              key={`security:${session.user.id}`}
              userId={session.user.id}
              email={session.user.email}
              username={username}
              phone={phone}
              role={session.user.role}
              disabled={false}
              sharedStatus={authStatus}
              openDialogRequest={openEmailRequest}
              onNotice={setNotice}
            />
            <OAuthAccountLinks
              key={`oauth:${session.user.id}`}
              userId={session.user.id}
              disabled={false}
              hasPassword={authStatus.loaded ? authStatus.status?.hasPassword : undefined}
              onNotice={setNotice}
            />
          </>
        ) : null}
      </div>

      {editingName && session ? (
        <DisplayNameDialog
          key={`display-name:${session.user.id}:${session.user.displayName}`}
          currentName={session.user.displayName || ""}
          onClose={() => setEditingName(false)}
          onCompleted={(nextName) => {
            setEditingName(false);
            setNotice(`显示昵称已更新为“${nextName}”。`);
          }}
        />
      ) : null}

      {devicesOpen && session ? (
        <DeviceSessionsDialog
          onClose={() => setDevicesOpen(false)}
          onCountChange={setDeviceCountOverride}
        />
      ) : null}

      {onSignOut ? (
        <ConfirmDialog
          open={confirmLogout}
          title="退出当前账号"
          description="退出后仅清除当前设备的登录状态，本机保存的生辰档案与命盘不受影响。"
          confirmLabel="确认退出"
          onCancel={() => setConfirmLogout(false)}
          onConfirm={() => {
            setConfirmLogout(false);
            onClose?.();
            onSignOut();
          }}
        />
      ) : null}
    </div>
  );
}
