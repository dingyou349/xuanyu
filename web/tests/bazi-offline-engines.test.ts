import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { computeBazi } from "../src/platform/offlineCalculationEngine";
import {
  adjustBaziSolarParts,
  makeBaziUtcDate,
  parseBaziCivilTime,
  parseBaziDisplayDate,
  parseBaziLongitude,
  parseBaziZoneHours,
} from "../src/platform/baziOfflineCivilOriginal";

const oracle = JSON.parse(
  readFileSync(resolve(process.cwd(), "src-tauri/test-data/bazi-ui-current-source-oracle.json"), "utf8"),
);

function oracleNode(index: number, cache = new Map<number, any>()): any {
  if (cache.has(index)) return cache.get(index);
  const n = oracle.nodes[index];
  if (Object.prototype.hasOwnProperty.call(n, "atom")) return n.atom;
  const v: any = n.array ? [] : {};
  cache.set(index, v);
  if (n.array) for (const i of n.array) v.push(oracleNode(i, cache));
  else for (const [key, i] of n.object) v[key] = oracleNode(i, cache);
  return v;
}

describe("八字 Web 离线备用引擎：原版民用时、零点及历史纪年", () => {
  it("00:00、00:30 不再被读取为12时，缺省时间依Windows为午夜", () => {
    expect(parseBaziCivilTime({ date: "2026-10-13", time: "00:30:20" })).toMatchObject({ hour: 0, minute: 30, second: 20 });
    expect(parseBaziCivilTime({ date: "2026-10-13" }).hour).toBe(0);
    const r = computeBazi({ date: "2026-10-13", time: "00:30:20", zone: "+08:00", timeAlg: 1, gender: 1 });
    expect(r.bazi.nongli.clockTime).toBe("2026-10-13 00:30:20");
    expect(r.fourColumns.time.branch.cell).toBe("子");
  });

  it("全年份显示年安全读取、AD 1-99按原字面年代处理，不可偷偷映射到1900年", () => {
    expect(parseBaziDisplayDate("-7040-07-19")).toEqual({ year: -7040, month: 7, day: 19 });
    expect(parseBaziDisplayDate("16799/07/19")).toEqual({ year: 16799, month: 7, day: 19 });
    const early = parseBaziCivilTime({ date: "0001-03-21", time: "23:44:12" });
    expect(makeBaziUtcDate(early).getUTCFullYear()).toBe(1);
    expect(makeBaziUtcDate(early).getUTCMinutes()).toBe(44);
    const fallback = computeBazi({ date: "0009-03-21", time: "00:00:00", timeAlg: 3, lon: 120, zone: "+08:00" });
    expect(/^0*9-03-21 00:00:00$/.test(fallback.bazi.nongli.clockTime)).toBe(true);
    expect(() => computeBazi({ date: "-0044-03-15", time: "12:00:00" })).toThrow(/公元 1~9999/);
    expect(() => computeBazi({ date: "10000-03-15", time: "12:00:00" })).toThrow(/公元 1~9999/);
    expect(() => parseBaziCivilTime({ date: "1500-02-29" })).not.toThrow();
    expect(() => parseBaziCivilTime({ date: "2000-02-30" })).toThrow(/civil date/);
    expect(() => parseBaziCivilTime({ date: "2001-02-29" })).toThrow(/civil date/);
    expect(() => parseBaziCivilTime({ date: "2026-10-13", time: "24:01:00" })).toThrow(/wrong hour 24/);
  });

  it("经度零点、空经度、gpsLon 回退及 UTC±0 的星阙真实输入语义", () => {
    expect(parseBaziLongitude(0)).toBe(0);
    expect(parseBaziLongitude("0")).toBe(0);
    expect(parseBaziLongitude("118e27")).toBe(118.45);
    expect(parseBaziLongitude("74w30")).toBe(-74.5);
    expect(parseBaziLongitude(undefined)).toBeNull();
    expect(parseBaziLongitude("bad")).toBeNull();
    expect(parseBaziZoneHours("+00:00")).toBe(0);
    expect(parseBaziZoneHours("-07:30")).toBe(-7.5);
    const input = parseBaziCivilTime({ date: "2026-10-13", time: "23:55:00" });
    expect(adjustBaziSolarParts(input, { timeAlg: 0, zone: "+08:00" }, () => 25)).toEqual(input);
    expect(adjustBaziSolarParts(input, { timeAlg: 3, zone: "+08:00", gpsLon: 120 }, () => 25)).toEqual(input);
    const west = adjustBaziSolarParts(input, { timeAlg: 3, zone: "+08:00", lon: 0 }, () => 0);
    expect(west.day).toBe(13);
    expect(west.hour).toBe(15);
    expect(west.minute).toBe(55);
  });

  it("四种时刻算法×两日柱×两时干选项，16组独立Windows金标四柱核销", () => {
    const cases = oracle.cases.filter(
      (c: any) =>
        c.expectedRef !== undefined &&
        [0, 1, 2, 3].includes(c.params?.timeAlg) &&
        c.params?.date === "1990-05-18" &&
        typeof c.params?.after23NewDay === "number" &&
        typeof c.params?.lateZiHourUseNextDay === "number",
    );
    const chosen = new Map<string, any>();
    for (const c of cases) {
      const key = `${c.params.timeAlg}-${c.params.after23NewDay}-${c.params.lateZiHourUseNextDay}`;
      if (!chosen.has(key)) chosen.set(key, c);
    }
    expect(chosen.size).toBe(16);
    for (const [key, c] of chosen) {
      const expected = oracleNode(c.expectedRef).bazi.fourColumns;
      const actual = computeBazi(c.params).bazi.fourColumns;
      for (const p of ["year", "month", "day", "time"]) {
        expect(actual[p].ganzi, `${key} ${p}`).toBe(expected[p].ganzi);
      }
    }
  });

  it("性别大运方向来自输入而非恒男性，固定格局与用神不得瞎编", () => {
    const input = { date: "1990-05-18", time: "12:30:00", zone: "+08:00", timeAlg: 1 };
    const male = computeBazi({ ...input, gender: 1 });
    const female = computeBazi({ ...input, gender: 0 });
    expect(male.bazi.gender).toBe("Male");
    expect(female.bazi.gender).toBe("Female");
    expect(male.bazi.direction[0]?.mainDirect.ganzi).not.toBe(female.bazi.direction[0]?.mainDirect.ganzi);
    expect(male.usefulGod).not.toBe("木");
    expect(male.seasonStrength).toBe(male.wuxingStat?.dayMaster?.verdict || "");
  });
});

