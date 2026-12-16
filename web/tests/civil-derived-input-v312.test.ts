import { describe, expect, it, vi } from "vitest";
import { buildVerifiedAstroRadix } from "../src/renderers/astro/astroOriginalRadixParams";
import { primaryNatalKey } from "../src/direction/primaryEventSelection";
import { partnerToOriginalParams, timeSpaceInput } from "../src/platform/relative/relativeMobile";
import { electionChartParams, natalParamsOf, fetchElectionPdHits } from "../src/platform/election/electionNative";
import { buildTaiyiNongli } from "../src/platform/taiyi/compute";
import { garbhaDeliveryDate, varaLordOf, vimshottariFromMoon } from "../src/platform/mundane/vedicMundane.js";
import moment from "../src/platform/election/adapters/momentCompat.js";
import { civilInputDateToSlash, civilInputDateKey, civilInputMomentWallMs, formatCivilMomentWallMs } from "../src/platform/calendar/civilCalendar";
import { buildPersianHits } from "../src/direction/persianSymbolicOriginal";
import { natalChart, originalTriplicity } from "../src/direction/astroClassicalTimeLordsOriginal";
import { originalPlanetaryAges, originalProfection } from "../src/direction/astroClassicalDerivedOriginal";
vi.mock("../src/platform/tauriBridge", () => ({
  invokeUniversalBackendRpc: vi.fn(async () => ({ pdlist: [[0, "Sun", "Moon", "Z", "-0044-03-15 12:00:00"]] })),
}));

const birth = { date: "-0044-03-15", time: "12:00:00", zone: "+00:00", latitude: 0, longitude: 0 };
const chart = { params: { ...birth, lat: 0, lon: 0, hsys: 0, zodiacal: 0 }, result: { chart: { objects: [] } } };

describe("v3.12 历史日期进入派生请求时不丢纪年负号", () => {
  it("共享分隔符转换支持有符号补零及 PC 不补零，现代输入保持格式", () => {
    for (const [input, output] of [["-0044-03-15", "-0044/03/15"], ["-44-3-15", "-44/3/15"], ["2026-10-29", "2026/10/29"], ["-10001-01-01", "-10001/01/01"], ["-0044/03/15", "-0044/03/15"]]) {
      expect(civilInputDateToSlash(input)).toBe(output);
    }
    expect(civilInputDateKey("2026-10-29")).toBe("2026/10/29");
    expect(formatCivilMomentWallMs(civilInputMomentWallMs("-44/3/15 12:34:56"))).toBe("-0044-03-15 12:34:56");
  });
  it("真实本命转原版派生参数仍是前44年", () => {
    const result = buildVerifiedAstroRadix(chart);
    expect(result.hasBirth).toBe(true);
    expect(result.params.date).toBe("-0044/03/15");
  });
  it("PC 未补零与移动端补零表示同一天，但 CE 与 BCE 不同", () => {
    expect(buildVerifiedAstroRadix(chart, { date: "-44/3/15" }).hasBirth).toBe(true);
    expect(buildVerifiedAstroRadix(chart, { date: "0044/03/15" }).hasBirth).toBe(false);
    expect(primaryNatalKey({ ...chart.params, date: "-44/3/15" })).toBe(primaryNatalKey(chart.params));
    expect(primaryNatalKey({ ...chart.params, date: "44/3/15" })).not.toBe(primaryNatalKey(chart.params));
  });
  it("合盘原始参数与时空中点不把 BCE 改为正年", () => {
    expect(partnerToOriginalParams(birth).date).toBe("-0044/03/15");
    const middle = timeSpaceInput({ a: birth, b: birth });
    expect(middle.date.replace(/^-(0+)/, "-")).toBe("-44/03/15");
    expect(middle.time).toBe("12:00");
  });
  it("择日出生盘和目标盘传递 BCE 日期与 ad", () => {
    expect(natalParamsOf({ params: chart.params })).toMatchObject({ date: "-0044/03/15", ad: -1 });
    expect(electionChartParams(birth.date, birth.time, { zone: birth.zone, lat: 0, lon: 0 }))
      .toMatchObject({ date: "-0044/03/15", ad: -1 });
  });
  it("择日主限命中比较保留 BCE 日期的完整日号", async () => {
    expect(await fetchElectionPdHits({ date: "-0044/03/15", time: "12:00:00" }, "-0044-03-15"))
      .toEqual([{ promissor: "Sun", significator: "Moon", method: "Z", date: "-0044-03-15", deltaDays: 0 }]);
  });
  it("太乙离线回退保留现有正年支持域，非法与 BCE 日期不伪装为现代日期", () => {
    for (const date of ["-0044-03-15", "0000-01-01", "1582-10-10", "1900-02-29", "2000-01-01x"]) {
      expect(buildTaiyiNongli(date, "12:00:00")).toBeNull();
    }
    expect(buildTaiyiNongli("2026/10/29", "12:00:00")).toEqual(buildTaiyiNongli("2026-10-29", "12:00:00"));
  });
  it("世俗日期算法的 BCE 星期与跨纪元/改历回写保持历史纪年", () => {
    expect(varaLordOf("-0044-03-15 12:00:00")).toBe("mercury");
    expect(garbhaDeliveryDate("-0001-12-31")).toBe("0001-07-14");
    expect(garbhaDeliveryDate("1582-10-04")).toBe("1583-04-27");
    expect(vimshottariFromMoon(0, "-0044-03-15", 365.2425).periods[0].fromYear).toBe(-44);
  });
  it("择日候选推进与求根跨纪元及改历不产生年0或缺失日期", () => {
    expect(moment("-0001-12-31 12:00:00").add(1, "days").format("YYYY-MM-DD HH:mm:ss")).toBe("0001-01-01 12:00:00");
    expect(moment("1582-10-04 12:00:00").add(1, "days").format("YYYY-MM-DD HH:mm:ss")).toBe("1582-10-15 12:00:00");
  });
  it("古典时主与波斯应期使用完整 BCE 出生日期", () => {
    const source = { ...chart, result: { chart: { isDiurnal: true, objects: [{ id: "Sun", lon: 0 }, { id: "Moon", lon: 1 }] } } };
    expect(natalChart(source)?.birthDay).toBe(civilInputMomentWallMs("-0044-03-15 12:00:00"));
    expect(originalTriplicity(source)?.periods[0].fromDate).toBe("-0044-03-15");
    const hit = buildPersianHits(source, { rateKey: "persian", maxYears: 2, direction: "direct" })
      .find(row => row.promittor === "Sun" && row.significator === "Moon" && row.aspect === 0);
    expect(hit?.date).toBe("-0043-03-15");
    expect(originalPlanetaryAges(source, new Date(civilInputMomentWallMs("-0043-03-15 12:00:00"))))
      .toMatchObject({ curAge: 1 });
    const withAsc = { ...source, result: { chart: { ...source.result.chart, angles: [{ id: "Asc", lon: 0 }] } } };
    expect(originalProfection(withAsc, "-0043-03-15")).not.toBeNull();
  });
});
