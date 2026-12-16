import { APP_THEMES, normalizeThemeId, type ThemeId } from "./tokens";
import { applySolarTermTheme, readEffectiveSolarTerm, readSolarTermPref } from "./solarTerms";
import { syncThemeColorBase } from "./themeColor";

export function resolveThemeId(value?: string | null): ThemeId {
  return normalizeThemeId(value);
}

function syncDocumentThemeIcons(
  isDark: boolean,
  doc: Document | null = typeof document !== "undefined" ? document : null,
) {
  if (!doc) return;
  const scheme = isDark ? "dark" : "light";
  for (const link of doc.querySelectorAll<HTMLLinkElement>("link[data-xuanyu-icon-scheme]")) {
    const match = link.getAttribute("data-xuanyu-icon-scheme") === scheme;
    link.setAttribute("media", match ? "all" : "not all");
  }
}

/**
 * 切换根元素主题属性与元信息（纯 CSS 令牌驱动，不再往 <html>.style 写入上百个静态色变量），
 * 仅保留动态二十四节气强调色更新。
 */
export function applyAppTheme(
  theme: string | null | undefined,
  target: HTMLElement = document.documentElement,
  options: { syncSolarTerm?: boolean } = {},
) {
  const id = resolveThemeId(theme);
  const definition = APP_THEMES[id];
  const scheme = definition.meta.isDark ? "dark" : "light";

  target.setAttribute("data-theme", id);
  target.setAttribute("data-horosa-appearance", scheme);
  target.style.colorScheme = scheme;

  if (typeof document !== "undefined" && target === document.documentElement) {
    syncDocumentThemeIcons(definition.meta.isDark, document);
    const colorSchemeMeta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (colorSchemeMeta) {
      colorSchemeMeta.content = scheme;
    }
    syncThemeColorBase(definition.colors.bg);
  }

  if (options.syncSolarTerm !== false) {
    applySolarTermTheme(readEffectiveSolarTerm(), target, {
      isDark: definition.meta.isDark,
      mode: readSolarTermPref().mode,
    });
  }

  return definition;
}
