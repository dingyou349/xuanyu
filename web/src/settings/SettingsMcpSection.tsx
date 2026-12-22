import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Plug,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Trash2,
  Unplug,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  applyDesktopMcpConfig,
  FALLBACK_MANUAL_SNIPPETS,
  fetchDesktopMcpStatus,
  isDesktopMcpSupported,
  openDesktopMcpConfigDir,
  readMcpPreferences,
  runDesktopMcpCheck,
  saveMcpPreferences,
  type McpActionReport,
  type McpCheckPayload,
  type McpClientId,
  type McpPreferences,
  type McpStatusPayload,
} from "../platform/desktopMcpBridge";
import { SettingsMcpClientCard } from "./SettingsMcpClientCard";
import { SettingsMcpDiagnosticDrawer } from "./SettingsMcpDiagnosticDrawer";
import { SettingsMcpManualCard } from "./SettingsMcpManualCard";
import "./settings-mcp.css";

const SUPPORTED_CLIENT_OVERVIEW: readonly { name: string; desc: string }[] = [
  { name: "Claude Code", desc: "自动写入接入配置并同步玄语使用规范" },
  { name: "Claude Desktop", desc: "自动写入桌面端配置，重启后直接可用" },
  { name: "Codex", desc: "安全分段写入配置文件并同步使用规范，保留你原有设置" },
  { name: "Antigravity", desc: "自动写入全局配置并安装玄语使用规范" },
];

