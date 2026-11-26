import { describe, expect, it } from "vitest";
import { tarotCaseForArchive } from "../src/renderers/tarot/tarotCaseArchive";
import type { Chart } from "../src/types";

const chart: Chart = {
  kind: "tarot", name: "合成案例", coreVersion: "test", calculatedAt: "2026-11-12T00:00:00Z",
  params: { date: "1990-01-01", time: "08:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "unknown", cityName: "旧地点" },
  result: { tarot: { nativeSnapshot: { context: { castTime: "2026-11-12 10:20:30",
    lat: "31n14", lon: "121e30", zone: "+09:00", cityName: "新地点", seedMode: "manual" },
    request: { seed: "样例" }, result: { reading: { draws: [] } } } } },
};

describe("塔罗事盘保存", () => {
  it("从已确认抽牌上下文创建事盘，保留抽牌快照并准确记录时地", () => {
    const saved = tarotCaseForArchive(chart);
    expect(saved.recordType).toBe("case");
    expect(saved.params).toMatchObject({ date: "2026-11-12", time: "10:20:30", zone: "+09:00",
      latitude: 31 + 14 / 60, longitude: 121.5, cityName: "新地点" });
    expect(saved.result).toEqual(chart.result);
    expect(chart.params.cityName).toBe("旧地点");
  });

  it("无当前抽牌或缺少已确认时地时拒绝生成误导性事盘", () => {
    expect(() => tarotCaseForArchive({ ...chart, result: {} })).toThrow(/抽牌/);
    const snapshot = (chart.result as any).tarot.nativeSnapshot;
    expect(() => tarotCaseForArchive({ ...chart, result: { tarot: { nativeSnapshot: {
      ...snapshot, context: { ...snapshot.context, lat: "" },
    } } } })).toThrow(/时地/);
  });
});
