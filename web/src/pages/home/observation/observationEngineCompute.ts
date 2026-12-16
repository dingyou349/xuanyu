import { Solar } from "lunar-javascript";
import { parseCivilInputDate, type CivilYmd } from "../../../platform/calendar/civilCalendar";
import { buildHuangliDay } from "../../../platform/calendar/huangliDay.js";
import type { YiZhangJingModel } from "../../../platform/yizhangjing";
import type { UserProfile } from "../../../profile/profileManager";
import { parseAstroCivilTime } from "../../../renderers/astroSettings/astroCivilStep";
import { chartZoneCurrentCivil } from "../../../renderers/astro/astroOriginalRadixParams";
import type {
  ObservationBaziSummary,
  ObservationComputedEngines,
  ObservationYanqinSummary,
  ObservationZiweiSummary,
  PalmCalculation,
  ParsedObservationBirth,
} from "./observationReportTypes";

// 取一掌经星性原文中与个性直接相关的一句，星名和全文仍由工作台命中。
const PERSONALITY_OPENING: Record<string, string> = {
  天貴: "比如喜群居",
  天厄: "同時又性格內向",
  天權: "在事務性和操作性工作方面",
  天破: "四柱占“破”大都喜歡",
  天奸: "而實際上“奸”星很有人緣",
  天文: "四柱占“文”者具有",
  天福: "性情溫和又有能力",
  天驛: "平時喜動不喜靜",
  天孤: "思維和追求目標也較專一",
  天刃: "四柱占“刃”者大都",
  天藝: "四柱占“藝”者愛好廣泛",
  天壽: "不同的是“壽”星做事",
};

const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"] as const;

interface RawBaziColumn {
  stem?: { cell?: string };
  branch?: { cell?: string; relative?: string };
}

interface RawBaziDayunItem {
  age?: number;
  year?: number;
  stem?: string;
  branch?: string;
}

interface RawBaziResult {
  bazi?: {
    fourColumns?: {
      year?: RawBaziColumn;
      month?: RawBaziColumn;
      day?: RawBaziColumn;
      time?: RawBaziColumn;
    };
    wuxingStat?: {
      dayMaster?: { element?: string; verdict?: string };
      dominant?: string;
      weakest?: string;
    };
    geju?: { name?: string };
    gejuYongShen?: {
      yongshen?: { xi?: string[]; ji?: string[] };
      chengBai?: { verdict?: string; reason?: string };
    };
    dayun?: RawBaziDayunItem[];
    directInfo?: string;
  };
}

interface RawZiweiPalace {
  name?: string;
  mainStars?: string[];
  isBodyPalace?: boolean;
}

interface RawZiweiPattern {
  name?: string;
  category?: string;
  duanyi?: string;
}

interface RawZiweiResult {
  palaces?: RawZiweiPalace[];
  wuxingJuText?: string;
  lifePalace?: { branch?: string };
  lifeLord?: string;
  bodyLord?: string;
  patterns?: RawZiweiPattern[];
}

export function tenGodOfStem(dayStem: string, targetStem: string): string {
  const dI = STEMS.indexOf(dayStem as (typeof STEMS)[number]);
  const tI = STEMS.indexOf(targetStem as (typeof STEMS)[number]);
  if (dI < 0 || tI < 0) return "";
  const dEl = Math.floor(dI / 2);
  const tEl = Math.floor(tI / 2);
  const same = dI % 2 === tI % 2;
  if (dEl === tEl) return same ? "比肩" : "劫财";
  if ((dEl + 1) % 5 === tEl) return same ? "食神" : "伤官";
  if ((dEl + 2) % 5 === tEl) return same ? "偏财" : "正财";
  if ((dEl + 3) % 5 === tEl) return same ? "七杀" : "正官";
  return same ? "偏印" : "正印";
}

export function personalityExcerpt(model: YiZhangJingModel | null | undefined) {
  const pillar = model?.pillars[3];
  if (!pillar?.xingxing || !PERSONALITY_OPENING[pillar.star]) return null;
  const start = pillar.xingxing.indexOf(PERSONALITY_OPENING[pillar.star]);
  if (start < 0) return null;
  const end = pillar.xingxing.indexOf("。", start);
  return { star: pillar.star, text: pillar.xingxing.slice(start, end < 0 ? undefined : end + 1) };
}

