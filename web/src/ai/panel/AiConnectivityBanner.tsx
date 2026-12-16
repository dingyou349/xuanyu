import { AlertTriangle, Compass, Crown, LogIn, PlugZap, RefreshCw, WifiOff } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import type { AiMode } from "../../aiModelService";
import type { Session } from "../../types";
import type { AiConnectivityState } from "./useAiConnectivityCheck";
import "../ai-connectivity.css";

export interface AiConnectivityBannerProps {
  connectivity: AiConnectivityState;
  aiMode: AiMode;
  session?: Session | null;
  hasCustomProvider: boolean;
  onRecheck: () => void;
  onDeepPing: () => void;
  onOpenCustomConfig: () => void;
  onOpenAuth?: () => void;
  onOpenSubscription: () => void;
  onSwitchToServer: () => void;
}

/**
 * Compact Horological-Codex connectivity status & dual-CTA onboarding banner
 * rendered above the AI composer when the active model is disconnected, unconfigured,
 * signed-out, or quota-exhausted.
 */
export function AiConnectivityBanner({
  connectivity,
  aiMode,
  session,
  hasCustomProvider,
  onRecheck,
  onDeepPing,
  onOpenCustomConfig,
  onOpenAuth,
  onOpenSubscription,
  onSwitchToServer,
}: AiConnectivityBannerProps) {
  if (connectivity.status === "idle" || connectivity.status === "connected" || connectivity.status === "checking") {
    return null;
  }

  const isConfigCorrupted =
    connectivity.status === "unconfigured" && /无法读取|损坏/.test(connectivity.detail);
  const isModelReselectNeeded =
    connectivity.status === "unconfigured" && hasCustomProvider && /重新选择/.test(connectivity.detail);
  const isCalmOffline =
    connectivity.status === "signed-out" ||
    (connectivity.status === "unconfigured" && !isConfigCorrupted && !isModelReselectNeeded);

  const tone = isCalmOffline
    ? "is-muted"
    : connectivity.status === "unverified" || connectivity.status === "quota-exhausted" || isConfigCorrupted || isModelReselectNeeded
      ? "is-warn"
      : "is-danger";

  const IconComp = isCalmOffline
    ? Compass
    : connectivity.status === "quota-exhausted"
      ? Crown
      : connectivity.status === "unverified" || isConfigCorrupted || isModelReselectNeeded
        ? AlertTriangle
        : WifiOff;

  const displayHeadline = isCalmOffline ? "排盘与历典可离线使用" : connectivity.headline;
  const displayDetail = isCalmOffline
    ? connectivity.status === "signed-out"
      ? "接入个人自定义模型或登录账号后启用 AI 深度解读（登录后每日享免费云端额度）。"
      : "接入个人自定义模型（如 DeepSeek、本地 Ollama）或登录账号后启用 AI 深度解读。"
    : connectivity.detail;

  return (
    <div
      className={`xy-ai-conn-banner ${tone}`}
      role={tone === "is-danger" ? "alert" : "status"}
      aria-label="模型连通性提示"
    >
      <div className="xy-ai-conn-main">
        <IconComp className="xy-ai-conn-icon" size={16} aria-hidden="true" />
        <div className="xy-ai-conn-copy">
          <strong className="xy-ai-conn-title">{displayHeadline}</strong>
          <span className="xy-ai-conn-detail">{displayDetail}</span>
        </div>
      </div>

      <div className="xy-ai-conn-actions">
        {connectivity.status === "quota-exhausted" ? (
          <>
            <ShadcnButton type="button" size="sm" variant="default" onClick={onOpenSubscription}>
              <Crown size={13} aria-hidden="true" />
              升级
            </ShadcnButton>
            <ShadcnButton type="button" size="sm" variant="outline" onClick={onOpenCustomConfig}>
              <PlugZap size={13} aria-hidden="true" />
              {hasCustomProvider ? "换模型" : "添加模型"}
            </ShadcnButton>
          </>
        ) : (
          <>
            <ShadcnButton type="button" size="sm" variant="outline" onClick={onOpenCustomConfig}>
              <PlugZap size={13} aria-hidden="true" />
              去设置
            </ShadcnButton>
            {!session && onOpenAuth ? (
              <ShadcnButton
                type="button"
                size="sm"
                variant={isCalmOffline ? "secondary" : "default"}
                onClick={onOpenAuth}
              >
                <LogIn size={13} aria-hidden="true" />
                登录
              </ShadcnButton>
            ) : session && aiMode === "custom" ? (
              <ShadcnButton type="button" size="sm" variant="secondary" onClick={onSwitchToServer}>
                切云端模型
              </ShadcnButton>
            ) : session && aiMode === "server" ? (
              <ShadcnButton type="button" size="sm" variant="secondary" onClick={onOpenSubscription}>
                <Crown size={13} aria-hidden="true" />
                订阅与额度
              </ShadcnButton>
            ) : null}
          </>
        )}

        {aiMode === "custom" && connectivity.status !== "unconfigured" && (
          <ShadcnButton
            type="button"
            size="sm"
            variant="ghost"
            disabled={connectivity.pinging}
            onClick={onDeepPing}
          >
            <RefreshCw size={13} className={connectivity.pinging ? "xy-ai-conn-spin" : undefined} aria-hidden="true" />
            {connectivity.pinging ? "测试中…" : "测试连接"}
          </ShadcnButton>
        )}

        {((aiMode === "server" && connectivity.status !== "signed-out") || connectivity.status === "disconnected") && (
          <ShadcnButton type="button" size="sm" variant="ghost" onClick={onRecheck}>
            <RefreshCw size={13} aria-hidden="true" />
            重试
          </ShadcnButton>
        )}
      </div>
    </div>
  );
}
