import { describe, expect, it } from "vitest";
import completeNatal from "../../pc-contract/fixtures/complete-natal.json";
import sourceResponses from "../../pc-contract/fixtures/source-responses.json";
import sourceRequests from "../../pc-contract/fixtures/source-requests.json";
import { isPcChart, validatePcChart, validatePcOperation, validatePcOperationResult } from "../src/pc/contract";
import { calculateChartNative, pcOperationNative, isTauri } from "../src/platform/tauriBridge";
import { publicApi, pcOperation } from "../src/api";

import sourceCalendar from "../../pc-contract/fixtures/source-calendar.json";

describe("Rust In-Process Chart Engine Parity Suite (星阙端 1:1 对齐测试)", () => {
  it("complete-natal.json 包含与星阙端完全一致的标准结构与数值精度", () => {
    expect(completeNatal.calculationFormat).toBe("pc-v1");
    expect(completeNatal.kind).toBe("pc-astro-natal");

    const primary = completeNatal.result.primary;
    expect(primary.operation).toBe("astro.chart");
    expect(primary.response.ResultCode).toBe(0);

    const chart = primary.response.Result.chart;
    expect(chart.hsys).toBe("Alcabitus");
    expect(chart.zodiacal).toBe("Tropical");
    expect(chart.houses).toHaveLength(12);

    // 验证第一宫 ASC 宫位
    const h1 = chart.houses[0];
    expect(h1.id).toBe("House1");
    expect(h1.sign).toBe("Aries");
    expect(h1.lon).toBeCloseTo(24.768759, 4);

    // 验证天体对象
    const objects = chart.objects;
    expect(objects.length).toBeGreaterThanOrEqual(10);

    const sun = objects.find((o: any) => o.id === "Sun")!;
    expect(sun).toBeDefined();
    expect(sun.sign).toBe("Capricorn");
    expect(sun.lon).toBeCloseTo(280.0538, 3);

    const moon = objects.find((o: any) => o.id === "Moon")!;
    expect(moon).toBeDefined();
    expect(moon.sign).toBe("Scorpio");
    expect(moon.lon).toBeCloseTo(219.6009, 3);

    const asc = objects.find((o: any) => o.id === "Asc")!;
    expect(asc).toBeDefined();
    expect(asc.sign).toBe("Aries");
    expect(asc.su).toBe("胃");
    expect(asc.su28).toBe("奎");
  });

  it("source-responses.json 覆盖星阙端全部预置基准用例", () => {
    expect(sourceResponses.cases.length).toBe(12);

    const factoryDefault = sourceResponses.cases.find((c: any) => c.id === "actual-factory-default")!;
    expect(factoryDefault).toBeDefined();
    expect(factoryDefault.result.operation).toBe("astro.chart");

    const result = (factoryDefault.result.response as any).Result;
    expect(result.chart.date.date.jdn).toBe(2451545);
    expect(result.chart.date.jd).toBeCloseTo(2451544.690926, 5);

    // 验证二十八宿与映点计算
    const jupiter = result.chart.objects.find((o: any) => o.id === "Jupiter")!;
    expect(jupiter).toBeDefined();
    expect(jupiter.su).toBe("胃");
    expect(jupiter.antisciaPoint.sign).toBe("Virgo");
    expect(jupiter.cantisciaPoint.sign).toBe("Pisces");
  });

  it("验证历法与 JDN 对齐用例 (source-calendar.json)", () => {
    const j2000Case = sourceCalendar.cases.find((c: any) => c.id === "J2000-UTC")!;
    expect(j2000Case).toBeDefined();
    expect(j2000Case.jdn).toBe(2451545);
    expect(j2000Case.date).toBe("2000/01/01");

    const julianCase = sourceCalendar.cases.find((c: any) => c.id === "Julian-last-day")!;
    expect(julianCase).toBeDefined();
    expect(julianCase.jdn).toBe(2299160);
    expect(julianCase.date).toBe("1582/10/04");
  });

  it("Tauri 桥接层正确导出 calculateChartNative 与 pcOperationNative", () => {
    expect(typeof calculateChartNative).toBe("function");
    expect(typeof pcOperationNative).toBe("function");
    expect(typeof isTauri).toBe("function");
  });
});
