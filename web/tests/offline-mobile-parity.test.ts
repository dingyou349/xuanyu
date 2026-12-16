import { describe, expect, it } from "vitest";
import sourceResponses from "../../pc-contract/fixtures/source-responses.json";
import {
  calculateChartOffline,
  pcOperationOffline,
  computeBazi,
  computeZiwei,
  allowedChartsOffline,
  matchFixture,
} from "../src/platform/offlineCalculationEngine";
import { publicApi } from "../src/api";
import { resolveAssetUrl } from "../src/utils/assetPath";

/**
 * 离线引擎契约（严禁造假口径）：
 * - 已录制的星阙官方夹具只按输入精确命中，作为可核对缓存；
 * - 真正移植的引擎（八字 / 紫微 / 奇门）正常计算；
 * - 其余技法一律 fail-closed，不得返回近似或改写夹具冒充计算结果。
 */
describe("Horosa 移动端离线环境契约 (Offline Mobile Parity Suite)", () => {
  it("静态离线资源解析器 resolveAssetUrl 行为正确", () => {
    const p1 = resolveAssetUrl("data/xuanshi/all_figures.json");
    expect(p1).toContain("data/xuanshi/all_figures.json");

    const p2 = resolveAssetUrl("/astrodata/index.html");
    expect(p2).toContain("astrodata/index.html");

    // 远程完整 URL 不受影响
    expect(resolveAssetUrl("https://example.com/a.png")).toBe("https://example.com/a.png");
  });

  it("已录制的星阙官方夹具按输入精确命中 (source-responses.json)", () => {
    const factoryDefault = (sourceResponses as any).cases.find((c: any) => c.id === "actual-factory-default")!;
    expect(factoryDefault).toBeDefined();

    const matched = matchFixture("astro.chart", factoryDefault.result.input);
    expect(matched).toBeDefined();
    const chartData = (matched!.response!.Result as { chart: { date: { date: { jdn: number } }; houses: unknown[]; objects: any[] } }).chart;
    expect(chartData.date.date.jdn).toBe(2451545);
    expect(chartData.houses).toHaveLength(12);

    // 验证 Jupiter 的宿位与映点
    const jupiter = chartData.objects.find((o: any) => o.id === "Jupiter")!;
    expect(jupiter).toBeDefined();
    expect(jupiter.su).toBe("胃");
    expect(jupiter.antisciaPoint.sign).toBe("Virgo");
    expect(jupiter.cantisciaPoint.sign).toBe("Pisces");
  });

  it("离线 PC 契约 calendar.jdn-date 使用真实换算；astro.chart 无录制输入时拒绝近似", () => {
    const jdnRes = pcOperationOffline({
      operation: "calendar.jdn-date",
      params: { jdn: 2451545 },
    });
    expect(jdnRes.operation).toBe("calendar.jdn-date");
    expect((jdnRes.response.Result as { date: string }).date).toBe("2000/01/01");

    // 无同输入录制结果时不得用近似公式冒充本命盘
    expect(() =>
      pcOperationOffline({
        operation: "astro.chart",
        params: {
          date: "1999-09-09",
          time: "09:09:09",
          zone: "+03:00",
          lat: "10n10",
          lon: "10e10",
          hsys: "Alcabitus",
        },
      })
    ).toThrowError(/暂不支持|尚未移植|not yet ported|无已录制的原版结果/i);
  });

  it("八字与紫微斗数离线推算具备完整四柱、十神、纳音与十二宫", () => {
    const bazi = computeBazi({
      date: "2026-05-18",
      time: "12:00:00",
      zone: "+08:00",
    });
    expect(bazi.kind).toBe("bazi");
    expect(bazi.pillars.day.stem).toBe("壬");
    expect(bazi.pillars.day.branch).toBe("辰");
    expect(bazi.pillars.day.nayin).toBe("长流水");
    expect(bazi.pillars.year.tenGod).toBeDefined();

    const ziwei = computeZiwei({
      date: "2026-05-18",
      time: "12:00:00",
      zone: "+08:00",
    });
    expect(ziwei.kind).toBe("ziwei");
    expect(ziwei.palaces).toHaveLength(12);
    expect(ziwei.palaces[0].name).toBe("命宫");
  });

  it("publicApi 在无正式后端时对未移植技法 fail-closed，不做本地近似排盘", async () => {
    await expect(
      publicApi<any>("/charts/calculate", "POST", {
        kind: "astrology",
        name: "Offline-Natal",
        params: {
          date: "2000-01-01",
          time: "12:00:00",
          zone: "+08:00",
          lat: "39n54",
          lon: "116e23",
        },
      })
    ).rejects.toThrowError(/暂不支持|尚未移植|not yet ported|本地计算服务未启动/i);
  });

  it("传统术数未移植技法在离线引擎一律拒绝，不再返回夹具或硬编码盘面", () => {
    for (const kind of ["jinkou", "wangji", "tarot", "fengshui", "fenzhi"]) {
      expect(
        () =>
          calculateChartOffline({
            kind,
            name: `离线-${kind}`,
            params: { date: "2026-10-10", time: "12:00:00", style: 3 },
          }),
        kind
      ).toThrowError(/暂不支持|尚未移植|not yet ported/i);
    }
  });

  it("离线权限表只承认真正移植的技法，不再出现全 true 的虚假能力声明", () => {
    const allowed = allowedChartsOffline();
    expect(allowed.Result.bazi).toBe(true);
    expect(allowed.Result.ziwei).toBe(true);
    expect(allowed.Result.qimen).toBe(true);
    expect(allowed.Result.guazhan).toBe(true);
    expect(allowed.Result.taiyi).toBe(true);
    expect(allowed.Result["liureng-gods"]).toBe(true);
    for (const key of [
      "natal", "jinkou", "wangji", "tarot",
      "fengshui", "fenzhi", "lingqijing", "india", "germany", "geomancy",
      "analysis", "nongli", "calendar", "chart3d",
    ]) {
      expect(allowed.Result[key], `${key} 不得声称可离线计算`).not.toBe(true);
    }
  });
});
