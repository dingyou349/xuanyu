import { useCallback, useEffect, useRef, useState } from "react";
import { apiV2RawResponse, getSession, getSessionGeneration, isSessionCurrent } from "../../api";
import { hostedCloudAiEnabled } from "../../cloudCapabilities";

export type VoiceRecordState = "idle" | "recording" | "transcribing";

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getBrowserSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = (w.SpeechRecognition || w.webkitSpeechRecognition) as SpeechRecognitionCtor | undefined;
  return typeof ctor === "function" ? ctor : null;
}

export function useVoiceRecorder(onTranscript: (text: string) => void) {
  const [recordState, setRecordState] = useState<VoiceRecordState>("idle");
  const [recordHint, setRecordHint] = useState("");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const stop = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        /* ignore */
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        /* ignore */
      }
    }
  }, []);

  useEffect(() => stop, [stop]);

  const startBrowserDictation = useCallback(() => {
    const Ctor = getBrowserSpeechRecognitionCtor();
    if (!Ctor) {
      setRecordHint("当前浏览器暂不支持语音输入，请直接打字提问");
      setRecordState("idle");
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = "zh-CN";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? "";
        if (transcript) {
          onTranscriptRef.current(transcript);
          setRecordHint("");
        }
      };
      rec.onerror = () => {
        setRecordHint("未听清刚才的话，请重试或直接打字");
        setRecordState("idle");
        recognitionRef.current = null;
      };
      rec.onend = () => {
        setRecordState("idle");
        recognitionRef.current = null;
      };
      recognitionRef.current = rec;
      setRecordHint("");
      setRecordState("recording");
      rec.start();
    } catch {
      setRecordHint("无法开启麦克风，请检查浏览器权限");
      setRecordState("idle");
    }
  }, []);

  const start = useCallback(async () => {
    setRecordHint("");
    const session = getSession();
    const startGeneration = getSessionGeneration();
    const canMediaRecord =
      hostedCloudAiEnabled() &&
      Boolean(session?.accessToken) &&
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined";

    // Prefer native instant browser dictation if available and cloud STT isn't guaranteed,
    // or use MediaRecorder -> /api/v2/ai/voice/stt with automatic fallback.
    if (!canMediaRecord) {
      startBrowserDictation();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaRecorderRef.current = null;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        chunksRef.current = [];
        if (blob.size < 400) {
          setRecordState("idle");
          return;
        }
        setRecordState("transcribing");
        void (async () => {
          try {
            if (!hostedCloudAiEnabled() || !isSessionCurrent(startGeneration) || !getSession()?.accessToken) {
              setRecordHint("登录状态已变更，请重新录音");
              return;
            }
            const form = new FormData();
            form.append("audio", blob, "question.webm");
            form.append("language", "zh");
            const res = await apiV2RawResponse("/ai/voice/stt", {
              method: "POST",
              body: form,
            });
            if (!isSessionCurrent(startGeneration)) return;
            const data = (await res.json()) as { text?: string };
            const text = (data.text || "").trim();
            if (text) onTranscriptRef.current(text);
            else setRecordHint("未识别到清晰语音，请再试一次");
          } catch {
            if (!isSessionCurrent(startGeneration)) return;
            setRecordHint("语音转写暂不可用，请直接打字提问");
          } finally {
            setRecordState("idle");
          }
        })();
      };

      setRecordState("recording");
      recorder.start();
      timerRef.current = setTimeout(() => stop(), 60_000);
    } catch {
      startBrowserDictation();
    }
  }, [startBrowserDictation, stop]);

  const toggle = useCallback(() => {
    if (recordState === "recording") stop();
    else if (recordState === "idle") void start();
  }, [recordState, start, stop]);

  return {
    recordState,
    recordHint,
    start,
    toggle,
    stop,
  };
}
