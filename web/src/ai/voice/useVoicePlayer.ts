import { useCallback, useEffect, useRef, useState } from "react";
import { apiV2RawResponse, getSession, getSessionGeneration, isSessionCurrent } from "../../api";
import { hostedCloudAiEnabled } from "../../cloudCapabilities";
import { useCosmetics } from "../../cosmetics/cosmeticStore";
import {
  normalizeVoiceSpeed,
  readVoiceSpeed,
  saveVoiceSpeed,
  subscribeVoiceSpeed,
} from "../../settings/voicePreferences";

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

/**
 * Splits newly arrived streaming markdown into complete spoken sentences while
 * preserving the unfinished tail for the next chunk.
 */
export function extractCompletedSpeechSentences(
  rawMarkdown: string,
  consumedOffset: number,
): { sentences: string[]; nextOffset: number } {
  const safeOffset = Math.max(0, Math.min(consumedOffset, rawMarkdown.length));
  const slice = rawMarkdown.slice(safeOffset);
  if (!slice) return { sentences: [], nextOffset: safeOffset };

  const sentences: string[] = [];
  const matcher = /[。！？!?\n]+|；/g;
  let localStart = 0;
  let match: RegExpExecArray | null;

  while ((match = matcher.exec(slice)) !== null) {
    const end = match.index + match[0].length;
    const rawCandidate = slice.slice(localStart, end);
    const cleaned = stripMarkdownForSpeech(rawCandidate);
    const isSemicolon = match[0] === "；";
    if (cleaned.length >= (isSemicolon ? 16 : 4)) {
      sentences.push(cleaned);
      localStart = end;
    } else if (!isSemicolon && match[0].includes("\n") && cleaned.length === 0) {
      localStart = end;
    }
  }

  return {
    sentences,
    nextOffset: safeOffset + localStart,
  };
}

