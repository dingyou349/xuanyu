import { useCallback, useEffect, useState } from "react";
import { readJsonStorage, writeJsonStorage } from "../shared/rendererStorage";

export type TarotAltarCloth = "auto" | "velvet" | "linen" | "alabaster";

export interface TarotRitualPrefs {
  soundEnabled: boolean;
  altarCloth: TarotAltarCloth;
}

export const TAROT_RITUAL_PREFS_KEY = "xuanyu.tarot.ritual.prefs.v1";
const PREFS_EVENT = "xuanyu:tarot-ritual-prefs-change";

export const TAROT_ALTAR_CLOTH_OPTIONS: readonly {
  id: TarotAltarCloth;
  label: string;
  shortLabel: string;
  desc: string;
}[] = [
  { id: "auto", label: "跟随主题", shortLabel: "随主题", desc: "自动适配松墨、宣纸与素白主题" },
  { id: "velvet", label: "午夜星绒", shortLabel: "星绒", desc: "深邃暗夜绒布与暖古铜烫金" },
  { id: "linen", label: "温润檀麻", shortLabel: "檀麻", desc: "温暖宣麻布面与古铜细框" },
  { id: "alabaster", label: "静谧雪石", shortLabel: "雪石", desc: "澄澈雪花石画廊展台" },
];

const DEFAULT_PREFS: TarotRitualPrefs = {
  soundEnabled: true,
  altarCloth: "auto",
};

const VALID_CLOTHS = new Set<TarotAltarCloth>(["auto", "velvet", "linen", "alabaster"]);

export function loadTarotRitualPrefs(): TarotRitualPrefs {
  const raw = readJsonStorage<Partial<TarotRitualPrefs> | null>(TAROT_RITUAL_PREFS_KEY, null);
  if (!raw || typeof raw !== "object") return DEFAULT_PREFS;
  const soundEnabled = typeof raw.soundEnabled === "boolean" ? raw.soundEnabled : DEFAULT_PREFS.soundEnabled;
  const altarCloth = VALID_CLOTHS.has(raw.altarCloth as TarotAltarCloth)
    ? (raw.altarCloth as TarotAltarCloth)
    : DEFAULT_PREFS.altarCloth;
  return { soundEnabled, altarCloth };
}

export function saveTarotRitualPrefs(next: TarotRitualPrefs): void {
  writeJsonStorage(TAROT_RITUAL_PREFS_KEY, next);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: next }));
  }
}

export function useTarotRitualPrefs() {
  const [prefs, setPrefs] = useState<TarotRitualPrefs>(() => loadTarotRitualPrefs());

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onSync = (event: Event) => {
      const detail = (event as CustomEvent<TarotRitualPrefs>).detail;
      if (detail) setPrefs(detail);
      else setPrefs(loadTarotRitualPrefs());
    };
    window.addEventListener(PREFS_EVENT, onSync);
    return () => window.removeEventListener(PREFS_EVENT, onSync);
  }, []);

  const setSoundEnabled = useCallback((enabled: boolean) => {
    setPrefs((prev) => {
      const next = { ...prev, soundEnabled: enabled };
      saveTarotRitualPrefs(next);
      return next;
    });
  }, []);

  const toggleSound = useCallback(() => {
    setPrefs((prev) => {
      const next = { ...prev, soundEnabled: !prev.soundEnabled };
      saveTarotRitualPrefs(next);
      return next;
    });
  }, []);

  const setAltarCloth = useCallback((cloth: TarotAltarCloth) => {
    setPrefs((prev) => {
      const next = { ...prev, altarCloth: cloth };
      saveTarotRitualPrefs(next);
      return next;
    });
  }, []);

  return {
    soundEnabled: prefs.soundEnabled,
    altarCloth: prefs.altarCloth,
    setSoundEnabled,
    toggleSound,
    setAltarCloth,
  };
}
