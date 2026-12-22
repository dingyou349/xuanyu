import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  checkClientUpdateNow,
  createWebFallbackUpdateState,
  downloadClientUpdate,
  fetchClientUpdateState,
  formatUpdateBytes,
  installClientUpdate,
  OSS_RELEASES_PAGE_URL,
  saveClientUpdatePreferences,
  subscribeClientUpdateProgress,
  type ClientUpdateState,
  type UpdateSourceMode,
} from "../platform/clientUpdaterBridge";
import "./settings-update.css";

const SOURCE_MODE_OPTIONS: readonly { value: UpdateSourceMode; label: string; hint: string }[] = [
  { value: "auto", label: "自动优先", hint: "优先 GitHub Releases 权威源，失败自动切换镜像源" },
  { value: "mirror", label: "镜像优先", hint: "优先尝试备用镜像源，不可用时回退 GitHub Releases" },
  { value: "github", label: "仅开源源", hint: "始终直连 GitHub Releases 获取签名清单与补丁" },
  { value: "custom", label: "自定义源", hint: "支持填写自定义 HTTPS 清单地址或加速代理前缀" },
];

function platformLabel(platform: string): string {
  if (platform === "windows") return "Windows 桌面版";
  if (platform === "android") return "Android 离线版";
  return "网页端";
}

export interface SettingsUpdateCardProps {
  appVersion?: string;
}

