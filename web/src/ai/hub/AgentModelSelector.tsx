import { useEffect, useState } from "react";
import { Check, ChevronDown, RefreshCw, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { hostedCloudAiEnabled } from "../../cloudCapabilities";
import type { AiMode, CustomApiProfile, CustomModelSelection, ThinkingLevel } from "../../aiModelService";
import type { ServerModelDisplayMeta } from "../panel/serverCatalogHelpers";
import { ChatGPTReasoningSelector } from "../ChatGPTReasoningSelector";
import { readModelRouting, updateModelRoute } from "../modelRouting";
import {
  enrichModelsFromServerCapabilities,
  getModelUpstreamMetadata,
  getRememberedModelThinkingLevel,
  rememberModelThinkingLevel,
  resolveModelReasoningSupport,
  useUpstreamModelMetaVersion,
} from "../providerTelemetry";
import styles from "./agent-hub.module.css";

export interface AgentModelSelectorProps {
  aiMode: AiMode;
  activeModelLabel: string;
  serverModels: string[];
  serverModelMeta?: Record<string, ServerModelDisplayMeta>;
  isSyncingServerCatalog?: boolean;
  activeServerModel: string;
  serverProviderLabel?: string;
  serverCatalogMessage?: string;
  customProfiles: CustomApiProfile[];
  customSelection: CustomModelSelection | null;
  activeModelId?: string;
  thinkingLevel?: ThinkingLevel;
  onThinkingChange?: (level: ThinkingLevel) => void;
  signedIn: boolean;
  trialAvailable: boolean;
  unlimited?: boolean;
  onSelectServerModel: (model: string) => void;
  onTrialInteract?: () => void;
  onFollowServerDefault?: () => void;
  onRefreshServerModels?: () => void;
  onSelectCustomModel: (selection: CustomModelSelection) => void;
  onOpenModelConfig: () => void;
  onOpenAuth: () => void;
}

/**
 * ChatGPT-style borderless top-left model switcher (`玄语 · {model} ▾`).
 */
export function AgentModelSelector({
  aiMode,
  activeModelLabel,
  serverModels,
  serverModelMeta,
  isSyncingServerCatalog = false,
  activeServerModel,
  serverProviderLabel,
  serverCatalogMessage,
  customProfiles,
  customSelection,
  activeModelId = "",
  thinkingLevel = "default",
  onThinkingChange,
  signedIn,
  trialAvailable,
  unlimited = false,
  onSelectServerModel,
  onTrialInteract,
  onFollowServerDefault,
  onRefreshServerModels,
  onSelectCustomModel,
  onOpenModelConfig,
  onOpenAuth,
}: AgentModelSelectorProps) {
  const [modelPopoverOpen, setModelPopoverOpen] = useState(false);
  const [, setRoutingTick] = useState(0);
  useUpstreamModelMetaVersion();

  const activeProf = customProfiles.find((p) => p.id === customSelection?.providerId);
  const modelForSupport =
    aiMode === "server"
      ? activeModelId || activeServerModel || ""
      : activeModelId || activeProf?.config.model || "";
  const routing = readModelRouting();
  const effectiveLevel =
    aiMode === "custom"
      ? (routing.valid ? routing.state.routes.final?.thinkingLevel : undefined) || thinkingLevel
      : thinkingLevel;
  const upstreamMeta =
    aiMode === "custom" && activeProf && modelForSupport
      ? getModelUpstreamMetadata(activeProf.id, modelForSupport)
      : undefined;
  useEffect(() => {
    if (aiMode === "custom" && modelForSupport && !upstreamMeta?.reasoningEfforts?.length) {
      void enrichModelsFromServerCapabilities([modelForSupport], { endpoint: activeProf?.config.endpoint });
    }
  }, [aiMode, modelForSupport, upstreamMeta?.reasoningEfforts?.length, activeProf?.config.endpoint]);
  const support = modelForSupport
    ? aiMode === "custom"
      ? resolveModelReasoningSupport(
          modelForSupport,
          activeProf?.config.providerPreset || "custom",
          upstreamMeta,
          activeProf?.config.endpoint,
        )
      : resolveModelReasoningSupport(modelForSupport, "server")
    : null;

  const commitThinkingLevel = (level: ThinkingLevel) => {
    if (aiMode === "custom") {
      updateModelRoute("final", { thinkingLevel: level === "default" ? null : level });
      setRoutingTick((n) => n + 1);
    }
    if (modelForSupport) {
      rememberModelThinkingLevel(aiMode === "server" ? "server" : activeProf?.id, modelForSupport, level);
    }
    onThinkingChange?.(level);
  };

  const syncRememberedThinking = (providerKey: string | undefined, nextModelId: string) => {
    const saved = getRememberedModelThinkingLevel(providerKey, nextModelId);
    if (saved) {
      if (providerKey !== "server") {
        updateModelRoute("final", { thinkingLevel: saved === "default" ? null : saved });
      }
      onThinkingChange?.(saved);
    }
  };

  return (
    <Popover open={modelPopoverOpen} onOpenChange={setModelPopoverOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            motionPreset="none"
            className={styles.headerModelTrigger}
            aria-label="切换推演模型"
          />
        }
      >
        <span className={styles.headerModelName}>{activeModelLabel}</span>
        <ChevronDown className="size-4 shrink-0 text-xy-text-muted" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" side="bottom" sideOffset={6} collisionPadding={12} className="w-72 max-w-[calc(100vw-24px)] p-2.5" role="dialog" aria-label="选择解读模型">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-xy-text">选择解读模型</span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => {
              setModelPopoverOpen(false);
              onOpenModelConfig();
            }}
          >
            <SlidersHorizontal className="size-3" aria-hidden="true" />
            配置模型
          </Button>
        </div>

        {hostedCloudAiEnabled() && !signedIn && trialAvailable && (!unlimited || serverModels.length === 0) && (
          <div className="mb-2">
            <div className="mb-1 text-[11px] text-xy-text-muted">{unlimited ? "玄语云端模型 · 不限次数" : "免登录体验"}</div>
            <Button
              type="button"
              variant={aiMode === "server" ? "secondary" : "ghost"}
              size="xs"
              className="w-full justify-between px-2"
              onClick={() => {
                onSelectServerModel("");
                onTrialInteract?.();
                setModelPopoverOpen(false);
              }}
            >
              <span className="truncate">{unlimited ? "玄语云端默认模型" : "免登录试用"}</span>
              {aiMode === "server" && <Check className="size-3.5 text-xy-accent" aria-hidden="true" />}
            </Button>
          </div>
        )}

        {hostedCloudAiEnabled() && (signedIn || (unlimited && serverModels.length > 0)) && (
          <div className="mb-2">
            <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-xy-text-muted">
              <span>云端模型{serverProviderLabel ? ` · ${serverProviderLabel}` : ""}</span>
              {onRefreshServerModels && (
                <Button type="button" variant="ghost" size="xs" onClick={onRefreshServerModels}>
                  <RefreshCw className={`size-3${isSyncingServerCatalog ? " animate-spin" : ""}`} aria-hidden="true" />
                  刷新服务端模型
                </Button>
              )}
            </div>
            {serverCatalogMessage && (
              <p className="mb-1 text-[11px] text-xy-warning">{serverCatalogMessage}</p>
            )}
            {serverModels.length > 0 && (
              <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                {onFollowServerDefault && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="justify-between px-2"
                    onClick={() => {
                      onFollowServerDefault();
                      setModelPopoverOpen(false);
                    }}
                  >
                    <span className="truncate">跟随服务端默认</span>
                  </Button>
                )}
                {serverModels.map((modelId) => {
                  const active = aiMode === "server" && activeServerModel === modelId;
                  const meta = serverModelMeta?.[modelId];
                  const displayLabel = meta?.displayName?.trim() || modelId;
                  const showSubId = displayLabel !== modelId;
                  return (
                    <Button
                      key={modelId}
                      type="button"
                      variant={active ? "secondary" : "ghost"}
                      size="xs"
                      className="justify-between gap-2 px-2"
                      title={meta?.description || (showSubId ? `${displayLabel} (${modelId})` : modelId)}
                      onClick={() => {
                        onSelectServerModel(modelId);
                        syncRememberedThinking("server", modelId);
                        setModelPopoverOpen(false);
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate">{displayLabel}</span>
                        {meta?.isDefault && (
                          <span
                            aria-hidden="true"
                            className="shrink-0 rounded-full bg-xy-accent-soft px-1.5 py-0.5 text-[10px] font-medium leading-none text-xy-accent"
                          >
                            默认
                          </span>
                        )}
                      </span>
                      {active && <Check className="size-3.5 shrink-0 text-xy-accent" aria-hidden="true" />}
                    </Button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {customProfiles.length > 0 && (
          <div className="mb-2">
            <div className="mb-1 text-[11px] text-xy-text-muted">自定义模型</div>
            <div className="flex max-h-36 flex-col gap-1 overflow-y-auto">
              {customProfiles.flatMap((profile) => {
                const models = profile.models?.length ? profile.models : [profile.config.model].filter(Boolean);
                return models.map((modelId) => {
                  const active =
                    aiMode === "custom" &&
                    customSelection?.providerId === profile.id &&
                    customSelection?.modelId === modelId;
                  return (
                    <Button
                      key={`${profile.id}:${modelId}`}
                      type="button"
                      variant={active ? "secondary" : "ghost"}
                      size="xs"
                      className="justify-between px-2"
                      onClick={() => {
                        onSelectCustomModel({ providerId: profile.id, modelId });
                        syncRememberedThinking(profile.id, modelId);
                        setModelPopoverOpen(false);
                      }}
                    >
                      <span className="truncate">
                        {profile.name} · {modelId}
                      </span>
                      {active && <Check className="size-3.5 text-xy-accent" aria-hidden="true" />}
                    </Button>
                  );
                });
              })}
            </div>
          </div>
        )}

        {support && (
          <div className="mb-2 border-t border-xy-hairline pt-2.5">
            <ChatGPTReasoningSelector
              variant="inline"
              thinkingLevel={effectiveLevel}
              reasoningSupport={support}
              modelLabel={activeModelLabel || modelForSupport}
              onChange={commitThinkingLevel}
            />
          </div>
        )}

        {!signedIn && (
          <div className="flex items-center justify-between gap-2 border-t border-xy-hairline pt-2 text-xs">
            <span className="text-xy-text-secondary">
              {trialAvailable
                ? unlimited
                  ? "免登录可直接不限次数对话，登录后支持跨设备云同步与多模型切换"
                  : "未登录可使用访客体验，登录后解锁完整云端模型"
                : "登录后即可启用云端模型"}
            </span>
            <Button
              type="button"
              variant="default"
              size="xs"
              onClick={() => {
                setModelPopoverOpen(false);
                onOpenAuth();
              }}
            >
              登录
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
