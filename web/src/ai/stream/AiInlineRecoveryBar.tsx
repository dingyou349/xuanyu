import { Button as ShadcnButton } from "@/components/ui/button";
import { AlertTriangle, Cloud, Crown, LogIn, PlugZap, RefreshCw } from "lucide-react";
import { diagnoseConnectionFailure, findCompatibleProviderPreset } from "../../../../shared/ai/provider-setup";
import type { ChatMessage, CustomApiProfile } from "../../aiModelService";
import type { RegenerateModelTarget } from "../turn/turnRegenerate";
import type { RegenCustomModelItem } from "./AiRegenModelPopover";

const INTERRUPTION_LABELS = {
  failed: "生成失败",
  partial: "回答未完成",
  stopped: "已停止",
  uncertain: "状态待确认",
  invalidated: "内容已变更",
};

export interface AiInlineRecoveryBarProps {
  msg: ChatMessage;
  isLastMessage: boolean;
  isStreaming: boolean;
  providers: CustomApiProfile[];
  configuredCustomModels: RegenCustomModelItem[];
  serverModels: string[];
  activeServerModel?: string;
  hasSession: boolean;
  onRetryTurn?: (messageId: string) => void;
  onRegenerateTurn?: (messageId: string, target?: RegenerateModelTarget) => void;
  onOpenCustomConfig?: () => void;
  onOpenAuth?: () => void;
  onOpenSubscription?: () => void;
  onOpenUsage?: () => void;
}

export function AiInlineRecoveryBar({
  msg,
  isLastMessage,
  isStreaming,
  providers,
  configuredCustomModels,
  serverModels,
  activeServerModel,
  hasSession,
  onRetryTurn,
  onRegenerateTurn,
  onOpenCustomConfig,
  onOpenAuth,
  onOpenSubscription,
  onOpenUsage,
}: AiInlineRecoveryBarProps) {
  const showInlineRecovery =
    !isStreaming &&
    Boolean(msg.partial) &&
    Boolean(msg.interruption) &&
    msg.interruption?.state !== "uncertain" &&
    msg.interruption?.state !== "stopped";
  const matchedCustomProvider =
    msg.modelInfo?.provider === "custom"
      ? providers.find(
          (p) =>
            (msg.modelInfo?.providerId && p.id === msg.modelInfo.providerId) ||
            (msg.modelInfo?.providerName && p.name === msg.modelInfo.providerName),
        )
      : undefined;
  const recoveryAdvice = showInlineRecovery
    ? diagnoseConnectionFailure(
        msg.errorDetail || "",
        matchedCustomProvider?.config.endpoint || "",
        matchedCustomProvider
          ? findCompatibleProviderPreset(matchedCustomProvider.config.endpoint)?.category
          : undefined,
      )
    : null;
  const alternateCustomModel = configuredCustomModels.find(
    (item) =>
      !(
        msg.modelInfo?.provider === "custom" &&
        item.providerId === msg.modelInfo.providerId &&
        item.modelId === msg.modelInfo.model
      ),
  );
  const canSwitchToCloudFallback =
    Boolean(onRegenerateTurn) &&
    msg.modelInfo?.provider !== "server" &&
    hasSession &&
    (Boolean(activeServerModel) || serverModels.length > 0);
  const isQuotaFailure = Boolean(
    msg.errorDetail && /额度|余额不足|429|quota|insufficient/i.test(msg.errorDetail),
  );

  if (showInlineRecovery && recoveryAdvice) {
    return (
      <div className="xy-ai-inline-recovery" role="alert" aria-label="本轮生成异常恢复">
        <div className="xy-ai-inline-recovery-head">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>
            {msg.interruption
              ? `${INTERRUPTION_LABELS[msg.interruption.state] || "回答中断"} · ${recoveryAdvice.headline}`
              : recoveryAdvice.headline}
          </span>
        </div>
        {recoveryAdvice.tips[0] && (
          <p className="xy-ai-inline-recovery-tip">{recoveryAdvice.tips[0]}</p>
        )}
        {msg.errorDetail && (
          <details className="xy-ai-inline-recovery-details">
            <summary>详情</summary>
            <p className="xy-ai-inline-recovery-raw">{msg.errorDetail}</p>
          </details>
        )}
        <div className="xy-ai-inline-recovery-actions">
          {onRegenerateTurn ? (
            <ShadcnButton
              type="button"
              size="xs"
              variant="default"
              onClick={() => onRegenerateTurn(msg.id, { kind: "current" })}
            >
              <RefreshCw size={12} aria-hidden="true" />
              重试
            </ShadcnButton>
          ) : isLastMessage && onRetryTurn ? (
            <ShadcnButton type="button" size="xs" variant="default" onClick={() => onRetryTurn(msg.id)}>
              重试
            </ShadcnButton>
          ) : null}

          {canSwitchToCloudFallback && onRegenerateTurn && (
            <ShadcnButton
              type="button"
              size="xs"
              variant="secondary"
              onClick={() =>
                onRegenerateTurn(msg.id, {
                  kind: "server",
                  model: activeServerModel || serverModels[0],
                })
              }
            >
              <Cloud size={12} aria-hidden="true" />
              换云端模型
            </ShadcnButton>
          )}

          {!hasSession && onOpenAuth && (
            <ShadcnButton type="button" size="xs" variant="secondary" onClick={onOpenAuth}>
              <LogIn size={12} aria-hidden="true" />
              登录
            </ShadcnButton>
          )}

          {msg.modelInfo?.provider === "server" && isQuotaFailure && onOpenSubscription && (
            <ShadcnButton type="button" size="xs" variant="secondary" onClick={onOpenSubscription}>
              <Crown size={12} aria-hidden="true" />
              升级
            </ShadcnButton>
          )}

          {alternateCustomModel && onRegenerateTurn && (
            <ShadcnButton
              type="button"
              size="xs"
              variant="outline"
              onClick={() =>
                onRegenerateTurn(msg.id, {
                  kind: "custom",
                  providerId: alternateCustomModel.providerId,
                  modelId: alternateCustomModel.modelId,
                })
              }
            >
              换用 {alternateCustomModel.modelId}
            </ShadcnButton>
          )}

          {onOpenCustomConfig && (
            <ShadcnButton type="button" size="xs" variant="ghost" onClick={onOpenCustomConfig}>
              <PlugZap size={12} aria-hidden="true" />
              去设置
            </ShadcnButton>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      {msg.partial && (
        <p className="ai-review-link" role="status">
          未完成 ·{" "}
          {msg.interruption
            ? INTERRUPTION_LABELS[msg.interruption.state] || "回答中断"
            : "回答中断，内容不完整。后续对话会注明这一点。"}
        </p>
      )}
      {!isStreaming && msg.interruption?.state === "uncertain" && onOpenUsage && (
        <ShadcnButton type="button" variant="outline" size="sm" onClick={onOpenUsage}>
          查看用量记录
        </ShadcnButton>
      )}
      {!isStreaming &&
        msg.interruption &&
        msg.interruption.state !== "uncertain" &&
        isLastMessage &&
        onRetryTurn && (
          <ShadcnButton type="button" variant="outline" size="sm" onClick={() => onRetryTurn(msg.id)}>
            重试本轮
          </ShadcnButton>
        )}
    </>
  );
}
