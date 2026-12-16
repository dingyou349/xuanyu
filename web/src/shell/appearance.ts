/**
 * 亮色外观（宣纸 / 素白）——顶栏与设置「外观」区的配色口径。
 *
 * 全部三套主题（ink / paper / snow）的色彩变量已由 shared/design/tokens.ts
 * 单源生成并纯 CSS 承载（web/src/styles/v2/tokens.css、wuxing-tokens.css、base/variables.css）。
 * 运行时只需切换 `data-xuanyu-tone` 属性并同步浏览器 `theme-color`，不再往 `<html>.style` 批量写入内联变量。
 */
import { APP_THEMES } from "../design/tokens";
import { syncThemeColorBase } from "../design/themeColor";

export type PaperTone = "xuan" | "snow";

const PAPER_TONE_STORAGE_KEY = "xuanyu.paper.tone";

export interface PaperToneDefinition {
  id: PaperTone;
  label: string;
  /** 顶栏按钮 title / aria 描述用的一句话。 */
  hint: string;
}

const PAPER_TONES: PaperToneDefinition[] = [
  { id: "xuan", label: "宣纸", hint: "温润宣纸配宋瓷青黛与暖金（雅致浅色）" },
  { id: "snow", label: "素白", hint: "纯净画廊素白与清晰面差（强光阅读首选）" },
];

const PAPER = APP_THEMES.paper.colors;

/** 纯净画廊素白（Apple Gallery White）：与 shared/design/tokens.ts 的 PAPER_SNOW_COLORS 严格同源。 */
const SNOW_COLORS: typeof PAPER = {
  ...PAPER,
  bg: "#F3F4F7",
  bgDeep: "#E6E8EE",
  surface: "#FFFFFF",
  surfaceRaised: "#FFFFFF",
  surfaceSunken: "#ECEEF3",
  surfaceSubtle: "#F0F2F6",
  border: "#DFE2E9",
  borderStrong: "#C5CAD5",
  text: "#1B1C1F",
  textSecondary: "#43454C",
  textMuted: "#60636C",
  accent: "#125750",
  accentFill: "#1B1C1F",
  accentContrast: "#FFFFFF",
  accentSoft: "#E2EFEA",
  accentDeep: "#0A332F",
  accentInk: "#E8C684",
  seal: "#B53526",
  gold: "#7C5816",
  info: "#19558E",
  success: "#166246",
  warning: "#874F12",
  danger: "#C6243E",
  focus: "#125750",
};

function resolvePaperTone(value?: string | null): PaperTone {
  return value === "snow" ? "snow" : "xuan";
}

export function getPaperToneColors(tone: PaperTone): typeof PAPER {
  return tone === "snow" ? SNOW_COLORS : PAPER;
}

export function readPaperTone(): PaperTone {
  if (typeof window === "undefined") return "xuan";
  try {
    return resolvePaperTone(window.localStorage.getItem(PAPER_TONE_STORAGE_KEY));
  } catch {
    return "xuan";
  }
}

export function savePaperTone(tone: PaperTone): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PAPER_TONE_STORAGE_KEY, resolvePaperTone(tone));
  } catch {
    /* 隐私模式 / 配额：内存态仍生效 */
  }
}

/**
 * 同步根元素 `data-xuanyu-tone` 属性与浏览器 `theme-color`；颜色值由纯 CSS 令牌层实时承接。
 * 暗色主题下移除 `data-xuanyu-tone` 标记。
 */
export function applyPaperTone(
  theme: string | null | undefined,
  tone: PaperTone,
  root?: HTMLElement | null,
): void {
  if (typeof document === "undefined") return;
  const target = root ?? document.documentElement;
  if (!target) return;
  const isPaper = theme === "paper" || theme === "suxue" || theme === "moonlit";
  if (!isPaper) {
    target.removeAttribute("data-xuanyu-tone");
    return;
  }
  const resolved = resolvePaperTone(tone);
  const colors = getPaperToneColors(resolved);
  target.setAttribute("data-xuanyu-tone", resolved);
  if (!root || root === document.documentElement) {
    syncThemeColorBase(colors.bg);
  }
}

/**
 * 双场域渲染协议（A+B 折中）：
 *   · seasonal —— 首页 / 万象 / 历典 / 问策 / 档案等一级根页面保留二十四节气天光宣彩；
 *   · studio   —— 排盘工作台、3D 天文馆、典籍、验证、名人星盘与玄学史等二级沉浸页回到纯净宣纸 / 墨夜画布，
 *                 避免节气色串入盘面或在推栈纯底主区边缘形成色差断层。
 * 只写根级标记，具体视觉在 styles/v2/components.css 里按 data-surface-mood 分支。
 */
export type SurfaceMood = "seasonal" | "studio";

const STUDIO_MOOD_PAGES = new Set(["chart", "planetarium", "dianji", "verify", "astrodata", "xuanshi"]);

export function surfaceMoodForPage(page: string): SurfaceMood {
  return STUDIO_MOOD_PAGES.has(page) ? "studio" : "seasonal";
}

export function applySurfaceMood(mood: SurfaceMood, root?: HTMLElement | null): void {
  if (typeof document === "undefined") return;
  const target = root ?? document.documentElement;
  target?.setAttribute("data-surface-mood", mood);
}
