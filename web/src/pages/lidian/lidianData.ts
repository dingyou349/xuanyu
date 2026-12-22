import { Solar } from "lunar-javascript";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import { donggongDay } from "../../platform/calendar/tongshu/donggong.js";
import { SOLAR_TERMS, type SolarTermDef } from "../../design/solarTerms";
import type { DonggongDayData, HuangliDayData } from "./lidianHuangliTypes";

export {
  excerptBySentence,
  getLidianArchiveStats,
  getLidianCelestials,
  getLidianStories,
  getLidianTechniques,
  loadLidianCoreData,
  type LidianArchiveStats,
  type LidianCelestialPick,
  type LidianStoryPick,
  type LidianTechniquePick,
} from "./lidianArchiveData";

export interface YearSolarTermEntry {
  term: SolarTermDef;
  ymd: string;
  monthDay: string;
  timeText: string;
  fullText: string;
}

export type AuspiciousPurposeId = "all" | "marry" | "move" | "open" | "wealth" | "travel" | "build" | "pray";

export interface AuspiciousPurposeDef {
  id: AuspiciousPurposeId;
  label: string;
  keywords: readonly string[];
}

export const AUSPICIOUS_PURPOSES: readonly AuspiciousPurposeDef[] = [
  { id: "all", label: "全部", keywords: [] },
  { id: "marry", label: "嫁娶", keywords: ["嫁娶", "订盟", "纳采"] },
  { id: "move", label: "搬家入宅", keywords: ["入宅", "移徙", "安床"] },
  { id: "open", label: "开市", keywords: ["开市", "开业"] },
  { id: "wealth", label: "签约纳财", keywords: ["立券", "交易", "纳财"] },
  { id: "travel", label: "出行", keywords: ["出行", "远行"] },
  { id: "build", label: "动土修造", keywords: ["动土", "修造", "起基"] },
  { id: "pray", label: "祈福会友", keywords: ["祈福", "会亲友", "斋醮"] },
];

export interface UpcomingAuspiciousDay {
  ymd: string;
  shortDate: string;
  week: string;
  lunarText: string;
  dayGZ: string;
  jianchu: string;
  huangdao: string;
  xiu: string;
  sanxing: string | null;
  yiTop: string[];
  yiAll: string[];
  reason: string;
  score: number;
}

export function formatCivilYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function shiftLocalDate(base: Date, deltaDays: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays, base.getHours(), 0, 0);
}

/** 根据公历小时返回对应地支索引（0=子 .. 11=亥）。 */
export function hourToShichenIndex(hour: number): number {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h === 23 || h === 0) return 0;
  return Math.floor((h + 1) / 2);
}

/** 根据时辰时间段字符串（如 "09:00-10:59"）取中点小时数。 */
export function shichenRangeToHour(range: string): number {
  const match = /^(\d{1,2}):/.exec(range.trim());
  if (!match) return 12;
  const start = Number(match[1]);
  return Number.isInteger(start) && start >= 0 && start <= 23 ? start : 12;
}

const yearScheduleCache = new Map<number, YearSolarTermEntry[]>();

/**
 * 使用 lunar-javascript 实算指定公历年份全部 24 节气的精确交节时刻。
 * 合并年初与年中两张节气表，确保小寒、大寒与次年跨界节气均落在 `year` 年内。
 */
