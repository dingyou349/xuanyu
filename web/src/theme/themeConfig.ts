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
  Object.entries(THEME_CONFIG_MAP).map(([id, def]) => [id, normalizeThemeTokens(def)]),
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
    return THEME_CONFIG_MAP.ink;
  }
  return theme;
}

/**
 * 同步目标元素与文档的主题属性（所有三套主题配色已迁入纯 CSS 令牌层，
 * 不再往 <html>.style 写入上百个内联变量）。
 */
export function applyThemeCssVariables(
  themeId: string = "ink",
  targetElement?: HTMLElement | null,
): void {
  if (typeof document === "undefined") return;

  const root = targetElement || document.documentElement;
  if (!root) return;

  const definition = applyAppTheme(themeId, root);
  const scheme = definition.meta.isDark ? "dark" : "light";

  if (root === document.documentElement && document.body) {
    document.body.setAttribute("data-theme", definition.meta.id);
    document.body.setAttribute("data-horosa-appearance", scheme);
  }
}
