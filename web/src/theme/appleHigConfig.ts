/**
 * Apple Human Interface Guidelines (HIG) Unified Configuration & Design Tokens
 *
 * Provides unified design tokens, material specifications, motion curves,
 * and accessibility requirements across all astrology, divination, and horary techniques.
 */

export interface AppleHigRadii {
  controlSm: string;
  squircle: string;
  controlLg: string;
  capsule: string;
  card: string;
  sheet: string;
  inner: string;
}

export interface AppleHigMotion {
  spring: string;
  springBouncy: string;
  durationFast: string;
  durationNormal: string;
  activeScale: number;
}

export interface AppleHigMaterials {
  ultraThin: string;
  thin: string;
  regular: string;
  thick: string;
  specularBorder: string;
  specularHighlight: string;
}

export interface AppleHigColors {
  systemBlue: string;
  systemGreen: string;
  systemIndigo: string;
  systemOrange: string;
  systemPink: string;
  systemPurple: string;
  systemRed: string;
  systemTeal: string;
  systemYellow: string;
}

export interface AppleHigConfiguration {
  version: string;
  radii: AppleHigRadii;
  motion: AppleHigMotion;
  materials: AppleHigMaterials;
  colors: AppleHigColors;
  hapticFeedbackEnabled: boolean;
}

export const APPLE_HIG_CONFIG: AppleHigConfiguration = {
  version: "iOS 26 / HIG 2026",
  radii: {
    controlSm: "6px",
    squircle: "8px",     // Apple Squircle for checkboxes & small action tiles
    controlLg: "10px",
    capsule: "9999px",   // Apple Pill for UISwitch & Segmented Controls
    card: "16px",        // Apple Inset Grouped Section card
    sheet: "24px",       // Apple Modal / Bottom Sheet
    inner: "10px",
  },
  motion: {
    spring: "cubic-bezier(0.16, 1, 0.3, 1)",
    springBouncy: "cubic-bezier(0.34, 1.56, 0.64, 1)",
    durationFast: "0.18s",
    durationNormal: "0.28s",
    activeScale: 0.96,
  },
  materials: {
    ultraThin: "blur(12px) saturate(140%)",
    thin: "blur(20px) saturate(160%)",
    regular: "blur(28px) saturate(180%)",
    thick: "blur(36px) saturate(200%)",
    specularBorder: "rgba(255, 255, 255, 0.12)",
    specularHighlight: "rgba(255, 255, 255, 0.22)",
  },
  colors: {
    systemBlue: "#0a84ff",
    systemGreen: "#30d158",
    systemIndigo: "#5e5ce6",
    systemOrange: "#ff9f0a",
    systemPink: "#ff375f",
    systemPurple: "#bf5af2",
    systemRed: "#ff453a",
    systemTeal: "#40c8e0",
    systemYellow: "#ffd60a",
  },
  hapticFeedbackEnabled: true,
};

/**
 * Technique-specific HIG Color Themes
 */
export const TECHNIQUE_HIG_THEMES = {
  astrology: {
    accent: "var(--starlight-cyan)",     // Liquid Cyan
    glow: "rgba(56, 189, 248, 0.35)",
    icon: "✦",
  },
  bazi: {
    accent: "#f5d77f",     // Celestial Gold
    glow: "rgba(245, 215, 127, 0.35)",
    icon: "☯",
  },
  ziwei: {
    accent: "var(--nebula-violet)",     // Imperial Purple
    glow: "rgba(192, 132, 252, 0.35)",
    icon: "⭐",
  },
  qizheng: {
    accent: "#fb923c",     // Stellar Amber
    glow: "rgba(251, 146, 60, 0.35)",
    icon: "☀️",
  },
  tarot: {
    accent: "#e879f9",     // Mystic Magenta
    glow: "rgba(232, 121, 249, 0.35)",
    icon: "🃏",
  },
  shusuan: {
    accent: "var(--aurora-teal)",     // Jade Emerald
    glow: "rgba(52, 211, 153, 0.35)",
    icon: "🧮",
  },
  lingqi: {
    accent: "#60a5fa",     // Oracle Azure
    glow: "rgba(96, 165, 250, 0.35)",
    icon: "🎲",
  },
} as const;

export type TechniqueHigKey = keyof typeof TECHNIQUE_HIG_THEMES;