export function useVoicePlayer() {
  const { effectiveLoadout } = useCosmetics();
  const [playState, setPlayState] = useState<VoicePlayState>("idle");
  const [voiceSpeed, setVoiceSpeedState] = useState<number>(() => readVoiceSpeed());
  const [voiceNotice, setVoiceNotice] = useState<string>("");

  useEffect(() => subscribeVoiceSpeed((next) => setVoiceSpeedState(next)), []);

  const setVoiceSpeed = useCallback((next: number) => {
    const normalized = saveVoiceSpeed(normalizeVoiceSpeed(next));
    setVoiceSpeedState(normalized);
  }, []);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const queueRef = useRef<Array<{ text: string; voiceSku?: string }>>([]);
  const drainingRef = useRef(false);
  const tokenRef = useRef(0);
  const speedRef = useRef(voiceSpeed);
  speedRef.current = voiceSpeed;
  const voiceSkuRef = useRef(effectiveLoadout.voicePackSku || "voice-standard-clear");
  voiceSkuRef.current = effectiveLoadout.voicePackSku || "voice-standard-clear";

  const cleanupMedia = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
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
  }, []);

  const stop = useCallback(() => {
    tokenRef.current += 1;
    queueRef.current = [];
    drainingRef.current = false;
    cleanupMedia();
    setPlayState("idle");
    releaseGlobalPlayback(stop);
  }, [cleanupMedia]);

  useEffect(() => stop, [stop]);

  const speakSegmentWithBrowser = useCallback(
    (text: string, speed: number, token: number): Promise<void> =>
      new Promise((resolve) => {
        if (tokenRef.current !== token) {
          resolve();
          return;
        }
        if (typeof window === "undefined" || !("speechSynthesis" in window)) {
          setVoiceNotice("当前浏览器暂不支持语音朗读");
          resolve();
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
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            resolve();
          };
          utter.onend = finish;
          utter.onerror = finish;
          setPlayState("playing");
          window.speechSynthesis.speak(utter);
        } catch {
          setVoiceNotice("语音朗读启动失败，请重试");
          resolve();
        }
      }),
    [],
  );

  const playSegment = useCallback(
    async (cleanText: string, overrideVoiceSku: string | undefined, token: number): Promise<void> => {
      if (tokenRef.current !== token) return;
      const voiceSku = overrideVoiceSku || voiceSkuRef.current;
      const speed = speedRef.current;
      const session = getSession();
      const generation = getSessionGeneration();

      if (!session?.accessToken || !hostedCloudAiEnabled()) {
        await speakSegmentWithBrowser(cleanText, speed, token);
        return;
      }

      setPlayState("loading");
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const res = await apiV2RawResponse(
          "/ai/voice/tts",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: cleanText, voiceSku, speed }),
          },
          ctrl.signal,
        );
        if (ctrl.signal.aborted || tokenRef.current !== token || !isSessionCurrent(generation)) return;

        const blob = await res.blob();
        if (ctrl.signal.aborted || tokenRef.current !== token || !isSessionCurrent(generation)) return;
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;
        await new Promise<void>((resolve) => {
          const audio = new Audio(url);
          audioRef.current = audio;
          let fallbackStarted = false;
          const finish = () => {
            if (audioRef.current === audio) {
              audioRef.current = null;
            }
            if (objectUrlRef.current === url) {
              URL.revokeObjectURL(url);
              objectUrlRef.current = null;
            }
            resolve();
          };
          audio.onended = finish;
          audio.onerror = () => {
            if (fallbackStarted) {
              finish();
              return;
            }
            fallbackStarted = true;
            if (objectUrlRef.current === url) {
              URL.revokeObjectURL(url);
              objectUrlRef.current = null;
            }
            void speakSegmentWithBrowser(cleanText, speed, token).then(resolve);
          };
          setPlayState("playing");
          void audio.play().catch(() => {
            if (fallbackStarted) {
              finish();
              return;
            }
            fallbackStarted = true;
            void speakSegmentWithBrowser(cleanText, speed, token).then(resolve);
          });
        });
      } catch (err) {
        if (ctrl.signal.aborted || tokenRef.current !== token) return;
        if (err instanceof Error && err.name === "AbortError") return;
        if (err && typeof err === "object" && "status" in err && (err as { status?: number }).status === 403) {
          setVoiceNotice("当前音色暂不可用，可先切换到默认音色继续播报");
          return;
        }
        await speakSegmentWithBrowser(cleanText, speed, token);
      }
    },
    [speakSegmentWithBrowser],
  );

  const drainQueue = useCallback(
    async (token: number) => {
      if (drainingRef.current) return;
      drainingRef.current = true;
      try {
        while (tokenRef.current === token && queueRef.current.length > 0) {
          const next = queueRef.current.shift();
          if (!next) continue;
          await playSegment(next.text, next.voiceSku, token);
        }
      } finally {
        if (tokenRef.current === token) {
          drainingRef.current = false;
          setPlayState("idle");
          releaseGlobalPlayback(stop);
        }
      }
    },
    [playSegment, stop],
  );

  const enqueueSentence = useCallback(
    (rawText: string, overrideVoiceSku?: string) => {
      const cleanText = stripMarkdownForSpeech(rawText);
      if (!cleanText) return;
      if (!drainingRef.current && queueRef.current.length === 0) {
        claimGlobalPlayback(stop);
        setVoiceNotice("");
      }
      queueRef.current.push({ text: cleanText, voiceSku: overrideVoiceSku });
      void drainQueue(tokenRef.current);
    },
    [drainQueue, stop],
  );

  const play = useCallback(
    async (rawText: string, overrideVoiceSku?: string) => {
      const cleanText = stripMarkdownForSpeech(rawText);
      if (!cleanText) return;
      stop();
      claimGlobalPlayback(stop);
      setVoiceNotice("");
      queueRef.current.push({ text: cleanText, voiceSku: overrideVoiceSku });
      await drainQueue(tokenRef.current);
    },
    [drainQueue, stop],
  );

  return {
    playState,
    voiceSpeed,
    setVoiceSpeed,
    voiceNotice,
    play,
    enqueueSentence,
    stop,
  };
}
