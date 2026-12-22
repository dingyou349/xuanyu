import { formatCredits } from "../../../../shared/ai/subscription-presets.mjs";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Crown, RefreshCw, Wallet } from "lucide-react";
import type { AiMode } from "../../aiModelService";
import type { AiActiveQuotaSummary } from "../panel/useAiServerCatalog";
import {
  formatPeriodEndDate,
  formatRateLimitSummary,
  formatResetCountdown,
  formatTokenCount,
  type ProviderQuotaSnapshot,
} from "../providerTelemetry";

export interface OracleQuotaMeterData {
  mode: AiMode;
  providerId?: string;
  providerName?: string;
  customQuota?: ProviderQuotaSnapshot | null;
  serverQuota?: AiActiveQuotaSummary | null;
  loading?: boolean;
  onRefresh?: () => void;
  onOpenSubscription?: () => void;
}

export function OracleQuotaSection({
  quotaMeter,
  hasContext,
  onClosePopover,
}: {
  quotaMeter: OracleQuotaMeterData;
  hasContext: boolean;
  onClosePopover: () => void;
}) {
  const customQuota = quotaMeter.mode === "custom" ? quotaMeter.customQuota ?? null : null;
  const serverQuota = quotaMeter.mode === "server" ? quotaMeter.serverQuota ?? null : null;
  const rateLimitLine = formatRateLimitSummary(customQuota?.rateLimit);

  return (
    <div className={`xy-telemetry-section${hasContext ? " is-quota-block" : ""}`}>
      <div className="xy-oracle-pop-head">
        <span className="xy-oracle-pop-kicker">
          {quotaMeter.mode === "server" ? "云端额度" : `${quotaMeter.providerName || "服务"} 额度`}
        </span>
        {quotaMeter.mode === "custom" && quotaMeter.onRefresh && customQuota?.status !== "local-free" && (
          <ShadcnButton
            type="button"
            variant="ghost"
            size="xs"
            className="xy-oracle-pop-link xy-telemetry-refresh-btn"
            disabled={quotaMeter.loading}
            onClick={() => quotaMeter.onRefresh?.()}
          >
            <RefreshCw size={11} className={quotaMeter.loading ? "is-spinning" : undefined} aria-hidden="true" />
            {quotaMeter.loading ? "刷新中…" : "刷新"}
          </ShadcnButton>
        )}
      </div>

      {quotaMeter.mode === "server" ? (
        serverQuota ? (
          serverQuota.unlimited ? (
            <div className="xy-telemetry-quota-body">
              <div className="xy-telemetry-quota-summary-head xy-telemetry-num">
                <strong>不限次数</strong>
                <span>已开放全部可用云端模型，无积分与次数限制</span>
              </div>
            </div>
          ) : (
            <div className="xy-telemetry-quota-body">
              <div className="xy-telemetry-quota-summary-head xy-telemetry-num">
                <strong>剩余 {formatCredits(serverQuota.totalRemaining)} 积分</strong>
                <span>
                  免费 {formatCredits(serverQuota.freeRemaining)} · 套餐 {formatCredits(serverQuota.benefitRemaining)}
                </span>
              </div>
              {quotaMeter.onOpenSubscription && (
                <div className="xy-oracle-pop-foot">
                  <ShadcnButton
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      onClosePopover();
                      quotaMeter.onOpenSubscription?.();
                    }}
                  >
                    <Crown size={12} aria-hidden="true" />
                    订阅与额度
                  </ShadcnButton>
                </div>
              )}
            </div>
          )
        ) : (
          <p className="xy-telemetry-quota-muted">登录后查看额度</p>
        )
      ) : customQuota ? (
        <div className="xy-telemetry-quota-body">
          <div className="xy-telemetry-quota-summary-head">
            <strong>
              {customQuota.windows?.length ? customQuota.planName || "套餐额度" : customQuota.headline}
            </strong>
            <div className="xy-telemetry-quota-chips xy-telemetry-num">
              {customQuota.periodEnd && formatPeriodEndDate(customQuota.periodEnd) && (
                <span className="xy-telemetry-chip">至 {formatPeriodEndDate(customQuota.periodEnd)}</span>
              )}
              {customQuota.balanceLabel && (
                <span className="xy-telemetry-chip is-accent">{customQuota.balanceLabel}</span>
              )}
            </div>
          </div>

          {customQuota.windows && customQuota.windows.length > 0 ? (
            <div className="xy-telemetry-quota-windows">
              {customQuota.windows.map((win) => {
                const wpct = Math.min(100, Math.max(0, win.percentUsed));
                const wlevel = wpct >= 92 ? "danger" : wpct >= 75 ? "warn" : "normal";
                const resetText = formatResetCountdown(win.resetsAt);
                const winLabel = win.label.replace(/窗口$/, "").replace(/^7 日$/, "7 天").replace(/^月度$/, "本月");
                return (
                  <div key={win.id} className="xy-telemetry-quota-win">
                    <div className="xy-telemetry-quota-win-head">
                      <span>{winLabel}</span>
                      <span className="xy-telemetry-num">
                        <strong>{wpct}%</strong>
                        {resetText ? ` · ${resetText}` : ""}
                      </span>
                    </div>
                    <div className="xy-context-meter-bar" aria-label={`${winLabel}已用 ${wpct}%`}>
                      <div
                        className="xy-context-meter-fill"
                        data-level={wlevel}
                        style={{ width: `${wpct > 0 ? Math.max(2, wpct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <>
              {customQuota.detail && <p className="xy-telemetry-quota-muted">{customQuota.detail}</p>}
              {customQuota.usedPercent !== undefined && (
                <div className="xy-context-meter-bar" aria-label={`已用 ${customQuota.usedPercent}%`}>
                  <div
                    className="xy-context-meter-fill"
                    data-level={customQuota.usedPercent >= 92 ? "danger" : customQuota.usedPercent >= 75 ? "warn" : "normal"}
                    style={{ width: `${Math.max(2, Math.min(100, customQuota.usedPercent))}%` }}
                  />
                </div>
              )}
            </>
          )}

          {rateLimitLine && (
            <p className="xy-telemetry-ratelimit-row xy-telemetry-num">
              <span>可用频率</span>
              <span>{rateLimitLine}</span>
            </p>
          )}

          {customQuota.localUsage && customQuota.localUsage.requests > 0 && (
            <p
              className="xy-telemetry-local-foot xy-telemetry-num"
              title={`输入 ${formatTokenCount(customQuota.localUsage.promptTokens)} · 输出 ${formatTokenCount(customQuota.localUsage.completionTokens)}`}
            >
              本机已用 {customQuota.localUsage.requests} 次
            </p>
          )}
        </div>
      ) : (
        <div className="xy-telemetry-quota-empty">
          <span className="xy-telemetry-quota-muted">暂无额度数据</span>
          {quotaMeter.onRefresh && (
            <ShadcnButton
              type="button"
              variant="outline"
              size="xs"
              disabled={quotaMeter.loading}
              onClick={() => quotaMeter.onRefresh?.()}
            >
              <Wallet size={12} aria-hidden="true" />
              {quotaMeter.loading ? "查询中…" : "查询"}
            </ShadcnButton>
          )}
        </div>
      )}
    </div>
  );
}
