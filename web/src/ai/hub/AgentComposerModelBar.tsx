import { useState } from "react";
import { Brain, Check, ChevronDown, Compass, MoreHorizontal, SlidersHorizontal, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { hostedCloudAiEnabled } from "../../cloudCapabilities";
import type { AiMode, CustomApiProfile, CustomModelSelection, ThinkingLevel } from "../../aiModelService";
import type { AgentTurnExecutionMode } from "../agent/types";
import { ASK_MODES, ASK_MODE_DESCRIPTIONS, type AskMode } from "../AiAgentModeMenu";
import { AiReasoningStarSlider, reasoningLevelLabel } from "../AiReasoningStarSlider";
import { readModelRouting, updateModelRoute } from "../modelRouting";
import { resolveModelReasoningSupport } from "../providerTelemetry";

export interface AgentComposerModelBarProps {
  executionMode: AgentTurnExecutionMode;
  aiMode: AiMode;
  activeModelLabel: string;
  serverModels: string[];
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
  onSelectServerModel: (model: string) => void;
  onTrialInteract?: () => void;
  onFollowServerDefault?: () => void;
  onRefreshServerModels?: () => void;
  onSelectCustomModel: (selection: CustomModelSelection) => void;
  onOpenModelConfig: () => void;
  onOpenAuth: () => void;
  askMode?: AskMode;
  onAskModeChange?: (mode: AskMode) => void;
  onOpenCommandHelp?: () => void;
  onNewChat?: () => void;
  onOpenTaskCenter?: () => void;
}

export function AgentComposerModelBar({
  executionMode,
  aiMode,
  activeModelLabel,
  serverModels,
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
  onSelectServerModel,
  onTrialInteract,
  onFollowServerDefault,
  onRefreshServerModels,
  onSelectCustomModel,
  onOpenModelConfig,
  onOpenAuth,
  askMode = "chat",
  onAskModeChange,
  onOpenCommandHelp,
  onNewChat,
  onOpenTaskCenter,
}: AgentComposerModelBarProps) {
  const [modelPopoverOpen, setModelPopoverOpen] = useState(false);
  const [thinkingPopoverOpen, setThinkingPopoverOpen] = useState(false);
  const [askModePopoverOpen, setAskModePopoverOpen] = useState(false);
  const [morePopoverOpen, setMorePopoverOpen] = useState(false);
  const [, setRoutingTick] = useState(0);

  const activeProf = customProfiles.find((p) => p.id === customSelection?.providerId);
  const modelForSupport = activeModelId || activeProf?.config.model || "";
  const routing = readModelRouting();
  const effectiveLevel =
    (routing.valid ? routing.state.routes.final?.thinkingLevel : undefined) || thinkingLevel;
  const support =
    aiMode === "custom"
      ? resolveModelReasoningSupport(
          modelForSupport,
          activeProf?.config.providerPreset || "custom",
          undefined,
          activeProf?.config.endpoint,
        )
      : null;

  const commitThinkingLevel = (level: ThinkingLevel) => {
    updateModelRoute("final", { thinkingLevel: level === "default" ? null : level });
    onThinkingChange?.(level);
    setRoutingTick((n) => n + 1);
  };

  return (
    <>
      <Popover open={modelPopoverOpen} onOpenChange={setModelPopoverOpen}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="max-w-[134px] rounded-full px-2 sm:max-w-[200px] sm:px-2.5"
              aria-label="切换推演模型"
            />
          }
        >
          <Sparkles className="size-3 shrink-0 text-xy-accent" aria-hidden="true" />
          <span className="truncate">{activeModelLabel}</span>
          <ChevronDown className="size-3 shrink-0 text-xy-text-muted" aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent align="start" side="top" className="w-72 p-2.5">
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

          {hostedCloudAiEnabled() && !signedIn && trialAvailable && (
            <div className="mb-2">
              <div className="mb-1 text-[11px] text-xy-text-muted">免登录体验</div>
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
                <span className="truncate">免登录试用</span>
                {aiMode === "server" && <Check className="size-3.5 text-xy-accent" aria-hidden="true" />}
              </Button>
            </div>
          )}

          {hostedCloudAiEnabled() && (signedIn || serverModels.length > 0) && (
            <div className="mb-2">
              <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-xy-text-muted">
                <span>云端模型{serverProviderLabel ? ` · ${serverProviderLabel}` : ""}</span>
                {onRefreshServerModels && (
                  <Button type="button" variant="ghost" size="xs" onClick={onRefreshServerModels}>
                    刷新服务端模型
                  </Button>
                )}
              </div>
              {serverCatalogMessage && (
                <p className="mb-1 text-[11px] text-xy-warning">{serverCatalogMessage}</p>
              )}
              {serverModels.length > 0 && (
                <div className="flex max-h-36 flex-col gap-1 overflow-y-auto">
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
                    return (
                      <Button
                        key={modelId}
                        type="button"
                        variant={active ? "secondary" : "ghost"}
                        size="xs"
                        className="justify-between px-2"
                        onClick={() => {
                          onSelectServerModel(modelId);
                          setModelPopoverOpen(false);
                        }}
                      >
                        <span className="truncate">{modelId}</span>
                        {active && <Check className="size-3.5 text-xy-accent" aria-hidden="true" />}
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
            <div className="mb-2 border-t border-xy-hairline pt-2">
              <AiReasoningStarSlider
                thinkingLevel={effectiveLevel}
                reasoningAvailable={support.supported}
                disabled={!support.supported}
                levels={support.levels}
                reasoningSupport={support}
                model={modelForSupport}
                onChange={commitThinkingLevel}
              />
              {!support.supported && <p className="mt-1 text-[11px] text-xy-text-muted">{support.hint}</p>}
            </div>
          )}

          {!signedIn && (
            <div className="flex items-center justify-between gap-2 border-t border-xy-hairline pt-2 text-xs">
              <span className="text-xy-text-secondary">
                {trialAvailable ? "未登录可使用访客体验，登录后解锁完整云端模型" : "登录后即可启用云端模型"}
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

      {support?.supported && (
        <Popover open={thinkingPopoverOpen} onOpenChange={setThinkingPopoverOpen}>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="rounded-full"
                aria-label={`深度思考 ${reasoningLevelLabel(effectiveLevel)}`}
              />
            }
          >
            <Brain className="size-3 shrink-0 text-xy-accent" aria-hidden="true" />
            <span>深度思考 · {reasoningLevelLabel(effectiveLevel)}</span>
          </PopoverTrigger>
          <PopoverContent align="start" side="top" className="w-72 p-2.5">
            <AiReasoningStarSlider
              thinkingLevel={effectiveLevel}
              reasoningAvailable={support.supported}
              disabled={false}
              levels={support.levels}
              reasoningSupport={support}
              model={modelForSupport}
              onChange={commitThinkingLevel}
            />
          </PopoverContent>
        </Popover>
      )}

      {onAskModeChange && (
        <Popover open={askModePopoverOpen} onOpenChange={setAskModePopoverOpen}>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="shrink-0 rounded-full px-2 sm:px-2.5"
                aria-label="问策模式"
                title={`问策模式：${ASK_MODES[askMode]}`}
              />
            }
          >
            <Compass className="size-3 shrink-0 text-xy-accent" aria-hidden="true" />
            <span className="hidden sm:inline">{ASK_MODES[askMode]}</span>
          </PopoverTrigger>
          <PopoverContent align="start" side="top" className="w-64 p-2">
            <div className="mb-1 text-[11px] font-medium text-xy-text-muted">选择问策模式</div>
            <div className="flex flex-col gap-1">
              {(Object.entries(ASK_MODES) as Array<[AskMode, string]>).map(([key, label]) => (
                <Button
                  key={key}
                  type="button"
                  variant={askMode === key ? "secondary" : "ghost"}
                  size="xs"
                  className="justify-between px-2"
                  onClick={() => {
                    onAskModeChange(key);
                    setAskModePopoverOpen(false);
                  }}
                >
                  <span>{label}</span>
                  <span className="text-[10px] text-xy-text-muted">{ASK_MODE_DESCRIPTIONS[key]}</span>
                </Button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      )}

      {onOpenCommandHelp && (
        <Popover open={morePopoverOpen} onOpenChange={setMorePopoverOpen}>
          <PopoverTrigger
            render={
              <Button type="button" variant="ghost" size="icon-xs" aria-label="更多问策操作" />
            }
          >
            <MoreHorizontal className="size-3.5" aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent align="end" side="top" className="w-44 p-1.5" role="dialog" aria-label="问策操作">
            {onNewChat && (
              <Button type="button" variant="ghost" size="xs" className="w-full justify-start" onClick={() => { setMorePopoverOpen(false); onNewChat(); }}>
                新对话
              </Button>
            )}
            {onOpenTaskCenter && (
              <Button type="button" variant="ghost" size="xs" className="w-full justify-start" onClick={() => { setMorePopoverOpen(false); onOpenTaskCenter(); }}>
                任务中心
              </Button>
            )}
            <Button type="button" variant="ghost" size="xs" className="w-full justify-start" onClick={() => { setMorePopoverOpen(false); onOpenCommandHelp(); }}>
              命令帮助
            </Button>
          </PopoverContent>
        </Popover>
      )}
    </>
  );
}
