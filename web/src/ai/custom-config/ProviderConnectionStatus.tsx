import { Button } from "@/components/ui/button";
import { CircleAlert, ExternalLink, Wallet } from "lucide-react";
import type { diagnoseConnectionFailure } from "../../../../shared/ai/provider-setup";
import {
  formatPeriodEndDate,
  formatRateLimitSummary,
  formatResetCountdown,
  type ProviderQuotaSnapshot,
} from "../providerTelemetry";
import type { Probe } from "./presets";

type ConnectionDiagnosis = NonNullable<ReturnType<typeof diagnoseConnectionFailure>>;

export function ProviderQuotaBanner({
  quotaState,
}: {
  quotaState: { loading: true } | ProviderQuotaSnapshot;
}) {
  return (
    <div
      className={`ai-provider-quota-banner${
        "loading" in quotaState
          ? ""
          : quotaState.status === "ok" || quotaState.status === "local-free"
            ? " is-ok"
            : quotaState.status === "error"
              ? " is-error"
              : " is-local"
      }`}
      role="status"
    >
      <div className="ai-provider-quota-main">
        <Wallet size={15} aria-hidden="true" />
        <div className="ai-provider-quota-copy">
          {"loading" in quotaState ? (
            <strong>正在查询供应商账户配额…</strong>
          ) : (
            <>
              <div className="ai-provider-quota-head">
                <strong>
                  {quotaState.windows?.length ? quotaState.planName || "订阅窗口配额" : quotaState.headline}
                </strong>
                <div className="ai-provider-quota-pills xy-telemetry-num">
                  {quotaState.periodEnd && formatPeriodEndDate(quotaState.periodEnd) && (
                    <span className="ai-provider-quota-chip">至 {formatPeriodEndDate(quotaState.periodEnd)}</span>
                  )}
                  {quotaState.balanceLabel && (
                    <span className="ai-provider-quota-chip is-accent">{quotaState.balanceLabel}</span>
                  )}
                </div>
              </div>
              {quotaState.windows && quotaState.windows.length > 0 ? (
                <div className="ai-provider-quota-windows">
                  {quotaState.windows.map((win) => {
                    const pct = Math.min(100, Math.max(0, win.percentUsed));
                    const level = pct >= 92 ? "danger" : pct >= 75 ? "warn" : "normal";
                    const resetText = formatResetCountdown(win.resetsAt);
                    return (
                      <div key={win.id} className="ai-provider-quota-window">
                        <div className="ai-provider-quota-window-head">
                          <span>{win.label}</span>
                          <span className="xy-telemetry-num">
                            <strong>{pct}%</strong>
                            {resetText ? ` · ${resetText}` : ""}
                          </span>
                        </div>
                        <div className="ai-provider-quota-bar" aria-label={`${win.label}已用 ${pct}%`}>
                          <div
                            className="ai-provider-quota-bar-fill"
                            data-level={level}
                            style={{ width: `${pct > 0 ? Math.max(2, pct) : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <>
                  {quotaState.detail && <small>{quotaState.detail}</small>}
                  {quotaState.usedPercent !== undefined && (
                    <div className="ai-provider-quota-bar" aria-label={`已用 ${quotaState.usedPercent}%`}>
                      <div
                        className="ai-provider-quota-bar-fill"
                        data-level={
                          quotaState.usedPercent >= 92 ? "danger" : quotaState.usedPercent >= 75 ? "warn" : "normal"
                        }
                        style={{ width: `${Math.min(100, Math.max(0, quotaState.usedPercent))}%` }}
                      />
                    </div>
                  )}
                </>
              )}
              {quotaState.rateLimit && formatRateLimitSummary(quotaState.rateLimit) && (
                <small className="xy-telemetry-num">实时限流 · {formatRateLimitSummary(quotaState.rateLimit)}</small>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function ProviderTroubleshootBox({
  troubleshoot,
  connectionProbe,
  keyUrl,
  showTechnicalFields,
  canSkipSave,
  onSwitchDomesticFallback,
  onExpandAdvanced,
  onSkipVerifySave,
}: {
  troubleshoot: ConnectionDiagnosis;
  connectionProbe: Probe | null;
  keyUrl?: string;
  showTechnicalFields: boolean;
  canSkipSave: boolean;
  onSwitchDomesticFallback: () => void;
  onExpandAdvanced: () => void;
  onSkipVerifySave: () => void;
}) {
  return (
    <div className="ai-provider-troubleshoot" role="alert">
      <div className="ai-provider-troubleshoot-head">
        <CircleAlert size={15} aria-hidden="true" />
        <strong>{troubleshoot.headline}</strong>
      </div>
      {connectionProbe && "message" in connectionProbe && (
        <small className="ai-provider-troubleshoot-raw">{connectionProbe.message}</small>
      )}
      <ul className="ai-provider-troubleshoot-tips">
        {troubleshoot.tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
      <div className="ai-provider-actions">
        {troubleshoot.showKeyLink && keyUrl && (
          <a className="ai-provider-key-cta" href={keyUrl} target="_blank" rel="noopener noreferrer">
            去官网核对密钥/余额
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        )}
        {troubleshoot.suggestDomesticFallback && (
          <Button type="button" variant="outline" size="xs" onClick={onSwitchDomesticFallback}>
            换用国内免费平台（硅基流动）
          </Button>
        )}
        {troubleshoot.showExpandAdvanced && !showTechnicalFields && (
          <Button type="button" variant="ghost" size="xs" onClick={onExpandAdvanced}>
            展开高级连接设置
          </Button>
        )}
        {troubleshoot.showSkipSave && canSkipSave && (
          <Button type="button" variant="ghost" size="xs" onClick={onSkipVerifySave}>
            跳过验证，直接保存并使用
          </Button>
        )}
      </div>
    </div>
  );
}
