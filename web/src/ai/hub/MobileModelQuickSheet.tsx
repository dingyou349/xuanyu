import { Check, RefreshCw, SlidersHorizontal, User, Users } from "lucide-react";
import { BottomSheet } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { hostedCloudAiEnabled } from "../../cloudCapabilities";
import type { AiMode, CustomApiProfile, CustomModelSelection, ThinkingLevel } from "../../aiModelService";
import { haptic } from "../../mobile/mobileHaptics";
import { getStoredProfiles, isSampleProfile, type UserProfile } from "../../profile/profileManager";
import { ChatGPTReasoningSelector } from "../ChatGPTReasoningSelector";
import type { ServerModelDisplayMeta } from "../panel/serverCatalogHelpers";
import {
  getModelUpstreamMetadata,
  getRememberedModelThinkingLevel,
  rememberModelThinkingLevel,
  resolveModelReasoningSupport,
  useUpstreamModelMetaVersion,
} from "../providerTelemetry";

export interface MobileModelQuickSheetProps {
  open: boolean;
  onClose: () => void;
  aiMode: AiMode;
  activeModelId: string;
  activeModelLabel: string;
  serverModels: string[];
  serverModelMeta?: Record<string, ServerModelDisplayMeta>;
  activeServerModel: string;
  isSyncingServerCatalog?: boolean;
  customProfiles: CustomApiProfile[];
  customSelection: CustomModelSelection | null;
  thinkingLevel: ThinkingLevel;
  onThinkingChange: (level: ThinkingLevel) => void;
  signedIn: boolean;
  unlimited?: boolean;
  selfProfile?: UserProfile | null;
  partnerProfile?: UserProfile | null;
  onSelectServerModel: (modelId: string) => void;
  onSelectCustomModel: (selection: CustomModelSelection) => void;
  onRefreshServerModels?: () => void;
  onOpenModelConfig: () => void;
  onSelectSelfProfile?: (profile: UserProfile) => void;
  onOpenProfileModal?: () => void;
}

/**
 * ChatGPT Mobile-style Top-Bar Quick Sheet:
 * 1-tap switching across cloud/custom models, reasoning effort, and active birth profile.
 */
