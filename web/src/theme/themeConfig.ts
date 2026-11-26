/**
 * Horosa theme runtime adapter
 *
 * Modularized with palettes in ./palettes/
 */

export * from "./palettes";
import type { ThemeDefinition, ThemeMeta } from "./palettes";
import { THEME_CONFIG_MAP, normalizeThemeTokens } from "./palettes";
import { applyAppTheme } from "../design/theme";
import { normalizeThemeId } from "../design/tokens";



/**
 * 运行时仅暴露 ink 与 paper；旧主题 ID 在读取时归一化。
 */
const activeThemeRegistry = new Map<string, ThemeDefinition>(
  Object.entries(THEME_CONFIG_MAP).map(([id, def]) => [id, normalizeThemeTokens(def)])
);

/**
 * 获取当前所有已注册的主题列表（用于顶部切换 Pill 自动渲染）
 */
export function getAllThemeList(): ThemeMeta[] {
  return Array.from(activeThemeRegistry.values()).map((t) => t.meta);
}

/**
 * 获取指定主题的完整 Token 配置对象（SSOT）
 * 历史 ID 按现有规则映射，未知主题回退至墨夜 (ink)
 */
export function getThemeTokens(themeId: string = "ink"): ThemeDefinition {
  const normalizedId = normalizeThemeId(String(themeId).trim());
  const theme = activeThemeRegistry.get(normalizedId) || activeThemeRegistry.get("ink");
  if (!theme) {
    // 兜底防御
    return THEME_CONFIG_MAP.ink;
  }
  return theme;
}

/**
 * 判断指定主题是否为暗黑主题
 */
export function isDarkTheme(themeId: string = "ink"): boolean {
  return getThemeTokens(themeId).meta.isDark;
}

/**
 * 将当前主题及仍在使用的技法变量注入目标元素。
 */
