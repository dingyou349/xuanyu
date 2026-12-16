import type { ThemeDefinition, ThemeAppleHigTokens, ThemeTextTokens } from "./types";

/**
 * 校验并规范化主题色彩与排版层级（Theme Typography & Contrast Normalizer）
 * 遵循 Apple HIG 人机交互规范：
 * 1. 严格分离“中性信息阶梯”（Primary/Secondary/Tertiary/Muted）与“品牌强调色”（Accent/Brand）；
 * 2. 避免深色模式下副标题、标签文字使用高饱和度荧光色（如 neon cyan/mint），确保文字柔和护眼且 WCAG 对比度达标；
 * 3. 自动同步 Apple HIG 组件 Token 与当前主题主文本体系，杜绝漏配或割裂。
 */
export function normalizeThemeTokens(def: ThemeDefinition): ThemeDefinition {
  const isDark = def.meta?.isDark ?? true;

  // 基础中性排版梯度
  const fallbackPrimary = isDark ? "#f8fafc" : "#191c20";
  const fallbackSecondary = isDark ? "#cbd5e1" : "#475569";
  const fallbackTertiary = isDark ? "#94a3b8" : "#8c93a0";
  const fallbackMuted = isDark ? "#64748b" : "#8c93a0";

  const rawText: Partial<ThemeTextTokens> = def.text ?? {};

  // 检测暗色模式下是否错误配置了高饱和刺眼荧光色作为次级文本
  const isFluorescent = (hex?: string) => {
    if (!hex || typeof hex !== "string" || !hex.startsWith("#") || hex.length < 7) return false;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return (max - min) > 90 && max > 200;
  };

  const textPrimary = rawText.textPrimary || fallbackPrimary;
  const textSecondary = (isDark && isFluorescent(rawText.textSecondary))
    ? fallbackSecondary
    : (rawText.textSecondary || fallbackSecondary);
  const textTertiary = (isDark && isFluorescent(rawText.textTertiary))
    ? fallbackTertiary
    : (rawText.textTertiary || fallbackTertiary);
  const textMuted = (isDark && isFluorescent(rawText.textMuted))
    ? fallbackMuted
    : (rawText.textMuted || fallbackMuted);
  const textAccent = rawText.textAccent || def.brand?.primary || fallbackPrimary;

  const hig = def.appleHig || {};
  const appleHig: ThemeAppleHigTokens = {
    bgGrouped: hig.bgGrouped || (isDark ? "rgba(15, 23, 42, 0.65)" : "#faf8f5"),
    bgCard: hig.bgCard || (isDark ? "rgba(24, 30, 48, 0.65)" : "#ffffff"),
    bgControl: hig.bgControl || (isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(60, 50, 30, 0.06)"),
    bgPopover: hig.bgPopover || (isDark ? "rgba(18, 24, 38, 0.96)" : "rgba(255, 255, 255, 0.98)"),
    borderSpecular: hig.borderSpecular || (isDark ? "rgba(255, 255, 255, 0.16)" : "rgba(150, 112, 46, 0.22)"),
    borderActive: hig.borderActive || def.brand?.primary || "var(--starlight-cyan)",
    separator: hig.separator || (isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(60, 50, 30, 0.09)"),
    textPrimary: hig.textPrimary || textPrimary,
    textSecondary: (isDark && isFluorescent(hig.textSecondary)) ? textSecondary : (hig.textSecondary || textSecondary),
    textTertiary: (isDark && isFluorescent(hig.textTertiary)) ? textTertiary : (hig.textTertiary || textTertiary),
    shadowPopover: hig.shadowPopover || (isDark
      ? "0 16px 42px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(255, 255, 255, 0.08)"
      : "0 16px 42px rgba(60, 50, 30, 0.14), 0 4px 16px rgba(60, 50, 30, 0.06)"),
    hoverBg: hig.hoverBg || (isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(150, 112, 46, 0.07)"),
  };

  return {
    ...def,
    text: {
      textPrimary,
      textSecondary,
      textTertiary,
      textMuted,
      textAccent,
    },
    appleHig,
  };
}
