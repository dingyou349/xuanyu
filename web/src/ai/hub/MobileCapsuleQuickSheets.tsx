import { useCallback, useRef, useState, type PointerEvent } from "react";
import { ArrowUp, Mic } from "lucide-react";
import { BottomSheet } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { AiMode, ThinkingLevel } from "../../aiModelService";
import { haptic } from "../../mobile/mobileHaptics";
import { ChatGPTReasoningSelector } from "../ChatGPTReasoningSelector";
import {
  rememberModelThinkingLevel,
  type ModelReasoningSupport,
} from "../providerTelemetry";
import { useVoiceRecorder } from "../voice/useVoiceRecorder";
import styles from "./mobile-capsule.module.css";

const PTT_CANCEL_SLIDE_PX = 52;

export function useMobilePressToTalk(onSubmitText: (spoken: string) => void, busy: boolean) {
  const [cancelZone, setCancelZone] = useState(false);
  const cancelRef = useRef(false);
  const startYRef = useRef(0);
  const holdingRef = useRef(false);

  const handleTranscript = useCallback(
    (spoken: string) => {
      if (cancelRef.current) {
        cancelRef.current = false;
        return;
      }
      const clean = spoken.trim();
      if (!clean) return;
      haptic("light");
      onSubmitText(clean);
    },
    [onSubmitText],
  );

  const recorder = useVoiceRecorder(handleTranscript);

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (busy) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    holdingRef.current = true;
    cancelRef.current = false;
    setCancelZone(false);
    startYRef.current = event.clientY;
    haptic("selection");
    void recorder.start();
  };

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (!holdingRef.current) return;
    const dy = startYRef.current - event.clientY;
    const nextCancel = dy >= PTT_CANCEL_SLIDE_PX;
    if (nextCancel !== cancelRef.current) {
      cancelRef.current = nextCancel;
      setCancelZone(nextCancel);
      haptic("light");
    }
  };

  const onPointerUp = () => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setCancelZone(false);
    recorder.stop();
  };

  return {
    recorder,
    cancelZone,
    buttonHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
    },
  };
}

export function MobilePressToTalkBanner({
  recordState,
  recordHint,
  cancelZone,
}: {
  recordState: "idle" | "recording" | "transcribing";
  recordHint: string;
  cancelZone: boolean;
}) {
  if (recordState === "recording") {
    return (
      <div
        className={`${styles.mobilePttHintBanner}${cancelZone ? ` ${styles.mobilePttHintCancel}` : ""}`}
        role="status"
        aria-live="polite"
      >
        <Mic className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{cancelZone ? "松开手指，取消发送" : "正在聆听 · 上滑取消，松开发送"}</span>
      </div>
    );
  }
  if (recordHint) {
    return (
      <div className={styles.mobilePttHintBanner} role="status">
        <span>{recordHint}</span>
      </div>
    );
  }
  return null;
}

export interface MobileCapsuleQuickSheetsProps {
  reasoningSheetOpen: boolean;
  onCloseReasoning: () => void;
  fullEditorOpen: boolean;
  onCloseFullEditor: () => void;
  aiMode: AiMode;
  activeProfileId?: string;
  activeModelLabel: string;
  modelForSupport: string;
  resolvedThinking: ThinkingLevel;
  reasoningSupport: ModelReasoningSupport | null;
  onThinkingChange?: (level: ThinkingLevel) => void;
  value: string;
  onChange: (value: string) => void;
  canSubmit: boolean;
  busy: boolean;
  onSubmit: () => void;
}

export function MobileCapsuleQuickSheets({
  reasoningSheetOpen,
  onCloseReasoning,
  fullEditorOpen,
  onCloseFullEditor,
  aiMode,
  activeProfileId,
  activeModelLabel,
  modelForSupport,
  resolvedThinking,
  reasoningSupport,
  onThinkingChange,
  value,
  onChange,
  canSubmit,
  busy,
  onSubmit,
}: MobileCapsuleQuickSheetsProps) {
  return (
    <>
      {reasoningSupport ? (
        <BottomSheet open={reasoningSheetOpen} title="选择思考深度" onClose={onCloseReasoning}>
          <div className="px-4 pb-5 pt-2">
            <ChatGPTReasoningSelector
              variant="inline"
              thinkingLevel={resolvedThinking}
              reasoningSupport={reasoningSupport}
              modelLabel={activeModelLabel || modelForSupport}
              onChange={(lvl) => {
                haptic("selection");
                if (modelForSupport) {
                  rememberModelThinkingLevel(aiMode === "server" ? "server" : activeProfileId, modelForSupport, lvl);
                }
                onThinkingChange?.(lvl);
                onCloseReasoning();
              }}
            />
          </div>
        </BottomSheet>
      ) : null}

      <BottomSheet open={fullEditorOpen} title="编辑提问内容" onClose={onCloseFullEditor}>
        <div className="flex flex-col gap-3 px-4 pb-5 pt-2">
          <Textarea
            unstyled
            className={styles.mobileFullEditorTextarea}
            aria-label="全屏编辑提问内容"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="可从容填写详细背景、时间线或问题要点…"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-xy-text-muted">{value.trim().length} 字</span>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onCloseFullEditor}>
                收起
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!canSubmit || busy}
                onClick={() => {
                  haptic("light");
                  onCloseFullEditor();
                  onSubmit();
                }}
              >
                <ArrowUp className="size-4" aria-hidden="true" />
                <span>发送问题</span>
              </Button>
            </div>
          </div>
        </div>
      </BottomSheet>
    </>
  );
}
