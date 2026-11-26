import { APP_THEMES, type AppTheme } from '../../../shared/design/tokens.ts';

export interface Palette {
  bg: string;
  surface: string;
  border: string;
  text: string;
  secondary: string;
  muted: string;
  accent: string;
  onAccent: string;
  warning: string;
  danger: string;
}

function nativePalette(colors: AppTheme['colors'], border: string, onAccent: string): Palette {
  return {
    bg: colors.bg,
    surface: colors.surface,
    border,
    text: colors.text,
    secondary: colors.textSecondary,
    muted: colors.textMuted,
    accent: colors.accent,
    onAccent,
    warning: colors.warning,
    danger: colors.danger,
  };
}

// Native uses an opaque dark border and its teal primary needs its own text color.
// Keep those platform-specific roles while sharing all common semantic colors.
export const paper = nativePalette(APP_THEMES.paper.colors, APP_THEMES.paper.colors.border, '#F7EFE2');
export const ink = nativePalette(APP_THEMES.ink.colors, '#3F4942', APP_THEMES.ink.colors.bg);
