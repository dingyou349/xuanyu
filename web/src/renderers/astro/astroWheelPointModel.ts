import { formatHouseSystemName } from "../deck/astroDeckConstants";
import { isStarSelected } from "./AstroSettingsSidebar";
import {
  ASTRO_GLYPHS,
  PLANET_ZH,
  UNICODE_FALLBACK,
  ZODIAC_SIGNS,
  splitDeg,
  splitReferenceDegree,
} from "./astroConstants";
import { astroWheelHouseNumber } from "./astroWheelPresentation";
import {
  AstroMsg,
  EGYPTIAN_TERMS,
  TERMS_TABLES_BY_VARIANT,
  termsTableForVariant,
  type AstroTermsTable,
} from "./astroClassicalBridge";
import { parsePdCustomTerms, PD_CUSTOM_TERMS_STORAGE } from "../../direction/pdOriginalCustomTerms";
import {
  asArray,
  asHouseSystemInput,
  asRecord,
  type AstroHouseLike,
  type AstroMotionState,
  type AstroRawObjectLike,
  type AstroRecord,
  type AstroWheelPlanet,
  type AstroWheelSettings,
} from "./astroTypes";

export const CARDINAL_AXIS_IDS = new Set(["Asc", "Desc", "MC", "IC", "ASC", "DSC"]);

/** Overlays requiring the full geometry stay visible in the detailed phone view. */
export function mobileWheelNeedsDetailed(settings: AstroWheelSettings | undefined): boolean {
  const rec = asRecord(settings);
  return [
    "showBounds",
    "showSu28Text",
    "showSu27",
    "showAngularTriad",
    "showCenterHours",
    "showCenterRamc",
    "outerDegreeTicks",
    "innerDegreeTicks",
    "zodiacBandRulers",
    "zodiacBandTriplicity",
  ].some((key) => rec[key] === true);
}

export function needsClassicalWheelOverlay(settings: AstroWheelSettings | undefined): boolean {
  return Boolean(
    settings?.showBounds ||
      settings?.showSu28Text ||
      settings?.showSu27 ||
      settings?.showAngularTriad ||
      settings?.showCenterHours ||
      settings?.showCenterRamc ||
      settings?.outerDegreeTicks ||
      settings?.innerDegreeTicks ||
      settings?.zodiacBandRulers ||
      settings?.zodiacBandTriplicity ||
      settings?.zodiacHighlightSign ||
      settings?.horaryOverlay,
  );
}

export function singleWheelBounds(params: AstroRecord, isDiurnal: boolean): AstroTermsTable {
  if (Number(params.termsVariant) === 4) {
    try {
      const saved = params.customTermsDay
        ? JSON.stringify({ day: params.customTermsDay, night: params.customTermsNight ?? null })
        : localStorage.getItem(PD_CUSTOM_TERMS_STORAGE);
      if (saved) {
        const custom = parsePdCustomTerms(saved);
        const rows = (isDiurnal ? custom.day : custom.night || custom.day) as [string, number][][];
        return Object.fromEntries(
          ZODIAC_SIGNS.map((sign, i) => {
            let start = 0;
            return [
              sign.id,
              rows[i].map(([owner, width]) => {
                const end = start + Number(width);
                const item: [string, number, number] = [
                  owner[0].toUpperCase() + owner.slice(1).toLowerCase(),
                  start,
                  end,
                ];
                start = end;
                return item;
              }),
            ];
          }),
        );
      }
    } catch {
      /* Invalid custom input falls back to the default bounds. */
    }
  }
  return termsTableForVariant(params.termsVariant, isDiurnal, TERMS_TABLES_BY_VARIANT, EGYPTIAN_TERMS, params);
}

export function mapWheelPlanets(input: {
  rawObjects: readonly AstroRawObjectLike[];
  rawLots: unknown;
  houses: readonly AstroHouseLike[];
  settings?: AstroWheelSettings;
  effectiveShowPlanets: boolean;
}): AstroWheelPlanet[] {
  const { rawObjects, rawLots, houses, settings, effectiveShowPlanets } = input;
  const effectiveVisibleStars = settings?.visibleStars;
  const effectiveVisibleLots = settings?.visibleLots;
  const drawAspectsWithoutPlanets = Boolean(settings?.referenceAspects || settings?.aspectSelection);

  const lots =
    Array.isArray(effectiveVisibleLots) && Array.isArray(rawLots)
      ? asArray<AstroRawObjectLike>(rawLots).filter(
          (o) =>
            typeof o?.id === "string" &&
            effectiveVisibleLots.includes(o.id) &&
            !rawObjects.some((p) => p.id === o.id),
        )
      : [];

  return [...rawObjects, ...lots]
    .filter((o): o is AstroRawObjectLike & { lon: number } => typeof o.lon === "number" && !Number.isNaN(o.lon))
    .filter((o) => {
      const id = o.id || o.name || "";
      if (CARDINAL_AXIS_IDS.has(id) && !settings?.referenceAspects && !settings?.includeAxisObjects) return false;
      if (!effectiveShowPlanets && !drawAspectsWithoutPlanets) return false;
      if (Array.isArray(effectiveVisibleLots) && effectiveVisibleLots.includes(id)) return true;
      if (!effectiveVisibleStars || !Array.isArray(effectiveVisibleStars)) return true;
      return isStarSelected(id, effectiveVisibleStars);
    })
    .map((o) => {
      const id = o.id || o.name || "";
      const signIdx = Math.floor((((o.lon % 360) + 360) % 360) / 30);
      const signObj = ZODIAC_SIGNS[signIdx] || ZODIAC_SIGNS[0];
      const signDeg = typeof o.signlon === "number" ? o.signlon : o.lon % 30;
      const [deg, min] = settings?.referenceAspects ? splitReferenceDegree(signDeg) : splitDeg(signDeg);
      const isRetrograde = o.movedir === "Retrograde" || (typeof o.lonspeed === "number" && o.lonspeed < 0);
      const customGlyph =
        ASTRO_GLYPHS.planets[id] ||
        (Array.isArray(effectiveVisibleLots) && effectiveVisibleLots.includes(id) ? AstroMsg[id] : undefined);
      const glyph = customGlyph || UNICODE_FALLBACK.planets[id] || id;
      const motionState: AstroMotionState = isRetrograde
        ? "retrograde"
        : o.movedir === "Direct" || (typeof o.lonspeed === "number" && Number.isFinite(o.lonspeed) && o.lonspeed > 0)
          ? "direct"
          : typeof o.lonspeed === "number" && Number.isFinite(o.lonspeed) && o.lonspeed === 0
            ? "stationary"
            : "unknown";
      const zh = PLANET_ZH[id] || id;
      const signZh = `${signObj.zh || ""}座`;
      const houseNum = astroWheelHouseNumber(o.house, o.lon, houses);

      return {
        ...o,
        id,
        lon: o.lon,
        poslon: o.lon,
        zh,
        glyph,
        glyphIsLabel: !customGlyph,
        sign: signObj.id,
        signZh,
        signGlyph: signObj.glyph,
        signSym: signObj.sym,
        signColor: signObj.color,
        deg,
        min,
        isRetrograde,
        motionState,
        house: houseNum,
      };
    });
}