export function SettingsUpdateCard({ appVersion = "0.3.0" }: SettingsUpdateCardProps) {
  const [state, setState] = useState<ClientUpdateState>(() => createWebFallbackUpdateState(appVersion));
  const [busyAction, setBusyAction] = useState<"check" | "download" | "install" | "prefs" | null>(null);
  const [showPrefs, setShowPrefs] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const [notice, setNotice] = useState("");
  const [errorText, setErrorText] = useState("");

  const loadState = useCallback(async () => {
    try {
      const next = await fetchClientUpdateState(appVersion);
      setState(next);
      setCustomInput(next.preferences.customFeedUrl || "");
      setErrorText(next.error || "");
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : String(err));
    }
  }, [appVersion]);

  useEffect(() => {
    void loadState();
    let unsub: (() => void) | null = null;
    let disposed = false;
    void subscribeClientUpdateProgress((progress) => {
      if (disposed) return;
      setState((prev) => ({
        ...prev,
        phase: progress.phase,
        progress,
      }));
    }).then((fn) => {
      if (disposed) fn();
      else unsub = fn;
    });
    return () => {
      disposed = true;
      unsub?.();
    };
  }, [loadState]);

  const handleCheck = async () => {
    setBusyAction("check");
    setErrorText("");
    setNotice("");
    try {
      const next = await checkClientUpdateNow();
      setState(next);
      if (!next.available) {
        setNotice("当前已是最新版本。");
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownload = async () => {
    setBusyAction("download");
    setErrorText("");
    setNotice("");
    try {
      const next = await downloadClientUpdate();
      setState(next);
      if (next.available?.stagedReady) {
        setNotice("新版安装包已通过签名校验，随时可以安装。");
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleInstall = async () => {
    setBusyAction("install");
    setErrorText("");
    setNotice("");
    try {
      await installClientUpdate();
      setNotice(
        state.platform === "android"
          ? "已唤起系统安装器，请按系统提示完成覆盖升级。"
          : "正在启动安装程序并自动重开玄语…",
      );
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdatePrefs = async (
    patch: Partial<{ autoCheck: boolean; sourceMode: UpdateSourceMode; customFeedUrl: string }>,
    savedHint?: string,
  ) => {
    setBusyAction("prefs");
    setErrorText("");
    setNotice("");
    try {
      const next = await saveClientUpdatePreferences(patch);
      setState(next);
      setCustomInput(next.preferences.customFeedUrl || "");
      if (savedHint) setNotice(savedHint);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAction(null);
    }
  };

  const available = state.available;
  const progress = state.progress;
  const isBusy = busyAction !== null;
  const isDownloading =
    busyAction === "download" ||
    state.phase === "downloading" ||
    state.phase === "patching" ||
    state.phase === "verifying";

  return (
    <div className="xy-upd-card" data-testid="settings-update-card">
      <div className="xy-upd-head">
        <div className="flex flex-col gap-1">
          <div className="xy-upd-title-row">
            <h4 className="xy-upd-title">软件更新与增量升级</h4>
            <span className="xy-upd-pill">v{state.currentVersion || appVersion}</span>
            <span className="xy-upd-pill">{platformLabel(state.platform)}</span>
            {state.supported && state.configured ? (
              <span className="xy-upd-pill is-ok">
                <ShieldCheck className="size-3" aria-hidden="true" />
                <span>签名验真已启用</span>
              </span>
            ) : null}
          </div>
          <p className="m-0 text-xs text-xy-text-muted leading-relaxed">
            {state.supported
              ? state.configured
                ? "自动通过签名校验获取增量补丁，仅下载变动部分；你的本地命盘档案不受升级影响。"
                : "当前为本地开发构建，未绑定发布验签公钥；安装正式开源发布包后即可一键自动增量更新。"
              : "网页端随访问自动保持最新。Windows 桌面版与 Android 离线版均内置签名验真与增量补丁自动升级。"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {state.supported ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={isBusy || !state.configured}
              onClick={() => void handleCheck()}
            >
              <RefreshCw
                className={`size-3.5 ${busyAction === "check" ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>{busyAction === "check" ? "检查中…" : "检查更新"}</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => window.open(OSS_RELEASES_PAGE_URL, "_blank", "noopener,noreferrer")}
            >
              <ExternalLink className="size-3.5" aria-hidden="true" />
              <span>开源发布页</span>
            </Button>
          )}
          {state.supported ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              aria-expanded={showPrefs}
              onClick={() => setShowPrefs((prev) => !prev)}
            >
              <span>更新源设置</span>
              {showPrefs ? (
                <ChevronUp className="size-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="size-3.5" aria-hidden="true" />
              )}
            </Button>
          ) : null}
        </div>
      </div>

      {available ? (
        <div className="xy-upd-release">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="size-4 text-xy-accent" aria-hidden="true" />
              <span className="text-sm font-semibold text-xy-text">发现新版本 v{available.version}</span>
              {available.canUseDelta && available.deltaSizeBytes ? (
                <span className="xy-upd-pill is-accent">
                  增量补丁 {formatUpdateBytes(available.deltaSizeBytes)} · 节省 {available.savedPercent}%
                </span>
              ) : (
                <span className="xy-upd-pill">完整包 {formatUpdateBytes(available.fullSizeBytes)}</span>
              )}
            </div>
            {available.publishedAt ? (
              <span className="text-[11px] text-xy-text-muted">
                发布于 {new Date(available.publishedAt).toLocaleDateString()}
              </span>
            ) : null}
          </div>

          {available.releaseNotes ? (
            <pre className="xy-upd-notes">{available.releaseNotes}</pre>
          ) : null}

          {isDownloading && progress ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs text-xy-text-secondary">
                <span>{progress.message}</span>
                <span>
                  {progress.percent}%（{formatUpdateBytes(progress.downloadedBytes)} /{" "}
                  {formatUpdateBytes(progress.totalBytes)}）
                </span>
              </div>
              <div className="xy-upd-progress-track" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}>
                <div className="xy-upd-progress-fill" style={{ width: `${Math.max(4, progress.percent)}%` }} />
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11.5px] text-xy-text-muted">
              {available.canUseDelta && available.deltaSizeBytes
                ? `完整安装包 ${formatUpdateBytes(available.fullSizeBytes)}，本次仅需下载 ${formatUpdateBytes(available.deltaSizeBytes)} 差量补丁`
                : "本次将下载经签名的完整离线安装包并校验哈希"}
            </span>
            <div className="flex items-center gap-2">
              {available.stagedReady ? (
                <Button
                  type="button"
                  variant="default"
                  size="xs"
                  disabled={isBusy}
                  onClick={() => void handleInstall()}
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  <span>{state.platform === "android" ? "立即安装新版" : "重启并安装更新"}</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="default"
                  size="xs"
                  disabled={isBusy}
                  onClick={() => void handleDownload()}
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  <span>{isDownloading ? "正在获取更新…" : "立即下载更新"}</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {notice ? (
        <div className="flex items-center gap-1.5 text-xs text-xy-success" role="status">
          <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      ) : null}

      {errorText ? (
        <p className="m-0 text-xs text-xy-danger" role="alert">
          {errorText}
        </p>
      ) : null}

      {state.supported && showPrefs ? (
        <div className="xy-upd-prefs">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-xy-text">启动后自动后台检查更新</span>
              <span className="text-[11.5px] text-xy-text-muted">
                定期在后台拉取签名更新清单，不打断当前使用
                {state.preferences.lastCheckedAt
                  ? ` · 上次检查：${new Date(state.preferences.lastCheckedAt).toLocaleString()}`
                  : ""}
              </span>
            </div>
            <Switch
              aria-label="启动后自动后台检查更新"
              checked={state.preferences.autoCheck}
              disabled={isBusy}
              onCheckedChange={(checked) =>
                void handleUpdatePrefs({ autoCheck: Boolean(checked) }, "自动检查偏好已保存。")
              }
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-xy-text">更新源策略</span>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="更新源策略">
              {SOURCE_MODE_OPTIONS.map((opt) => {
                const active = state.preferences.sourceMode === opt.value;
                return (
                  <Button
                    key={opt.value}
                    type="button"
                    variant={active ? "secondary" : "outline"}
                    size="xs"
                    aria-pressed={active}
                    disabled={isBusy}
                    onClick={() => void handleUpdatePrefs({ sourceMode: opt.value }, `已切换为「${opt.label}」。`)}
                  >
                    <span>{opt.label}</span>
                  </Button>
                );
              })}
            </div>
            <span className="text-[11.5px] text-xy-text-muted">
              {SOURCE_MODE_OPTIONS.find((o) => o.value === state.preferences.sourceMode)?.hint}
            </span>
          </div>

          {state.preferences.sourceMode === "custom" ? (
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="url"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="输入 HTTPS 更新清单地址或加速代理前缀（如 https://mirror.example/）"
                aria-label="自定义更新源地址"
                className="flex-1 min-w-[220px]"
              />
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={isBusy}
                onClick={() =>
                  void handleUpdatePrefs(
                    { sourceMode: "custom", customFeedUrl: customInput },
                    "自定义更新源已保存。",
                  )
                }
              >
                <span>保存地址</span>
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