export function MobileModelQuickSheet({
  open,
  onClose,
  aiMode,
  activeModelId,
  activeModelLabel,
  serverModels,
  serverModelMeta,
  activeServerModel,
  isSyncingServerCatalog = false,
  customProfiles,
  customSelection,
  thinkingLevel,
  onThinkingChange,
  signedIn,
  unlimited = false,
  selfProfile,
  partnerProfile,
  onSelectServerModel,
  onSelectCustomModel,
  onRefreshServerModels,
  onOpenModelConfig,
  onSelectSelfProfile,
  onOpenProfileModal,
}: MobileModelQuickSheetProps) {
  useUpstreamModelMetaVersion();
  const activeProf = customProfiles.find((p) => p.id === customSelection?.providerId);
  const modelForSupport =
    aiMode === "server"
      ? activeModelId || activeServerModel || ""
      : activeModelId || activeProf?.config.model || "";
  const upstreamMeta =
    aiMode === "custom" && activeProf && modelForSupport
      ? getModelUpstreamMetadata(activeProf.id, modelForSupport)
      : undefined;
  const reasoningSupport = modelForSupport
    ? aiMode === "custom"
      ? resolveModelReasoningSupport(
          modelForSupport,
          activeProf?.config.providerPreset || "custom",
          upstreamMeta,
          activeProf?.config.endpoint,
        )
      : resolveModelReasoningSupport(modelForSupport, "server")
    : null;

  const profiles = open ? getStoredProfiles().slice(0, 6) : [];
  const showCloudModels = hostedCloudAiEnabled() && (signedIn || (unlimited && serverModels.length > 0));

  const syncRemembered = (providerKey: string | undefined, modelId: string) => {
    const saved = getRememberedModelThinkingLevel(providerKey, modelId);
    if (saved) onThinkingChange(saved);
  };

  return (
    <BottomSheet open={open} title="切换模型与命主" onClose={onClose}>
      <div className="flex flex-col gap-3.5 px-4 pb-5 pt-2">
        {/* Cloud Models */}
        {showCloudModels && serverModels.length > 0 ? (
          <section className="flex flex-col gap-1.5 rounded-2xl border border-xy-hairline bg-xy-surface p-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-xs font-semibold text-xy-text-secondary">玄语云端模型</span>
              {onRefreshServerModels ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="min-h-8 text-xy-text-muted"
                  onClick={() => {
                    haptic("light");
                    onRefreshServerModels();
                  }}
                >
                  <RefreshCw className={`size-3${isSyncingServerCatalog ? " animate-spin" : ""}`} aria-hidden="true" />
                  <span>刷新</span>
                </Button>
              ) : null}
            </div>
            <div className="flex flex-col gap-1">
              {serverModels.map((modelId) => {
                const active = aiMode === "server" && activeServerModel === modelId;
                const meta = serverModelMeta?.[modelId];
                const display = meta?.displayName?.trim() || modelId;
                return (
                  <button
                    key={modelId}
                    type="button"
                    className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-2.5 text-left text-sm transition-colors ${
                      active
                        ? "bg-xy-accent-soft font-semibold text-xy-accent"
                        : "text-xy-text"
                    }`}
                    onClick={() => {
                      haptic("selection");
                      onSelectServerModel(modelId);
                      syncRemembered("server", modelId);
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate">{display}</span>
                      {meta?.isDefault ? (
                        <span className="shrink-0 rounded-full bg-xy-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-xy-accent">
                          默认
                        </span>
                      ) : null}
                    </span>
                    {active ? <Check className="size-4 shrink-0 text-xy-accent" aria-hidden="true" /> : null}
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* Custom Models */}
        {customProfiles.length > 0 ? (
          <section className="flex flex-col gap-1.5 rounded-2xl border border-xy-hairline bg-xy-surface p-3">
            <span className="px-1 text-xs font-semibold text-xy-text-secondary">自定义模型</span>
            <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
              {customProfiles.flatMap((profile) => {
                const models = profile.models?.length ? profile.models : [profile.config.model].filter(Boolean);
                return models.map((modelId) => {
                  const active =
                    aiMode === "custom" &&
                    customSelection?.providerId === profile.id &&
                    customSelection?.modelId === modelId;
                  return (
                    <button
                      key={`${profile.id}:${modelId}`}
                      type="button"
                      className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-2.5 text-left text-sm ${
                        active ? "bg-xy-accent-soft font-semibold text-xy-accent" : "text-xy-text"
                      }`}
                      onClick={() => {
                        haptic("selection");
                        onSelectCustomModel({ providerId: profile.id, modelId });
                        syncRemembered(profile.id, modelId);
                      }}
                    >
                      <span className="truncate">
                        {profile.name} · {modelId}
                      </span>
                      {active ? <Check className="size-4 shrink-0 text-xy-accent" aria-hidden="true" /> : null}
                    </button>
                  );
                });
              })}
            </div>
          </section>
        ) : null}

        {/* Inline Reasoning Selector */}
        <section className="rounded-2xl border border-xy-hairline bg-xy-surface p-3">
          <ChatGPTReasoningSelector
            variant="inline"
            thinkingLevel={thinkingLevel}
            reasoningSupport={reasoningSupport}
            modelLabel={activeModelLabel || modelForSupport}
            onChange={(lvl) => {
              haptic("selection");
              if (modelForSupport) {
                rememberModelThinkingLevel(aiMode === "server" ? "server" : activeProf?.id, modelForSupport, lvl);
              }
              onThinkingChange(lvl);
            }}
          />
        </section>

        {/* Quick Birth Profile Switcher */}
        {profiles.length > 0 && onSelectSelfProfile ? (
          <section className="flex flex-col gap-1.5 rounded-2xl border border-xy-hairline bg-xy-surface p-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-xy-text-secondary">
                <User className="size-3.5" aria-hidden="true" />
                <span>当前命主</span>
                {partnerProfile ? (
                  <span className="inline-flex items-center gap-1 font-normal text-xy-accent">
                    <Users className="size-3" aria-hidden="true" />
                    合盘 {partnerProfile.name}
                  </span>
                ) : null}
              </span>
              {onOpenProfileModal ? (
                <button
                  type="button"
                  className="min-h-8 px-1 text-xs font-medium text-xy-accent"
                  onClick={() => {
                    haptic("selection");
                    onClose();
                    onOpenProfileModal();
                  }}
                >
                  新建 / 编辑
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {profiles.map((p) => {
                const active = selfProfile?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`min-h-9 rounded-full border px-3 text-xs font-medium transition-colors ${
                      active
                        ? "border-xy-accent bg-xy-accent-soft text-xy-accent"
                        : "border-xy-hairline bg-transparent text-xy-text-secondary"
                    }`}
                    onClick={() => {
                      haptic("selection");
                      onSelectSelfProfile(p);
                    }}
                  >
                    {p.name}
                    {isSampleProfile(p) ? "（示例）" : ""}
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}

        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full rounded-xl"
          onClick={() => {
            haptic("selection");
            onClose();
            onOpenModelConfig();
          }}
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          <span>配置更多自定义模型</span>
        </Button>
      </div>
    </BottomSheet>
  );
}
