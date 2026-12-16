import {
  AtSign,
  Compass,
  Cpu,
  HelpCircle,
  Paperclip,
  SlidersHorizontal,
  Sparkles,
  User,
  Users,
} from "lucide-react";
import { BottomSheet } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { hostedCloudAiEnabled } from "../../cloudCapabilities";
import type { AiMode, ThinkingLevel } from "../../aiModelService";
import { haptic } from "../../mobile/mobileHaptics";
import { openMobileArtifactSheet } from "../../mobile/mobileHomeBridge";
import type { UserProfile } from "../../profile/profileManager";

export interface MobileComposerToolsSheetProps {
  open: boolean;
  onClose: () => void;
  aiMode: AiMode;
  activeModelLabel: string;
  thinkingLevel?: ThinkingLevel;
  onThinkingChange?: (level: ThinkingLevel) => void;
  selfProfile?: UserProfile | null;
  partnerProfile?: UserProfile | null;
  activeTechniqueCount?: number;
  hasLiveChart?: boolean;
  onTriggerAtMention: () => void;
  onTriggerFileUpload: () => void;
  onOpenModelConfig: () => void;
  onOpenProfileModal?: () => void;
  onOpenTechniqueModal?: () => void;
  onOpenSettings?: () => void;
  onOpenCommandHelp?: () => void;
}

const THINKING_OPTIONS: readonly { value: ThinkingLevel; label: string }[] = [
  { value: "default", label: "自动" },
  { value: "low", label: "简明" },
  { value: "high", label: "深入" },
];

/**
 * Mobile `+` Action Sheet for the single-capsule composer (Claude / ChatGPT mobile pattern).
 * Keeps the main chat screen spotless while keeping every pro tool one tap away.
 */
