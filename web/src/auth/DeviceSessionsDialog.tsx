import { Globe, Laptop, LogOut, Monitor, RefreshCw, ShieldAlert, Smartphone, Tablet } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { getSessionPersistenceMode, logoutAllSessions } from "../api";
import {
  listAccountSessions,
  revokeAccountSession,
  revokeOtherAccountSessions,
  type ActiveDeviceSession,
} from "./accountSessionsApi";
import { Button } from "../components/ui/button";
import { ResponsiveDialog } from "../components/ui/responsive-dialog";
import { Skeleton } from "../components/ui/skeleton";
import { Icon } from "../design/icons";
import { emailAuthFailure } from "./useEmailAuth";
import "./auth-surface.css";

const AUTH_METHOD_LABELS: Record<string, string> = {
  email: "邮箱登录",
  username: "用户名登录",
  github: "GitHub 登录",
  google: "Google 登录",
  discord: "Discord 登录",
  qq: "QQ 登录",
  linuxdo: "LINUX DO 登录",
};

function DevicePlatformIcon({ platform }: { platform: string }) {
  switch (platform) {
    case "mobile":
      return <Smartphone className="size-4" aria-hidden="true" />;
    case "tablet":
      return <Tablet className="size-4" aria-hidden="true" />;
    case "desktop":
      return <Monitor className="size-4" aria-hidden="true" />;
    case "web":
      return <Laptop className="size-4" aria-hidden="true" />;
    default:
      return <Globe className="size-4" aria-hidden="true" />;
  }
}

const IP_LIKE_PATTERN = /^(?:\d{1,3}\.){2}(?:\d{1,3}|\*)\.(?:\d{1,3}|\*)$|^[0-9a-f:]+::(?:\*|[0-9a-f:]*)$/i;

function formatSafeLocation(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || IP_LIKE_PATTERN.test(trimmed)) return "";
  return trimmed;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day} ${hour}:${minute}`;
}

function formatDateOnly(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function formatExpiryHint(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const remainingMs = date.getTime() - Date.now();
  if (remainingMs <= 0) return "即将过期";
  const days = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
  const dateLabel = formatDateOnly(iso);
  if (days <= 1) return `有效期至 ${dateLabel}（不足 1 天）`;
  return `有效期至 ${dateLabel}（剩余 ${days} 天）`;
}

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "刚刚活跃";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分钟前活跃`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} 小时前活跃`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay} 天前活跃`;
  return `最近活跃 ${formatDateTime(iso)}`;
}

