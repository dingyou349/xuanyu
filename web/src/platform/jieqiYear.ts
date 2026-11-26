import type { SolarTermItem } from "../renderers/fenZhiEngine";
import { createNativeTableCache } from "./nativeTableCache";

export const SOLAR_TERMS_24 = [
  "立春", "雨水", "惊蛰", "春分", "清明", "谷雨",
  "立夏", "小满", "芒种", "夏至", "小暑", "大暑",
  "立秋", "处暑", "白露", "秋分", "寒露", "霜降",
  "立冬", "小雪", "大雪", "冬至", "小寒", "大寒",
];

type ReferencePillar = { ganzi: string; naying: string };
type ReferenceTerm = {
  jieqi: string;
  ord: number;
  time: string;
  bazi?: { fourColumns?: Record<"year" | "month" | "day" | "time", ReferencePillar> };
};
export type JieqiPlace = { latitude: number; longitude: number; zone: string };
type JieqiYearRequest = { year: number; zone: string; lat: string; lon: string; ad: 1 | -1; timeAlg: 0 };

function decodeYear(value: unknown): SolarTermItem[] {
  const rows = (value as { jieqi24?: ReferenceTerm[] } | null)?.jieqi24;
  if (!Array.isArray(rows) || rows.length !== 24 ||
      new Set(rows.map((row) => row?.ord)).size !== 24 ||
      new Set(rows.map((row) => row?.jieqi)).size !== 24) {
    throw Error("本地二十四节气数据不完整");
  }
  return rows.map((row) => {
    const columns = row?.bazi?.fourColumns;
    if (!SOLAR_TERMS_24.includes(row?.jieqi) || !Number.isInteger(row.ord) || !SOLAR_TERMS_24[row.ord] ||
        !/^-?\d{2,5}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(row.time) ||
        !columns || ![columns.year, columns.month, columns.day, columns.time].every((pillar) =>
          /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(pillar?.ganzi) &&
          typeof pillar.naying === "string" && pillar.naying.trim().length > 0
        )) {
      throw Error("本地节气交节时刻或四柱纳音不完整");
    }
    return {
      jieqi: row.jieqi,
      time: row.time,
      // The reference ord begins at the northern 立春 even when names are swapped in the south.
      solarLongitude: (315 + row.ord * 15) % 360,
      yearGanZhi: columns.year.ganzi,
      yearNaYin: columns.year.naying,
      monthGanZhi: columns.month.ganzi,
      monthNaYin: columns.month.naying,
      dayGanZhi: columns.day.ganzi,
      dayNaYin: columns.day.naying,
      hourGanZhi: columns.time.ganzi,
      hourNaYin: columns.time.naying,
    };
  });
}

const store = createNativeTableCache<JieqiYearRequest, SolarTermItem[]>(
  "jieqi/year", (request) => JSON.stringify(request), decodeYear,
);

export function loadJieqiYear(year: number, place: JieqiPlace) {
  return store.load({
    year, zone: place.zone, lat: String(place.latitude), lon: String(place.longitude), ad: year < 0 ? -1 : 1, timeAlg: 0,
  });
}

export const clearJieqiYearCache = store.clear;
