/**
 * 亮色椅子（宣纸 / 素白）——顶栏「外观」区的配色口径。
 *
 * 只改**颜色变量**，不动主题 id：本仓主题只有 ink / paper 两档（design/tokens.ts:1），
 * 所以「亮色配色」在一张纸色底上换 tone，而不是新增 palette（design/、theme/ 里的
 * 调色板是别处写域，也不该为两个 tone 复制两套主题）。
 *
 * 两个 tone 只在亮色主题下生效；暗色主题下不覆盖任何变量。
 */
import { APP_THEMES } from "../design/tokens";

export type PaperTone = "xuan" | "snow";

export const PAPER_TONE_STORAGE_KEY = "horosa.paper.tone";

export interface PaperToneDefinition {
  id: PaperTone;
  label: string;
  /** 顶栏按钮 title / aria 描述用的一句话。 */
  hint: string;
}

export const PAPER_TONES: PaperToneDefinition[] = [
  { id: "xuan", label: "宣纸", hint: "暖宣纸与深玄青（默认亮色）" },
  { id: "snow", label: "素白", hint: "纯白纸底，字色更深，适合强光与投影" },
];

const PAPER = APP_THEMES.paper.colors;

/** 素白：在纸色系谱上把底与面推到中性白，强调色仍是玄青 / 朱砂。 */
const SNOW_COLORS: typeof PAPER = {
  ...PAPER,
  bg: "#FFFFFF",
  bgDeep: "#F7F7F8",
  surface: "#FFFFFF",
  surfaceRaised: "#FFFFFF",
  surfaceSunken: "#F4F4F5",
  border: "#E4E4E7",
  borderStrong: "#D4D4D8",
  text: "#18181B",
  textSecondary: "#3F3F46",
  textMuted: "#64646E",
  accentSoft: "#E6EEE9",
};

export function resolvePaperTone(value?: string | null): PaperTone {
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
 * 把 tone 的颜色写回根元素。必须在主题变量写入**之后**调用（App.tsx 的 theme effect）。
 * 暗色主题下早退，并清掉上次亮色留下的 tone 标记。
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
    target.removeAttribute("data-horosa-tone");
    return;
  }
  const resolved = resolvePaperTone(tone);
  const colors = getPaperToneColors(resolved);
  const variables: Record<string, string> = {
    "--xy-bg": colors.bg,
    "--xy-bg-deep": colors.bgDeep,
    "--xy-surface": colors.surface,
    "--xy-surface-raised": colors.surfaceRaised,
    "--xy-surface-sunken": colors.surfaceSunken,
    "--xy-border": colors.border,
    "--xy-border-strong": colors.borderStrong,
    "--xy-text": colors.text,
    "--xy-text-secondary": colors.textSecondary,
    "--xy-text-muted": colors.textMuted,
    "--xy-accent-soft": colors.accentSoft,
    // 结果面板仍读的旧别名（design/theme.ts:39-60 的同一组）
    "--bg-space": colors.bg,
    "--bg-canvas": colors.bgDeep,
    "--bg-surface": colors.surface,
    "--bg-surface-elevated": colors.surfaceRaised,
    "--bg-surface-hover": colors.surfaceSunken,
    "--bg-input": colors.surfaceSunken,
    "--bg-glass-card": colors.surface,
    "--card-bg": colors.surfaceRaised,
    "--border-subtle": colors.border,
    "--border-hairline": colors.borderStrong,
    "--text-primary": colors.text,
    "--text-secondary": colors.textSecondary,
    "--text-tertiary": colors.textMuted,
    "--text-muted": colors.textMuted,
  };
  for (const [key, value] of Object.entries(variables)) target.style.setProperty(key, value);
  target.setAttribute("data-horosa-tone", resolved);
}

/**
 * 双场域渲染协议（A+B 折中）：
 *   · seasonal —— 首页 / 目录 / 历典 / 问策 / 我的等根页面保留二十四节气天光宣彩；
 *   · studio   —— 排盘工作台与 3D 天文馆回到纯净宣纸 / 墨夜画布，避免节气色串入盘面。
 * 只写根级标记，具体视觉在 styles/v2/components.css 里按 data-surface-mood 分支。
 */
export type SurfaceMood = "seasonal" | "studio";

export function surfaceMoodForPage(page: string): SurfaceMood {
  return page === "chart" || page === "planetarium" ? "studio" : "seasonal";
}

export function applySurfaceMood(mood: SurfaceMood, root?: HTMLElement | null): void {
  if (typeof document === "undefined") return;
  const target = root ?? document.documentElement;
  target?.setAttribute("data-surface-mood", mood);
}
