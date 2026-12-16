import { useState, type KeyboardEvent, type RefObject } from "react";
import { ArrowUp, AudioLines, Plus, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { AiMode, ThinkingLevel } from "../../aiModelService";
import { haptic } from "../../mobile/mobileHaptics";
import type { UserProfile } from "../../profile/profileManager";
import { AiVoiceMicButton } from "../voice/AiVoiceMicButton";
import type { AttachedTextNote } from "./AgentComposer";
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
  onOpenVoiceOrb?: () => void;
  onCaretChange: (pos: number) => void;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onFocus: () => void;
  onSubmit: () => void;
  onSubmitSteering?: () => void;
  onStop: () => void;
}

/**
 * Claude / ChatGPT-style Single-Capsule Floating Mobile Composer:
 * [+] action sheet | auto-grow 16px textarea (field-sizing: content) | [Mic + Voice Orb] or [↑ Send / ■ Stop]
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
  thinkingLevel,
  onThinkingChange,
  selfProfile,
  partnerProfile,
  activeTechniqueCount,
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
  const hasText = Boolean(value.trim());

  return (
    <div className={styles.mobileCapsuleWrap}>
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

      <div className={styles.mobileCapsule}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          motionPreset="none"
          className={`${styles.mobileCapsulePlusBtn} size-10 min-h-10 min-w-10 rounded-full`}
          aria-label="更多输入工具与盘面设置"
          aria-expanded={toolsOpen}
          onClick={() => {
            haptic("selection");
            setToolsOpen(true);
          }}
        >
          <Plus className="size-5" aria-hidden="true" />
        </Button>

        <Textarea
          ref={textareaRef}
          rows={1}
          aria-label={steeringActive ? "补充要求" : "输入研判问题"}
          className={`${styles.mobileCapsuleTextarea} min-h-10 max-h-36 resize-none border-0 bg-transparent px-1 py-2 text-base leading-6 shadow-none focus:border-0 focus:bg-transparent focus:shadow-none focus-visible:outline-none focus-visible:ring-0`}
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

        <div className={styles.mobileCapsuleEnd}>
          {busy ? (
            <>
              {steeringActive && hasText && !isCommandInput && onSubmitSteering ? (
                <Button
                  type="button"
                  variant="default"
                  size="icon"
                  motionPreset="none"
                  className={`${styles.mobileCapsuleSendBtn} size-[38px] min-h-[38px] min-w-[38px] rounded-full`}
                  aria-label="提交补充"
                  disabled={steeringPending}
                  onClick={() => {
                    haptic("selection");
                    onSubmitSteering();
                  }}
                >
                  <ArrowUp className="size-4" aria-hidden="true" />
                </Button>
              ) : null}
              <Button
                type="button"
                variant="destructive"
                size="icon"
                motionPreset="none"
                className={`${styles.mobileCapsuleStopBtn} size-[38px] min-h-[38px] min-w-[38px] rounded-full`}
                aria-label="停止生成"
                onClick={() => {
                  haptic("light");
                  onStop();
                }}
              >
                <Square className="size-3.5 fill-current" aria-hidden="true" />
              </Button>
            </>
          ) : hasText ? (
            <Button
              type="button"
              variant="default"
              size="icon"
              motionPreset="none"
              className={`${styles.mobileCapsuleSendBtn} size-[38px] min-h-[38px] min-w-[38px] rounded-full`}
              aria-label="发送消息"
              title={sendBlockedReason || "发送消息"}
              disabled={!canSubmit}
              onClick={() => {
                haptic("selection");
                onSubmit();
              }}
            >
              <ArrowUp className="size-[18px]" aria-hidden="true" />
            </Button>
          ) : (
            <>
              <AiVoiceMicButton
                mobileCapsule
                disabled={busy}
                onAppendText={(spoken) =>
                  onChange(value.trim() ? `${value.trim()} ${spoken}` : spoken)
                }
              />
              {onOpenVoiceOrb ? (
                <Button
                  type="button"
                  variant="default"
                  size="icon"
                  motionPreset="none"
                  className={`${styles.mobileCapsuleVoiceBtn} size-[38px] min-h-[38px] min-w-[38px] rounded-full`}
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
            </>
          )}
        </div>
      </div>

      <MobileComposerToolsSheet
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        aiMode={aiMode}
        activeModelLabel={activeModelLabel}
        thinkingLevel={thinkingLevel}
        onThinkingChange={onThinkingChange}
        selfProfile={selfProfile}
        partnerProfile={partnerProfile}
        activeTechniqueCount={activeTechniqueCount}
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