describe("Windows 原版全量大运/流年/小运及起运架构", () => {
  const sampleCases = oracle.cases.filter(
    (c: any) => c.expectedRef != null && (c.id === "baseline" || c.id === "south" || c.id.startsWith("option-")),
  );

  function comparePillar(actual: any, expected: any, ctx: string) {
    for (const key of [
      "zhu", "ganzi", "ganZhi", "naying", "nayingPhase", "ganziPhase", "xunEmpty",
      "goodGods", "neutralGods", "badGods", "taisuiGods",
    ]) {
      expect(actual?.[key], `${ctx}.${key}`).toEqual(expected?.[key]);
    }
    for (const key of ["stem", "branch"]) {
      for (const attr of ["cell", "relative", "element", "polar"]) {
        expect(actual?.[key]?.[attr], `${ctx}.${key}.${attr}`).toEqual(expected?.[key]?.[attr]);
      }
    }
    expect(actual?.stemInBranch, `${ctx}.hidden`).toEqual(expected?.stemInBranch);
    for (const key of ["gua64", "huGua", "tongGua", "huGuaUp", "huGuaDown"]) {
      expect(actual?.[key]?.yao, `${ctx}.${key}`).toEqual(expected?.[key]?.yao);
    }
  }

  function compareFlow(c: any, complete: boolean) {
    const source = oracleNode(c.expectedRef).bazi;
    const result = computeBazi(c.params).bazi;
    expect(result.direction.length, `${c.id}.direction.length`).toBe(source.direction.length);
    expect(result.mainDirection.length, `${c.id}.mainDirection.length`).toBe(source.mainDirection.length);
    expect(result.smallDirection.length, `${c.id}.smallDirection.length`).toBe(source.smallDirection.length);
    for (let i = 0; i < source.direction.length; i++) {
      const d = source.direction[i];
      const a = result.direction[i];
      const ctx = `${c.id}.direction[${i}]`;
      for (const key of ["age", "startYear", "endYear"]) expect(a[key], `${ctx}.${key}`).toBe(d[key]);
      comparePillar(a.mainDirect, d.mainDirect, `${ctx}.mainDirect`);
      expect(a.subDirect.length, `${ctx}.subDirect.length`).toBe(d.subDirect.length);
      for (const j of complete ? Array.from({ length: d.subDirect.length }, (_, idx) => idx) : [0, d.subDirect.length - 1]) {
        const yy = d.subDirect[j];
        const actual = a.subDirect[j];
        for (const key of ["year", "age", "index", "starCharger"]) expect(actual[key], `${ctx}.subDirect[${j}].${key}`).toEqual(yy[key]);
        comparePillar(actual, yy, `${ctx}.subDirect[${j}]`);
        expect(actual.flowMonths?.length ?? null, `${ctx}.subDirect[${j}].flowMonths.length`).toEqual(yy.flowMonths?.length ?? null);
        if (complete && yy.flowMonths) {
          for (let m = 0; m < yy.flowMonths.length; m++) {
            const exp = yy.flowMonths[m];
            const got = actual.flowMonths[m];
            for (const key of ["year", "month", "day", "date", "term"]) expect(got[key], `${ctx}.flowMonths[${m}].${key}`).toEqual(exp[key]);
            comparePillar(got, exp, `${ctx}.flowMonths[${m}]`);
          }
        }
      }
    }
    for (let i = 0; i < source.mainDirection.length; i++) {
      const exp = source.mainDirection[i];
      const act = result.mainDirection[i];
      for (const k of ["age", "startYear", "year", "index", "ganzi", "ganzhi"]) expect(act[k], `${c.id}.mainDirection[${i}].${k}`).toEqual(exp[k]);
      if (exp.ganzi) comparePillar(act, exp, `${c.id}.mainDirection[${i}]`);
    }
    for (const i of complete ? Array.from({ length: source.smallDirection.length }, (_, idx) => idx) : [0, 1, source.smallDirection.length - 1]) {
      const exp = source.smallDirection[i];
      const act = result.smallDirection[i];
      for (const k of ["age", "year", "ganzi", "ganzhi"]) expect(act[k], `${c.id}.smallDirection[${i}].${k}`).toEqual(exp[k]);
      comparePillar(act.direct, exp.direct, `${c.id}.smallDirection[${i}].direct`);
      comparePillar(act.yearGanzi, exp.yearGanzi, `${c.id}.smallDirection[${i}].yearGanzi`);
      expect(act.yearGanzi.starCharger, `${c.id}.smallDirection[${i}].star`).toEqual(exp.yearGanzi.starCharger);
    }
  }

  it("基准金标逐个核对所有大运流年、小运96年与当前运的流月", () => {
    compareFlow(sampleCases.find((x: any) => x.id === "baseline"), true);
  }, 120000);

  it("四时间算法×三长生×两性别/流派选项各期首尾/最后小运，原版192组全部核对", () => {
    expect(sampleCases.filter((x: any) => x.id.startsWith("option-")).length).toBe(192);
    for (const c of sampleCases.filter((x: any) => x.id.startsWith("option-"))) compareFlow(c, false);
  }, 120000);

  it("南纬偏时区金标的整运干支和96年流运长度一致", () => {
    compareFlow(sampleCases.find((x: any) => x.id === "south"), true);
  }, 120000);
});

