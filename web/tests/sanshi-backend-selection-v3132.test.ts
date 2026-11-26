import { expect, it, vi } from "vitest";
import { computeSanshiUnited } from "../src/platform/sanshi/compute";
import * as lunar from "../src/platform/zeri/baziLunarLocal.js";
import * as qimen from "../src/platform/qimen/DunJiaCalc.js";
import * as taiyiEngine from "../src/platform/taiyi/compute";
import taiyiFixture from "./fixtures/taiyi-historical-v312.json";

const base = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: 30, lon: 120 };

it("共用同一时基的四柱和节气种子，已有后端太乙时无需再算盘", () => {
  const nongli = vi.spyOn(lunar, "buildLocalNongliLite");
  const jieqi = vi.spyOn(qimen, "buildLocalJieqiYearSeed");
  const taiyi = vi.spyOn(taiyiEngine, "computeTaiyiPan");
  const input = {
    ...base,
    date: "2026-11-20",
    preferBackendTaiyi: true,
    taiyiBackendPan: taiyiFixture.cases[0].result,
    options: { timeAlg: 0, taiyiTimeBasis: "trueSolar", after23NewDay: 1, lateZiHourUseNextDay: 1 },
  };
  try {
    const first = computeSanshiUnited(input);
    const again = computeSanshiUnited({ ...input, time: "12:20:00" });
    expect(first.taiyiSource).toBe("backend");
    expect(again.taiyi?.palace16).toEqual(first.taiyi?.palace16);
    expect(again.dunjia?.realSunTime).not.toBe(first.dunjia?.realSunTime);
    expect(nongli).toHaveBeenCalledTimes(2);
    expect(jieqi.mock.calls.map(([year]) => year)).toEqual([2025, 2026, 2027]);
    expect(taiyi).not.toHaveBeenCalled();
  } finally {
    nongli.mockRestore();
    jieqi.mockRestore();
    taiyi.mockRestore();
  }
});

it("后端太乙优先，并禁止非默认时基退回本地盘冒充", () => {
  const pan = taiyiFixture.cases[0].result;
  const withBackend = computeSanshiUnited({ ...base, preferBackendTaiyi: true, taiyiBackendPan: pan,
    options: { timeAlg: 1, taiyiTimeBasis: "direct", after23NewDay: 1, lateZiHourUseNextDay: 1 } });
  expect(withBackend.taiyiSource).toBe("backend");
  expect(withBackend.taiyi?.sf).toEqual(pan.sf);
  expect(withBackend.taiyi?.palace16).toEqual(pan.palace16);
  const missing = computeSanshiUnited({ ...base, preferBackendTaiyi: true,
    options: { timeAlg: 1, taiyiTimeBasis: "trueSolar", after23NewDay: 1, lateZiHourUseNextDay: 1 } });
  expect(missing.taiyi).toBeNull();
  expect(missing.taiyiSource).toBe("none");
  expect(missing.unavailable.join(" ")).toContain("后端结果未取到");
});

it("无星历时只允许中气的本地近似，其他换将法不会用虚构太阳黄经", () => {
  const standard = computeSanshiUnited({ ...base, options: { timeAlg: 1, yueJiangMethod: "zhongqi" } });
  expect(standard.yuejiangSource).toBe("zhongqi");
  expect(standard.unavailable.join(" ")).toContain("晨昏");
  for (const method of ["jieqi", "richan"]) {
    const result = computeSanshiUnited({ ...base, options: { timeAlg: 1, yueJiangMethod: method } });
    expect(result.lrLayout).toBeNull();
    expect(result.unavailable.join(" ")).toContain("所选换将法需要当前星历盘");
  }
});
