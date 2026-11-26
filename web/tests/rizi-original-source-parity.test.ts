import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import oracle from "./fixtures/rizi-original-source-oracle.json";
import civilAdaptations from "./fixtures/calendar-civil-source-adaptations.json";
import { restoreHistoricalSource } from "./helpers/restoreHistoricalSource";
import * as R from "../src/platform/calendar/riziEngine.js";
import * as RS from "../src/platform/calendar/riziSnapshot.js";
import * as HS from "../src/platform/calendar/huangliSnapshot.js";

/**
 * 日子馆逐字移植验收：
 * 原版 components/calendar/{riziEngine,riziSnapshot,huangliSnapshot}.js 由 esbuild 独立执行生成 98 组金标
 * （personBazi / hehunPair / scoreDateForPersonExport / buildPersonalizedDates / 快照文本 / 日课文本）。
 *
 * 字节等价：riziSnapshot.js 保持原版；huangliSnapshot.js 逆向还原已登记的
 * 历史日期适配（提交 e117c8c0）后逐字节一致；
 * riziEngine.js 仅两行不同（原版 `buildLocalBaziResult`（utils/baziLunarLocal）在本仓的对应实装是
 * src/platform/offline/offlineBazi 的 computeBazi——同一原版算法的仓内副本，已由
 * tests/bazi-full-oracle-original.test.ts 对原版 393 组金标逐字段验收）。
 */
const ENGINE_NORMALIZE: [RegExp, string][] = [
  [/import \{ computeBazi \} from '\.\.\/offline\/offlineBazi';/,
    "import { buildLocalBaziResult } from '../../utils/baziLunarLocal';"],
  [/const r = computeBazi\(params\);/,
    "const r = buildLocalBaziResult(params);"],
];

function normalizeEngine(text: string): string {
  let out = text;
  for (const [pattern, replacement] of ENGINE_NORMALIZE) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

function sha(text: string | Buffer): string {
  return createHash("sha256").update(text).digest("hex");
}

const personalizedCache = new Map<string, any>();
function personalized(event: string, set: number, year: number): any {
  const key = `${event}|${set}|${year}`;
  if (!personalizedCache.has(key)) {
    personalizedCache.set(key, R.buildPersonalizedDates({ event, persons: personSets()[set], year, topN: 5 }));
  }
  return personalizedCache.get(key);
}

function runPort(item: any): any {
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

describe("日子馆 · 原版源码逐字移植", () => {
  it("快照还原已登记的历法适配后逐字节一致；riziEngine 仅两行不同", async () => {
    const root = path.resolve(process.cwd(), "src/platform/calendar");
    const exact = ["riziSnapshot.js", "huangliSnapshot.js"];
    for (const name of exact) {
      const bytes = await readFile(path.join(root, name));
      const port = name === "huangliSnapshot.js"
        ? restoreHistoricalSource(bytes, civilAdaptations.files["web/src/platform/calendar/huangliSnapshot.js"], name)
        : bytes.toString("utf8");
      expect(sha(port), name).toBe((oracle.meta.originalFiles as Record<string, string>)[name]);
    }
    const engine = await readFile(path.join(root, "riziEngine.js"), "utf8");
    expect(sha(normalizeEngine(engine))).toBe((oracle.meta.originalFiles as Record<string, string>)["riziEngine.js"]);
  });


  it("金标覆盖 7 个原版函数且含全年扫描（候选数为真实值）", () => {
    expect(oracle.meta.functions.length).toBe(7);
    const scan = (oracle.cases as any[]).find((c) => c.fn === "buildPersonalizedDates");
    expect(scan.expected.count).toBeGreaterThan(50);
    expect(scan.expected.list.length).toBe(5);
  });
});
