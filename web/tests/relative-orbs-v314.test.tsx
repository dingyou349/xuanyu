import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { relativeComparisonOptions, relativeScoreParams } from "../src/platform/relative/relativeMobile";
import { scoreRelativeComp } from "../src/platform/relative/relativeMath";
import { useRelativeWorkbenchSettings } from "../src/renderers/relative/RelativeSettingsSidebar";
import { relativePairIdentity, rememberRelativeOrbs } from "../src/platform/relative/relativeOrbSession";

afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); });

describe("3.14 比较盘容许度", () => {
  it("将逐星容许度与整体倍率从工作台传给比较盘和评分", () => {
    const params = { options: { orbs: { Venus: 7 }, orbScale: 0.5 }, hsys: 1, zodiacal: 0 };
    const { result } = renderHook(() => useRelativeWorkbenchSettings({ params }));
    expect(result.current.params).toMatchObject({ orbs: { Venus: 7 }, orbScale: 0.5 });
    expect(relativeComparisonOptions(result.current.params)).toMatchObject({ orbs: { Venus: 7 }, orbScale: 0.5 });
    const person = { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: "30n00", longitude: "120e00" };
    expect(relativeScoreParams({ a: person, b: person } as any, result.current.params))
      .toMatchObject({ orbs: { Venus: 7 }, orbScale: 0.5 });
  });

  it("清除覆盖后不会从嵌套参数或重载的会话中恢复旧容许度", () => {
    const params = { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
      options: { secondDate: "1999-01-01", secondTime: "12:00:00", secondZone: "+08:00",
        secondLatitude: 31, secondLongitude: 121, orbs: { Moon: 5 }, orbScale: 2 } };
    const first = renderHook(() => useRelativeWorkbenchSettings({ params }));
    expect(relativeComparisonOptions(first.result.current.params)).toMatchObject({ orbs: { Moon: 5 }, orbScale: 2 });
    act(() => first.result.current.patch({ orbs: null, orbScale: null }));
    expect(relativeComparisonOptions(first.result.current.params)).not.toHaveProperty("orbs");
    expect(relativeComparisonOptions(first.result.current.params)).not.toHaveProperty("orbScale");
    first.unmount();
    const restored = renderHook(() => useRelativeWorkbenchSettings({ params }));
    expect(relativeComparisonOptions(restored.result.current.params)).not.toHaveProperty("orbs");
    expect(relativeComparisonOptions(restored.result.current.params)).not.toHaveProperty("orbScale");
    expect(relativeComparisonOptions({ options: { orbs: { Moon: 5 }, orbScale: 2 }, orbs: null, orbScale: 1 }))
      .not.toHaveProperty("orbs");
    expect(relativeComparisonOptions({ options: { orbs: { Moon: 5 }, orbScale: 2 }, orbs: null, orbScale: 1 }))
      .not.toHaveProperty("orbScale");
  });

  it("单盘返回时只覆盖原合盘，另一组合仍使用自己的参数", () => {
    const first = { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
      options: { secondDate: "1999-01-01", secondTime: "12:00:00", secondZone: "+08:00",
        secondLatitude: 31, secondLongitude: 121, orbScale: 0.5 } };
    const second = { ...first, options: { ...first.options, secondDate: "1998-01-01", orbScale: 1.5 } };
    expect(relativePairIdentity(first)).not.toBe(relativePairIdentity(second));
    rememberRelativeOrbs(relativePairIdentity(first), { orbs: { Venus: 7 }, orbScale: 2 });
    const other = renderHook(() => useRelativeWorkbenchSettings({ params: second }));
    expect(relativeComparisonOptions(other.result.current.params)).toMatchObject({ orbScale: 1.5 });
    expect(relativeComparisonOptions(other.result.current.params)).not.toHaveProperty("orbs");
    other.unmount();
  });

  it("按有效跨盘容许度而不是固定一度计算评分衰减", () => {
    const comp = (delta: number, crossOrb?: number) => ({ crossOrb, outToInAsp: [
      { id: "Sun", objects: [{ id: "Moon", aspect: 120, delta }] },
    ], inToOutAsp: [] });
    expect(scoreRelativeComp(comp(0.5)).aspects[0].impact).toBeCloseTo(2);
    expect(scoreRelativeComp(comp(1, 2)).aspects[0].impact).toBeCloseTo(2);
    expect(scoreRelativeComp(comp(1.99, 2)).aspects[0].impact).toBeCloseTo(0.8);
  });
});
