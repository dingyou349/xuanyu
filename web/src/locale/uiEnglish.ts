import { useEffect, useState } from "react";
import {
  currentScriptMode,
  EN_KEEP_CLASS,
  SCRIPT_APPLIED_EVENT,
  UI_EN,
} from "./scriptMode.js";

export function isUiEnglish(): boolean {
  return currentScriptMode() === UI_EN;
}

export function subscribeUiScript(cb: () => void): () => void {
  if (typeof window === "undefined" || typeof cb !== "function") return () => {};
  window.addEventListener(SCRIPT_APPLIED_EVENT, cb);
  return () => window.removeEventListener(SCRIPT_APPLIED_EVENT, cb);
}

export function useUiEnglish(): boolean {
  const [en, setEn] = useState<boolean>(() => isUiEnglish());
  useEffect(() => {
    const on = () => setEn(isUiEnglish());
    const off = subscribeUiScript(on);
    on();
    return off;
  }, []);
  return en;
}

/**
 * Keeps user-authored profile/chart names untouched in English UI
 * (e.g. a person named "王木" should never be translated to "Wood").
 */
export function userNameClass(name: unknown): string | null {
  const s = name === undefined || name === null ? "" : `${name}`.trim();
  return s && !/^(内圈|外圈)[：:]/.test(s) ? EN_KEEP_CLASS : null;
}

export function enOrdinal(n: number): string {
  const v = Math.abs(Number(n));
  if (!Number.isFinite(v)) return `${n}`;
  const t = v % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  const map: Record<number, string> = { 1: "st", 2: "nd", 3: "rd" };
  return `${n}${map[v % 10] || "th"}`;
}
