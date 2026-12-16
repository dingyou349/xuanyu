import { useCallback, useEffect, useRef, useState } from "react";
import { applicationApiBase, getSession } from "../../api";
import { useCosmetics } from "../../cosmetics/cosmeticStore";

export type VoicePlayState = "idle" | "loading" | "playing";

let activeStopCallback: (() => void) | null = null;

function claimGlobalPlayback(stopSelf: () => void) {
  if (activeStopCallback && activeStopCallback !== stopSelf) {
    activeStopCallback();
  }
  activeStopCallback = stopSelf;
}

function releaseGlobalPlayback(stopSelf: () => void) {
  if (activeStopCallback === stopSelf) {
    activeStopCallback = null;
  }
}

export function stripMarkdownForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^[#>*\-+]+\s*/gm, "")
    .replace(/[*_~]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 3800);
}

export function useVoicePlayer() {
  const { effectiveLoadout } = useCosmetics();
  const [playState, setPlayState] = useState<VoicePlayState>("idle");
  const [voiceSpeed, setVoiceSpeed] = useState<number>(1.0);
  const [voiceNotice, setVoiceNotice] = useState<string>("");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
    setPlayState("idle");
    releaseGlobalPlayback(stop);
  }, []);

  useEffect(() => stop, [stop]);

  const speakWithBrowser = useCallback(
    (text: string, speed: number) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setVoiceNotice("当前浏览器暂不支持语音朗读");
        setPlayState("idle");
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = "zh-CN";
        utter.rate = speed;
        const voices = window.speechSynthesis.getVoices();
        const zhVoice = voices.find((v) => v.lang.toLowerCase().startsWith("zh"));
        if (zhVoice) utter.voice = zhVoice;
        utter.onend = () => {
          setPlayState("idle");
          releaseGlobalPlayback(stop);
        };
        utter.onerror = () => {
          setPlayState("idle");
          releaseGlobalPlayback(stop);
        };
        setPlayState("playing");
        window.speechSynthesis.speak(utter);
      } catch {
        setVoiceNotice("语音朗读启动失败，请重试");
        setPlayState("idle");
      }
    },
    [stop],
  );

  const play = useCallback(
    async (rawText: string, overrideVoiceSku?: string) => {
      const cleanText = stripMarkdownForSpeech(rawText);
      if (!cleanText) return;
      claimGlobalPlayback(stop);
      setVoiceNotice("");
      const voiceSku = overrideVoiceSku || effectiveLoadout.voicePackSku || "voice-standard-clear";
      const session = getSession();

      if (!session?.accessToken) {
        speakWithBrowser(cleanText, voiceSpeed);
        return;
      }

      setPlayState("loading");
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const res = await fetch(`${applicationApiBase}/api/v2/ai/voice/tts`, {
          method: "POST",
          signal: ctrl.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.accessToken}`,
          },
          body: JSON.stringify({ text: cleanText, voiceSku, speed: voiceSpeed }),
        });
        if (ctrl.signal.aborted) return;

        if (res.status === 403) {
          setPlayState("idle");
          setVoiceNotice("该典藏音色尚未解锁，可在美学工坊解锁或先使用免费音色");
          return;
        }
        if (!res.ok) {
          // Graceful fallback to local browser speech when cloud TTS isn't configured yet.
          speakWithBrowser(cleanText, voiceSpeed);
          return;
        }
        const blob = await res.blob();
        if (ctrl.signal.aborted) return;
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => stop();
        audio.onerror = () => {
          stop();
          speakWithBrowser(cleanText, voiceSpeed);
        };
        setPlayState("playing");
        await audio.play();
      } catch (err) {
        if (ctrl.signal.aborted) return;
        if (err instanceof Error && err.name === "AbortError") return;
        speakWithBrowser(cleanText, voiceSpeed);
      }
    },
    [effectiveLoadout.voicePackSku, speakWithBrowser, stop, voiceSpeed],
  );

  return {
    playState,
    voiceSpeed,
    setVoiceSpeed,
    voiceNotice,
    play,
    stop,
  };
}