export function getYearSolarTermSchedule(year: number): YearSolarTermEntry[] {
  const cached = yearScheduleCache.get(year);
  if (cached) return cached;

  const exactByTerm = new Map<string, { ymd: string; timeText: string; fullText: string }>();
  const sampleDates = [
    Solar.fromYmd(year, 1, 15),
    Solar.fromYmd(year, 6, 15),
    Solar.fromYmd(year, 12, 15),
  ];

  for (const sample of sampleDates) {
    try {
      const table = sample.getLunar().getJieQiTable() as Record<string, {
        getYear(): number;
        toYmd(): string;
        toYmdHms(): string;
      }>;
      for (const [rawKey, solarObj] of Object.entries(table)) {
        if (!solarObj || typeof solarObj.getYear !== "function") continue;
        if (solarObj.getYear() !== year) continue;
        const normalizedKey = rawKey === "冬至" || rawKey === "DONG_ZHI" ? "冬至"
          : rawKey === "小寒" || rawKey === "XIAO_HAN" ? "小寒"
          : rawKey === "大寒" || rawKey === "DA_HAN" ? "大寒"
          : rawKey;
        const ymd = solarObj.toYmd();
        const fullText = solarObj.toYmdHms();
        const timeText = fullText.split(" ")[1] || "";
        if (!exactByTerm.has(normalizedKey)) {
          exactByTerm.set(normalizedKey, { ymd, timeText, fullText });
        }
      }
    } catch {
      // 忽略单点异常，继续尝试其他采样点
    }
  }

  const list: YearSolarTermEntry[] = SOLAR_TERMS.map((term) => {
    const hit = exactByTerm.get(term.name);
    const ymd = hit?.ymd || "";
    const monthDay = ymd ? `${Number(ymd.slice(5, 7))}月${Number(ymd.slice(8, 10))}日` : "—";
    return {
      term,
      ymd,
      monthDay,
      timeText: hit?.timeText || "",
      fullText: hit?.fullText || "",
    };
  });

  if (yearScheduleCache.size > 16) yearScheduleCache.clear();
  yearScheduleCache.set(year, list);
  return list;
}

const upcomingDaysCache = new Map<string, UpcomingAuspiciousDay[]>();
const upcomingDaysPending = new Map<string, Promise<UpcomingAuspiciousDay[]>>();

function evaluateUpcomingDay(anchor: Date, offset: number): UpcomingAuspiciousDay | null {
  const dt = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + offset, 12, 0, 0);
  const y = dt.getFullYear();
  const m = dt.getMonth() + 1;
  const d = dt.getDate();
  try {
    const hd = buildHuangliDay(y, m, d, 12) as HuangliDayData;
    const dg = donggongDay({ y, m, d }) as DonggongDayData;
    let score = 0;
    const tags: string[] = [];

    const isYellow = hd.tianshen?.type === "黄道" || hd.huanghei?.dao === "黄道";
    if (isYellow) {
      score += 3;
      tags.push("黄道值日");
    }
    if (hd.jianchu?.jx === "good") {
      score += 3;
      tags.push(`建除「${hd.jianchu.name}」吉`);
    } else if (hd.jianchu?.jx === "bad") {
      score -= 2;
    }
    if (hd.xiu?.jx === "good") {
      score += 1;
    }
    if (dg?.jinshen?.hit) {
      score -= 6;
    } else if (dg?.sanxing) {
      score += 3;
      tags.push(`董公${dg.sanxing}`);
    } else if (dg?.verdict?.level === "good") {
      score += 2;
      tags.push("董公吉日");
    }
    const yiList: string[] = Array.isArray(hd.yi) ? hd.yi : [];
    if (yiList.length >= 4 && !yiList.includes("诸事不宜")) {
      score += 1;
    }

    if (score >= 4 && !dg?.jinshen?.hit) {
      const lunarShort = `${hd.lunar?.monthCn || ""}月${hd.lunar?.dayCn || ""}`;
      return {
        ymd: hd.solar.ymd,
        shortDate: `${m}月${d}日`,
        week: hd.solar.week || "",
        lunarText: lunarShort,
        dayGZ: hd.lunar?.dayGZ || "",
        jianchu: hd.jianchu?.name || "",
        huangdao: hd.tianshen?.name || hd.huanghei?.shen || "",
        xiu: hd.xiu?.name || "",
        sanxing: dg?.sanxing || null,
        yiTop: yiList.slice(0, 4),
        yiAll: yiList,
        reason: tags.slice(0, 3).join(" · ") || "通书平和宜用",
        score,
      };
    }
  } catch {
    // 跳过异常日
  }
  return null;
}

