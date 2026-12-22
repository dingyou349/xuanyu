export type VoiceSpeedOption = 0.9 | 1.0 | 1.25;

export const VOICE_SPEED_OPTIONS: readonly { value: VoiceSpeedOption; label: string; hint: string }[] = [
  { value: 0.9, label: "0.9x", hint: "舒缓沉稳" },
  { value: 1.0, label: "1.0x", hint: "自然标准" },
  { value: 1.25, label: "1.25x", hint: "明快高效" },
];

export const VOICE_SPEED_STORAGE_KEY = "xuanyu.voice.speed";
const VOICE_SPEED_EVENT = "xuanyu:voice-speed-changed";

export function normalizeVoiceSpeed(raw?: string | number | null): VoiceSpeedOption {
  const num = typeof raw === "number" ? raw : Number(raw);
  if (num === 0.9) return 0.9;
  if (num === 1.25) return 1.25;
  return 1.0;
}

export function readVoiceSpeed(): VoiceSpeedOption {
  if (typeof window === "undefined") return 1.0;
  try {
    return normalizeVoiceSpeed(window.localStorage.getItem(VOICE_SPEED_STORAGE_KEY));
  } catch {
    return 1.0;
  }
}

export function saveVoiceSpeed(speed: VoiceSpeedOption): VoiceSpeedOption {
  const normalized = normalizeVoiceSpeed(speed);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(VOICE_SPEED_STORAGE_KEY, String(normalized));
    } catch {
      /* ignore storage restriction */
    }
    window.dispatchEvent(new CustomEvent<VoiceSpeedOption>(VOICE_SPEED_EVENT, { detail: normalized }));
  }
  return normalized;
}

export function subscribeVoiceSpeed(listener: (speed: VoiceSpeedOption) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onCustom = (event: Event) => {
    listener(normalizeVoiceSpeed((event as CustomEvent<VoiceSpeedOption>).detail));
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === VOICE_SPEED_STORAGE_KEY) {
      listener(normalizeVoiceSpeed(event.newValue));
    }
  };
  window.addEventListener(VOICE_SPEED_EVENT, onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(VOICE_SPEED_EVENT, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}
