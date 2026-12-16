import { getRealmForModule } from "../../domainRegistry";
import { ThemeId, getThemeTokens } from "../../theme";

export type ThemeType = ThemeId;

export interface TechniqueThemedStyle {
  background: string;
  borderColor: string;
  color: string;
  boxShadow: string;
}

/**
 * 技法入口的「舞台层」配色（背景、描边、图文色、投影）
 * ------------------------------------------------------------------
 * 图形本身只画线，颜色由 currentColor 继承，所以这里只负责托住它的盘面：
 *   · 现行两档主题（ink 墨夜 / paper 宣纸）一律走 `--xy-accent` 系列令牌，
 *     底色与描边用 color-mix 保留原来的透明度层次，不引入新色相；
 *   · 下方 legacy 分支对应已下线的旧主题 id（obsidian/moonlit/suxue/celadon/
 *     amethyst/ios26），它们在上方早返回处即被拦下，现行 ThemeId 到不了这里，
 *     故保留原有配色与分支不动，避免误删兼容路径。
 * 返回值结构（background / borderColor / color / boxShadow）保持不变。
 */
export function getTechniqueThemedStyle(
  kind: string,
  theme: ThemeType | string = "ink"
): TechniqueThemedStyle {
  const normTheme = (theme as ThemeType) || "ink";

  // 墨夜档：墨色底上取浅青描边，与导航图标同一色相，只保留两成存在感
  if (normTheme === "ink" || normTheme === "obsidian" || normTheme === "celadon" || normTheme === "amethyst" || normTheme === "ios26") {
    return {
      background: "color-mix(in srgb, var(--xy-accent) 10%, transparent)",
      borderColor: "color-mix(in srgb, var(--xy-accent) 34%, transparent)",
      color: "var(--xy-accent)",
      boxShadow: "none",
    };
  }

  // 宣纸档：玄青描边压到纸面上，不铺满，只留一层极薄的染
  if (normTheme === "paper" || normTheme === "moonlit" || normTheme === "suxue") {
    return {
      background: "color-mix(in srgb, var(--xy-accent) 7%, transparent)",
      borderColor: "color-mix(in srgb, var(--xy-accent) 26%, transparent)",
      color: "var(--xy-accent)",
      boxShadow: "none",
    };
  }

  const realm = getRealmForModule(kind);

  if (normTheme !== "ink" && normTheme !== "obsidian" && normTheme !== "celadon" && normTheme !== "amethyst" && normTheme !== "moonlit") {
    const customTokens = getThemeTokens(normTheme);
    if (customTokens && customTokens.meta.id === normTheme) {
      return {
        background: `linear-gradient(135deg, ${customTokens.brand.primaryGlow} 0%, ${customTokens.surface.bgCanvas} 100%)`,
        borderColor: customTokens.brand.primary,
        color: customTokens.text.textPrimary,
        boxShadow: customTokens.brand.glowButtonShadow,
      };
    }
  }

  if (normTheme === "ios26") {
    return {
      background: "linear-gradient(135deg, rgba(56, 189, 248, 0.22) 0%, rgba(15, 23, 42, 0.88) 100%)",
      borderColor: "rgba(56, 189, 248, 0.45)",
      color: "#e0f2fe",
      boxShadow: "0 6px 20px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.2)",
    };
  }

  if (normTheme === "celadon") {
    // 玉衡青瓷: 汝窑天青、粉青、翠玉、月白玉晕
    if (kind === "tarot") {
      return {
        background: "linear-gradient(135deg, rgba(79, 209, 197, 0.28) 0%, rgba(12, 36, 32, 0.95) 100%)",
        borderColor: "rgba(79, 209, 197, 0.48)",
        color: "#99f6e4",
        boxShadow: "0 4px 14px rgba(2, 18, 16, 0.45), inset 0 1px 0 rgba(204, 251, 241, 0.22)",
      };
    }
    if (kind === "bazi" || kind === "ziwei") {
      return {
        background: "linear-gradient(135deg, rgba(56, 163, 138, 0.34) 0%, rgba(8, 28, 24, 0.95) 100%)",
        borderColor: "rgba(56, 163, 138, 0.52)",
        color: "#a7f3d0",
        boxShadow: "0 4px 14px rgba(2, 18, 16, 0.45), inset 0 1px 0 rgba(167, 243, 208, 0.25)",
      };
    }
    if (kind === "fengshui" || kind === "qimen") {
      return {
        background: "linear-gradient(135deg, rgba(45, 212, 191, 0.3) 0%, rgba(6, 26, 24, 0.95) 100%)",
        borderColor: "rgba(45, 212, 191, 0.48)",
        color: "#ccfbf1",
        boxShadow: "0 4px 14px rgba(2, 18, 16, 0.45), inset 0 1px 0 rgba(204, 251, 241, 0.22)",
      };
    }
    if (realm === "fate" || realm === "shusuan") {
      return {
        background: "linear-gradient(135deg, rgba(56, 163, 138, 0.28) 0%, rgba(8, 25, 22, 0.95) 100%)",
        borderColor: "rgba(56, 163, 138, 0.45)",
        color: "#a7f3d0",
        boxShadow: "0 4px 14px rgba(2, 18, 16, 0.4), inset 0 1px 0 rgba(167, 243, 208, 0.2)",
      };
    }
    if (realm === "oracle") {
      return {
        background: "linear-gradient(135deg, rgba(45, 212, 191, 0.26) 0%, rgba(6, 22, 21, 0.95) 100%)",
        borderColor: "rgba(45, 212, 191, 0.42)",
        color: "#ccfbf1",
        boxShadow: "0 4px 14px rgba(2, 18, 16, 0.4), inset 0 1px 0 rgba(204, 251, 241, 0.2)",
      };
    }
    return {
      background: "linear-gradient(135deg, rgba(56, 189, 248, 0.25) 0%, rgba(8, 24, 30, 0.95) 100%)",
      borderColor: "rgba(56, 189, 248, 0.42)",
      color: "#e0f2fe",
      boxShadow: "0 4px 14px rgba(2, 18, 16, 0.4), inset 0 1px 0 rgba(224, 242, 254, 0.2)",
    };
  }

  if (normTheme === "amethyst") {
    // 紫薇辰极: 辰极星宿紫、星河蓝紫、薰衣草浅晶、紫云金芒
    if (kind === "ziwei") {
      return {
        background: "linear-gradient(135deg, rgba(179, 136, 255, 0.38) 0%, rgba(26, 16, 52, 0.96) 100%)",
        borderColor: "rgba(179, 136, 255, 0.55)",
        color: "#f3e8ff",
        boxShadow: "0 4px 16px rgba(12, 6, 28, 0.5), inset 0 1px 0 rgba(243, 232, 255, 0.28)",
      };
    }
    if (kind === "tarot" || kind === "qimen") {
      return {
        background: "linear-gradient(135deg, rgba(192, 132, 252, 0.32) 0%, rgba(28, 14, 50, 0.95) 100%)",
        borderColor: "rgba(192, 132, 252, 0.5)",
        color: "#fae8ff",
        boxShadow: "0 4px 14px rgba(12, 6, 28, 0.45), inset 0 1px 0 rgba(250, 232, 255, 0.25)",
      };
    }
    if (realm === "fate" || realm === "shusuan") {
      return {
        background: "linear-gradient(135deg, rgba(179, 136, 255, 0.3) 0%, rgba(22, 14, 44, 0.95) 100%)",
        borderColor: "rgba(179, 136, 255, 0.48)",
        color: "#f3e8ff",
        boxShadow: "0 4px 14px rgba(12, 6, 28, 0.45), inset 0 1px 0 rgba(243, 232, 255, 0.22)",
      };
    }
    if (realm === "oracle") {
      return {
        background: "linear-gradient(135deg, rgba(192, 132, 252, 0.28) 0%, rgba(26, 12, 48, 0.95) 100%)",
        borderColor: "rgba(192, 132, 252, 0.45)",
        color: "#fae8ff",
        boxShadow: "0 4px 14px rgba(12, 6, 28, 0.45), inset 0 1px 0 rgba(250, 232, 255, 0.2)",
      };
    }
    return {
      background: "linear-gradient(135deg, rgba(129, 140, 248, 0.26) 0%, rgba(16, 12, 38, 0.95) 100%)",
      borderColor: "rgba(129, 140, 248, 0.42)",
      color: "#e0e7ff",
      boxShadow: "0 4px 14px rgba(12, 6, 28, 0.45), inset 0 1px 0 rgba(224, 231, 255, 0.2)",
    };
  }

  if (normTheme === "moonlit") {
    // 皓月素雪: 白瓷羊脂玉、素绫绢面、沉香暖金、古檀青铜
    if (kind === "tarot") {
      return {
        background: "linear-gradient(135deg, #ffffff 0%, #f7eded 100%)",
        borderColor: "rgba(170, 90, 70, 0.34)",
        color: "#8a4538",
        boxShadow: "0 3px 12px rgba(170, 90, 70, 0.14), inset 0 1px 0 #ffffff",
      };
    }
    if (kind === "astrology" || kind === "bazi" || kind === "ziwei") {
      return {
        background: "linear-gradient(135deg, #ffffff 0%, #f5efe4 100%)",
        borderColor: "rgba(150, 112, 46, 0.38)",
        color: "#7e571c",
        boxShadow: "0 3px 12px rgba(150, 112, 46, 0.15), inset 0 1px 0 #ffffff",
      };
    }
    if (realm === "fate" || realm === "shusuan") {
      return {
        background: "linear-gradient(135deg, #ffffff 0%, #f4efe6 100%)",
        borderColor: "rgba(150, 112, 46, 0.32)",
        color: "#7a561f",
        boxShadow: "0 3px 12px rgba(150, 112, 46, 0.12), inset 0 1px 0 #ffffff",
      };
    }
    if (realm === "oracle") {
      return {
        background: "linear-gradient(135deg, #ffffff 0%, #f6eeee 100%)",
        borderColor: "rgba(160, 95, 65, 0.3)",
        color: "#844536",
        boxShadow: "0 3px 12px rgba(160, 95, 65, 0.12), inset 0 1px 0 #ffffff",
      };
    }
    return {
      background: "linear-gradient(135deg, #ffffff 0%, #edf4f1 100%)",
      borderColor: "rgba(45, 120, 100, 0.28)",
      color: "#2c5b4e",
      boxShadow: "0 3px 12px rgba(45, 120, 100, 0.12), inset 0 1px 0 #ffffff",
    };
  }

  // Default: obsidian (玄曜曜金) - 曜石深黑底色 + 香槟金/曜金线描与雅致微光
  if (kind === "tarot") {
    return {
      background: "linear-gradient(135deg, rgba(225, 110, 150, 0.24) 0%, rgba(26, 14, 22, 0.95) 100%)",
      borderColor: "rgba(225, 110, 150, 0.45)",
      color: "#fbcfe8",
      boxShadow: "0 4px 14px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.18)",
    };
  }
  if (kind === "astrology" || kind === "bazi") {
    return {
      background: "linear-gradient(135deg, rgba(212, 175, 55, 0.32) 0%, rgba(22, 17, 10, 0.95) 100%)",
      borderColor: "rgba(212, 175, 55, 0.5)",
      color: "var(--xy-accent-ink)",
      boxShadow: "0 4px 14px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.2)",
    };
  }
  if (kind === "ziwei") {
    return {
      background: "linear-gradient(135deg, rgba(168, 120, 240, 0.3) 0%, rgba(22, 15, 34, 0.95) 100%)",
      borderColor: "rgba(180, 135, 245, 0.48)",
      color: "#e6d5ff",
      boxShadow: "0 4px 14px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.18)",
    };
  }
  if (realm === "fate" || realm === "shusuan") {
    return {
      background: "linear-gradient(135deg, rgba(212, 175, 55, 0.28) 0%, rgba(20, 16, 10, 0.95) 100%)",
      borderColor: "rgba(212, 175, 55, 0.45)",
      color: "var(--xy-accent-ink)",
      boxShadow: "0 4px 14px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.15)",
    };
  }
  if (realm === "oracle") {
    return {
      background: "linear-gradient(135deg, rgba(168, 120, 240, 0.26) 0%, rgba(22, 15, 32, 0.95) 100%)",
      borderColor: "rgba(180, 135, 245, 0.42)",
      color: "#e6d5ff",
      boxShadow: "0 4px 14px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.15)",
    };
  }
  return {
    background: "linear-gradient(135deg, rgba(56, 189, 248, 0.24) 0%, rgba(12, 22, 34, 0.95) 100%)",
    borderColor: "rgba(56, 189, 248, 0.42)",
    color: "#bae6fd",
    boxShadow: "0 4px 14px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.15)",
  };
}

export function getTechniqueIconGradient(
  kind: string,
  theme: ThemeType | string = "ink"
): string {
  return getTechniqueThemedStyle(kind, theme).background;
}
