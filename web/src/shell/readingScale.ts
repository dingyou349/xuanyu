/**
 * 全局阅读字号偏好（标准 / 舒朗 / 大字）——参考 Apple Dynamic Type 双轴缩放思路：
 * 仅在根元素写入 `data-reading-scale` 属性，由 `styles/v2/tokens.css` 驱动
 * `--xy-ui-scale` 与 `--xy-prose-scale` 同步缩放，保持盘面与窄侧栏稳固不错位。
 */
export type ReadingScale = "standard" | "comfortable" | "large";

export const READING_SCALE_STORAGE_KEY = "xuanyu.reading.scale";
const READING_SCALE_EVENT = "xuanyu:reading-scale-change";

export interface ReadingScaleDefinition {
  value: ReadingScale;
  label: string;
  hint: string;
}

export const READING_SCALE_OPTIONS: readonly ReadingScaleDefinition[] = [
  { value: "standard", label: "标准", hint: "平衡清晰度与信息密度" },
  { value: "comfortable", label: "舒朗", hint: "长文解读更舒展，久读不累" },
  { value: "large", label: "大字", hint: "醒目放大，适合护眼与远距阅览" },
];

export function normalizeReadingScale(value?: string | null): ReadingScale {
  if (value === "comfortable" || value === "large") return value;
  return "standard";
}

export function readReadingScale(): ReadingScale {
  if (typeof window === "undefined") return "standard";
  try {
    return normalizeReadingScale(window.localStorage.getItem(READING_SCALE_STORAGE_KEY));
  } catch {
    return "standard";
  }
}

export function applyReadingScale(
  scale: ReadingScale,
  root?: HTMLElement | null,
): ReadingScale {
  const resolved = normalizeReadingScale(scale);
  if (typeof document === "undefined") return resolved;
  const target = root ?? document.documentElement;
  if (!target) return resolved;
  if (resolved === "standard") {
    target.removeAttribute("data-reading-scale");
  } else {
    target.setAttribute("data-reading-scale", resolved);
  }
  return resolved;
}

export function saveReadingScale(scale: ReadingScale): ReadingScale {
  const resolved = normalizeReadingScale(scale);
  applyReadingScale(resolved);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(READING_SCALE_STORAGE_KEY, resolved);
    } catch {
      /* 隐私模式或存储受限时仍保留当前会话生效 */
    }
    window.dispatchEvent(new CustomEvent<ReadingScale>(READING_SCALE_EVENT, { detail: resolved }));
  }
  return resolved;
}

export function subscribeReadingScale(listener: (scale: ReadingScale) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onCustom = (event: Event) => {
    const next = (event as CustomEvent<ReadingScale>).detail;
    listener(normalizeReadingScale(next));
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key !== READING_SCALE_STORAGE_KEY) return;
    const next = normalizeReadingScale(event.newValue);
    applyReadingScale(next);
    listener(next);
  };
  window.addEventListener(READING_SCALE_EVENT, onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(READING_SCALE_EVENT, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}
