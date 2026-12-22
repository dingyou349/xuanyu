import { useEffect, useMemo, useState } from "react";
import { resolveTechniqueCapabilities } from "../design/techniqueCapabilities";
import {
  DEFAULT_ASTRO_SETTINGS,
  getInitialVisibleStars,
  type AstroSettings,
} from "../renderers/astroSettings/astroSettingsConstants";
import type { AstroShownPoint } from "../renderers/astro/astroStudioHelpers";
import {
  DISPLAY_ANGLE_LINES,
  DISPLAY_ANGULAR_TRIAD,
  DISPLAY_ASPECTS,
  DISPLAY_CENTER_HOURS,
  DISPLAY_CENTER_RAMC,
  DISPLAY_GLYPH_ONLY,
  DISPLAY_PLANET_DEGREES,
  DISPLAY_PLANETS,
  DISPLAY_SU27,
  DISPLAY_SU28_TEXT,
  DISPLAY_TERMS,
  useChartDisplayMask,
} from "../renderers/astroSettings/chartDisplayStore";
import { useRingStyle, useWheelArt } from "../renderers/astroSettings/wheelArtStore";
import type {
  BaZiFourColumns,
  BaZiResultInput,
  UnknownRecord,
} from "../renderers/bazi/baziTypes";
import type { Chart } from "../types";

export const PLANET_NAMES: Record<string, string> = {
  Sun: "太阳",
  Moon: "月亮",
  Mercury: "水星",
  Venus: "金星",
  Mars: "火星",
  Jupiter: "木星",
  Saturn: "土星",
  Uranus: "天王星",
  Neptune: "海王星",
  Pluto: "冥王星",
  Asc: "上升",
  MC: "天顶",
};

export const PLANET_SYMBOLS: Record<string, string> = {
  Sun: "☉",
  Moon: "☽",
  Mercury: "☿",
  Venus: "♀",
  Mars: "♂",
  Jupiter: "♃",
  Saturn: "♄",
  Uranus: "♅",
  Neptune: "♆",
  Pluto: "♇",
  Asc: "AC",
  MC: "MC",
};

export function getPresetPromptForChart(chart: Chart): string {
  switch (chart.kind) {
    case "bazi":
      return "请结合我当前这个四柱八字命盘，用清晰晓畅的语言全面解读：我的五行格局与核心性格天赋；一生财运走势与适合发展的行业；命中正缘伴侣的大致特征与婚恋窗口期；以及最须留意的短板和调理建议。";
    case "astrology":
      return "请清晰解读当前这个本命星盘：我的太阳、月亮与上升星座特质如何相互影响？命盘中第十宫事业与第七宫感情有什么关键指引？近期有什么值得留意的星象行运？";
    case "ziwei":
      return "请清晰详批这个紫微斗数命盘：命宫与身宫主星的格局特质是什么？官禄宫与财帛宫代表了怎样的财富机运？未来几年运势有什么关键转折？";
    case "tarot":
      return "请结合当前抽出的塔罗牌阵，用温暖清晰的语言为我解读：这几张牌给我的核心现状指引是什么？牌面预示了什么发展趋势？当下最该采取的行动是什么？";
    case "qimen":
      return "请清晰解读当前奇门遁甲格局：值符、值使落宫吉凶如何？眼前所谋之事成算几何？有什么化解或趋吉避凶的建议？";
    case "guazhan":
      return "请清晰解读此卦：世应生克与动爻吉凶如何？所问之事的大致走向与当下对策是什么？";
    default: {
      const caps = resolveTechniqueCapabilities({ kind: chart.kind });
      if (caps.timeKind === "date") {
        return "请结合当前日期与历法数据，用清晰晓畅的语言解读当日核心宜忌、吉凶要点与实用安排建议。";
      }
      if (caps.timeKind === "event" || caps.aiMode === "single-technique") {
        return "请结合当前排盘结果，用清晰晓畅的语言研判当前局势主线、吉凶要点、应期提示与可行建议。";
      }
      return "请结合当前排盘数据，用清晰晓畅的语言深入研判核心格局、特质趋势与近期行动建议。";
    }
  }
}

function asPlainRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function objectEntries(value: unknown): [string, unknown][] {
  return value && typeof value === "object" ? Object.entries(value) : [];
}

function extractAngle(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const rec = asPlainRecord(value);
  if (rec) {
    for (const key of ["longitude", "lon", "lng", "degree"]) {
      const candidate = rec[key];
      if (typeof candidate === "number" && Number.isFinite(candidate)) return candidate;
    }
  }
  return null;
}

export function extractAstroShownPoints(result: unknown): AstroShownPoint[] {
  const root = asPlainRecord(result);
  const chartRec = asPlainRecord(root?.chart);
  const candidates = chartRec?.objects || root?.planets || {};
  const allObjects = objectEntries(candidates)
    .map(([key, value]) => {
      const rec = asPlainRecord(value);
      const rawName = rec?.id || rec?.name || key;
      return {
        name: String(rawName),
        longitude: extractAngle(value),
        house: rec?.house,
        sign: rec?.sign,
        movedir: rec?.movedir,
      };
    })
    .filter((p) => p.longitude !== null);
  const planets = allObjects.filter((p) => PLANET_NAMES[p.name]);
  return planets.length > 0 ? planets : allObjects;
}

export function extractBaziResultParts(result: unknown): {
  baziData: BaZiResultInput;
  columns: BaZiFourColumns | UnknownRecord | null;
} {
  const root = asPlainRecord(result);
  const nestedBazi = asPlainRecord(root?.bazi);
  const source = nestedBazi ?? root;
  const columns = asPlainRecord(source?.fourColumns) as BaZiFourColumns | UnknownRecord | null;
  return { baziData: source as BaZiResultInput, columns };
}

export function hasTarotNativeSnapshot(result: unknown): boolean {
  const root = asPlainRecord(result);
  const tarot = asPlainRecord(root?.tarot);
  return Boolean(tarot?.nativeSnapshot);
}

export function displaySettingsFromMask(mask: number) {
  return {
    showPlanets: !!(mask & DISPLAY_PLANETS),
    showAspectLines: !!(mask & DISPLAY_ASPECTS),
    showAngles: !!(mask & DISPLAY_ANGLE_LINES),
    showBounds: !!(mask & DISPLAY_TERMS),
    showDegrees: !!(mask & DISPLAY_PLANET_DEGREES) && !(mask & DISPLAY_GLYPH_ONLY),
    showSu28Text: !!(mask & DISPLAY_SU28_TEXT),
    showSu27: !!(mask & DISPLAY_SU27),
    showAngularTriad: !!(mask & DISPLAY_ANGULAR_TRIAD),
    showCenterHours: !!(mask & DISPLAY_CENTER_HOURS),
    showCenterRamc: !!(mask & DISPLAY_CENTER_RAMC),
  };
}