function storeUpcomingCache(key: string, result: UpcomingAuspiciousDay[]): UpcomingAuspiciousDay[] {
  if (upcomingDaysCache.size > 24) upcomingDaysCache.clear();
  upcomingDaysCache.set(key, result);
  return result;
}

/**
 * 扫描未来 spanDays 天（含当日），筛选并返回最多 6 个近期通书吉日（命中缓存时 O(1) 返回）。
 */
export function getUpcomingAuspiciousDays(anchor: Date, spanDays = 14): UpcomingAuspiciousDay[] {
  const key = `${formatCivilYmd(anchor)}:${spanDays}`;
  const cached = upcomingDaysCache.get(key);
  if (cached) return cached;

  const candidates: UpcomingAuspiciousDay[] = [];
  for (let offset = 0; offset < spanDays; offset++) {
    const hit = evaluateUpcomingDay(anchor, offset);
    if (hit) candidates.push(hit);
  }
  return storeUpcomingCache(key, candidates.slice(0, 6));
}

/**
 * 按常见生活诉求（嫁娶 / 搬家入宅 / 开市 / 出行 / 动土）实算筛选未来吉日。
 * 选择具体事项时自动扩大至 30 日窗口，确保给出真实可参考的吉辰。
 */
export function getUpcomingAuspiciousDaysByPurpose(
  anchor: Date,
  purpose: AuspiciousPurposeId,
  spanDays = purpose === "all" ? 14 : 30,
): UpcomingAuspiciousDay[] {
  if (purpose === "all") return getUpcomingAuspiciousDays(anchor, spanDays);
  const spec = AUSPICIOUS_PURPOSES.find((item) => item.id === purpose);
  if (!spec || spec.keywords.length === 0) return getUpcomingAuspiciousDays(anchor, spanDays);

  const key = `${formatCivilYmd(anchor)}:${spanDays}:${purpose}`;
  const cached = upcomingDaysCache.get(key);
  if (cached) return cached;

  const candidates: UpcomingAuspiciousDay[] = [];
  for (let offset = 0; offset < spanDays; offset++) {
    const hit = evaluateUpcomingDay(anchor, offset);
    if (!hit) continue;
    const matched = hit.yiAll.filter((yi) => spec.keywords.some((kw) => yi.includes(kw)));
    if (matched.length > 0) {
      const rest = hit.yiAll.filter((yi) => !matched.includes(yi));
      candidates.push({
        ...hit,
        yiTop: [...matched, ...rest].slice(0, 4),
      });
      if (candidates.length >= 6) break;
    }
  }
  return storeUpcomingCache(key, candidates);
}

/**
 * 分片异步扫描未来 spanDays 天吉日，避免阻塞 `#lidian` 首屏渲染帧。
 */
export function prepareUpcomingAuspiciousDays(anchor: Date, spanDays = 14): Promise<UpcomingAuspiciousDay[]> {
  const key = `${formatCivilYmd(anchor)}:${spanDays}`;
  const cached = upcomingDaysCache.get(key);
  if (cached) return Promise.resolve(cached);

  const existing = upcomingDaysPending.get(key);
  if (existing) return existing;

  const promise = (async () => {
    const candidates: UpcomingAuspiciousDay[] = [];
    const batchSize = 3;
    for (let offset = 0; offset < spanDays; offset++) {
      const hit = evaluateUpcomingDay(anchor, offset);
      if (hit) {
        candidates.push(hit);
        if (candidates.length >= 6) break;
      }
      if ((offset + 1) % batchSize === 0 && offset + 1 < spanDays) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }
    upcomingDaysPending.delete(key);
    return storeUpcomingCache(key, candidates.slice(0, 6));
  })();

  upcomingDaysPending.set(key, promise);
  return promise;
}
