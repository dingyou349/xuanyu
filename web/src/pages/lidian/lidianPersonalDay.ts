import { Solar } from "lunar-javascript";
import { computePersonalDailyRhythm, type PersonalDailyRhythm } from "../../companion/dailyRhythmEngine";
import { donggongDay } from "../../platform/calendar/tongshu/donggong.js";
import { wutuForDate } from "../../platform/calendar/tongshu/wutu.js";
import { personBazi, scoreDateForPersonExport } from "../../platform/calendar/riziEngine.js";
import { isSampleProfile, type UserProfile } from "../../profile/profileManager";
import { formatCivilYmd, getYearSolarTermSchedule } from "./lidianData";
import type { DonggongDayData, HuangliDayData } from "./lidianHuangliTypes";

export interface WutuDayData {
  y: number;
  m: number;
  d: number;
  dayGZ: string;
  star: string;
  jx: "good" | "bad";
  isSun: boolean;
  isMoon: boolean;
  gong: number;
}

export interface DayTongshuDeep {
  donggong: DonggongDayData | null;
  wutu: WutuDayData | null;
}

export interface PersonalBaziResonance {
  score: number;
  hardBlock: boolean;
  verdict: string;
  tone: "good" | "neutral" | "caution";
  reasons: Array<{ t: "good" | "bad"; text: string }>;
  shengxiao: string;
  dayGZ: string;
}

export interface PersonalDayInsight {
  rhythm: PersonalDailyRhythm;
  bazi: PersonalBaziResonance | null;
}

export interface CountdownNotice {
  kind: "term" | "festival";
  name: string;
  ymd: string;
  monthDay: string;
  daysLeft: number;
  detail?: string;
}

const MAJOR_FESTIVAL_SET = new Set([
  "春节",
  "元宵节",
  "龙头节",
  "清明节",
  "端午节",
  "七夕节",
  "中元节",
  "中秋节",
  "重阳节",
  "冬至",
  "腊八节",
  "除夕",
  "元旦节",
]);

const personBaziCache = new Map<string, ReturnType<typeof personBazi>>();

function cachedPersonBazi(profile: UserProfile) {
  const key = `${profile.id}:${profile.date}:${profile.time}:${profile.longitude}:${profile.zone}:${profile.isDst ? 1 : 0}`;
  const hit = personBaziCache.get(key);
  if (hit) return hit;
  const computed = personBazi({
    date: profile.date,
    time: profile.time || "12:00:00",
    longitude: profile.longitude ?? 120,
    zone: profile.zone || "+08:00",
    isDst: profile.isDst,
  });
  if (personBaziCache.size > 16) personBaziCache.clear();
  personBaziCache.set(key, computed);
  return computed;
}

export function computePersonalDayInsight(
  profile: UserProfile | null,
  date: Date,
  drawOffset = 0,
): PersonalDayInsight {
  const rhythm = computePersonalDailyRhythm(profile, date, drawOffset);
  let bazi: PersonalBaziResonance | null = null;

  if (profile && profile.date && !isSampleProfile(profile)) {
    try {
      const person = cachedPersonBazi(profile);
      const ymd = formatCivilYmd(date);
      const scored = scoreDateForPersonExport(ymd, person, {
        gender: profile.gender === "female" ? 0 : 1,
      });
      if (scored) {
        const tone: PersonalBaziResonance["tone"] = scored.hardBlock || scored.score < 0
          ? "caution"
          : scored.score >= 2
            ? "good"
            : "neutral";
        const verdict = scored.hardBlock
          ? "与本命相冲 · 宜放缓节奏"
          : scored.score >= 2
            ? "生扶契合 · 宜顺势推进"
            : scored.score < 0
              ? "略带羁绊 · 宜稳守留白"
              : "气场平和 · 从容按部推进";
        bazi = {
          score: scored.score,
          hardBlock: Boolean(scored.hardBlock),
          verdict,
          tone,
          reasons: Array.isArray(scored.reasons) ? scored.reasons.slice(0, 3) : [],
          shengxiao: person.shengxiao || "",
          dayGZ: person.dayGZ || "",
        };
      }
    } catch {
      bazi = null;
    }
  }

  return { rhythm, bazi };
}