export function DeviceSessionsDialog({
  disabled,
  onClose,
  onCountChange,
  onNotice,
}: {
  disabled?: boolean;
  onClose: () => void;
  onCountChange?: (count: number) => void;
  onNotice?: (message: string) => void;
}) {
  const [sessions, setSessions] = useState<ActiveDeviceSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [confirmMode, setConfirmMode] = useState<"others" | "all" | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  const loadSessions = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const result = await listAccountSessions(signal);
      if (signal?.aborted) return;
      setSessions(result.sessions);
      onCountChange?.(result.total);
    } catch (failure) {
      if (signal?.aborted) return;
      setError(emailAuthFailure(failure));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    const controller = new AbortController();
    void loadSessions(controller.signal);
    return () => controller.abort();
  }, [loadSessions]);

  const otherCount = sessions.filter((item) => !item.current).length;
  const anyBusy = Boolean(disabled) || loading || bulkBusy || revokingId !== null;

  async function handleRevokeOne(item: ActiveDeviceSession) {
    if (anyBusy || item.current) return;
    setRevokingId(item.id);
    setError("");
    setActionNotice("");
    try {
      await revokeAccountSession(item.id);
      const next = sessions.filter((s) => s.id !== item.id);
      setSessions(next);
      onCountChange?.(next.length);
      const label = item.deviceLabel || "该设备";
      const msg = `已下线 ${label}。`;
      setActionNotice(msg);
      onNotice?.(msg);
    } catch (failure) {
      setError(emailAuthFailure(failure));
    } finally {
      setRevokingId(null);
    }
  }

  async function handleRevokeOthers() {
    if (anyBusy) return;
    setBulkBusy(true);
    setError("");
    setActionNotice("");
    try {
      const count = await revokeOtherAccountSessions();
      setConfirmMode(null);
      const next = sessions.filter((s) => s.current);
      setSessions(next);
      onCountChange?.(next.length);
      const msg = count > 0 ? `已退出其他 ${count} 台设备，当前设备保持登录。` : "当前没有其他在线设备。";
      setActionNotice(msg);
      onNotice?.(msg);
    } catch (failure) {
      setError(emailAuthFailure(failure));
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleLogoutAll() {
    if (anyBusy) return;
    setBulkBusy(true);
    setError("");
    try {
      await logoutAllSessions();
      onClose();
    } catch (failure) {
      setError(emailAuthFailure(failure));
    } finally {
      setBulkBusy(false);
    }
  }

  const handleClose = () => {
    if (!bulkBusy && revokingId === null) onClose();
  };

  return (
    <ResponsiveDialog
      open
      label="已登录设备管理"
      className="xy-devices-modal"
      initialFocus={closeRef}
      onClose={handleClose}
    >
      <div className="xy-devices-sheet">
        <header className="xy-devices-modal-header">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="m-0 text-base font-semibold text-xy-text">
              已登录设备管理
            </h2>
            <p className="mt-1 text-xs text-xy-text-secondary">
              {loading
                ? "正在读取当前在线设备…"
                : `共 ${sessions.length} 台活跃设备在线，可单独下线异常设备 · ${
                    getSessionPersistenceMode() === "persistent"
                      ? "本机已开启 90 天保持登录"
                      : "本机当前为单次会话"
                  }`}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="max-md:size-(--xy-touch) max-md:min-h-(--xy-touch) max-md:min-w-(--xy-touch)"
              disabled={anyBusy}
              aria-label="刷新设备列表"
              title="刷新设备列表"
              onClick={() => void loadSessions()}
            >
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            </Button>
            <Button
              ref={closeRef}
              type="button"
              variant="ghost"
              size="icon-sm"
              className="max-md:size-(--xy-touch) max-md:min-h-(--xy-touch) max-md:min-w-(--xy-touch)"
              disabled={bulkBusy || revokingId !== null}
              aria-label="关闭已登录设备管理"
              onClick={handleClose}
            >
              <Icon name="close" size={16} />
            </Button>
          </div>
        </header>

        <div className="xy-devices-modal-body">
          {error && (
            <div className="xy-devices-alert" role="alert">
              <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">{error}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => void loadSessions()}>
                重试
              </Button>
            </div>
          )}
          {actionNotice && (
            <p className="mb-3 text-xs text-xy-accent" role="status">
              {actionNotice}
            </p>
          )}
          {loading ? (
            <div className="xy-devices-list" aria-busy="true" aria-label="正在加载设备列表">
              {[0, 1].map((idx) => (
                <div key={idx} className="xy-device-row xy-device-row-skeleton">
                  <Skeleton tone="subtle" className="size-9 shrink-0 rounded-lg" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton tone="strong" className="h-3.5 w-32 rounded-full" />
                    <Skeleton className="h-3 w-48 rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : sessions.length === 0 ? (
            <p className="py-6 text-center text-sm text-xy-text-secondary">暂无活跃的登录设备记录。</p>
          ) : (
            <ul className="xy-devices-list" aria-label="活跃设备列表">
              {sessions.map((item) => {
                const title = item.deviceLabel || (item.current ? "当前浏览器会话" : "已登录设备");
                const methodLabel = AUTH_METHOD_LABELS[item.authMethod] ?? "";
                const metaParts = [
                  methodLabel,
                  formatSafeLocation(item.location),
                  formatRelativeTime(item.lastSeenAt),
                ].filter(Boolean);
                const revoking = revokingId === item.id;
                return (
                  <li key={item.id} className={`xy-device-row ${item.current ? "is-current" : ""}`}>
                    <div className="xy-device-icon">
                      <DevicePlatformIcon platform={item.platform} />
                    </div>
                    <div className="xy-device-info">
                      <div className="xy-device-title-line">
                        <strong className="truncate text-sm font-medium text-xy-text">{title}</strong>
                        {item.current && <span className="xy-device-current-badge">当前设备</span>}
                      </div>
                      {metaParts.length > 0 && (
                        <p className="xy-device-meta">{metaParts.join(" · ")}</p>
                      )}
                      <p className="xy-device-time">
                        登录于 {formatDateTime(item.createdAt)}
                        {item.expiresAt ? ` · ${formatExpiryHint(item.expiresAt)}` : ""}
                      </p>
                    </div>
                    <div className="xy-device-action">
                      {item.current ? (
                        <span className="text-xs text-xy-text-muted">使用中</span>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={anyBusy}
                          aria-label={`下线 ${title}`}
                          onClick={() => void handleRevokeOne(item)}
                        >
                          {revoking ? "下线中…" : "下线"}
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <footer className="xy-devices-modal-footer">
          {confirmMode === "others" ? (
            <div className="xy-devices-confirm-box" role="region" aria-label="确认退出其他设备">
              <p className="text-xs text-xy-text-secondary">
                将立即下线除当前设备外的全部 {otherCount} 台在线设备，当前设备保持登录。
              </p>
              <div className="xy-devices-confirm-actions">
                <Button type="button" variant="ghost" size="sm" autoFocus disabled={bulkBusy} onClick={() => setConfirmMode(null)}>
                  取消
                </Button>
                <Button type="button" variant="destructive" size="sm" disabled={bulkBusy} onClick={() => void handleRevokeOthers()}>
                  {bulkBusy ? "正在退出…" : "确认退出其他设备"}
                </Button>
              </div>
            </div>
          ) : confirmMode === "all" ? (
            <div className="xy-devices-confirm-box" role="region" aria-label="确认退出全部设备">
              <p className="text-xs text-xy-text-secondary">
                将立即注销本账号在当前设备及其他所有浏览器和客户端的登录状态，之后需要重新登录。
              </p>
              <div className="xy-devices-confirm-actions">
                <Button type="button" variant="ghost" size="sm" autoFocus disabled={bulkBusy} onClick={() => setConfirmMode(null)}>
                  取消
                </Button>
                <Button type="button" variant="destructive" size="sm" disabled={bulkBusy} onClick={() => void handleLogoutAll()}>
                  {bulkBusy ? "正在退出…" : "确认退出全部设备"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="xy-devices-footer-actions">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="xy-devices-footer-danger text-xy-danger"
                disabled={anyBusy}
                onClick={() => setConfirmMode("all")}
              >
                <LogOut className="size-3.5" aria-hidden="true" />
                退出全部设备
              </Button>
              <div className="xy-devices-footer-primary">
                {otherCount > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={anyBusy}
                    onClick={() => setConfirmMode("others")}
                  >
                    退出其他设备（{otherCount} 台）
                  </Button>
                )}
                <Button type="button" variant="default" size="sm" disabled={bulkBusy} onClick={handleClose}>
                  完成
                </Button>
              </div>
            </div>
          )}
        </footer>
      </div>
    </ResponsiveDialog>
  );
}