export function astroSettingsFromChart(chart: Chart): Partial<AstroSettings> {
  if (chart.kind !== "astrology") return {};
  const raw = (chart.params ?? {}) as unknown as Record<string, unknown>;
  const rawOptions = asPlainRecord(raw.options) ?? {};
  const params: Record<string, unknown> = { ...rawOptions, ...raw };
  // A chart that omits a classical value uses the backend default. Do not
  // carry the previous chart's non-default setting into this one.
  const out: Record<string, unknown> = {
    hsys: DEFAULT_ASTRO_SETTINGS.hsys,
    zodiacal: DEFAULT_ASTRO_SETTINGS.zodiacal,
    siderealAyanamsa: DEFAULT_ASTRO_SETTINGS.siderealAyanamsa,
    userAyanT0: undefined,
    userAyanDeg: undefined,
    termsVariant: DEFAULT_ASTRO_SETTINGS.termsVariant,
    triplicity: DEFAULT_ASTRO_SETTINGS.triplicity,
    customTermsDay: undefined,
    customTermsNight: undefined,
    orbs: null,
    orbScale: null,
    lotReversal: DEFAULT_ASTRO_SETTINGS.lotReversal,
    sectBuffer: DEFAULT_ASTRO_SETTINGS.sectBuffer,
    lotsDocReverse: DEFAULT_ASTRO_SETTINGS.lotsDocReverse,
    aspectModel: DEFAULT_ASTRO_SETTINGS.aspectModel,
  };
  for (const key of [
    "hsys",
    "zodiacal",
    "userAyanT0",
    "userAyanDeg",
    "termsVariant",
    "lotReversal",
    "lotsDocReverse",
  ]) {
    if (typeof params[key] === "number" && Number.isFinite(params[key])) out[key] = params[key];
  }
  for (const key of ["siderealAyanamsa", "triplicity", "sectBuffer"]) {
    if (typeof params[key] === "string" && params[key]) out[key] = params[key];
  }
  if (Array.isArray(params.customTermsDay)) out.customTermsDay = params.customTermsDay;
  if (Array.isArray(params.customTermsNight) || params.customTermsNight === null) {
    out.customTermsNight = params.customTermsNight;
  }
  if (asPlainRecord(params.orbs)) out.orbs = params.orbs;
  if (typeof params.orbScale === "number" && Number.isFinite(params.orbScale)) {
    out.orbScale = params.orbScale;
  }
  if (
    typeof params.aspectModel === "string" &&
    ["whole", "degree", "custom"].includes(params.aspectModel)
  ) {
    out.aspectModel = params.aspectModel;
  }
  return out as Partial<AstroSettings>;
}

export function loadSavedBaziChartStyle(): "fine" | "simple" | "ancient" {
  try {
    const saved = typeof window !== "undefined" ? localStorage.getItem("baziChartStyle") : null;
    if (saved === "simple" || saved === "ancient" || saved === "fine") return saved;
  } catch {
    /* ignore storage failures */
  }
  // 原版 BaZi.js：未保存过盘式时默认「简盘」。
  return "simple";
}

export function useAstroPanelSettings(chart: Chart) {
  const displayMask = useChartDisplayMask();
  const wheelArt = useWheelArt();
  const ringStyle = useRingStyle();
  const [astroSettings, setAstroSettings] = useState<AstroSettings>(() => ({
    ...DEFAULT_ASTRO_SETTINGS,
    visibleStars: getInitialVisibleStars(),
    wheelStyle: wheelArt,
    ringStyle,
    ...displaySettingsFromMask(displayMask),
    ...astroSettingsFromChart(chart),
  }));

  useEffect(() => {
    if (chart.kind === "astrology") {
      setAstroSettings((prev) => ({ ...prev, ...astroSettingsFromChart(chart) }));
    }
  }, [chart]);
  useEffect(() => {
    setAstroSettings((prev) => ({ ...prev, ...displaySettingsFromMask(displayMask) }));
  }, [displayMask]);
  useEffect(() => {
    setAstroSettings((prev) => ({ ...prev, wheelStyle: wheelArt }));
  }, [wheelArt]);
  useEffect(() => {
    setAstroSettings((prev) => ({ ...prev, ringStyle }));
  }, [ringStyle]);
  useEffect(() => {
    const update = () =>
      setAstroSettings((prev) => ({ ...prev, visibleStars: getInitialVisibleStars() }));
    window.addEventListener("storage", update);
    window.addEventListener("xuanyu:astro-visible-stars-changed", update);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener("xuanyu:astro-visible-stars-changed", update);
    };
  }, []);

  return [astroSettings, setAstroSettings] as const;
}

export function useAstroWorkspaceDims() {
  const [windowDim, setWindowDim] = useState(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 1440,
    h: typeof window !== "undefined" ? window.innerHeight : 900,
  }));

  useEffect(() => {
    const handleResize = () => {
      setWindowDim({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener("resize", handleResize, { passive: true });
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return useMemo(() => {
    const vh = windowDim.h;
    // 在排盘结果页下自适应铺满全窗口高度（顶栏与元数据条约占用 130px）
    const vertReserve = 130;
    const panelHeight = Math.max(540, vh - vertReserve);
    const wheelSize = Math.max(460, Math.round(panelHeight - 56));
    return {
      wheelSize,
      panelHeight,
      wheelWidth: wheelSize + 20,
    };
  }, [windowDim.h]);
}
