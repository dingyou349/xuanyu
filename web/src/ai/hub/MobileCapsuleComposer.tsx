import { useState, type KeyboardEvent, type RefObject } from "react";
import {
  ArrowUp,
  AudioLines,
  Keyboard,
  Lightbulb,
  Maximize2,
  Mic,
  Plus,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { AiMode, CustomApiProfile, CustomModelSelection, ThinkingLevel } from "../../aiModelService";
import { haptic } from "../../mobile/mobileHaptics";
import type { UserProfile } from "../../profile/profileManager";
import { chatgptReasoningLabel } from "../ChatGPTReasoningSelector";
import {
  clampThinkingLevelToSupport,
  getModelUpstreamMetadata,
  resolveModelReasoningSupport,
  useUpstreamModelMetaVersion,
} from "../providerTelemetry";
import type { AttachedTextNote } from "./AgentComposer";
import {
  MobileCapsuleQuickSheets,
  MobilePressToTalkBanner,
  useMobilePressToTalk,
} from "./MobileCapsuleQuickSheets";
import { MobileComposerToolsSheet } from "./MobileComposerToolsSheet";
import styles from "./mobile-capsule.module.css";

export interface MobileCapsuleComposerProps {
  value: string;
  onChange: (value: string) => void;
  busy: boolean;
  canSubmit: boolean;
  steeringActive?: boolean;
  steeringPending?: boolean;
  isCommandInput?: boolean;
  sendBlockedReason?: string;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  composingRef: RefObject<boolean>;
  attachment: AttachedTextNote | null;
  onAttachmentChange: (next: AttachedTextNote | null) => void;
  aiMode: AiMode;
  activeModelLabel: string;
  activeModelId?: string;
  customProfiles?: CustomApiProfile[];
  customSelection?: CustomModelSelection | null;
  thinkingLevel?: ThinkingLevel;
  onThinkingChange?: (level: ThinkingLevel) => void;
  selfProfile?: UserProfile | null;
  partnerProfile?: UserProfile | null;
  activeTechniqueCount?: number;
  techniquePolicyMode?: "auto" | "custom";
  hasLiveChart?: boolean;
  onTriggerAtMention: () => void;
  onTriggerFileUpload: () => void;
  onOpenModelConfig: () => void;
  onOpenProfileModal?: () => void;
  onOpenTechniqueModal?: () => void;
  onOpenSettings?: () => void;
  onOpenCommandHelp?: () => void;
  onOpenVoiceOrb?: () => void;
  onCaretChange: (pos: number) => void;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onFocus: () => void;
  onSubmit: (explicitText?: string) => void;
  onSubmitSteering?: () => void;
  onStop: () => void;
}

/**
 * Dual-Tier Mobile Capsule Composer (DeepSeek / Claude / ChatGPT / WeChat hybrid):
 * - Top: Auto-grow 16px textarea (with ↗ fullscreen editor for long drafts) OR Press-to-Talk bar.
 * - Bottom quiet row: [+] tools | 1-tap Reasoning Effort pill | 5-technique chip | PTT toggle | Voice Orb / ↑ Send.
 */
export function MobileCapsuleComposer({
  value,
  onChange,
  busy,
  canSubmit,
  steeringActive = false,
  steeringPending = false,
  isCommandInput = false,
  sendBlockedReason,
  textareaRef,
  composingRef,
  attachment,
  onAttachmentChange,
  aiMode,
  activeModelLabel,
  activeModelId = "",
  customProfiles = [],
  customSelection = null,
  thinkingLevel = "default",
  onThinkingChange,
  selfProfile,
  partnerProfile,
  activeTechniqueCount = 0,
  techniquePolicyMode = "auto",
  hasLiveChart,
  onTriggerAtMention,
  onTriggerFileUpload,
  onOpenModelConfig,
  onOpenProfileModal,
  onOpenTechniqueModal,
  onOpenSettings,
  onOpenCommandHelp,
  onOpenVoiceOrb,
  onCaretChange,
  onKeyDown,
  onFocus,
  onSubmit,
  onSubmitSteering,
  onStop,
}: MobileCapsuleComposerProps) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const [reasoningSheetOpen, setReasoningSheetOpen] = useState(false);
  const [fullEditorOpen, setFullEditorOpen] = useState(false);
  const [pttMode, setPttMode] = useState(false);
  const ptt = useMobilePressToTalk((spoken) => onSubmit(spoken), busy);
  useUpstreamModelMetaVersion();

  const activeProf = customProfiles.find((p) => p.id === customSelection?.providerId);
  const modelForSupport = activeModelId || activeProf?.config.model || "";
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

  const resolvedThinking: ThinkingLevel =
    reasoningSupport?.supported
      ? clampThinkingLevelToSupport(thinkingLevel, reasoningSupport)
      : "default";
  const isActiveThinking = resolvedThinking !== "default" && resolvedThinking !== "off";
  const hasText = Boolean(value.trim());
  const showExpandBtn = !pttMode && (value.length >= 56 || value.split("\n").length >= 3);

  return (
    <div className={styles.mobileCapsuleWrap}>
      <MobilePressToTalkBanner
        recordState={ptt.recorder.recordState}
        recordHint={ptt.recorder.recordHint}
        cancelZone={ptt.cancelZone}
      />

      {attachment ? (
        <div className={styles.mobileAttachmentChip}>
          <span className="truncate">
            已附：{attachment.name}（{attachment.content.length} 字）
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="移除参考文本"
            onClick={() => onAttachmentChange(null)}
          >
            <X className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      <div className={styles.mobileCapsuleDual}>
        <div className={styles.mobileCapsuleInputRow}>
          {pttMode ? (
            <button
              type="button"
              className={`${styles.mobilePttBar}${
                ptt.cancelZone
                  ? ` ${styles.mobilePttBarCancel}`
                  : ptt.recorder.recordState === "recording"
                    ? ` ${styles.mobilePttBarRecording}`
                    : ""
              }`}
              disabled={busy}
              aria-label="按住说话，上滑取消，松开发送"
              {...ptt.buttonHandlers}
            >
              <Mic className="size-4 shrink-0" aria-hidden="true" />
              <span>
                {ptt.recorder.recordState === "transcribing"
                  ? "正在转写…"
                  : ptt.cancelZone
                    ? "松开取消"
                    : ptt.recorder.recordState === "recording"
                      ? "松开发送 · 上滑取消"
                      : "按住说话"}
              </span>
            </button>
          ) : (
            <>
              <Textarea
                unstyled
                ref={textareaRef}
                rows={1}
                aria-label={steeringActive ? "补充要求" : "输入研判问题"}
                className={styles.mobileCapsuleTextarea}
                placeholder={steeringActive ? "补充本轮要求…" : "向玄语提问…"}
                value={value}
                onFocus={onFocus}
                onChange={(e) => {
                  onChange(e.target.value);
                  onCaretChange(e.target.selectionStart ?? e.target.value.length);
                }}
                onSelect={(e) => onCaretChange(e.currentTarget.selectionStart ?? e.currentTarget.value.length)}
                onCompositionStart={() => {
                  composingRef.current = true;
                }}
                onCompositionEnd={() => {
                  composingRef.current = false;
                }}
                onKeyDown={onKeyDown}
              />
              {showExpandBtn ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  motionPreset="none"
                  className={styles.mobileExpandBtn}
                  aria-label="全屏编辑长文"
                  title="全屏编辑"
                  onClick={() => {
                    haptic("selection");
                    setFullEditorOpen(true);
                  }}
                >
                  <Maximize2 className="size-3.5" aria-hidden="true" />
                </Button>
              ) : null}
            </>
          )}
        </div>

        <div className={styles.mobileCapsuleFooterRow}>
          <div className={styles.mobileCapsuleToolsLeft} data-prevent-edge-drawer="true">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              motionPreset="none"
              className={styles.mobileCapsulePlusBtn}
              aria-label="更多输入工具与盘面设置"
              aria-expanded={toolsOpen}
              onClick={() => {
                haptic("selection");
                setToolsOpen(true);
              }}
            >
              <Plus className="size-[19px]" aria-hidden="true" />
            </Button>

            {reasoningSupport?.supported && onThinkingChange ? (
              <button
                type="button"
                className={`${styles.mobileQuickPill}${isActiveThinking ? ` ${styles.mobileQuickPillActive}` : ""}`}
                aria-label={`思考深度：${chatgptReasoningLabel(resolvedThinking)}`}
                onClick={() => {
                  haptic("selection");
                  setReasoningSheetOpen(true);
                }}
              >
                <Lightbulb className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {resolvedThinking === "default"
                    ? "思考"
                    : `思考 · ${chatgptReasoningLabel(resolvedThinking)}`}
                </span>
              </button>
            ) : null}

            {onOpenTechniqueModal ? (
              <button
                type="button"
                className={`${styles.mobileQuickPill}${techniquePolicyMode === "custom" || partnerProfile ? ` ${styles.mobileQuickPillActive}` : ""}`}
                aria-label={activeTechniqueCount > 0 ? `已选 ${activeTechniqueCount} 项合参术数` : "合参术数设置"}
                onClick={() => {
                  haptic("selection");
                  onOpenTechniqueModal();
                }}
              >
                <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {partnerProfile
                    ? `合盘 · ${partnerProfile.name.slice(0, 4)}`
                    : techniquePolicyMode === "custom"
                      ? `已选 ${activeTechniqueCount} 项`
                      : activeTechniqueCount > 0
                        ? `自动合参 · ${activeTechniqueCount}`
                        : "自动合参"}
                </span>
              </button>
            ) : null}
          </div>

          <div className={styles.mobileCapsuleEnd}>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              motionPreset="none"
              className={styles.mobileCapsulePlusBtn}
              aria-label={pttMode ? "切换为键盘打字" : "切换为按住说话"}
              aria-pressed={pttMode}
              onClick={() => {
                haptic("selection");
                if (ptt.recorder.recordState !== "idle") ptt.recorder.stop();
                setPttMode((prev) => !prev);
              }}
            >
              {pttMode ? (
                <Keyboard size={18} strokeWidth={1.9} className="size-[18px] shrink-0" aria-hidden="true" />
              ) : (
                <Mic size={18} strokeWidth={1.9} className="size-[18px] shrink-0" aria-hidden="true" />
              )}
            </Button>

            {busy ? (
              <Button
                type="button"
                unstyled
                className={styles.mobileCapsuleStopBtn}
                aria-label="停止生成"
                title="停止生成"
                onClick={() => {
                  haptic("light");
                  onStop();
                }}
              >
                <Square className="size-3.5 fill-current" aria-hidden="true" />
              </Button>
            ) : steeringActive && !isCommandInput ? (
              <Button
                type="button"
                unstyled
                className={styles.mobileCapsuleSendBtn}
                aria-label="提交补充"
                disabled={!hasText || steeringPending}
                onClick={() => {
                  haptic("light");
                  onSubmitSteering?.();
                }}
              >
                <ArrowUp className="size-[18px]" strokeWidth={2.3} aria-hidden="true" />
              </Button>
            ) : hasText ? (
              <Button
                type="button"
                unstyled
                className={styles.mobileCapsuleSendBtn}
                aria-label="发送消息"
                title={sendBlockedReason || "发送消息"}
                disabled={!canSubmit}
                onClick={() => {
                  haptic("light");
                  onSubmit();
                }}
              >
                <ArrowUp className="size-[18px]" strokeWidth={2.3} aria-hidden="true" />
              </Button>
            ) : onOpenVoiceOrb ? (
              <Button
                type="button"
                unstyled
                className={styles.mobileCapsuleVoiceBtn}
                aria-label="开启全屏语音对话"
                title="语音对话"
                onClick={() => {
                  haptic("selection");
                  onOpenVoiceOrb();
                }}
              >
                <AudioLines className="size-[18px]" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <MobileCapsuleQuickSheets
        reasoningSheetOpen={reasoningSheetOpen}
        onCloseReasoning={() => setReasoningSheetOpen(false)}
        fullEditorOpen={fullEditorOpen}
        onCloseFullEditor={() => setFullEditorOpen(false)}
        aiMode={aiMode}
        activeProfileId={activeProf?.id}
        activeModelLabel={activeModelLabel}
        modelForSupport={modelForSupport}
        resolvedThinking={resolvedThinking}
        reasoningSupport={reasoningSupport}
        onThinkingChange={onThinkingChange}
        value={value}
        onChange={onChange}
        canSubmit={canSubmit}
        busy={busy}
        onSubmit={() => onSubmit()}
      />

      <MobileComposerToolsSheet
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        aiMode={aiMode}
        activeModelLabel={activeModelLabel}
        activeModelId={activeModelId}
        customProfiles={customProfiles}
        customSelection={customSelection}
        thinkingLevel={thinkingLevel}
        onThinkingChange={onThinkingChange}
        selfProfile={selfProfile}
        partnerProfile={partnerProfile}
        activeTechniqueCount={activeTechniqueCount}
        techniquePolicyMode={techniquePolicyMode}
        hasLiveChart={hasLiveChart}
        onTriggerAtMention={onTriggerAtMention}
        onTriggerFileUpload={onTriggerFileUpload}
        onOpenModelConfig={onOpenModelConfig}
        onOpenProfileModal={onOpenProfileModal}
        onOpenTechniqueModal={onOpenTechniqueModal}
        onOpenSettings={onOpenSettings}
        onOpenCommandHelp={onOpenCommandHelp}
      />
    </div>
  );
}
