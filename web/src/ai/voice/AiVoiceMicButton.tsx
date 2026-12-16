import { Loader2, Mic, Square } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useVoiceRecorder } from "./useVoiceRecorder";

export interface AiVoiceMicButtonProps {
  disabled?: boolean;
  mobileCapsule?: boolean;
  onAppendText: (text: string) => void;
}

export function AiVoiceMicButton({ disabled = false, mobileCapsule = false, onAppendText }: AiVoiceMicButtonProps) {
  const { recordState, recordHint, toggle } = useVoiceRecorder(onAppendText);
  const isRecording = recordState === "recording";
  const isTranscribing = recordState === "transcribing";

  return (
    <span className="inline-flex items-center gap-1">
      <ShadcnButton
        type="button"
        variant={isRecording ? "secondary" : "ghost"}
        size={mobileCapsule ? "icon" : "icon-xs"}
        motionPreset="none"
        className={mobileCapsule ? "size-[38px] min-h-[38px] min-w-[38px] rounded-full text-xy-text-secondary" : undefined}
        disabled={disabled || isTranscribing}
        aria-pressed={isRecording}
        aria-label={isRecording ? "停止语音提问" : isTranscribing ? "正在转写语音" : "语音提问"}
        title={recordHint || (isRecording ? "点击结束录音并转文字" : "语音输入你的命理问题")}
        onClick={toggle}
      >
        {isTranscribing ? (
          <Loader2 size={mobileCapsule ? 17 : 14} className="animate-spin" aria-hidden="true" />
        ) : isRecording ? (
          <Square size={mobileCapsule ? 14 : 12} className="text-xy-seal" aria-hidden="true" />
        ) : (
          <Mic size={mobileCapsule ? 18 : 14} aria-hidden="true" />
        )}
      </ShadcnButton>
      {isRecording ? (
        <span className="text-[11px] font-medium text-xy-seal" role="status" aria-live="polite">
          聆听中…
        </span>
      ) : null}
    </span>
  );
}
