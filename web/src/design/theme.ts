import colorAliases from "../../../shared/design/theme-aliases.json";
import { APP_THEMES, normalizeThemeId, type ThemeId } from "./tokens";
import { applySolarTermTheme, readEffectiveSolarTerm } from "./solarTerms";

export function resolveThemeId(value?: string | null): ThemeId {
  return normalizeThemeId(value);
}

export function syncDocumentThemeIcons(
  isDark: boolean,
  doc: Document | null = typeof document !== "undefined" ? document : null,
) {
  if (!doc) return;
  const scheme = isDark ? "dark" : "light";
  for (const link of doc.querySelectorAll<HTMLLinkElement>("link[data-horosa-icon-scheme]")) {
    const match = link.getAttribute("data-horosa-icon-scheme") === scheme;
    link.setAttribute("media", match ? "all" : "not all");
  }
}

export function applyAppTheme(
  theme: string | null | undefined,
  target: HTMLElement = document.documentElement,
) {
  const id = resolveThemeId(theme);
  const definition = APP_THEMES[id];
  const colors = definition.colors;
  const seasons =
    id === "ink"
      ? { spring: "#8FB49A", summer: "#C98F6E", autumn: "#C2A05A", winter: "#7FA3B8" }
      : { spring: "#41684F", summer: "#A65330", autumn: "#8A6A22", winter: "#2C4A5C" };
  // 立春是节气序的起点，作为 JS 未实算时的兜底当令色。
  const termDefault = seasons.spring;
  const termSoft = id === "ink" ? "#B9CEC0" : "#C8D5C6";
  const termWash = id === "ink" ? "rgba(143, 180, 154, 0.16)" : "rgba(65, 104, 79, 0.1)";
  const termLine = id === "ink" ? "rgba(143, 180, 154, 0.38)" : "rgba(65, 104, 79, 0.28)";
  target.setAttribute("data-theme", id);
  target.setAttribute("data-horosa-appearance", definition.meta.isDark ? "dark" : "light");
  if (typeof document !== "undefined" && target === document.documentElement) {
    syncDocumentThemeIcons(definition.meta.isDark, document);
  }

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
    "--xy-accent": colors.accent,
    "--xy-accent-fill": colors.accentFill,
    "--xy-accent-contrast": colors.accentContrast,
    "--xy-accent-soft": colors.accentSoft,
    "--xy-accent-deep": colors.accentDeep,
    "--xy-accent-ink": colors.accentInk,
    "--xy-seal": colors.seal,
    "--xy-gold": colors.gold,
    "--xy-success": colors.success,
    "--xy-warning": colors.warning,
    "--xy-danger": colors.danger,
    "--xy-focus": colors.focus,

    // 四季与当前节气。当令色会被 solarTerms.applySolarTermTheme 按实算节气覆盖；
    // 这里给出四季基色与默认（立春）值，保证 JS 未跑或节气数据缺失时仍有可读色。
    "--xy-season-spring": seasons.spring,
    "--xy-season-summer": seasons.summer,
    "--xy-season-autumn": seasons.autumn,
    "--xy-season-winter": seasons.winter,
    "--xy-term-accent": termDefault,
    "--xy-term-soft": termSoft,
    "--xy-term-wash": termWash,
    "--xy-term-line": termLine,
    "--xy-season-accent": termDefault,

    // P1 result-panel compatibility aliases. Removed in P5 once panels are rewritten.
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
    "--border-gold": id === "ink" ? "rgba(231,189,117,0.42)" : "var(--xy-border-strong)",
    "--border-gold-glow": id === "ink" ? "rgba(231,189,117,0.68)" : "var(--xy-accent)",
    "--gold-primary": colors.accent,
    "--gold-light": colors.accent,
    "--gold-deep": colors.accentFill,
    "--gold-glow": colors.accentSoft,
    "--gold-gradient": `linear-gradient(135deg, ${colors.accent}, ${colors.accentFill})`,
    "--text-primary": colors.text,
    "--text-secondary": colors.textSecondary,
    "--text-tertiary": colors.textMuted,
    "--text-muted": colors.textMuted,
    "--text-gold": colors.accent,
    "--font-sans": "var(--xy-font-ui)",
    "--font-serif": "var(--xy-font-display)",
    "--font-mono": "var(--xy-font-mono)",
    "--radius-xs": "4px",
    "--radius-sm": "var(--xy-radius-sm)",
    "--radius-md": "var(--xy-radius-md)",
    "--radius-lg": "var(--xy-radius-lg)",
    "--radius-xl": "var(--xy-radius-xl)",
    "--radius-full": "var(--xy-radius-full)",
    "--shadow-card": "none",
    "--shadow-glass": "none",
    "--shadow-glow": "none",
  };

  for (const [alias, role] of Object.entries(colorAliases)) {
    variables[alias] = `var(--xy-${role.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)})`;
  }
  for (const [key, value] of Object.entries(variables)) {
    target.style.setProperty(key, value);
  }
  // 主题换档后节气色要重算：墨夜档的季节色是提明度版本，不能在切档时沿用纸档值。
  // 取「生效节气」而不是裸实算值：驻留（pinned）与静默（quiet）偏好必须在切档后仍然成立。
  applySolarTermTheme(readEffectiveSolarTerm(), target, { isDark: definition.meta.isDark });
  return definition;
}
