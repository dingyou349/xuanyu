import { AtSign, CheckCircle2, CircleAlert, GitMerge, KeyRound, Laptop, Mail, ShieldCheck, Smartphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { EmailAuthStatus } from "../api";
import "./auth-surface.css";
import { Button } from "../components/ui/button";
import { PasswordSecurityDialog, UsernameDialog } from "./AccountCredentialDialogs";
import { AccountMergeControl } from "./AccountMergeControl";
import { ChangeEmailDialog } from "./ChangeEmailDialog";
import { ChangePhoneDialog } from "./ChangePhoneDialog";
import { DeviceSessionsDialog } from "./DeviceSessionsDialog";
import { EmailAccountVerification } from "./EmailAccountVerification";
import { useAuthSession } from "./useAuthSession";
import { useEmailAuthStatus } from "./useEmailAuth";

export interface SharedEmailAuthStatus {
  generation: number;
  status: EmailAuthStatus | null;
  loaded: boolean;
  refresh?: () => void;
}

interface AccountSecurityControlsProps {
  userId: string;
  email: string;
  username: string;
  phone?: string;
  role: string;
  disabled: boolean;
  sharedStatus?: SharedEmailAuthStatus;
  openDialogRequest?: { kind: "email" | "phone"; nonce: number } | null;
  onNotice?: (message: string) => void;
}

export function AccountSecurityControls({
  userId,
  email,
  username,
  phone = "",
  role,
  disabled,
  sharedStatus,
  openDialogRequest,
  onNotice,
}: AccountSecurityControlsProps) {
  const { userId: activeUserId, persistenceMode } = useAuthSession();
  const currentAccount = activeUserId === userId;
  const fallbackStatus = useEmailAuthStatus(true, !sharedStatus && currentAccount && role !== "ADMIN");
  const { generation, status, loaded, refresh } = sharedStatus ?? fallbackStatus;
  const [localNotice, setLocalNotice] = useState("");
  const [activeDialog, setActiveDialog] = useState<"username" | "password" | "email" | "phone" | "devices" | null>(null);
  const [sessionCountOverride, setSessionCountOverride] = useState<number | null>(null);
  const lastRequestNonce = useRef(0);

  useEffect(() => {
    if (openDialogRequest && openDialogRequest.nonce !== lastRequestNonce.current) {
      lastRequestNonce.current = openDialogRequest.nonce;
      setLocalNotice("");
      setActiveDialog(openDialogRequest.kind);
    }
  }, [openDialogRequest]);

  if (!currentAccount) return null;

  const isAdmin = role === "ADMIN";
  const hasPasswordKnown = !isAdmin && loaded && status !== null && status.hasPassword !== undefined;
  const hasPassword = status?.hasPassword === true;
  const canManageUsername = !isAdmin && status?.canManageUsername === true;
  const canChangePassword = hasPasswordKnown && (hasPassword || status?.canChangePassword === true);
  const canChangeEmail = !isAdmin && status?.enabled === true && status?.canChangeEmail === true;
  const boundPhone = phone || status?.phone || "";
  const canChangePhone = !isAdmin && status?.smsEnabled === true && status?.canChangePhone === true;
  const showPhoneRow = Boolean(boundPhone) || canChangePhone;
  const showEmailRow = Boolean(email) || canChangeEmail;
  const showUsernameRow = canManageUsername || Boolean(username);
  const showMergeRow = !isAdmin && status?.accountMergeAvailable === true;
  const liveSessionCount = sessionCountOverride ?? status?.activeSessionCount ?? null;
  const emailVerified = status?.emailVerified === true;
  const showSecurityOverview = !isAdmin && loaded && status !== null;
  const missingSecurityHints: string[] = [];
  if (status?.enabled && email && status.emailVerified === false) missingSecurityHints.push("完成邮箱验证");
  if (!email && canChangeEmail) missingSecurityHints.push("绑定常用邮箱");
  if (hasPasswordKnown && !hasPassword && canChangePassword) missingSecurityHints.push("设置登录密码");

  const emitNotice = (message: string) => {
    if (onNotice) onNotice(message);
    else setLocalNotice(message);
  };

  return (
    <section className="xy-settings-section" aria-label="账号与安全">
      <div className="xy-profile-section-title">
        <h2>账号与安全</h2>
        <span className="xy-muted text-xs">管理登录方式、账号身份与在线设备</span>
      </div>
      {showSecurityOverview && (
        <div className="xy-security-overview" role="status" aria-label="账号安全状态概览">
          <div className="xy-security-overview-copy">
            <span className="xy-security-overview-title">
              <ShieldCheck className="size-4 text-xy-accent" aria-hidden="true" />
              {missingSecurityHints.length === 0 ? "账号安全保护已就绪" : "建议完善账号安全设置"}
            </span>
            <span className="xy-security-overview-sub">
              {missingSecurityHints.length === 0
                ? persistenceMode === "persistent"
                  ? "你的登录状态将在本机自动续期保持，随时可在下方管理在线设备。"
                  : "当前为公共设备单次登录模式，关闭浏览器后会自动退出。"
                : `建议${missingSecurityHints.join("、")}，提升账号找回与登录体验。`}
            </span>
          </div>
          <div className="xy-security-pills">
            {boundPhone && (
              <span className="xy-security-pill is-done">
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                手机已绑定
              </span>
            )}
            {email && status?.emailVerified !== undefined && (
              <span className={`xy-security-pill ${emailVerified ? "is-done" : ""}`.trim()}>
                {emailVerified
                  ? <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  : <CircleAlert className="size-3.5 text-xy-warning" aria-hidden="true" />}
                {emailVerified ? "邮箱已验证" : "邮箱待验证"}
              </span>
            )}
            {hasPasswordKnown && (
              <span className={`xy-security-pill ${hasPassword ? "is-done" : ""}`.trim()}>
                {hasPassword
                  ? <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  : <CircleAlert className="size-3.5 text-xy-text-muted" aria-hidden="true" />}
                {hasPassword ? "已设密码" : "未设密码"}
              </span>
            )}
            {liveSessionCount !== null && (
              <span className="xy-security-pill is-done tabular-nums">
                <Laptop className="size-3.5" aria-hidden="true" />
                {liveSessionCount} 台设备在线
              </span>
            )}
          </div>
        </div>
      )}
      <div className="xy-settings-rows">
        {showPhoneRow && (
          <div className="xy-settings-row">
            <div className="xy-settings-row-main">
              <span className="xy-settings-row-icon" aria-hidden="true">
                <Smartphone className="size-4" />
              </span>
              <div className="xy-settings-row-copy">
                <strong className="xy-settings-row-label">绑定手机</strong>
                <span className="xy-settings-row-desc tabular-nums">
                  {boundPhone || "未绑定手机号，绑定后支持短信验证码快捷登录"}
                </span>
              </div>
            </div>
            {canChangePhone && (
              <div className="xy-settings-row-actions">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={() => { emitNotice(""); setActiveDialog("phone"); }}
                >
                  {boundPhone ? "更换手机" : "绑定手机"}
                </Button>
              </div>
            )}
          </div>
        )}

        {showEmailRow && (
          <div className="xy-settings-row">
            <div className="xy-settings-row-main">
              <span className="xy-settings-row-icon" aria-hidden="true">
                <Mail className="size-4" />
              </span>
              <div className="xy-settings-row-copy">
                <strong className="xy-settings-row-label">登录邮箱</strong>
                <span className="xy-settings-row-desc break-all">
                  {email || "未绑定邮箱，建议绑定以便找回密码与接收安全提醒"}
                </span>
              </div>
            </div>
            <div className="xy-settings-row-actions">
              <EmailAccountVerification
                key={`email:${userId}`}
                userId={userId}
                email={email}
                disabled={disabled}
                sharedStatus={sharedStatus ?? fallbackStatus}
                showMerge={false}
              />
              {canChangeEmail && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={() => { emitNotice(""); setActiveDialog("email"); }}
                >
                  {email ? "更换邮箱" : "绑定邮箱"}
                </Button>
              )}
            </div>
          </div>
        )}

        {showUsernameRow && (
          <div className="xy-settings-row">
            <div className="xy-settings-row-main">
              <span className="xy-settings-row-icon" aria-hidden="true">
                <AtSign className="size-4" />
              </span>
              <div className="xy-settings-row-copy">
                <strong className="xy-settings-row-label">用户名</strong>
                <span className="xy-settings-row-desc">
                  {username ? `已设置 · @${username}` : "未设置，用于个人展示与身份识别"}
                </span>
              </div>
            </div>
            {canManageUsername && (
              <div className="xy-settings-row-actions">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={() => { emitNotice(""); setActiveDialog("username"); }}
                >
                  {username ? "修改用户名" : "设置用户名"}
                </Button>
              </div>
            )}
          </div>
        )}

        {canChangePassword && (
          <div className="xy-settings-row">
            <div className="xy-settings-row-main">
              <span className="xy-settings-row-icon" aria-hidden="true">
                <KeyRound className="size-4" />
              </span>
              <div className="xy-settings-row-copy">
                <strong className="xy-settings-row-label">登录密码</strong>
                <span className="xy-settings-row-desc">
                  {hasPassword ? "已设置账号密码，可配合邮箱登录" : "未设置密码，当前通过短信、第三方或邮箱验证码登录"}
                </span>
              </div>
            </div>
            <div className="xy-settings-row-actions">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => { emitNotice(""); setActiveDialog("password"); }}
              >
                {hasPassword ? "修改密码" : "设置密码"}
              </Button>
            </div>
          </div>
        )}

        <div className="xy-settings-row">
          <div className="xy-settings-row-main">
            <span className="xy-settings-row-icon" aria-hidden="true">
              <Laptop className="size-4" />
            </span>
            <div className="xy-settings-row-copy">
              <strong className="xy-settings-row-label">已登录设备</strong>
              <span className="xy-settings-row-desc">
                {liveSessionCount !== null
                  ? `当前 ${liveSessionCount} 台设备在线，可单独下线异常设备`
                  : "查看并管理当前及其他已登录的浏览器与客户端"}
              </span>
            </div>
          </div>
          <div className="xy-settings-row-actions">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => { emitNotice(""); setActiveDialog("devices"); }}
            >
              管理设备
            </Button>
          </div>
        </div>

        {showMergeRow && (
          <div className="xy-settings-row">
            <div className="xy-settings-row-main">
              <span className="xy-settings-row-icon" aria-hidden="true">
                <GitMerge className="size-4" />
              </span>
              <div className="xy-settings-row-copy">
                <strong className="xy-settings-row-label">账号合并</strong>
                <span className="xy-settings-row-desc">将其他已有邮箱账号的云端档案与第三方绑定合并至当前账号</span>
              </div>
            </div>
            <div className="xy-settings-row-actions">
              <AccountMergeControl
                key={`merge:${generation}`}
                generation={generation}
                disabled={disabled}
                emailOtpEnabled={status?.enabled === true}
              />
            </div>
          </div>
        )}
      </div>

      {!onNotice && localNotice && (
        <p className="mt-2 text-xs text-xy-text-secondary" role="status">
          {localNotice}
        </p>
      )}
      {activeDialog === "username" && (
        <UsernameDialog
          key={`user:${generation}:${username}`}
          generation={generation}
          currentUsername={username}
          hasPassword={status?.hasPassword}
          disabled={disabled}
          onClose={() => setActiveDialog(null)}
          onCompleted={(message) => {
            setActiveDialog(null);
            refresh?.();
            emitNotice(message);
          }}
        />
      )}
      {activeDialog === "password" && (
        <PasswordSecurityDialog
          key={`pwd:${generation}:${hasPassword ? "change" : "setup"}`}
          generation={generation}
          email={email}
          username={username}
          hasPassword={hasPassword}
          disabled={disabled}
          onClose={() => setActiveDialog(null)}
          onCompleted={(message) => {
            setActiveDialog(null);
            refresh?.();
            emitNotice(message);
          }}
        />
      )}
      {activeDialog === "email" && (
        <ChangeEmailDialog
          key={`mail:${generation}:${email}`}
          generation={generation}
          currentEmail={email}
          hasPassword={hasPassword}
          disabled={disabled}
          onClose={() => setActiveDialog(null)}
          onCompleted={(message) => {
            setActiveDialog(null);
            refresh?.();
            emitNotice(message);
          }}
        />
      )}
      {activeDialog === "phone" && (
        <ChangePhoneDialog
          key={`phone:${generation}:${boundPhone}`}
          generation={generation}
          currentPhone={boundPhone}
          hasPassword={hasPassword}
          disabled={disabled}
          onClose={() => setActiveDialog(null)}
          onCompleted={(message) => {
            setActiveDialog(null);
            refresh?.();
            emitNotice(message);
          }}
        />
      )}
      {activeDialog === "devices" && (
        <DeviceSessionsDialog
          disabled={disabled}
          onClose={() => setActiveDialog(null)}
          onCountChange={setSessionCountOverride}
          onNotice={emitNotice}
        />
      )}
    </section>
  );
}