export function applyThemeCssVariables(
  themeId: string = "ink",
  targetElement?: HTMLElement | null
): void {
  if (typeof document === "undefined") return;

  const root = targetElement || document.documentElement;
  if (!root) return;

  // 新语义 token + 旧变量别名（P1 结果面板兼容）
  applyAppTheme(themeId, root);

  const def = getThemeTokens(themeId);

  // 1. 设置色彩模式
  const isDark = def.meta.isDark;
  root.style.setProperty("color-scheme", isDark ? "dark" : "light");
  root.setAttribute("data-horosa-appearance", isDark ? "dark" : "light");
  if (typeof document !== "undefined" && document.body) {
    document.body.setAttribute("data-horosa-appearance", isDark ? "dark" : "light");
  }

  // 2. 基础核心变量
  root.style.setProperty("--bg-space", def.surface.bgSpace);
  root.style.setProperty("--bg-canvas", def.surface.bgCanvas);
  root.style.setProperty("--bg-surface", def.surface.bgSurface);
  root.style.setProperty("--bg-surface-elevated", def.surface.bgSurfaceElevated);
  root.style.setProperty("--bg-surface-hover", def.surface.bgSurfaceHover);
  root.style.setProperty("--bg-input", def.surface.bgInput);
  root.style.setProperty("--bg-glass-card", def.surface.bgGlassCard);
  root.style.setProperty("--card-bg", def.surface.bgSurfaceElevated);

  // 3. 边框变量
  root.style.setProperty("--border-subtle", def.surface.borderSubtle);
  root.style.setProperty("--border-hairline", def.surface.borderHairline);
  root.style.setProperty("--border-gold", def.surface.borderPrimary);
  root.style.setProperty("--border-gold-glow", def.surface.borderPrimaryGlow);

  // 4. 品牌/主金变量
  root.style.setProperty("--gold-primary", def.brand.primary);
  root.style.setProperty("--gold-light", def.brand.primaryLight);
  root.style.setProperty("--gold-deep", def.brand.primaryDeep);
  root.style.setProperty("--gold-glow", def.brand.primaryGlow);
  root.style.setProperty("--gold-gradient", def.brand.gradient);
  root.style.setProperty("--shadow-gold-button", def.brand.glowButtonShadow);

  // 5. 文本变量
  root.style.setProperty("--text-primary", def.text.textPrimary);
  root.style.setProperty("--text-secondary", def.text.textSecondary);
  root.style.setProperty("--text-tertiary", def.text.textTertiary);
  root.style.setProperty("--text-muted", def.text.textMuted);
  root.style.setProperty("--text-gold", def.text.textAccent);

  // 6. 液态玻璃拟态特性
  root.style.setProperty("--glass-surface-bg", def.surface.glassSurfaceBg);
  root.style.setProperty("--glass-sheen", def.surface.glassSheen);
  root.style.setProperty("--glass-specular-border", def.surface.glassSpecularBorder);
  root.style.setProperty("--glass-rim-color", def.surface.glassRimColor);

  // 7. 侧边栏/导航
  root.style.setProperty("--bg-sidebar", def.surface.bgSidebar);
  root.style.setProperty("--bg-sidebar-mobile", def.surface.bgSidebarMobile);
  root.style.setProperty("--border-sidebar", def.surface.borderSidebar);
  root.style.setProperty("--shadow-sidebar", def.surface.shadowSidebar);

  // 8. 传统五行专属变量
  root.style.setProperty("--horosa-bazi-wood", def.technique.baziWood);
  root.style.setProperty("--horosa-bazi-fire", def.technique.baziFire);
  root.style.setProperty("--horosa-bazi-earth", def.technique.baziEarth);
  root.style.setProperty("--horosa-bazi-metal", def.technique.baziMetal);
  root.style.setProperty("--horosa-bazi-water", def.technique.baziWater);
  root.style.setProperty("--horosa-bazi-interaction", def.technique.baziInteraction);

  // 9. 统一技法面板 Token（让所有技法组件免于硬编码）
  root.style.setProperty("--theme-panel-bg", def.technique.panelBg);
  root.style.setProperty("--theme-panel-border", def.technique.panelBorder);
  root.style.setProperty("--theme-chip-bg", def.technique.chipBg);
  root.style.setProperty("--theme-chip-border", def.technique.chipBorder);

  // 10. 占星盘与刻度轮盘 Token
  root.style.setProperty("--theme-wheel-bg", def.chart.wheelBg);
  root.style.setProperty("--theme-center-disc", def.chart.centerDisc);
  root.style.setProperty("--theme-ring-stroke", def.chart.ringStroke);
  root.style.setProperty("--theme-ring-stroke-subtle", def.chart.ringStrokeSubtle);
  root.style.setProperty("--theme-horizon-axis", def.chart.horizonAxis);
  root.style.setProperty("--theme-meridian-axis", def.chart.meridianAxis);
  root.style.setProperty("--theme-house-spoke", def.chart.houseSpoke);
  root.style.setProperty("--theme-house-num", def.chart.houseNum);
  root.style.setProperty("--theme-deg-text", def.chart.degText);
  root.style.setProperty("--theme-min-text", def.chart.minText);
  root.style.setProperty("--theme-retro-color", def.chart.retroColor);

  // 11. 紫微/奇门/六爻 Token
  root.style.setProperty("--theme-ziwei-major-star", def.technique.ziweiMajorStar);
  root.style.setProperty("--theme-ziwei-minor-star", def.technique.ziweiMinorStar);
  root.style.setProperty("--theme-ziwei-palace-bg", def.technique.ziweiPalaceBg);
  root.style.setProperty("--theme-ziwei-border", def.technique.ziweiBorder);
  root.style.setProperty("--theme-qimen-gate", def.technique.qimenGate);
  root.style.setProperty("--theme-qimen-star", def.technique.qimenStar);
  root.style.setProperty("--theme-qimen-deity", def.technique.qimenDeity);
  root.style.setProperty("--theme-liuyao-yang", def.technique.liuyaoYang);
  root.style.setProperty("--theme-liuyao-yin", def.technique.liuyaoYin);

  // 12. 七政四余全套星盘主题 Token (Moira圆盘、果老方盘、天星择日、坚七政)

  // 12.1 七政工作台框架 Token
  root.style.setProperty("--horosa-astro-gold-hover", def.brand.primaryLight);

  // 12.2 Moira 圆盘 & 天星择日盘 Token
  root.style.setProperty("--moira-bg", isDark ? (def.chart.centerDisc || "#080c12") : "#ffffff");
  root.style.setProperty("--moira-ink", def.text.textPrimary);
  root.style.setProperty("--moira-line", def.chart.ringStrokeSubtle);
  root.style.setProperty("--moira-center-disc", def.chart.centerDisc);
  root.style.setProperty("--moira-tooltip-bg", def.surface.bgSurfaceElevated);
  root.style.setProperty("--moira-tooltip-text", def.text.textPrimary);
  root.style.setProperty("--moira-tooltip-border", def.brand.primary);
  root.style.setProperty("--moira-green", def.technique.baziWood);
  root.style.setProperty("--moira-blue", def.technique.baziWater);
  root.style.setProperty("--moira-red", def.technique.baziFire);
  root.style.setProperty("--moira-magenta", isDark ? (def.brand.accent || "#ff7df4") : "#a21caf");
  root.style.setProperty("--moira-gold", def.brand.primary);
  root.style.setProperty("--moira-brown", def.technique.baziEarth);
  root.style.setProperty("--moira-now-mark", def.chart.retroColor);
  root.style.setProperty("--moira-pale", isDark ? "rgba(188, 218, 207, 0.25)" : "rgba(150, 112, 46, 0.14)");
  root.style.setProperty("--moira-muted-planet", def.text.textTertiary || def.text.textMuted);
  root.style.setProperty("--moira-dignity-strong", def.brand.primary);
  root.style.setProperty("--moira-dignity-weak", def.chart.retroColor);
  root.style.setProperty("--moira-ele-now", def.technique.baziWater);
  root.style.setProperty("--moira-ele-below", def.technique.baziFire);
  root.style.setProperty("--moira-ele-mark", def.technique.baziEarth);

  // 12.3 果老方盘 (Classic Wheel)
  root.style.setProperty("--classic-bg", "transparent");
  root.style.setProperty("--classic-board-bg", isDark ? (def.chart.centerDisc || "#080c12") : "#ffffff");
  root.style.setProperty("--classic-border", def.chart.ringStroke);
  root.style.setProperty("--classic-cell-bg", isDark ? def.surface.bgSurface : "#fefeef");
  root.style.setProperty("--classic-line", def.chart.ringStrokeSubtle);
  root.style.setProperty("--classic-text", def.text.textPrimary);
  root.style.setProperty("--classic-text-muted", def.text.textMuted);
  root.style.setProperty("--classic-center-bg", isDark ? def.surface.bgSurfaceElevated : "#ffffff");
  root.style.setProperty("--classic-accent", def.brand.primary);
  root.style.setProperty("--classic-elem-fire", def.technique.baziFire);
  root.style.setProperty("--classic-elem-earth", def.technique.baziEarth);
  root.style.setProperty("--classic-elem-wood", def.technique.baziWood);
  root.style.setProperty("--classic-elem-water", def.technique.baziWater);
  root.style.setProperty("--classic-elem-green", def.technique.baziWood);

  // 12.4 坚七政 (Vertical Wheel)
  root.style.setProperty("--qz-bg", def.surface.bgSpace);
  root.style.setProperty("--qz-bg-panel", isDark ? (def.chart.centerDisc || "#080c12") : "#ffffff");
  root.style.setProperty("--qz-center-disc", isDark ? def.surface.bgSurfaceElevated : "#f7f4eb");
  root.style.setProperty("--qz-ring-fill", isDark ? def.surface.bgSurface : "rgba(247, 244, 235, 0.88)");
  root.style.setProperty("--qz-ring-fill-alt", isDark ? def.surface.bgSurfaceElevated : "rgba(255, 255, 255, 0.95)");
  root.style.setProperty("--qz-ring-stroke", def.chart.ringStrokeSubtle);
  root.style.setProperty("--qz-current-sector", isDark ? "rgba(80, 66, 30, 0.78)" : "rgba(150, 112, 46, 0.16)");
  root.style.setProperty("--qz-accent", def.brand.primary);
  root.style.setProperty("--qz-text", def.text.textPrimary);
  root.style.setProperty("--qz-text-muted", def.text.textMuted);
  root.style.setProperty("--qz-text-shensha", isDark ? def.text.textSecondary : "#8a2b2b");
  root.style.setProperty("--qz-palace-text", def.brand.accent || def.brand.primaryLight);
  root.style.setProperty("--qz-tick-stroke", def.chart.ringStrokeSubtle);
  root.style.setProperty("--qz-division-line", def.chart.ringStroke);

  // 13. 星运天体推运（Direction & Predictive Astrology）全套主题 Token
  root.style.setProperty("--direction-card-bg", isDark
    ? def.technique.panelBg : "var(--xy-surface-raised)");
  root.style.setProperty("--direction-card-border", isDark ? def.surface.borderSubtle : "var(--xy-border)");
  root.style.setProperty("--direction-card-stage-bg", isDark ? "rgba(0, 0, 0, 0.32)" : "var(--xy-surface-sunken)");
  root.style.setProperty("--direction-card-shadow", isDark
    ? "0 8px 24px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08)"
    : "0 4px 18px rgba(60, 50, 30, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.8)");
  root.style.setProperty("--direction-active-text", isDark ? "#0c1017" : "var(--xy-accent-contrast)");
  root.style.setProperty("--direction-th-bg", isDark ? def.surface.bgSurfaceElevated : "var(--xy-surface-sunken)");
  root.style.setProperty("--direction-th-text", isDark ? def.text.textTertiary : "var(--xy-text-secondary)");
  root.style.setProperty("--direction-table-odd-bg", isDark ? "rgba(255, 255, 255, 0.015)" : "var(--xy-surface)");
  root.style.setProperty("--direction-chip-bg", def.technique.chipBg);
  root.style.setProperty("--direction-chip-border", def.technique.chipBorder);
  root.style.setProperty("--direction-tag-direct-bg", isDark ? "rgba(212, 175, 55, 0.16)" : "rgba(150, 112, 46, 0.12)");
  root.style.setProperty("--direction-tag-direct-border", isDark ? "rgba(212, 175, 55, 0.35)" : "rgba(150, 112, 46, 0.35)");
  root.style.setProperty("--direction-tag-direct-text", isDark ? def.brand.primaryLight : "#72531e");
  root.style.setProperty("--direction-tag-converse-bg", isDark ? "rgba(56, 189, 248, 0.14)" : "rgba(30, 64, 175, 0.08)");
  root.style.setProperty("--direction-tag-converse-border", isDark ? "rgba(56, 189, 248, 0.35)" : "rgba(30, 64, 175, 0.25)");
  root.style.setProperty("--direction-tag-converse-text", isDark ? "#7dd3fc" : "#1d4ed8");

  // 14. Apple HIG Unified Design System Token 注入
  const hig = def.appleHig || (isDark ? {
    bgGrouped: "rgba(15, 23, 42, 0.65)",
    bgCard: "rgba(30, 41, 59, 0.55)",
    bgControl: "rgba(255, 255, 255, 0.08)",
    bgPopover: "rgba(18, 24, 38, 0.96)",
    borderSpecular: "rgba(255, 255, 255, 0.12)",
    borderActive: "rgba(56, 189, 248, 0.4)",
    separator: "rgba(255, 255, 255, 0.07)",
    textPrimary: "#f8fafc",
    textSecondary: "#94a3b8",
    textTertiary: "#64748b",
    shadowPopover: "0 16px 42px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(0, 0, 0, 0.3)",
    hoverBg: "rgba(255, 255, 255, 0.08)",
  } : {
    bgGrouped: "#faf8f5",
    bgCard: "#ffffff",
    bgControl: "rgba(60, 50, 30, 0.06)",
    bgPopover: "rgba(255, 255, 255, 0.98)",
    borderSpecular: "rgba(150, 112, 46, 0.22)",
    borderActive: "#96702e",
    separator: "rgba(60, 50, 30, 0.09)",
    textPrimary: "#191c20",
    textSecondary: "#475569",
    textTertiary: "#8c93a0",
    shadowPopover: "0 16px 42px rgba(60, 50, 30, 0.14), 0 4px 16px rgba(60, 50, 30, 0.06)",
    hoverBg: "rgba(150, 112, 46, 0.07)",
  });

  if (hig.shadowPopover) root.style.setProperty("--xq-shadow-popover", hig.shadowPopover);
}


