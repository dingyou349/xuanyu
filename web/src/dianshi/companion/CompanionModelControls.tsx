import React, { useState } from "react";
import { Check, ChevronDown, Cpu, RefreshCw, SlidersHorizontal, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { AiMode, CustomApiProfile, CustomModelSelection, ThinkingLevel } from "../../aiModelService";
import { ChatGPTReasoningSelector, chatgptReasoningLabel } from "../../ai/ChatGPTReasoningSelector";
import type { ServerModelDisplayMeta } from "../../ai/serverCatalog";
import type { ModelReasoningSupport } from "../../ai/providerTelemetry";
import { hostedCloudAiEnabled } from "../../cloudCapabilities";
import { haptic } from "../../mobile/mobileHaptics";
import { openUnifiedSettings } from "../../settings/settingsEvents";

export interface CompanionModelControlsProps {
  aiMode: AiMode;
  activeModelId: string;
  activeModelLabel: string;
  serverModels: string[];
  serverModelMeta: Record<string, ServerModelDisplayMeta>;
  isSyncingServerCatalog: boolean;
  customProfiles: CustomApiProfile[];
  customSelection: CustomModelSelection | null;
  reasoningSupport: ModelReasoningSupport | null;
  thinkingLevel: ThinkingLevel;
  signedIn: boolean;
  unlimited: boolean;
  hasTurns: boolean;
  busy: boolean;
  openExternalSignal?: number;
  onSelectServerModel: (modelId: string) => void;
  onSelectCustomModel: (selection: CustomModelSelection) => void;
  onRefreshServerModels: () => void;
  onThinkingChange: (level: ThinkingLevel) => void;
  onClearConversation: () => void;
}

/**
 * 灵枢伴读顶栏快切胶囊：
 * 一键查看或切换云端/自定义模型与思考深度（低/中/高/极高/最高），无需离开阅读页。
 */
export function CompanionModelControls({
  aiMode,
  activeModelId,
  activeModelLabel,
  serverModels,
  serverModelMeta,
  isSyncingServerCatalog,
  customProfiles,
  customSelection,
  reasoningSupport,
  thinkingLevel,
  signedIn,
  unlimited,
  hasTurns,
  busy,
  openExternalSignal = 0,
  onSelectServerModel,
  onSelectCustomModel,
  onRefreshServerModels,
  onThinkingChange,
  onClearConversation,
}: CompanionModelControlsProps) {
  const [open, setOpen] = useState(false);
  const lastSignalRef = React.useRef(openExternalSignal);

  React.useEffect(() => {
    if (openExternalSignal > lastSignalRef.current) {
      lastSignalRef.current = openExternalSignal;
      setOpen(true);
    }
  }, [openExternalSignal]);

  const showCloud = hostedCloudAiEnabled() && (signedIn || unlimited || serverModels.length > 0);
  const reasoningShort = reasoningSupport?.supported ? chatgptReasoningLabel(thinkingLevel) : "";

  return (
    <div className="xy-ds-comp-model-bar">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              className="xy-ds-comp-model-trigger"
              data-testid="companion-model-trigger"
              aria-label="切换伴读模型与推理深度"
            />
          }
        >
          <Cpu className="size-3.5 shrink-0 text-xy-accent" aria-hidden="true" />
          <span className="truncate font-medium">{activeModelLabel}</span>
          {reasoningShort && (
            <span className="xy-ds-comp-think-badge">思考·{reasoningShort}</span>
          )}
          <ChevronDown className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
        </PopoverTrigger>

        <PopoverContent align="start" className="xy-ds-comp-model-popover w-[min(320px,calc(100vw-32px))] p-3">
          <div className="flex flex-col gap-3">
            {showCloud && (
              <section className="flex flex-col gap-1">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-semibold text-xy-text-muted">玄语云端模型</span>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-xy-text-muted hover:text-xy-text"
                    onClick={() => {
                      haptic("light");
                      onRefreshServerModels();
                    }}
                  >
                    <RefreshCw className={`size-3${isSyncingServerCatalog ? " animate-spin" : ""}`} aria-hidden="true" />
                    <span>刷新</span>
                  </button>
                </div>
                {serverModels.length > 0 ? (
                  <div className="flex max-h-40 flex-col gap-0.5 overflow-y-auto">
                    {serverModels.map((id) => {
                      const selected = aiMode === "server" && activeModelId === id;
                      const label = serverModelMeta[id]?.displayName || id;
                      return (
                        <button
                          key={id}
                          type="button"
                          className={`xy-ds-comp-model-opt${selected ? " is-selected" : ""}`}
                          onClick={() => {
                            haptic("selection");
                            onSelectServerModel(id);
                            setOpen(false);
                          }}
                        >
                          <span className="truncate">{label}</span>
                          {selected && <Check className="size-3.5 shrink-0 text-xy-accent" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="m-0 px-1 text-xs text-xy-text-muted">
                    {isSyncingServerCatalog ? "正在获取可用云端模型…" : "暂未发现可用云端模型"}
                  </p>
                )}
              </section>
            )}

            {customProfiles.length > 0 && (
              <section className="flex flex-col gap-1 border-t border-xy-hairline pt-2.5">
                <span className="px-1 text-[11px] font-semibold text-xy-text-muted">自定义模型</span>
                <div className="flex max-h-36 flex-col gap-0.5 overflow-y-auto">
                  {customProfiles.map((prof) => {
                    const models = prof.models?.length ? prof.models : prof.config.model ? [prof.config.model] : [];
                    return models.slice(0, 6).map((modelId) => {
                      const selected =
                        aiMode === "custom" &&
                        customSelection?.providerId === prof.id &&
                        (customSelection?.modelId || prof.config.model) === modelId;
                      return (
                        <button
                          key={`${prof.id}:${modelId}`}
                          type="button"
                          className={`xy-ds-comp-model-opt${selected ? " is-selected" : ""}`}
                          onClick={() => {
                            haptic("selection");
                            onSelectCustomModel({ providerId: prof.id, modelId });
                            setOpen(false);
                          }}
                        >
                          <span className="truncate">
                            {modelId}
                            <em className="ml-1.5 not-italic text-[11px] text-xy-text-muted">{prof.name}</em>
                          </span>
                          {selected && <Check className="size-3.5 shrink-0 text-xy-accent" aria-hidden="true" />}
                        </button>
                      );
                    });
                  })}
                </div>
              </section>
            )}

            {reasoningSupport?.supported && (
              <section className="flex flex-col gap-1.5 border-t border-xy-hairline pt-2.5">
                <span className="px-1 text-[11px] font-semibold text-xy-text-muted">思考深度（伴读建议低/中档）</span>
                <ChatGPTReasoningSelector
                  variant="inline"
                  thinkingLevel={thinkingLevel}
                  reasoningSupport={reasoningSupport}
                  modelLabel={activeModelLabel}
                  onChange={(lvl) => {
                    haptic("selection");
                    onThinkingChange(lvl);
                  }}
                />
              </section>
            )}

            <div className="border-t border-xy-hairline pt-2">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="w-full justify-start text-xy-text-secondary"
                onClick={() => {
                  setOpen(false);
                  openUnifiedSettings({ tab: "model" });
                }}
              >
                <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                <span>管理更多模型配置</span>
              </Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>

      {hasTurns && !busy && (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="xy-ds-comp-reset-btn"
          title="重新开始本段伴读"
          aria-label="重新开始本段伴读"
          onClick={() => {
            haptic("light");
            onClearConversation();
          }}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          <span>重开</span>
        </Button>
      )}
    </div>
  );
}
