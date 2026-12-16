import { useEffect, useMemo, useState } from "react";
import { useCosmetics } from "../../cosmetics/cosmeticStore";
import type { ThemeId } from "../../theme";
import { resolveAstrolabePalette, type AstrolabePalette } from "./astroWheelPalettes";
import {
  useAstroWheelVisualStyle,
  type AstroWheelVisualStyle,
} from "./astroWheelVisualStore";

export interface AstroWheelAppearance {
  visualStyle: AstroWheelVisualStyle;
  setVisualStyle: (style: AstroWheelVisualStyle) => void;
  palette: AstrolabePalette;
  isAstrolabe: boolean;
  isCelestialDark: boolean;
  isClassical: boolean;
}

/**
 * Single shared hook synchronizing every Western astrological wheel across
 * the application with the global wheel visual style and runtime 3-theme tone
 * (宣纸 paper+xuan / 素白 paper+snow / 松墨 ink / 星曜暗盘 celestial_dark).
 */
export function useAstroWheelAppearance(explicitTheme?: ThemeId): AstroWheelAppearance {
  const [visualStyle, setVisualStyle] = useAstroWheelVisualStyle();
  const [themeRevision, setThemeRevision] = useState(0);
  const { effectiveLoadout } = useCosmetics();
  const astroWheelSku = effectiveLoadout.astroWheelSku;
  const globalThemeSku = effectiveLoadout.globalThemeSku;

  useEffect(() => {
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(() => setThemeRevision((v) => v + 1));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-xuanyu-tone", "data-astro-skin", "data-cosmetic-theme"],
    });
    return () => observer.disconnect();
  }, []);

  const palette = useMemo(
    () => resolveAstrolabePalette(visualStyle, explicitTheme),
    [visualStyle, explicitTheme, themeRevision, astroWheelSku, globalThemeSku],
  );

  return {
    visualStyle,
    setVisualStyle,
    palette,
    isAstrolabe: visualStyle !== "classical",
    isCelestialDark: visualStyle === "celestial_dark",
    isClassical: visualStyle === "classical",
  };
}