export function buildAstrolabePlanets(sortedPlanets: readonly AstroWheelPlanet[]): AstroWheelPlanet[] {
  return sortedPlanets
    .filter((p) => !CARDINAL_AXIS_IDS.has(p.id))
    .map((p) => {
      if (typeof p.lon !== "number" || !Number.isFinite(p.lon)) return p;
      const norm = ((p.lon % 360) + 360) % 360;
      const totalMinutes = Math.round(norm * 60) % (360 * 60);
      const signIdx = Math.floor(totalMinutes / 1800) % 12;
      const remMinutes = totalMinutes % 1800;
      const signObj = ZODIAC_SIGNS[signIdx] || ZODIAC_SIGNS[0];
      return {
        ...p,
        sign: signObj.id,
        signZh: `${signObj.zh}座`,
        signGlyph: signObj.glyph,
        signSym: signObj.sym,
        signColor: signObj.color,
        deg: Math.floor(remMinutes / 60),
        min: remMinutes % 60,
      };
    });
}

export function resolveWheelHudMeta(r: AstroRecord, c: AstroRecord, boundsParams: AstroRecord) {
  const rParams = asRecord(r.params);
  const rawHsysValue = c.hsys ?? boundsParams.hsys;
  const hudHouseLabel =
    rParams.hsysDerived === "wholeFromAsc"
      ? "整宫"
      : rawHsysValue != null
        ? formatHouseSystemName(asHouseSystemInput(rawHsysValue))
        : null;
  const rawZodiacalValue = boundsParams.zodiacal ?? c.zodiacal ?? rParams.zodiacal;
  const hudZodiacLabel =
    rawZodiacalValue === 0 ||
    rawZodiacalValue === "0" ||
    String(rawZodiacalValue).toLowerCase() === "tropical" ||
    rawZodiacalValue === "回归黄道"
      ? "回归黄道"
      : rawZodiacalValue === 1 ||
          rawZodiacalValue === "1" ||
          String(rawZodiacalValue).toLowerCase() === "sidereal" ||
          rawZodiacalValue === "恒星黄道"
        ? "恒星黄道"
        : null;
  const hasRealSect = typeof c.isDiurnal === "boolean" || typeof r.isDiurnal === "boolean";
  const dayerRaw = c.dayerStar || r.dayerStar;
  const timerRaw = c.timerStar || r.timerStar;
  return {
    hudHouseLabel,
    hudZodiacLabel,
    hasRealSect,
    hudDayer: typeof dayerRaw === "string" ? dayerRaw : null,
    hudTimer: typeof timerRaw === "string" ? timerRaw : null,
  };
}

export function resolveWheelSkin(
  useModernSkin: boolean,
  astrolabePalette: {
    ringStroke: string;
    ringSubtle: string;
    discCenter: string;
    houseNum: string;
    textMuted: string;
    textPrimary: string;
    retroColor: string;
    innerSkyCenter: string;
  },
  chartTokens: {
    ringStroke: string;
    ringStrokeSubtle: string;
    wheelBg: string;
    houseNum: string;
    minText: string;
    degText: string;
    retroColor: string;
    centerDisc: string;
  },
) {
  return useModernSkin
    ? {
        strokeColor: astrolabePalette.ringStroke,
        strokeSubtle: astrolabePalette.ringSubtle,
        backgroundGradient: astrolabePalette.discCenter,
        houseNumColor: astrolabePalette.houseNum,
        minuteTextColor: astrolabePalette.textMuted,
        degTextColor: astrolabePalette.textPrimary,
        retroColor: astrolabePalette.retroColor,
        centerDiscFill: astrolabePalette.innerSkyCenter,
      }
    : {
        strokeColor: chartTokens.ringStroke,
        strokeSubtle: chartTokens.ringStrokeSubtle,
        backgroundGradient: chartTokens.wheelBg,
        houseNumColor: chartTokens.houseNum,
        minuteTextColor: chartTokens.minText,
        degTextColor: chartTokens.degText,
        retroColor: chartTokens.retroColor,
        centerDiscFill: chartTokens.centerDisc,
      };
}
