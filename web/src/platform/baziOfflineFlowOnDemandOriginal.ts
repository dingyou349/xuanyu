/**
 * Source-preserving browser counterpart to the Windows
 * baziLunarLocal.js buildFlowMonthsByYear/buildFlowDays/buildFlowHours and
 * pillarFromGanzi (841-956,658-670). Rust remains the native path.
 */
import * as LunarPkg from "lunar-javascript";
import { Solar } from "lunar-javascript";
import { civilMonthDays } from "./calendar/civilCalendar.js";
import { baziOriginalFlowMonths, type BaziOriginalFlowMonthRow } from "./baziOfflineFlowPeriodsOriginal";
import { baziOriginalNayinPhase } from "./baziOfflineBeijingJieqiSource";
import { baziOriginalPillarGua } from "./baziOfflineGuaOriginal";

interface LunarUtilRuntime {
  SHI_SHEN?: Record<string, string>;
  ZHI_HIDE_GAN?: Record<string, string[]>;
  NAYIN?: Record<string, string>;
  getXunKong?: (ganzi: string) => string;
}

const LunarUtil = (LunarPkg as unknown as { LunarUtil: LunarUtilRuntime }).LunarUtil;

const STEMS = "甲乙丙丁戊己庚辛壬癸";
const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const GAN_ELEMENT: Record<string, string> = {
  甲: "Wood", 乙: "Wood", 丙: "Fire", 丁: "Fire", 戊: "Earth",
  己: "Earth", 庚: "Metal", 辛: "Metal", 壬: "Water", 癸: "Water",
};
const ZHI_ELEMENT: Record<string, string> = {
  子: "Water", 丑: "Earth", 寅: "Wood", 卯: "Wood", 辰: "Earth", 巳: "Fire",
  午: "Fire", 未: "Earth", 申: "Metal", 酉: "Metal", 戌: "Earth", 亥: "Water",
};
const SHORT: Record<string, string> = {
  比肩: "比", 劫财: "劫", 食神: "食", 伤官: "伤", 偏财: "才",
  正财: "财", 七杀: "杀", 正官: "官", 偏印: "枭", 正印: "印", 日主: "日元",
};

const emptyGods = () => ({ goodGods: [] as string[], neutralGods: [] as string[], badGods: [] as string[], taisuiGods: [] as string[] });

const shiShen = (dayStem: string, stem: string) => {
  const rel = LunarUtil.SHI_SHEN?.[`${dayStem}${stem}`] || "";
  return SHORT[rel] || rel;
};

const makeStem = (stem: string, relative: string) => {
  const gua = baziOriginalPillarGua(stem, "子");
  return {
    ...emptyGods(),
    cell: stem,
    element: GAN_ELEMENT[stem] || "",
    polar: STEMS.indexOf(stem) % 2 === 0 ? "Positive" : "Negative",
    relative: relative || "",
    gua: gua.stemGua,
  };
};

export function baziBrowserSourceFlowPillar(ganzi: string, zhu: string, dayGan: string) {
  const stem = ganzi.charAt(0);
  const branch = ganzi.charAt(1);
  if (!STEMS.includes(stem) || !BRANCHES.includes(branch) || ganzi.length !== 2) {
    throw Error("Invalid original Ganzhi for flow pillar");
  }
  const hidden: string[] = LunarUtil.ZHI_HIDE_GAN?.[branch] || [];
  const gua = baziOriginalPillarGua(stem, branch);
  const naying: string = LunarUtil.NAYIN?.[ganzi] || "";
  const relative = (s: string) => shiShen(dayGan, s);
  return {
    ...emptyGods(),
    zhu,
    ganzi,
    ganZhi: ganzi,
    stem: makeStem(stem, relative(stem)),
    branch: {
      ...emptyGods(),
      cell: branch,
      element: ZHI_ELEMENT[branch] || "",
      polar: BRANCHES.indexOf(branch) % 2 === 0 ? "Positive" : "Negative",
      relative: relative(hidden[0] || ""),
      gua: gua.branchGua,
    },
    stemInBranch: hidden.map((s) => makeStem(s, relative(s))),
    naying,
    nayingPhase: baziOriginalNayinPhase(naying, branch),
    ganziPhase: "",
    xunEmpty: LunarUtil.getXunKong?.(ganzi) || "",
    zhiStarGod: { gua: "" },
    gua64: gua.gua64,
    huGua: gua.huGua,
    tongGua: gua.tongGua,
    huGuaUp: gua.huGuaUp,
    huGuaDown: gua.huGuaDown,
  };
}