export function parseObservationBirth(profile: UserProfile): ParsedObservationBirth | null {
  try {
    const moment = parseAstroCivilTime(`${profile.date} ${profile.time}`);
    chartZoneCurrentCivil(new Date(0), profile.zone);
    if (profile.gender !== "male" && profile.gender !== "female") return null;
    const parts = parseCivilInputDate(moment.date);
    if (!parts) return null;
    const [hour = 0, minute = 0, second = 0] = moment.time.split(":").map((v) => Number(v) || 0);
    return {
      name: profile.name,
      date: moment.date,
      time: moment.time,
      zone: profile.zone,
      gender: profile.gender,
      longitude: profile.longitude,
      latitude: profile.latitude,
      cityName: profile.cityName,
      isDst: profile.isDst,
      year: parts.year,
      month: parts.month,
      day: parts.day,
      hour,
      minute,
      second,
    };
  } catch {
    return null;
  }
}

export function buildObservationAlmanac(parts: CivilYmd | null) {
  if (!parts) return null;
  try {
    return buildHuangliDay(parts.year, parts.month, parts.day);
  } catch {
    return null;
  }
}

export function resolveObservationZodiac(birthDate: string): string {
  const parts = parseCivilInputDate(birthDate);
  if (!parts) return "";
  try {
    return Solar.fromYmd(parts.year, parts.month, parts.day).getLunar().getYearShengXiao();
  } catch {
    return "";
  }
}

export function targetYearGanzhi(parts: CivilYmd | null): string {
  if (!parts) return "";
  try {
    return Solar.fromYmd(parts.year, parts.month, parts.day).getLunar().getYearInGanZhi();
  } catch {
    return "";
  }
}

export function formatDayItems(items: string[]) {
  return items.length ? items.slice(0, 3).join("、") + (items.length > 3 ? "等" : "") : "暂无";
}

function summarizeBazi(raw: RawBaziResult | null | undefined): ObservationBaziSummary | null {
  const bz = raw?.bazi;
  const fc = bz?.fourColumns;
  if (!bz || !fc?.year || !fc?.month || !fc?.day || !fc?.time) return null;
  const pillarStr = (col: RawBaziColumn | undefined) => `${col?.stem?.cell ?? ""}${col?.branch?.cell ?? ""}`;
  const dayStem = fc.day?.stem?.cell ?? "";
  const dayBranch = fc.day?.branch?.cell ?? "";
  const dayElement = bz.wuxingStat?.dayMaster?.element ?? "";
  const verdict = bz.wuxingStat?.dayMaster?.verdict ?? "";
  const gejuName = bz.geju?.name ?? "";
  const yong = bz.gejuYongShen?.yongshen;
  const xiElements = Array.isArray(yong?.xi) ? yong.xi : [];
  const jiElements = Array.isArray(yong?.ji) ? yong.ji : [];
  const chengBai = bz.gejuYongShen?.chengBai;
  const dayunList = Array.isArray(bz.dayun)
    ? bz.dayun
        .filter((d): d is RawBaziDayunItem & { age: number; year: number; stem: string; branch: string } =>
          Number.isFinite(d?.age) && Number.isFinite(d?.year) && Boolean(d?.stem) && Boolean(d?.branch),
        )
        .map((d) => ({ age: Number(d.age), startYear: Number(d.year), stem: String(d.stem), branch: String(d.branch) }))
    : [];
  const pillarsText = [pillarStr(fc.year), pillarStr(fc.month), pillarStr(fc.day), pillarStr(fc.time)]
    .filter(Boolean)
    .join(" · ");
  if (!dayStem || !pillarsText) return null;
  return {
    pillarsText,
    yearStemBranch: pillarStr(fc.year),
    monthStemBranch: pillarStr(fc.month),
    dayStem,
    dayBranch,
    dayElement,
    verdict,
    dominantElement: bz.wuxingStat?.dominant ?? "",
    weakestElement: bz.wuxingStat?.weakest ?? "",
    gejuName,
    xiElements,
    jiElements,
    chengBaiVerdict: chengBai?.verdict ?? "",
    chengBaiReason: chengBai?.reason ?? "",
    daySpouseGod: fc.day?.branch?.relative ?? "",
    directInfo: bz.directInfo ?? "",
    dayunList,
  };
}