export function SettingsMcpSection() {
  const desktopSupported = isDesktopMcpSupported();
  const [prefs, setPrefs] = useState<McpPreferences>(() => readMcpPreferences());
  const [status, setStatus] = useState<McpStatusPayload | null>(null);
  const [checkResult, setCheckResult] = useState<McpCheckPayload | null>(null);
  const [lastReports, setLastReports] = useState<McpActionReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmUninstallAll, setConfirmUninstallAll] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [noticeMessage, setNoticeMessage] = useState("");

  const loadStatus = useCallback(
    async (nextPrefs: McpPreferences) => {
      if (!desktopSupported) return;
      setLoading(true);
      setErrorMessage("");
      try {
        const res = await fetchDesktopMcpStatus(nextPrefs);
        setStatus(res);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : String(err));
      } finally {
        setLoading(false);
      }
    },
    [desktopSupported],
  );

  useEffect(() => {
    void loadStatus(prefs);
  }, [loadStatus, prefs]);

  const updatePrefs = (patch: Partial<McpPreferences>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveMcpPreferences(next);
    setNoticeMessage("选项已更新；如需同步到已接入的 AI 工具，请点击“一键全部配置”或单卡“同步更新”。");
  };

  const handleApply = async (targets: string[], action: "install" | "uninstall", key: string) => {
    setBusyKey(key);
    setErrorMessage("");
    setNoticeMessage("");
    setConfirmUninstallAll(false);
    try {
      const res = await applyDesktopMcpConfig({
        targets,
        action,
        readOnly: prefs.readOnly,
        isolateData: prefs.isolateData,
      });
      setStatus(res.status);
      setLastReports(res.reports);
      setNoticeMessage(
        action === "install"
          ? "配置已完成并已自动备份原文件，重启对应的 AI 客户端即可生效。"
          : "已安全移除对应客户端的玄语接入项，你的本地档案与原配置均未受影响。",
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyKey(null);
    }
  };

  const handleRunCheck = async () => {
    setBusyKey("check");
    setErrorMessage("");
    setNoticeMessage("");
    try {
      const res = await runDesktopMcpCheck(prefs);
      setCheckResult(res);
      setStatus(res.status);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyKey(null);
    }
  };

  const handleOpenDir = async (targetId: McpClientId) => {
    setErrorMessage("");
    try {
      await openDesktopMcpConfigDir(targetId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  };

  if (!desktopSupported) {
    return (
      <div>
        <header className="xy-cgpt-settings-section-head">
          <h3 className="xy-cgpt-settings-section-title">AI 工具接入</h3>
          <p className="xy-cgpt-settings-section-desc">
            把玄语的离线排盘、186 部古籍、中国玄学史与本地档案接入你常用的外部 AI 助手。
          </p>
        </header>

        <div className="xy-mcp-stack">
          <div className="xy-mcp-banner">
            <div className="flex items-start gap-2.5">
              <Plug className="size-4 shrink-0 mt-0.5 text-xy-accent" aria-hidden="true" />
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium text-xy-text">请使用玄语桌面版一键配置本机 AI 客户端</span>
                <p className="m-0 text-xs text-xy-text-secondary leading-relaxed">
                  网页端与移动版无法直接读写你电脑上的软件配置。安装并打开玄语 Windows 桌面版后，
                  可在此页面一键完成配置、检查状态或安全卸载，全程本地离线运行。
                </p>
              </div>
            </div>
          </div>

          <div className="xy-mcp-client-grid">
            {SUPPORTED_CLIENT_OVERVIEW.map((item) => (
              <div key={item.name} className="xy-mcp-client-card">
                <div className="xy-mcp-client-head">
                  <h4 className="xy-mcp-client-title">{item.name}</h4>
                  <span className="xy-mcp-badge">桌面版一键支持</span>
                </div>
                <p className="m-0 text-xs text-xy-text-muted leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <SettingsMcpManualCard
            jsonSnippet={FALLBACK_MANUAL_SNIPPETS.json}
            tomlSnippet={FALLBACK_MANUAL_SNIPPETS.toml}
            defaultOpen
          />
        </div>
      </div>
    );
  }

  const clients = status?.clients ?? [];
  const configuredCount = status?.summary?.configured ?? 0;
  const detectedCount = status?.summary?.detected ?? 0;
  const attentionCount = status?.summary?.needsAttention ?? 0;
  const binaryReady = Boolean(status?.binaryReady);
  const anyBusy = busyKey !== null || loading;

  return (
    <div>
      <header className="xy-cgpt-settings-section-head">
        <h3 className="xy-cgpt-settings-section-title">AI 工具接入</h3>
        <p className="xy-cgpt-settings-section-desc">
          将玄语的离线排盘、典籍馆、玄学史与本机命盘库一键接入你电脑上的 AI 客户端；每次改动都会自动备份原配置。
        </p>
      </header>

      <div className="xy-cgpt-stat-strip" aria-label="AI 工具接入概览">
        <div className="xy-cgpt-stat-cell">
          <span className="xy-cgpt-stat-num">
            {configuredCount} / {clients.length || 4}
          </span>
          <span className="xy-cgpt-stat-label">已接入客户端</span>
        </div>
        <div className="xy-cgpt-stat-cell">
          <span className="xy-cgpt-stat-num">{detectedCount}</span>
          <span className="xy-cgpt-stat-label">本机已检测到</span>
        </div>
        <div className="xy-cgpt-stat-cell">
          <span className="xy-cgpt-stat-num">{status?.toolCount ?? 19}</span>
          <span className="xy-cgpt-stat-label">开放离线能力</span>
        </div>
      </div>

      <div className="xy-mcp-stack">
        {!binaryReady && status ? (
          <div className="xy-mcp-banner is-warning" role="alert">
            <div className="flex items-start gap-2">
              <AlertTriangle className="size-4 shrink-0 mt-0.5 text-xy-warning" aria-hidden="true" />
              <div className="text-xs text-xy-text-secondary leading-relaxed">
                <strong className="text-xy-text">未检测到内置接入服务程序</strong>
                ：当前安装目录缺少 <code>xuanyu-mcp.exe</code>，请重新安装最新玄语桌面版后再执行一键配置。
              </div>
            </div>
          </div>
        ) : null}

        <div className="xy-mcp-toolbar">
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={anyBusy || !binaryReady}
            onClick={() => void handleApply(["all"], "install", "install-all")}
          >
            <Plug className="size-3.5" aria-hidden="true" />
            <span>
              {busyKey === "install-all"
                ? "正在配置…"
                : configuredCount > 0 && attentionCount > 0
                  ? "一键全部同步"
                  : "一键全部配置"}
            </span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={anyBusy}
            onClick={() => void handleRunCheck()}
          >
            <Stethoscope className="size-3.5" aria-hidden="true" />
            <span>{busyKey === "check" ? "检查中…" : "检查配置"}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={anyBusy}
            onClick={() => void loadStatus(prefs)}
            aria-label="刷新状态"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>刷新</span>
          </Button>

          {configuredCount > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={anyBusy}
              onClick={() => setConfirmUninstallAll(true)}
            >
              <Unplug className="size-3.5" aria-hidden="true" />
              <span>一键全部卸载</span>
            </Button>
          ) : null}
        </div>

        {confirmUninstallAll ? (
          <div className="xy-mcp-banner is-danger" role="alert">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-xy-text leading-relaxed">
                确认要从全部 AI 客户端移除玄语接入项及使用规范吗？该操作会自动备份原配置文件，且绝不会删除你的命盘档案。
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setConfirmUninstallAll(false)}
                >
                  <span>取消</span>
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="xs"
                  disabled={anyBusy}
                  onClick={() => void handleApply(["all"], "uninstall", "uninstall-all")}
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  <span>{busyKey === "uninstall-all" ? "正在卸载…" : "确认卸载"}</span>
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {errorMessage ? (
          <div className="xy-mcp-banner is-danger" role="alert">
            <span className="text-xs text-xy-danger">{errorMessage}</span>
          </div>
        ) : null}

        {noticeMessage ? (
          <p className="xy-cgpt-summary-note mt-0" role="status">
            {noticeMessage}
          </p>
        ) : null}

        <div className="xy-cgpt-row-list">
          <div className="xy-cgpt-row xy-cgpt-row-switch">
            <div className="xy-cgpt-row-copy">
              <span className="xy-cgpt-row-label">
                <ShieldCheck className="size-4 text-xy-text-secondary" aria-hidden="true" />
                <span>只读保护模式</span>
              </span>
              <p className="xy-cgpt-row-hint">
                开启后，外部 AI 只能排盘、查典籍和读取档案，无法向你的本地档案库写入新命盘
              </p>
            </div>
            <div className="xy-cgpt-row-control">
              <Switch
                aria-label="只读保护模式"
                checked={prefs.readOnly}
                onCheckedChange={(checked) => updatePrefs({ readOnly: Boolean(checked) })}
              />
            </div>
          </div>

          <div className="xy-cgpt-row xy-cgpt-row-switch">
            <div className="xy-cgpt-row-copy">
              <span className="xy-cgpt-row-label">使用独立档案目录</span>
              <p className="xy-cgpt-row-hint">
                关闭时默认与玄语桌面端共享同一档案库；开启后外部 AI 将使用隔离目录，互不影响
              </p>
            </div>
            <div className="xy-cgpt-row-control">
              <Switch
                aria-label="使用独立档案目录"
                checked={prefs.isolateData}
                onCheckedChange={(checked) => updatePrefs({ isolateData: Boolean(checked) })}
              />
            </div>
          </div>
        </div>

        <SettingsMcpDiagnosticDrawer checkResult={checkResult} lastReports={lastReports} />

        <div>
          <h4 className="xy-cgpt-subhead mt-0">支持的 AI 客户端</h4>
          <div className="xy-mcp-client-grid">
            {clients.map((client) => (
              <SettingsMcpClientCard
                key={client.id}
                client={client}
                anyBusy={anyBusy}
                busyKey={busyKey}
                binaryReady={binaryReady}
                onInstall={(id) => void handleApply([id], "install", `install-${id}`)}
                onUninstall={(id) => void handleApply([id], "uninstall", `uninstall-${id}`)}
                onOpenDir={(id) => void handleOpenDir(id)}
              />
            ))}
          </div>
        </div>

        <SettingsMcpManualCard
          jsonSnippet={status?.snippets?.json || FALLBACK_MANUAL_SNIPPETS.json}
          tomlSnippet={status?.snippets?.toml || FALLBACK_MANUAL_SNIPPETS.toml}
        />
      </div>
    </div>
  );
}