describe("Windows 本命完整农历/紫微晚子时/闰月/节气两时刻/起运精度", () => {
  function compare(c: any) {
    const expected = oracleNode(c.expectedRef).bazi;
    const actual = computeBazi(c.params).bazi;
    expect(actual.nongli, `${c.id}.nongli`).toEqual(expected.nongli);
    expect(actual.directInfo, `${c.id}.directInfo`).toEqual(expected.directInfo);
    expect(actual.directTime, `${c.id}.directTime`).toEqual(expected.directTime);
  }

  it("本命源金标所有农历键和实际真太阳时字段字节对齐", () => {
    compare(oracle.cases.find((c: any) => c.id === "baseline"));
  });

  it("南纬+05:45绝对交节农历年月日和起运精度一致", () => {
    compare(oracle.cases.find((c: any) => c.id === "south"));
  });

  it("192组时间算法×换日×时干及命宫选项全部农历字段对齐", () => {
    const cases = oracle.cases.filter((c: any) => c.id.startsWith("option-") && c.expectedRef != null);
    expect(cases.length).toBe(192);
    for (const c of cases) compare(c);
  }, 120000);

  it("120组源派生设置都不能错误影响农历、节气与起运时刻", () => {
    const cases = oracle.cases.filter((c: any) => c.id.startsWith("derived-") && c.expectedRef != null);
    expect(cases.length).toBe(120);
    for (const c of cases) compare(c);
  }, 120000);

  it("15组公元早期/跨时区历法边界与晚子时农历数字数据", () => {
    const cases = oracle.cases.filter((c: any) => c.id.startsWith("historical-") && c.expectedRef != null);
    expect(cases.length).toBe(15);
    for (const c of cases) compare(c);
  }, 120000);
});