function summarizeZiwei(raw: RawZiweiResult | null | undefined): ObservationZiweiSummary | null {
  if (!raw || !Array.isArray(raw.palaces) || !raw.palaces.length) return null;
  const palaces = raw.palaces;
  const findStars = (name: string): string[] => {
    const p = palaces.find((item) => item?.name === name);
    return Array.isArray(p?.mainStars) && p.mainStars.length ? p.mainStars : [];
  };
  const body = palaces.find((item) => item?.isBodyPalace);
  return {
    wuxingJuText: raw.wuxingJuText ?? "",
    lifePalaceBranch: raw.lifePalace?.branch ?? "",
    lifeStars: findStars("命宫"),
    bodyPalaceName: body?.name ?? "",
    bodyStars: Array.isArray(body?.mainStars) ? body.mainStars : [],
    careerStars: findStars("官禄宫"),
    wealthStars: findStars("财帛宫"),
    spouseStars: findStars("夫妻宫"),
    friendsStars: findStars("交友宫"),
    lifeLord: raw.lifeLord ?? "",
    bodyLord: raw.bodyLord ?? "",
    patterns: Array.isArray(raw.patterns)
      ? raw.patterns.map((p) => ({ name: String(p?.name ?? ""), category: p?.category, duanyi: String(p?.duanyi ?? "") }))
      : [],
  };
}

export async function computeProfileEngines(
  profile: UserProfile,
  birth: ParsedObservationBirth,
): Promise<ObservationComputedEngines> {
  const birthInput = {
    date: birth.date,
    time: birth.time,
    zone: birth.zone,
    gender: birth.gender,
    longitude: birth.longitude,
    latitude: birth.latitude,
    lon: birth.longitude,
    lat: birth.latitude,
  };

  const [yzjRes, baziRes, ziweiRes, yanqinRes] = await Promise.allSettled([
    import("../../../renderers/yizhangjing/yizhangjingCalculation"),
    import("../../../platform/offline/offlineBazi"),
    import("../../../platform/ziwei/ziweiCalculation"),
    import("../../../platform/yanqin/yanqinEngine.js"),
  ]);

  let yzjModel: YiZhangJingModel | null = null;
  let yzjPeriodAt: PalmCalculation["yiZhangJingPeriodAt"] | undefined;
  if (yzjRes.status === "fulfilled") {
    try {
      yzjModel = yzjRes.value.calculateYiZhangJingBirth(birth);
      yzjPeriodAt = yzjRes.value.yiZhangJingPeriodAt;
    } catch {
      yzjModel = null;
    }
  }

  let bazi: ObservationBaziSummary | null = null;
  if (baziRes.status === "fulfilled") {
    try {
      bazi = summarizeBazi(baziRes.value.computeBazi(birthInput));
    } catch {
      bazi = null;
    }
  }

  let ziwei: ObservationZiweiSummary | null = null;
  if (ziweiRes.status === "fulfilled") {
    try {
      ziwei = summarizeZiwei(ziweiRes.value.calculateZiweiFull(birthInput));
    } catch {
      ziwei = null;
    }
  }

  let yanqin: ObservationYanqinSummary | null = null;
  let dayMansionAt: ((year: number, month: number, day: number) => string) | undefined;
  if (yanqinRes.status === "fulfilled") {
    try {
      const m = yanqinRes.value.mansionOfDay(birth.year, birth.month, birth.day);
      const yq = yanqinRes.value.yearQin(birth.year);
      const el = yanqinRes.value.wuxingOfMansion(m) ?? "";
      dayMansionAt = (year: number, month: number, day: number) => {
        try {
          return yanqinRes.value.mansionOfDay(year, month, day)?.name ?? "";
        } catch {
          return "";
        }
      };
      if (m?.name) {
        yanqin = {
          birthMansionName: m.name,
          birthMansionYao: m.yao ?? "",
          birthMansionQuad: m.quad ?? "",
          birthElement: String(el),
          yearQinName: yq?.name ?? "",
        };
      }
    } catch {
      yanqin = null;
    }
  }

  return { profile, yzjModel, yzjPeriodAt, bazi, ziwei, yanqin, dayMansionAt };
}