export function computeDayTongshuDeep(date: Date): DayTongshuDeep {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  let donggong: DonggongDayData | null = null;
  let wutu: WutuDayData | null = null;
  try {
    donggong = donggongDay({ y, m, d }) as DonggongDayData;
  } catch {
    donggong = null;
  }
  try {
    wutu = wutuForDate({ y, m, d }) as WutuDayData | null;
  } catch {
    wutu = null;
  }
  return { donggong, wutu };
}

function diffCalendarDays(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.split("-").map(Number);
  const [ty, tm, td] = toYmd.split("-").map(Number);
  if (!fy || !ty) return 0;
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / 86_400_000);
}

/** 计算距下一个实算节气与下一个主要传统节日的精确天数。 */
export function getUpcomingCountdowns(anchor: Date): {
  nextTerm: CountdownNotice | null;
  nextFestival: CountdownNotice | null;
} {
  const anchorYmd = formatCivilYmd(anchor);
  const year = anchor.getFullYear();

  let nextTerm: CountdownNotice | null = null;
  const candidates = [...getYearSolarTermSchedule(year), ...getYearSolarTermSchedule(year + 1)]
    .filter((entry) => entry.ymd && entry.ymd >= anchorYmd)
    .sort((a, b) => a.ymd.localeCompare(b.ymd));
  const pickedTerm = candidates.find((entry) => entry.ymd > anchorYmd) ?? candidates[0];
  if (pickedTerm) {
    nextTerm = {
      kind: "term",
      name: pickedTerm.term.name,
      ymd: pickedTerm.ymd,
      monthDay: pickedTerm.monthDay,
      daysLeft: Math.max(0, diffCalendarDays(anchorYmd, pickedTerm.ymd)),
      detail: pickedTerm.timeText ? pickedTerm.timeText.slice(0, 5) : undefined,
    };
  }

  let nextFestival: CountdownNotice | null = null;
  try {
    const startSolar = Solar.fromYmd(year, anchor.getMonth() + 1, anchor.getDate());
    for (let offset = 0; offset <= 120; offset++) {
      const s = offset === 0 ? startSolar : startSolar.next(offset);
      const l = s.getLunar();
      const all = [
        ...(l.getFestivals?.() ?? []),
        ...(s.getFestivals?.() ?? []),
      ].filter(Boolean);
      const hit = all.find((name) => MAJOR_FESTIVAL_SET.has(name));
      if (hit) {
        const ymd = s.toYmd();
        nextFestival = {
          kind: "festival",
          name: hit.replace(/节$/, ""),
          ymd,
          monthDay: `${s.getMonth()}月${s.getDay()}日`,
          daysLeft: offset,
        };
        break;
      }
    }
  } catch {
    nextFestival = null;
  }

  return { nextTerm, nextFestival };
}

export function formatDailyAlmanacShareText(params: {
  day: HuangliDayData;
  termName: string;
  pentadLabel: string;
  rhythm: PersonalDailyRhythm;
  maxim: { quote: string; source: string };
}): string {
  const { day, termName, pentadLabel, rhythm, maxim } = params;
  const yi = day.yi.slice(0, 6).join("、") || "诸事温和";
  const ji = day.ji.slice(0, 5).join("、") || "余事勿取";
  return [
    `【玄语历典 · ${day.solar.ymd} 周${day.solar.week}】`,
    `农历 ${day.lunar.text}（${day.lunar.yearGZ}年 ${day.lunar.monthGZ}月 ${day.lunar.dayGZ}日）· ${termName}${pentadLabel}`,
    `建除${day.jianchu?.name ?? ""} · ${day.tianshen?.type || day.huanghei?.dao || ""}${day.tianshen?.name || day.huanghei?.shen || ""}`,
    `宜：${yi}`,
    `忌：${ji}`,
    `今日一签：${rhythm.dailyCard.title} — ${rhythm.dailyCard.plainAdvice}`,
    `「${maxim.quote}」—— ${maxim.source}`,
  ].join("\n");
}
