import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Subtitles, Volume2, VolumeX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { haptic } from "../../mobile/mobileHaptics";
import type { AgentConversationTurn } from "../agent/types";
import { extractCompletedSpeechSentences, useVoicePlayer } from "./useVoicePlayer";
import { useVoiceRecorder } from "./useVoiceRecorder";
import "./mobile-voice-orb.css";

export interface MobileVoiceOrbModalProps {
  open: boolean;
  busy: boolean;
  latestTurn?: AgentConversationTurn | null;
  onSubmitVoice: (spokenText: string) => void;
  onStopGeneration: () => void;
  onClose: () => void;
}

type OrbVisualPhase = "idle" | "listening" | "transcribing" | "thinking" | "speaking";

/**
 * Full-Screen Immersive Voice Conversation Mode (ChatGPT Voice Orb aesthetic,
 * tailored to Xuanyu's Xuan Paper / Songmo breathing celestial ring aesthetic).
 * Supports hands-free listen -> submit real chart+AI turn -> auto read-aloud -> tap to interrupt.
 */
export function MobileVoiceOrbModal({
  open,
  busy,
  latestTurn,
  onSubmitVoice,
  onStopGeneration,
  onClose,
}: MobileVoiceOrbModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [muted, setMuted] = useState(false);
  const [lastHeard, setLastHeard] = useState("");
  const lastSpokenTurnIdRef = useRef<string | null>(null);
  const streamingTurnIdRef = useRef<string | null>(null);
  const spokenOffsetRef = useRef<number>(0);
  const awaitingReplyRef = useRef(false);

  const player = useVoicePlayer();

  const handleTranscript = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      setLastHeard(clean);
      awaitingReplyRef.current = true;
      streamingTurnIdRef.current = null;
      spokenOffsetRef.current = 0;
      haptic("light");
      onSubmitVoice(clean);
    },
    [onSubmitVoice],
  );

  const recorder = useVoiceRecorder(handleTranscript);

  // Sync top-layer modal open state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute("open", "");
          }
        } else {
          dialog.setAttribute("open", "");
        }
      }
      // Record current latest turn id so we only auto-read NEW turns triggered during voice mode
      lastSpokenTurnIdRef.current = latestTurn?.id ?? null;
      streamingTurnIdRef.current = latestTurn?.id ?? null;
      spokenOffsetRef.current = latestTurn?.markdown.length ?? 0;
      awaitingReplyRef.current = false;
      setLastHeard("");
    } else {
      recorder.stop();
      player.stop();
      awaitingReplyRef.current = false;
      streamingTurnIdRef.current = null;
      spokenOffsetRef.current = 0;
      if (dialog.open) {
        if (typeof dialog.close === "function") dialog.close();
        else dialog.removeAttribute("open");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Stream sentence-by-sentence TTS as soon as the first sentence completes while voice mode is open
  useEffect(() => {
    if (!open || !awaitingReplyRef.current || !latestTurn) return;
    if (latestTurn.id === lastSpokenTurnIdRef.current) return;

    if (streamingTurnIdRef.current !== latestTurn.id) {
      streamingTurnIdRef.current = latestTurn.id;
      spokenOffsetRef.current = 0;
    }

    if (latestTurn.status === "streaming") {
      const { sentences, nextOffset } = extractCompletedSpeechSentences(
        latestTurn.markdown,
        spokenOffsetRef.current,
      );
      if (sentences.length > 0) {
        spokenOffsetRef.current = nextOffset;
        if (!muted) {
          for (const sentence of sentences) {
            player.enqueueSentence(sentence);
          }
        }
      }
      return;
    }

    if (latestTurn.status === "done") {
      const tail = latestTurn.markdown.slice(spokenOffsetRef.current).trim();
      spokenOffsetRef.current = latestTurn.markdown.length;
      lastSpokenTurnIdRef.current = latestTurn.id;
      awaitingReplyRef.current = false;
      if (tail && !muted) {
        player.enqueueSentence(tail);
      }
      return;
    }

    if (latestTurn.status === "error" || latestTurn.status === "partial") {
      awaitingReplyRef.current = false;
    }
  }, [latestTurn, muted, open, player]);

  const phase: OrbVisualPhase =
    recorder.recordState === "recording"
      ? "listening"
      : recorder.recordState === "transcribing"
        ? "transcribing"
        : player.playState === "playing" || player.playState === "loading"
          ? "speaking"
          : busy || awaitingReplyRef.current
            ? "thinking"
            : "idle";

  const handleOrbTap = () => {
    haptic("selection");
    if (phase === "listening") {
      recorder.stop();
      return;
    }
    if (phase === "speaking") {
      // Interrupt both streaming audio & in-flight generation immediately, then listen again
      player.stop();
      if (busy) onStopGeneration();
      awaitingReplyRef.current = false;
      void recorder.start();
      return;
    }
    if (phase === "thinking") {
      player.stop();
      onStopGeneration();
      awaitingReplyRef.current = false;
      return;
    }
    if (phase === "idle") {
      void recorder.start();
    }
  };

  const handleClose = () => {
    haptic("light");
    recorder.stop();
    player.stop();
    onClose();
  };

  const statusLabel =
    phase === "listening"
      ? "正在聆听，轻触光轮结束说话"
      : phase === "transcribing"
        ? "正在转写你的问题…"
        : phase === "thinking"
          ? "灵枢推演中，轻触可中断"
          : phase === "speaking"
            ? "正在为你朗读，轻触随时打断"
            : "轻触中央光轮开始语音问策";

  const liveAnswerExcerpt =
    latestTurn && (awaitingReplyRef.current || lastSpokenTurnIdRef.current === latestTurn.id)
      ? latestTurn.markdown.replace(/[#>*`]/g, "").trim()
      : "";

  return (
    <dialog
      ref={dialogRef}
      className="xy-voice-orb-dialog"
      aria-label="玄语沉浸语音问策"
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
    >
      <div className="xy-voice-orb-stage" data-phase={phase}>
        <header className="xy-voice-orb-head">
          <span className="xy-voice-orb-brand">玄语 · 语音问策</span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            motionPreset="none"
            className="xy-voice-orb-top-close"
            aria-label="退出语音模式"
            onClick={handleClose}
          >
            <X className="size-5" aria-hidden="true" />
          </Button>
        </header>

        <div className="xy-voice-orb-center">
          <button
            type="button"
            className="xy-voice-orb-button"
            data-phase={phase}
            aria-label={statusLabel}
            onClick={handleOrbTap}
          >
            <span className="xy-voice-orb-ring xy-voice-orb-ring-outer" aria-hidden="true" />
            <span className="xy-voice-orb-ring xy-voice-orb-ring-mid" aria-hidden="true" />
            <span className="xy-voice-orb-core" aria-hidden="true" />
          </button>

          <p className="xy-voice-orb-status" role="status" aria-live="polite">
            {recorder.recordHint || player.voiceNotice || statusLabel}
          </p>

          {captionsOn && (lastHeard || liveAnswerExcerpt) ? (
            <div className="xy-voice-orb-captions" aria-live="polite">
              {lastHeard ? <p className="xy-voice-orb-caption-user">“{lastHeard}”</p> : null}
              {liveAnswerExcerpt ? (
                <p className="xy-voice-orb-caption-ai">{liveAnswerExcerpt.slice(0, 320)}</p>
              ) : null}
            </div>
          ) : null}
        </div>

        <footer className="xy-voice-orb-controls" role="group" aria-label="语音控制">
          <Button
            type="button"
            variant="outline"
            size="icon"
            motionPreset="none"
            className={`xy-voice-orb-ctrl-btn size-[52px] min-h-[52px] min-w-[52px] rounded-full${captionsOn ? " is-active" : ""}`}
            aria-label={captionsOn ? "隐藏实时字幕" : "显示实时字幕"}
            aria-pressed={captionsOn}
            onClick={() => {
              haptic("selection");
              setCaptionsOn((v) => !v);
            }}
          >
            <Subtitles className="size-5" aria-hidden="true" />
          </Button>

          <Button
            type="button"
            variant={phase === "listening" ? "default" : "outline"}
            size="icon"
            motionPreset="none"
            className="xy-voice-orb-ctrl-primary size-16 min-h-16 min-w-16 rounded-full"
            aria-label={phase === "listening" ? "停止收音" : "开始说话"}
            onClick={handleOrbTap}
          >
            {phase === "listening" ? (
              <MicOff className="size-6" aria-hidden="true" />
            ) : (
              <Mic className="size-6" aria-hidden="true" />
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="icon"
            motionPreset="none"
            className={`xy-voice-orb-ctrl-btn size-[52px] min-h-[52px] min-w-[52px] rounded-full${muted ? " is-muted" : ""}`}
            aria-label={muted ? "取消静音朗读" : "静音朗读"}
            aria-pressed={muted}
            onClick={() => {
              haptic("selection");
              setMuted((prev) => {
                const next = !prev;
                if (next) player.stop();
                return next;
              });
            }}
          >
            {muted ? (
              <VolumeX className="size-5" aria-hidden="true" />
            ) : (
              <Volume2 className="size-5" aria-hidden="true" />
            )}
          </Button>
        </footer>
      </div>
    </dialog>
  );
}
