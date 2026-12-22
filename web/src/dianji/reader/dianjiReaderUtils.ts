import { NOTE_CLOSE, NOTE_OPEN } from "../dianjiText";
import type { DianjiScriptDisplay } from "../dianjiState";

export interface SelectionBarState {
  para: number;
  text: string;
  start: number;
  end: number;
  x: number;
  y: number;
}

export const AUTO_SCROLL_SPEEDS = [
  { label: "0.5×", pxPerSec: 22 },
  { label: "1.0×", pxPerSec: 42 },
  { label: "1.5×", pxPerSec: 66 },
  { label: "2.0×", pxPerSec: 96 },
  { label: "3.0×", pxPerSec: 138 },
] as const;

export const SCRIPT_CYCLE: readonly DianjiScriptDisplay[] = ["hans", "hant", "original"];

export const SCRIPT_SHORT_LABEL: Record<DianjiScriptDisplay, string> = {
  hans: "简体",
  hant: "繁体",
  original: "原字",
};

interface OpenCCModuleLike {
  Converter?: (options: { from: string; to: string }) => (text: string) => string;
  default?: { Converter?: (options: { from: string; to: string }) => (text: string) => string };
}

let ccToHans: ((s: string) => string) | null = null;
let ccToHant: ((s: string) => string) | null = null;
let loadingHans: Promise<boolean> | null = null;
let loadingHant: Promise<boolean> | null = null;
let converterRevision = 0;
const converterListeners = new Set<() => void>();

function notifyConverterReady() {
  converterRevision += 1;
  for (const listener of converterListeners) listener();
}

export function subscribeScriptConverter(listener: () => void): () => void {
  converterListeners.add(listener);
  return () => {
    converterListeners.delete(listener);
  };
}

export function getScriptConverterRevision(): number {
  return converterRevision;
}

function pickConverter(mod: OpenCCModuleLike) {
  return mod.Converter ?? mod.default?.Converter ?? null;
}

export function hasScriptConverter(mode: DianjiScriptDisplay): boolean {
  if (mode === "original") return true;
  return mode === "hans" ? ccToHans !== null : ccToHant !== null;
}

export async function ensureScriptConverter(mode: DianjiScriptDisplay): Promise<boolean> {
  if (mode === "original") return true;
  if (mode === "hans") {
    if (ccToHans) return true;
    if (!loadingHans) {
      loadingHans = import("opencc-js/t2cn")
        .then((mod) => {
          const factory = pickConverter(mod as unknown as OpenCCModuleLike);
          if (!factory) return false;
          ccToHans = factory({ from: "t", to: "cn" });
          notifyConverterReady();
          return true;
        })
        .catch(() => false)
        .finally(() => {
          loadingHans = null;
        });
    }
    return loadingHans;
  }
  if (ccToHant) return true;
  if (!loadingHant) {
    loadingHant = import("opencc-js/cn2t")
      .then((mod) => {
        const factory = pickConverter(mod as unknown as OpenCCModuleLike);
        if (!factory) return false;
        ccToHant = factory({ from: "cn", to: "t" });
        notifyConverterReady();
        return true;
      })
      .catch(() => false)
      .finally(() => {
        loadingHant = null;
      });
  }
  return loadingHant;
}

export function convertScriptText(text: string, mode: DianjiScriptDisplay): string {
  if (!text || mode === "original") return text;
  try {
    if (mode === "hans") return ccToHans ? ccToHans(text) : text;
    return ccToHant ? ccToHant(text) : text;
  } catch {
    return text;
  }
}

export function cleanSnippetText(raw: string): string {
  return raw
    .replace(/^#{3,6}\s+/, "")
    .replaceAll(NOTE_OPEN, "（")
    .replaceAll(NOTE_CLOSE, "）")
    .replace(/\s+/g, " ")
    .trim();
}

export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return target.isContentEditable;
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Resolves the active vertical scroll container for the Dianji reader.
 * Inside a mobile stack sheet, always target `.xy-mobile-stack-scroll` so the
 * underlying shelf's `window.scrollY` stays completely untouched.
 */
export function resolveDianjiScrollContainer(
  stageEl: HTMLElement | null,
  isCompactViewport: boolean,
): HTMLElement | null {
  const stackScroll = stageEl?.closest<HTMLElement>(".xy-mobile-stack-scroll") ?? null;
  if (stackScroll) return stackScroll;
  return !isCompactViewport ? stageEl : null;
}

/** O(log N) lookup of the first visible paragraph index inside the paper container. */
export function findTopVisibleParagraph(paperEl: HTMLElement | null, viewportTop: number): number {
  if (!paperEl) return 0;
  const nodes = paperEl.querySelectorAll<HTMLElement>("[data-dj-para]");
  const count = nodes.length;
  if (count === 0) return 0;
  let lo = 0;
  let hi = count - 1;
  let best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const node = nodes[mid];
    if (!node) break;
    const rect = node.getBoundingClientRect();
    if (rect.bottom >= viewportTop) {
      best = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  const idx = Number(nodes[best]?.dataset.djPara);
  return Number.isInteger(idx) && idx >= 0 ? idx : best;
}
