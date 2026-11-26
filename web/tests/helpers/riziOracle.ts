import oracle from "../fixtures/rizi-original-source-oracle.json";
import * as R from "../../src/platform/calendar/riziEngine.js";
import * as RS from "../../src/platform/calendar/riziSnapshot.js";
import * as HS from "../../src/platform/calendar/huangliSnapshot.js";

const personalizedCache = new Map<string, any>();
function personalized(event: string, set: number, year: number): any {
  const key = `${event}|${set}|${year}`;
  if (!personalizedCache.has(key)) {
    personalizedCache.set(key, R.buildPersonalizedDates({ event, persons: personSets()[set], year, topN: 5 }));
  }
  return personalizedCache.get(key);
}

export function runRiziCase(item: any): any {
  const args = item.args;
  switch (item.fn) {
    case "personBazi": {
      const a = args[0];
      return R.personBazi({
        date: a.date, time: a.time, gender: a.gender,
        after23NewDay: a.after23NewDay === undefined ? 1 : a.after23NewDay,
        lateZiHourUseNextDay: a.lateZiHourUseNextDay === undefined ? 1 : a.lateZiHourUseNextDay,
      });
    }
    case "hehunPair": {
      const births = BIRTHS.map((b) => R.personBazi({ ...b, after23NewDay: 1, lateZiHourUseNextDay: 1 }));
      return R.hehunPair(births[args[0]], births[args[1]]);
    }
    case "scoreDateForPersonExport": {
      const [dateStr, birth, event] = args;
      const bazi = R.personBazi({ ...birth, after23NewDay: 1, lateZiHourUseNextDay: 1 });
      return R.scoreDateForPersonExport(dateStr, bazi, { event, gender: birth.gender });
    }
    case "buildPersonalizedDates": {
      const { event, set, year } = args[0];
      return personalized(event, set, year);
    }
    case "buildPersonalizedDatesShape": {
      const { year, event, set } = args[0];
      const sample = personalized(event, set, year);
      return {
        keys: sample ? Object.keys(sample).sort() : null,
        rowKeys: sample && sample.list[0] ? Object.keys(sample.list[0]).sort() : null,
        personKeys: sample && sample.list[0] && sample.list[0].perPerson[0]
          ? Object.keys(sample.list[0].perPerson[0]).sort() : null,
        count: sample ? sample.count : null,
        label: sample ? sample.label : null,
      };
    }
    case "buildRiziSnapshotText": {
      const { year, event, set, selectedYmd } = args[0];
      const result = personalized(event, set, year);
      return RS.buildRiziSnapshotText({ event, year, persons: personSets()[set], result, selectedYmd });
    }
    case "buildHuangliSnapshotByDate":
      return HS.buildHuangliSnapshotByDate(args[0], args[1], args[2]);
    default:
      throw Error(`缺少原版导出 ${item.fn}`);
  }
}

// 与生成器 BIRTHS 同序（金标 args 只记索引时用于还原原始生辰）。
const BIRTHS = [
  { date: "1990-05-18", time: "23:30:00", gender: 1 },
  { date: "1988-11-28", time: "16:30:25", gender: 0 },
  { date: "1976-02-04", time: "04:01:00", gender: 1 },
  { date: "1965-08-15", time: "00:05:00", gender: 0 },
  { date: "2003-11-28", time: "12:00:00", gender: 1 },
  { date: "1954-06-30", time: "09:15:00", gender: 0 },
  { date: "1979-01-01", time: "22:59:59", gender: 1 },
  { date: "1999-12-31", time: "23:59:59", gender: 0 },
  { date: "2010-03-06", time: "18:45:00", gender: 1 },
  { date: "1949-10-01", time: "15:00:00", gender: 0 },
];

function personSets(): any[] {
  const bazi = BIRTHS.map((b) => R.personBazi({ ...b, after23NewDay: 1, lateZiHourUseNextDay: 1 }));
  return [
    [{ role: "self", name: "甲", gender: 1, bazi: bazi[0] }],
    [
      { role: "self", name: "甲", gender: 1, bazi: bazi[0] },
      { role: "spouse", name: "乙", gender: 0, bazi: bazi[1] },
    ],
    [
      { role: "self", name: "丙", gender: 0, bazi: bazi[3] },
      { role: "spouse", name: "丁", gender: 1, bazi: bazi[4] },
      { role: "family", name: "戊", gender: 1, bazi: bazi[6] },
    ],
    [], // 命主八字全部未取数时的通书基线
  ];
}

export const RIZI_CASES: any[] = oracle.cases as any[];
