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
  };
}

export const ASTRO_WHEEL_GLYPH_FONT = `${ZODIAC_GLYPH_FONT}, Morinus, serif`;
export const ASTRO_WHEEL_TEXT_FONT = "'Helvetica Light', -apple-system, sans-serif";

export function astroWheelPlanetGlyph(id:string, fallback?:string) {
  return ASTRO_GLYPHS.planets[id] || fallback || UNICODE_FALLBACK.planets[id] || id.slice(0,2);
}

export function astroWheelSign(lon:number) {
  return ZODIAC_SIGNS[Math.floor(((lon % 360) + 360) % 360 / 30)] || ZODIAC_SIGNS[0];
}

/** Resolve a display label only from a supplied house or twelve valid real cusps. */
export function astroWheelHouseNumber(house:unknown, lon:number, houses:any[]):number|null {
  const match=typeof house==='string'?house.trim().match(/^(?:house)?(1[0-2]|[1-9])$/i):null;
  const supplied=typeof house==='number'?house:match?Number(match[1]):NaN;
  if(Number.isInteger(supplied)&&supplied>=1&&supplied<=12)return supplied;
  if(!Number.isFinite(lon)||!Array.isArray(houses)||houses.length!==12||
    !houses.every(h=>typeof h?.lon==='number'&&Number.isFinite(h.lon)))return null;
  const spans=houses.map((h,i)=>((houses[(i+1)%12].lon-h.lon)%360+360)%360);
  if(spans.some(span=>span===0)||Math.abs(spans.reduce((sum,span)=>sum+span,0)-360)>1e-6)return null;
  return getPlanetHouse(lon,houses);
}
