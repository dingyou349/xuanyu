import * as LunarPkg from "lunar-javascript";
import { EightChar, Solar } from "lunar-javascript";
import { parseBaziLongitude, parseBaziZoneHours } from "./baziOfflineCivilOriginal";
import { getLegacyZhangSheng } from "./bazi/baziLegacyZhangShengSource";

type SolarInstance = ReturnType<typeof Solar.fromYmd>;
type LunarInstance = ReturnType<SolarInstance["getLunar"]>;
type EightCharInstance = ReturnType<typeof EightChar.fromLunar>;

interface LunarUtilRuntime {
  GAN: string[];
  ZHI: string[];
  getXun(gz: string): string;
  getXunKong(gz: string): string;
}

const LunarUtil = (LunarPkg as unknown as { LunarUtil: LunarUtilRuntime }).LunarUtil;

/**
 * The exact hybrid-lunar contract used in Windows
 * astrostudyui/src/utils/baziLunarLocal.js (absoluteTimeLunar,
 * flipMonthPillar) and beijingTimeShift.js.
 */
const BEIJING_YEAR_MONTH = [
  "getYearInGanZhiExact", "getYearGanExact", "getYearZhiExact",
  "getYearGanIndexExact", "getYearZhiIndexExact", "getYearXunExact", "getYearXunKongExact",
  "getMonthInGanZhiExact", "getMonthGanExact", "getMonthZhiExact",
  "getMonthGanIndexExact", "getMonthZhiIndexExact", "getMonthXunExact", "getMonthXunKongExact",
  "getJieQiTable",
  "getYearInGanZhiByLiChun", "getYearGanByLiChun", "getYearZhiByLiChun",
  "getYearGanIndexByLiChun", "getYearZhiIndexByLiChun", "getYearShengXiaoByLiChun",
] as const;

const RELOCATED_JIEQI = [
  "getPrevJie", "getNextJie", "getPrevJieQi", "getNextJieQi", "getPrevQi", "getNextQi",
] as const;

type LunarDynamic = LunarInstance & Record<string, unknown>;

export interface BaziAbsoluteTimeParams {
  zone?: unknown;
  southMonth?: unknown;
  lat?: unknown;
  gpsLat?: unknown;
}

export function shiftBaziSolarMinutes(solar: SolarInstance, minutes: number): SolarInstance {
  let secs = solar.getHour() * 3600 + solar.getMinute() * 60 + solar.getSecond() + minutes * 60;
  const days = Math.floor(secs / 86400);
  secs -= days * 86400;
  const date = days === 0 ? solar : solar.next(days);
  return Solar.fromYmdHms(
    date.getYear(),
    date.getMonth(),
    date.getDay(),
    Math.floor(secs / 3600),
    Math.floor((secs % 3600) / 60),
    secs % 60,
  );
}

export function baziBeijingShiftMinutes(zone: unknown): number {
  const h = parseBaziZoneHours(zone);
  return Number.isFinite(h) ? Math.round((8 - h) * 60) : 0;
}

export function isBaziSouthernLatitude(params: BaziAbsoluteTimeParams | null | undefined): boolean {
  const raw = parseBaziLongitude(params?.lat);
  if (raw !== null) return raw < 0;
  const gps = parseBaziLongitude(params?.gpsLat);
  return gps !== null && gps < 0;
}

/** Windows changShengOf 0=火土同, 1=水土同, 2=阳顺阴逆. */
export function baziOriginalGanziPhase(
  dayStem: string,
  branch: string,
  phaseType: unknown,
  fallback: string,
): string {
  const n = Number(phaseType);
  if (!["0", "1"].includes(String(phaseType))) return fallback;
  return getLegacyZhangSheng(dayStem, branch, n === 0 ? 1 : 2) || fallback;
}

/** PC naYinPhase: the element is the terminal character of 纳音 name. */
export function baziOriginalNayinPhase(nayin: string, branch: string): string {
  if (!nayin || !branch) return "";
  const element = nayin.charAt(nayin.length - 1);
  return getLegacyZhangSheng("纳音" + element, branch, 0);
}

/** PC computeMingShenShuFa: two Zi-Ping palaces are computed from the
 * source year stem, solar-month branch, and hour branch (not natal day).
 */
