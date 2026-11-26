import type { ThemeDefinition } from "./types";
import { INK_THEME } from "./ink";
import { PAPER_THEME } from "./paper";

export * from "./types";
export { INK_THEME } from "./ink";
export { PAPER_THEME } from "./paper";
export { normalizeThemeTokens } from "./normalize";

/**
 * 对外只暴露墨夜/宣纸两套主题。
 * 旧主题 id 由 themeConfig.getThemeTokens() 统一映射到现行主题。
 */
export const THEME_CONFIG_MAP: Record<string, ThemeDefinition> = {
  ink: INK_THEME,
  paper: PAPER_THEME,
};