type SolarInstance = ReturnType<typeof Solar.fromYmd>;

export type BaziFlowPillar = ReturnType<typeof baziBrowserSourceFlowPillar>;
export type BaziFlowMonthRow = BaziOriginalFlowMonthRow<BaziFlowPillar>;
export type BaziFlowDayRow = BaziFlowPillar & {
  year: number;
  month: number | undefined;
  day: number;
  date: string;
  ganzi: string;
  ganzhi: string;
};
export type BaziFlowHourRow = BaziFlowPillar & {
  year: number;
  month: number | undefined;
  day: number | undefined;
  hourIdx: number;
  hour: number;
  ganzi: string;
  ganzhi: string;
};
export type BaziFlowRow = BaziFlowMonthRow | BaziFlowDayRow | BaziFlowHourRow;

export type BaziFlowParams = {
  year: number;
  month?: number;
  day?: number;
  dayGan: string;
  birthParts?: Record<string, number>;
};

export function computeBaziBrowserSourceFlow(kind: "months", params: BaziFlowParams): BaziFlowMonthRow[];
export function computeBaziBrowserSourceFlow(kind: "days", params: BaziFlowParams): BaziFlowDayRow[];
export function computeBaziBrowserSourceFlow(kind: "hours", params: BaziFlowParams): BaziFlowHourRow[];
export function computeBaziBrowserSourceFlow(
  kind: "months" | "days" | "hours",
  params: BaziFlowParams,
): BaziFlowRow[];
export function computeBaziBrowserSourceFlow(
  kind: "months" | "days" | "hours",
  params: BaziFlowParams,
): BaziFlowRow[] {
  const { year, month, day, dayGan } = params;
  if (
    !Number.isInteger(year) || year < 1 || year > 9999
    || dayGan.length !== 1 || !STEMS.includes(dayGan)
    || ((kind === "days" || kind === "hours") && (!Number.isInteger(month) || !month || month < 1 || month > 12))
    || (kind === "hours" && (!Number.isInteger(day) || !day || day < 1 || day > 31))
  ) {
    throw Error("八字流运原始年份、月份或日干不合法");
  }
  const make = (gz: string, zhu: string) => baziBrowserSourceFlowPillar(gz, zhu, dayGan);
  if (kind === "months") {
    const birth = params.birthParts;
    const birthSolar = birth
      && Number.isInteger(birth.year)
      && Number.isInteger(birth.month)
      && Number.isInteger(birth.day)
      ? Solar.fromYmd(birth.year, birth.month, birth.day)
      : null;
    return baziOriginalFlowMonths(year, birthSolar, make);
  }
  if (kind === "days") {
    const monthDays = civilMonthDays(year, month!) as number[];
    const rows: BaziFlowRow[] = [];
    for (const d of monthDays) {
      let solar: SolarInstance;
      try {
        solar = Solar.fromYmd(year, month!, d);
      } catch {
        continue;
      }
      const gz = solar.getLunar().getDayInGanZhi();
      rows.push({ ...make(gz, "日"), year, month, day: d, date: solar.toYmd(), ganzi: gz, ganzhi: gz });
    }
    return rows;
  }
  const result: BaziFlowRow[] = [];
  for (let idx = 0; idx < 12; idx++) {
    const hour = idx * 2;
    let solar: SolarInstance;
    try {
      solar = Solar.fromYmdHms(year, month!, day!, hour, 0, 0);
    } catch {
      break;
    }
    const gz = solar.getLunar().getTimeInGanZhi();
    result.push({ ...make(gz, "时"), year, month, day, hourIdx: idx, hour, ganzi: gz, ganzhi: gz });
  }
  return result;
}