export function baziOriginalShufaPalaces(
  yearGan: string,
  monthZhi: string,
  hourZhi: string,
): { ming: string; shen: string } {
  const stems = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
  const branches = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  const mbi = branches.indexOf(monthZhi);
  const hbi = branches.indexOf(hourZhi);
  const ystem = stems.indexOf(yearGan);
  if (mbi < 0 || hbi < 0 || ystem < 0) return { ming: "", shen: "" };
  const yinStem = ((ystem % 5) * 2 + 2) % 10;
  const mNum = ((mbi - 2 + 12) % 12) + 1;
  const hNum = hbi + 1;
  let mg = 26 - (mNum + hNum);
  if (mg > 12) mg -= 12;
  const mgBranch = (mg + 1) % 12;
  const mgStem = (yinStem + ((mgBranch - 2 + 12) % 12)) % 10;
  let sg = 32 - (mNum + hNum);
  while (sg > 12) sg -= 12;
  while (sg < 1) sg += 12;
  const sgBranch = (sg + 1) % 12;
  const sgStem = (yinStem + ((sgBranch - 2 + 12) % 12)) % 10;
  return { ming: stems[mgStem]! + branches[mgBranch]!, shen: stems[sgStem]! + branches[sgBranch]! };
}

function flipSouthMonth(hybrid: LunarDynamic, base: LunarInstance): void {
  const zhiIdx = (base.getMonthZhiIndexExact() + 6) % 12;
  const monthNum = ((zhiIdx + 10) % 12) + 1;
  const ganIdx = ((hybrid.getYearGanIndexExact() % 5) * 2 + 2 + monthNum - 1) % 10;
  const gan = LunarUtil.GAN[ganIdx + 1]!;
  const zhi = LunarUtil.ZHI[zhiIdx + 1]!;
  const gz = gan + zhi;
  hybrid.getMonthZhiIndexExact = () => zhiIdx;
  hybrid.getMonthGanIndexExact = () => ganIdx;
  hybrid.getMonthZhiExact = () => zhi;
  hybrid.getMonthGanExact = () => gan;
  hybrid.getMonthInGanZhiExact = () => gz;
  hybrid.getMonthXunExact = () => LunarUtil.getXun(gz);
  hybrid.getMonthXunKongExact = () => LunarUtil.getXunKong(gz);
}

export function baziAbsoluteTimeLunar(
  localSolar: SolarInstance,
  params: BaziAbsoluteTimeParams | null | undefined,
): LunarInstance {
  const localLunar = localSolar.getLunar();
  const minutes = baziBeijingShiftMinutes(params?.zone);
  const south = params?.southMonth === "chong" && isBaziSouthernLatitude(params);
  if (!minutes && !south) return localLunar;
  const bjLunar = (minutes ? shiftBaziSolarMinutes(localSolar, minutes).getLunar() : localLunar) as LunarDynamic;
  const hybrid = Object.create(localLunar) as LunarDynamic;
  if (minutes) {
    for (const name of BEIJING_YEAR_MONTH) {
      const method = bjLunar[name];
      if (typeof method === "function") {
        hybrid[name] = function (...args: unknown[]) {
          return (method as (...a: unknown[]) => unknown).apply(bjLunar, args);
        };
      }
    }
    const localTerm = (jie: unknown) => {
      const term = jie && typeof jie === "object" ? (jie as { getSolar?: () => SolarInstance }) : null;
      if (!term || typeof term.getSolar !== "function") return jie;
      const localTime = shiftBaziSolarMinutes(term.getSolar(), -minutes);
      const localView = Object.create(term) as { getSolar: () => SolarInstance };
      localView.getSolar = () => localTime;
      return localView;
    };
    for (const name of RELOCATED_JIEQI) {
      const method = bjLunar[name];
      if (typeof method === "function") {
        hybrid[name] = function (...args: unknown[]) {
          return localTerm((method as (...a: unknown[]) => unknown).apply(bjLunar, args));
        };
      }
    }
  }
  if (south) flipSouthMonth(hybrid, bjLunar);
  let eightChar: EightCharInstance | null = null;
  hybrid.getEightChar = function () {
    if (!eightChar) eightChar = EightChar.fromLunar(hybrid);
    return eightChar;
  };
  return hybrid;
}
