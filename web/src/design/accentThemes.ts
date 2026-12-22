import { useEffect, useState } from "react";

export type AccentColorId =
  | "claude"
  | "ios-blue"
  | "pine"
  | "indigo"
  | "cinnabar"
  | "amber"
  | "rose"
  | "graphite"
  | "solar";

export const DEFAULT_ACCENT_COLOR: AccentColorId = "claude";
export const ACCENT_COLOR_STORAGE_KEY = "xuanyu.accent.color";
export const ACCENT_COLOR_EVENT = "xuanyu:accent-color-updated";

export interface AccentColorOption {
  id: AccentColorId;
  label: string;
  hint: string;
  swatchLight: string;
  swatchDark: string;
  isDefault?: boolean;
  isMonochrome?: boolean;
  isDynamic?: boolean;
}

export const ACCENT_COLOR_OPTIONS: readonly AccentColorOption[] = [
  {
    id: "claude",
    label: "陶土橙",
    hint: "温润雅致的暖陶色调，默认推荐",
    swatchLight: "#C15F3C",
    swatchDark: "#D97757",
    isDefault: true,
  },
  {
    id: "ios-blue",
    label: "系统蓝",
    hint: "清透利落的经典湛蓝",
    swatchLight: "#0071E3",
    swatchDark: "#0A84FF",
  },
  {
    id: "pine",
    label: "松青绿",
    hint: "沉静舒缓的苍松青绿",
    swatchLight: "#1D7D5C",
    swatchDark: "#3DD69C",
  },
  {
    id: "indigo",
    label: "星靛紫",
    hint: "深邃灵动的星夜靛紫",
    swatchLight: "#6946EB",
    swatchDark: "#A58BFF",
  },
  {
    id: "cinnabar",
    label: "朱砂红",
    hint: "端方醒目的印泥朱砂",
    swatchLight: "#C83831",
    swatchDark: "#FF746D",
  },
  {
    id: "amber",
    label: "琥珀金",
    hint: "温厚内敛的鎏金琥珀",
    swatchLight: "#A66A04",
    swatchDark: "#F2B94B",
  },
  {
    id: "rose",
    label: "蔷薇粉",
    hint: "柔和轻盈的绛粉花色",
    swatchLight: "#C4346E",
    swatchDark: "#F87BB0",
  },
  {
    id: "graphite",
    label: "极简黑白",
    hint: "纯粹克制的单色对比",
    swatchLight: "#1D1D1F",
    swatchDark: "#F2F2F7",
    isMonochrome: true,
  },
  {
    id: "solar",
    label: "随节气",
    hint: "随当前二十四节气传统色自动流转",
    swatchLight: "#41684F",
    swatchDark: "#8EC3A1",
    isDynamic: true,
  },
];

const VALID_ACCENT_IDS = new Set<AccentColorId>(ACCENT_COLOR_OPTIONS.map((item) => item.id));

export function normalizeAccentColor(value?: string | null): AccentColorId {
  if (value && VALID_ACCENT_IDS.has(value as AccentColorId)) {
    return value as AccentColorId;
  }
  return DEFAULT_ACCENT_COLOR;
}

export function getAccentColorOption(id: AccentColorId): AccentColorOption {
  return ACCENT_COLOR_OPTIONS.find((item) => item.id === id) ?? ACCENT_COLOR_OPTIONS[0];
}

export function readAccentColor(): AccentColorId {
  if (typeof window === "undefined") return DEFAULT_ACCENT_COLOR;
  try {
    const queryAccent = new URLSearchParams(window.location.search).get("accent");
    if (queryAccent) return normalizeAccentColor(queryAccent);
    const stored = window.localStorage.getItem(ACCENT_COLOR_STORAGE_KEY);
    if (stored) return normalizeAccentColor(stored);
  } catch {
    /* 隐私模式回退默认陶土橙 */
  }
  return DEFAULT_ACCENT_COLOR;
}

export function applyAccentColor(
  id: AccentColorId,
  target: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null,
): AccentColorId {
  const normalized = normalizeAccentColor(id);
  if (target) {
    target.setAttribute("data-accent", normalized);
  }
  return normalized;
}

export function saveAccentColor(id: AccentColorId): AccentColorId {
  const root = typeof document !== "undefined" ? document.documentElement : null;
  const previous = root?.getAttribute("data-accent");
  const normalized = normalizeAccentColor(id);
  const switching = Boolean(root && previous && previous !== normalized);
  if (switching && root) {
    root.setAttribute("data-theme-switching", "");
  }
  applyAccentColor(normalized, root);
  if (switching && root) {
    // 强制同步样式表并在下一帧释放，避免跨色系切换时出现半帧旧色残影
    void root.offsetWidth;
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(() => root.removeAttribute("data-theme-switching"));
    } else {
      root.removeAttribute("data-theme-switching");
    }
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ACCENT_COLOR_STORAGE_KEY, normalized);
    } catch {
      /* 隐私模式 / 存储配额：内存态仍生效 */
    }
    window.dispatchEvent(new CustomEvent<AccentColorId>(ACCENT_COLOR_EVENT, { detail: normalized }));
  }
  return normalized;
}

export function subscribeAccentColor(listener: (id: AccentColorId) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onEvent = (ev: Event) => {
    const detail = (ev as CustomEvent<AccentColorId>).detail;
    listener(normalizeAccentColor(detail));
  };
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === ACCENT_COLOR_STORAGE_KEY) listener(readAccentColor());
  };
  window.addEventListener(ACCENT_COLOR_EVENT, onEvent);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(ACCENT_COLOR_EVENT, onEvent);
    window.removeEventListener("storage", onStorage);
  };
}

export function useAccentColor(): [AccentColorId, (next: AccentColorId) => void] {
  const [accent, setAccent] = useState<AccentColorId>(() => readAccentColor());
  useEffect(() => subscribeAccentColor(setAccent), []);
  const update = (next: AccentColorId) => {
    const applied = saveAccentColor(next);
    setAccent(applied);
  };
  return [accent, update];
}
