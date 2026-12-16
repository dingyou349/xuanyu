import { formatMultiplier } from "../../../../shared/ai/subscription-presets.mjs";
import { resolveProviderIconForConfig } from "../../../../shared/ai/model-capabilities";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ChevronDown, Cloud, LogIn, PlugZap, Sparkles } from "lucide-react";
import { ModelCapabilityBadges } from "../ModelCapabilityBadges";
import { ProviderBrandIcon } from "../ProviderBrandIcon";
import type { RegenerateModelTarget } from "../turn/turnRegenerate";

export interface RegenCustomModelItem {
  providerId: string;
  providerName: string;
  endpoint: string;
  protocol?: string;
  modelId: string;
  icon: ReturnType<typeof resolveProviderIconForConfig>;
}

export interface AiRegenModelPopoverProps {
  messageId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
  hasSession?: boolean;
  serverModels: string[];
  serverModelWeights?: Record<string, number>;
  activeServerModel?: string;
  configuredCustomModels: RegenCustomModelItem[];
  onRegenerateTurn: (messageId: string, target?: RegenerateModelTarget) => void;
  onOpenAuth?: () => void;
  onOpenCustomConfig?: () => void;
}

export function AiRegenModelPopover({
  messageId,
  open,
  onOpenChange,
  disabled = false,
  hasSession = false,
  serverModels,
  serverModelWeights,
  activeServerModel,
  configuredCustomModels,
  onRegenerateTurn,
  onOpenAuth,
  onOpenCustomConfig,
}: AiRegenModelPopoverProps) {
  const cloudList = serverModels.length ? serverModels : activeServerModel ? [activeServerModel] : [];

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <ShadcnButton
            type="button"
            variant="ghost"
            size="xs"
            aria-label="换模型重答"
            disabled={disabled}
          />
        }
      >
        <Sparkles size={13} aria-hidden="true" />
        换模型
        <ChevronDown size={11} aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={6}
        className="xy-ai-regen-popover"
        aria-label="选择其他模型重新回答"
      >
        <div className="xy-ai-regen-head">换模型重答</div>
        <div className="xy-ai-regen-list">
          {hasSession ? (
            cloudList.map((srvModel) => {
              const icon = resolveProviderIconForConfig({ model: srvModel });
              const weight = serverModelWeights?.[srvModel];
              return (
                <ShadcnButton
                  key={`regen-srv:${srvModel}`}
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="xy-model-row"
                  onClick={() => {
                    onOpenChange(false);
                    onRegenerateTurn(messageId, { kind: "server", model: srvModel });
                  }}
                >
                  {icon ? (
                    <ProviderBrandIcon icon={icon} size="sm" />
                  ) : (
                    <span className="xy-model-cloud-badge" aria-hidden="true">
                      <Cloud size={12} />
                    </span>
                  )}
                  <span className="xy-model-row-copy">
                    <span className="xy-model-row-top">
                      <strong className="xy-model-row-title">{srvModel}</strong>
                      <ModelCapabilityBadges
                        modelId={srvModel}
                        context={{ isServer: true }}
                        compact
                        max={2}
                      />
                    </span>
                    <small className="xy-model-row-sub">
                      云端模型
                      {weight !== undefined
                        ? weight === 0
                          ? " · 限免 (0x)"
                          : ` · ${formatMultiplier(weight)} 积分/次`
                        : ""}
                    </small>
                  </span>
                </ShadcnButton>
              );
            })
          ) : onOpenAuth ? (
            <ShadcnButton
              type="button"
              variant="outline"
              size="xs"
              onClick={() => {
                onOpenChange(false);
                onOpenAuth();
              }}
            >
              <LogIn size={12} aria-hidden="true" />
              登录解锁云端旗舰模型
            </ShadcnButton>
          ) : null}

          {configuredCustomModels.map((item) => (
            <ShadcnButton
              key={`regen-custom:${item.providerId}:${item.modelId}`}
              type="button"
              variant="ghost"
              size="xs"
              className="xy-model-row"
              onClick={() => {
                onOpenChange(false);
                onRegenerateTurn(messageId, {
                  kind: "custom",
                  providerId: item.providerId,
                  modelId: item.modelId,
                });
              }}
            >
              <ProviderBrandIcon icon={item.icon} size="sm" />
              <span className="xy-model-row-copy">
                <span className="xy-model-row-top">
                  <strong className="xy-model-row-title">{item.modelId}</strong>
                  <ModelCapabilityBadges
                    modelId={item.modelId}
                    context={{ endpoint: item.endpoint, protocol: item.protocol }}
                    compact
                    max={2}
                  />
                </span>
                <small className="xy-model-row-sub">{item.providerName}</small>
              </span>
            </ShadcnButton>
          ))}

          {configuredCustomModels.length === 0 && !hasSession && (
            <p className="xy-model-catalog-hint">暂无其他模型</p>
          )}
        </div>
        {onOpenCustomConfig && (
          <ShadcnButton
            type="button"
            variant="outline"
            size="xs"
            onClick={() => {
              onOpenChange(false);
              onOpenCustomConfig();
            }}
          >
            <PlugZap size={12} aria-hidden="true" />
            添加模型
          </ShadcnButton>
        )}
      </PopoverContent>
    </Popover>
  );
}
