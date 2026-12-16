import {getThemeTokens, type ThemeId} from '../../theme';
import {ASTRO_GLYPHS, UNICODE_FALLBACK, ZODIAC_GLYPH_FONT, ZODIAC_SIGNS, getPlanetHouse} from './astroConstants';

/** An explicit theme wins; otherwise follow the currently applied app theme. */
export function astroWheelPalette(theme?:ThemeId) {
  const chart = getThemeTokens(theme || 'ink').chart;
  if (theme) return chart;
  return {
    wheelBg:`var(--theme-wheel-bg, ${chart.wheelBg})`,
    centerDisc:`var(--theme-center-disc, ${chart.centerDisc})`,
    ringStroke:`var(--theme-ring-stroke, ${chart.ringStroke})`,
    ringStrokeSubtle:`var(--theme-ring-stroke-subtle, ${chart.ringStrokeSubtle})`,
    houseNum:`var(--theme-house-num, ${chart.houseNum})`,
    degText:`var(--theme-deg-text, ${chart.degText})`,
    minText:`var(--theme-min-text, ${chart.minText})`,
    retroColor:`var(--theme-retro-color, ${chart.retroColor})`,
    horizonAxis:`var(--theme-horizon-axis, ${chart.horizonAxis})`,
    meridianAxis:`var(--theme-meridian-axis, ${chart.meridianAxis})`,
  };
}

export const ASTRO_WHEEL_GLYPH_FONT = `${ZODIAC_GLYPH_FONT}, Morinus, serif`;
export const ASTRO_WHEEL_TEXT_FONT = "var(--xy-font-ui, 'LXGW WenKai Screen', 'SF Pro Text', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif)";
const ASTRO_WHEEL_NUM_FONT = "var(--xy-font-mono, 'SF Mono', 'JetBrains Mono', ui-monospace, monospace)";

/** Horological bezel & hairline tokens that automatically follow Pine-Soot Urushi, Song Codex, and Alabaster Instrument. */
export function horologicalWheelTokens(theme?: ThemeId) {
  const isPaper = theme === "paper";
  return {
    tickMinor: `var(--xy-tick-minor, ${isPaper ? "rgba(22, 30, 28, 0.16)" : "rgba(234, 224, 206, 0.15)"})`,
    tickMedium: `var(--xy-hairline-strong, ${isPaper ? "rgba(22, 30, 28, 0.30)" : "rgba(234, 224, 206, 0.26)"})`,
    tickMajor: `var(--xy-tick-major, ${isPaper ? "rgba(14, 77, 64, 0.50)" : "rgba(213, 184, 134, 0.48)"})`,
    bezelRing: `var(--xy-hairline, ${isPaper ? "rgba(22, 30, 28, 0.14)" : "rgba(234, 224, 206, 0.10)"})`,
    bezelOuterRing: `var(--xy-hairline-strong, ${isPaper ? "rgba(22, 30, 28, 0.24)" : "rgba(234, 224, 206, 0.18)"})`,
    horizonAccent: `var(--theme-horizon-axis, var(--xy-accent, ${isPaper ? "#A63426" : "#D5B886"}))`,
    meridianAccent: `var(--theme-meridian-axis, var(--xy-gold, ${isPaper ? "#0E4D40" : "#8AA5BE"}))`,
  };
}

export function astroWheelPlanetGlyph(id:string, fallback?:string) {
  return ASTRO_GLYPHS.planets[id] || fallback || UNICODE_FALLBACK.planets[id] || id.slice(0,2);
}

export function astroWheelSign(lon:number) {
  return ZODIAC_SIGNS[Math.floor(((lon % 360) + 360) % 360 / 30)] || ZODIAC_SIGNS[0];
}

/** Resolve a display label only from a supplied house or twelve valid real cusps. */
export function astroWheelHouseNumber(
  house: unknown,
  lon: number,
  houses: ReadonlyArray<{ lon?: unknown } | null | undefined>,
): number | null {
  const match = typeof house === "string" ? house.trim().match(/^(?:house)?(1[0-2]|[1-9])$/i) : null;
  const supplied = typeof house === "number" ? house : match ? Number(match[1]) : NaN;
  if (Number.isInteger(supplied) && supplied >= 1 && supplied <= 12) return supplied;
  if (!Number.isFinite(lon) || !Array.isArray(houses) || houses.length !== 12) return null;
  const validHouses: Array<{ lon: number }> = [];
  for (const h of houses) {
    if (typeof h?.lon !== "number" || !Number.isFinite(h.lon)) return null;
    validHouses.push({ lon: h.lon });
  }
  const spans = validHouses.map((h, i) => ((validHouses[(i + 1) % 12].lon - h.lon) % 360 + 360) % 360);
  if (spans.some((span) => span === 0) || Math.abs(spans.reduce((sum, span) => sum + span, 0) - 360) > 1e-6) {
    return null;
  }
  return getPlanetHouse(lon, validHouses);
}