export function MobileComposerToolsSheet({
  open,
  onClose,
  aiMode,
  activeModelLabel,
  thinkingLevel = "default",
  onThinkingChange,
  selfProfile,
  partnerProfile,
  activeTechniqueCount = 0,
  hasLiveChart = false,
  onTriggerAtMention,
  onTriggerFileUpload,
  onOpenModelConfig,
  onOpenProfileModal,
  onOpenTechniqueModal,
  onOpenSettings,
  onOpenCommandHelp,
}: MobileComposerToolsSheetProps) {
  const runAndClose = (action?: () => void) => {
    haptic("selection");
    onClose();
    action?.();
  };

  const ossLocalLabel = !hostedCloudAiEnabled() && aiMode === "server" ? "本地实算速览（可配自选模型）" : activeModelLabel;

  return (
    <BottomSheet open={open} title="问策工具与盘面" onClose={onClose}>
      <div className="flex flex-col gap-4 px-4 pb-5 pt-2">
        {/* Quick action tiles (ChatGPT / Claude 3-column sheet header tiles) */}
        <div className="grid grid-cols-3 gap-2">
          <Button
            type="button"
            variant="outline"
            motionPreset="none"
            className="flex h-auto min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl border-xy-hairline bg-xy-surface px-2 py-3 text-xy-text"
            onClick={() => runAndClose(onTriggerFileUpload)}
          >
            <Paperclip className="size-5 text-xy-accent" aria-hidden="true" />
            <span className="text-xs font-medium">参考文本</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            motionPreset="none"
            className="flex h-auto min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl border-xy-hairline bg-xy-surface px-2 py-3 text-xy-text"
            onClick={() => runAndClose(onTriggerAtMention)}
          >
            <AtSign className="size-5 text-xy-accent" aria-hidden="true" />
            <span className="text-xs font-medium">引用术数</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            motionPreset="none"
            className="flex h-auto min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl border-xy-hairline bg-xy-surface px-2 py-3 text-xy-text"
            onClick={() =>
              runAndClose(() =>
                openMobileArtifactSheet({
                  mode: hasLiveChart ? "chart" : "plain",
                  snap: hasLiveChart ? "full" : "half",
                }),
              )
            }
          >
            <Compass className="size-5 text-xy-accent" aria-hidden="true" />
            <span className="text-xs font-medium">查看原盘</span>
          </Button>
        </div>

        {/* Model & Thinking Depth */}
        <section className="flex flex-col gap-2 rounded-2xl border border-xy-hairline bg-xy-surface p-3">
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-1 text-left text-xy-text"
            onClick={() => runAndClose(onOpenModelConfig)}
          >
            <span className="inline-flex min-w-0 items-center gap-2.5">
              <Cpu className="size-4 shrink-0 text-xy-text-secondary" aria-hidden="true" />
              <span className="flex min-w-0 flex-col">
                <span className="text-sm font-medium">当前模型</span>
                <span className="truncate text-xs text-xy-text-muted">{ossLocalLabel || "未配置模型"}</span>
              </span>
            </span>
            <span className="shrink-0 text-xs font-medium text-xy-accent">切换</span>
          </button>

          {onThinkingChange ? (
            <div className="flex items-center justify-between gap-2 border-t border-xy-hairline pt-2.5">
              <span className="inline-flex items-center gap-2 px-1 text-xs text-xy-text-secondary">
                <Sparkles className="size-3.5" aria-hidden="true" />
                <span>推演深度</span>
              </span>
              <div className="inline-flex items-center gap-1" role="group" aria-label="推演深度">
                {THINKING_OPTIONS.map((opt) => {
                  const active = thinkingLevel === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      className={`min-h-9 rounded-full border px-3 text-xs font-medium transition-colors ${
                        active
                          ? "border-xy-accent bg-xy-accent-soft text-xy-accent"
                          : "border-xy-hairline bg-transparent text-xy-text-secondary"
                      }`}
                      onClick={() => {
                        haptic("selection");
                        onThinkingChange(opt.value);
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>

        {/* Context & Pro Controls List */}
        <section className="flex flex-col divide-y divide-xy-hairline rounded-2xl border border-xy-hairline bg-xy-surface px-3">
          {onOpenProfileModal ? (
            <button
              type="button"
              className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-xy-text"
              onClick={() => runAndClose(onOpenProfileModal)}
            >
              <span className="inline-flex min-w-0 items-center gap-2.5">
                <User className="size-4 shrink-0 text-xy-text-secondary" aria-hidden="true" />
                <span className="truncate text-sm">
                  命主：{selfProfile?.name || "我的命盘"}
                  {partnerProfile ? ` · 合盘 ${partnerProfile.name}` : ""}
                </span>
              </span>
              <span className="shrink-0 text-xs text-xy-text-muted">切换 / 编辑</span>
            </button>
          ) : null}

          {onOpenTechniqueModal ? (
            <button
              type="button"
              className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-xy-text"
              onClick={() => runAndClose(onOpenTechniqueModal)}
            >
              <span className="inline-flex min-w-0 items-center gap-2.5">
                <Users className="size-4 shrink-0 text-xy-text-secondary" aria-hidden="true" />
                <span className="text-sm">选择参看术数</span>
              </span>
              <span className="shrink-0 text-xs text-xy-text-muted">
                {activeTechniqueCount > 0 ? `已选 ${activeTechniqueCount} 项` : "自动合参"}
              </span>
            </button>
          ) : null}

          {onOpenSettings ? (
            <button
              type="button"
              className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-xy-text"
              onClick={() => runAndClose(onOpenSettings)}
            >
              <span className="inline-flex min-w-0 items-center gap-2.5">
                <SlidersHorizontal className="size-4 shrink-0 text-xy-text-secondary" aria-hidden="true" />
                <span className="text-sm">对话设置与上下文</span>
              </span>
              <span className="shrink-0 text-xs text-xy-text-muted">偏好</span>
            </button>
          ) : null}

          {onOpenCommandHelp ? (
            <button
              type="button"
              className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-xy-text"
              onClick={() => runAndClose(onOpenCommandHelp)}
            >
              <span className="inline-flex min-w-0 items-center gap-2.5">
                <HelpCircle className="size-4 shrink-0 text-xy-text-secondary" aria-hidden="true" />
                <span className="text-sm">快捷指令说明</span>
              </span>
              <span className="shrink-0 text-xs text-xy-text-muted">/help</span>
            </button>
          ) : null}
        </section>
      </div>
    </BottomSheet>
  );
}
