import { ConfirmDialog } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ChevronDown, Laptop, LogOut, ShieldCheck, UserRound, Wallet } from "lucide-react";
import { useState } from "react";
import { getSessionPersistenceMode } from "../api";
import { AccountAvatar } from "../auth/AccountAvatar";
import { DeviceSessionsDialog } from "../auth/DeviceSessionsDialog";
import { useEmailAuthStatus } from "../auth/useEmailAuth";
import { Icon } from "../design/icons";
import { openUnifiedSettings } from "../settings/settingsEvents";
import type { Session } from "../types";
import "../auth/auth-surface.css";

export interface TopBarAccountMenuProps {
  session: Session | null;
  onNavigateProfile: () => void;
  onNavigateMember?: () => void;
  onOpenAuth: () => void;
  onSignOut?: () => void;
}

function requestProfileTab(tab: "profiles" | "settings") {
  try {
    sessionStorage.setItem("xuanyu.profile.requestedTab", tab);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent("xuanyu:profile-tab", { detail: tab }));
}

export function TopBarAccountMenu({
  session,
  onNavigateProfile,
  onNavigateMember,
  onOpenAuth,
  onSignOut,
}: TopBarAccountMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [deviceCountOverride, setDeviceCountOverride] = useState<number | null>(null);
  const authStatus = useEmailAuthStatus(true, Boolean(session) && menuOpen);

  if (!session) {
    return (
      <Button
        unstyled
        type="button"
        className="xy-btn xy-btn-ghost xy-btn-sm"
        aria-label="登录 / 注册"
        title="登录或注册你的玄语账号"
        onClick={onOpenAuth}
      >
        <Icon name="user" size={18} className="xy-sidebar-account-icon" />
        <span className="xy-sidebar-account-name">登录 / 注册</span>
      </Button>
    );
  }

  const displayName =
    session.user.displayName ||
    (session.user.username ? `@${session.user.username}` : session.user.email) ||
    "我的账号";
  const subtitle =
    session.user.username && session.user.email
      ? `@${session.user.username} · ${session.user.email}`
      : session.user.email || (session.user.username ? `@${session.user.username}` : `ID ${session.user.id}`);
  const persistenceMode = getSessionPersistenceMode();
  const isPersistent = persistenceMode === "persistent";
  const liveDevices = deviceCountOverride ?? authStatus.status?.activeSessionCount ?? null;

  return (
    <>
      <Popover open={menuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger
          render={
            <Button
              unstyled
              type="button"
              className="xy-account-trigger"
              aria-label={`账号菜单：${displayName}`}
              title={`${displayName} · 点击展开账号快捷菜单`}
            />
          }
        >
          <AccountAvatar
            userId={session.user.id}
            name={displayName}
            className="xy-sidebar-account-icon size-5 shrink-0"
          />
          <span className="xy-account-trigger-name">{displayName}</span>
          <ChevronDown className="xy-account-trigger-chevron size-3.5" aria-hidden="true" />
        </PopoverTrigger>

        <PopoverContent align="end" sideOffset={8} className="xy-account-popover">
          <div className="xy-account-popover-head">
            <AccountAvatar userId={session.user.id} name={displayName} className="size-9 shrink-0 border border-xy-hairline" />
            <div className="xy-account-popover-meta">
              <span className="xy-account-popover-name">{displayName}</span>
              <span className="xy-account-popover-sub">{subtitle}</span>
            </div>
          </div>

          <div className="xy-account-popover-pill-row">
            <span className={`xy-account-status-pill ${isPersistent ? "is-persistent" : ""}`.trim()}>
              <span className="xy-account-status-dot" aria-hidden="true" />
              {isPersistent ? "本机保持登录" : "仅本次会话"}
            </span>
            {liveDevices !== null && (
              <span className="xy-account-status-pill tabular-nums">{liveDevices} 台设备在线</span>
            )}
          </div>

          <div className="xy-account-popover-sep" role="separator" />

          <div className="xy-account-popover-list" role="menu" aria-label="账号快捷操作">
            <Button
              unstyled
              type="button"
              role="menuitem"
              className="xy-account-popover-item"
              onClick={() => {
                setMenuOpen(false);
                requestProfileTab("profiles");
                onNavigateProfile();
              }}
            >
              <span className="xy-account-popover-item-left">
                <UserRound className="size-4 opacity-80" aria-hidden="true" />
                <span>个人中心与档案</span>
              </span>
            </Button>

            <Button
              unstyled
              type="button"
              role="menuitem"
              className="xy-account-popover-item"
              onClick={() => {
                setMenuOpen(false);
                openUnifiedSettings({ tab: "account" });
              }}
            >
              <span className="xy-account-popover-item-left">
                <ShieldCheck className="size-4 opacity-80" aria-hidden="true" />
                <span>账号与安全设置</span>
              </span>
              {authStatus.status?.emailVerified === false && (
                <span className="xy-account-popover-item-hint text-xy-warning">待验证邮箱</span>
              )}
            </Button>

            {onNavigateMember && (
              <Button
                unstyled
                type="button"
                role="menuitem"
                className="xy-account-popover-item"
                onClick={() => {
                  setMenuOpen(false);
                  onNavigateMember();
                }}
              >
                <span className="xy-account-popover-item-left">
                  <Wallet className="size-4 opacity-80" aria-hidden="true" />
                  <span>会员与积分</span>
                </span>
              </Button>
            )}

            <Button
              unstyled
              type="button"
              role="menuitem"
              className="xy-account-popover-item"
              onClick={() => {
                setMenuOpen(false);
                setDevicesOpen(true);
              }}
            >
              <span className="xy-account-popover-item-left">
                <Laptop className="size-4 opacity-80" aria-hidden="true" />
                <span>已登录设备管理</span>
              </span>
              {liveDevices !== null && (
                <span className="xy-account-popover-item-hint">{liveDevices} 台</span>
              )}
            </Button>

            {onSignOut && (
              <>
                <div className="xy-account-popover-sep" role="separator" />
                <Button
                  unstyled
                  type="button"
                  role="menuitem"
                  className="xy-account-popover-item is-danger"
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirmLogout(true);
                  }}
                >
                  <span className="xy-account-popover-item-left">
                    <LogOut className="size-4" aria-hidden="true" />
                    <span>退出登录</span>
                  </span>
                </Button>
              </>
            )}
          </div>
        </PopoverContent>
      </Popover>

      {devicesOpen && (
        <DeviceSessionsDialog
          onClose={() => setDevicesOpen(false)}
          onCountChange={setDeviceCountOverride}
        />
      )}

      {onSignOut && (
        <ConfirmDialog
          open={confirmLogout}
          title="退出当前账号"
          description="退出后仅清除当前设备的登录状态，本机保存的生辰档案与命盘不受影响。"
          confirmLabel="确认退出"
          onCancel={() => setConfirmLogout(false)}
          onConfirm={() => {
            setConfirmLogout(false);
            onSignOut();
          }}
        />
      )}
    </>
  );
}
