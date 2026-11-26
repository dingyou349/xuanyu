import { afterEach, describe, expect, it, vi } from "vitest";
import bsc5Rows from "../public/data/planetarium/bsc5-horosa.json";
import {
  parseBsc5Rows,
  parseBsc5RightAscension,
  parseBsc5Declination,
  loadBsc5Catalog,
  __resetBsc5Cache,
} from "../src/planetarium/bsc5Catalog";
import { fetchPlanetariumState } from "../src/planetarium/planetariumService";
import { detailRowsForItem, objectDescription } from "../src/planetarium/planetariumFormatters";

/**
 * 天文馆恒星层必须来自原版 BSC5 真实星表（8404 颗），
 * 行星位置为本地近似时必须显式标注，不得冒充真实星历。
 */
describe("天文馆 BSC5 真实星表", () => {
  afterEach(() => {
    __resetBsc5Cache();
    vi.unstubAllGlobals();
  });

  it("解析原版时角/赤纬字符串", () => {
    expect(parseBsc5RightAscension("00h 05m 03.8s")).toBeCloseTo(1.2658, 3);
    expect(parseBsc5RightAscension("06h 45m 08.9s")).toBeCloseTo(101.287, 2);
    expect(parseBsc5Declination("-00° 30′ 11″")).toBeCloseTo(-0.5031, 3);
    expect(parseBsc5Declination("+16° 30′ 33″")).toBeCloseTo(16.5092, 3);
    expect(parseBsc5RightAscension("bad")).toBeNull();
    expect(parseBsc5Declination(undefined)).toBeNull();
  });

  it("原版星表共 8404 颗且每条都有真实星等与 HR 编号", () => {
    const stars = parseBsc5Rows(bsc5Rows);
    expect(stars).toHaveLength(8404);
    for (const star of stars.slice(0, 200)) {
      expect(star.id).toMatch(/^HR\d+$/);
      expect(Number.isFinite(star.mag)).toBe(true);
      expect(Number.isFinite(star.ra)).toBe(true);
      expect(Number.isFinite(star.decl)).toBe(true);
    }
    // 最亮星应达到负星等量级（如天狼星 -1.46 / 老人星 -0.72）
    expect(Math.min(...stars.map((s) => s.mag))).toBeLessThan(-1);
  });

  it("loadBsc5Catalog 通过资产路径加载并缓存真实星表", async () => {
    const fetcher = vi.fn(async () =>
      Response.json(bsc5Rows as unknown[])
    ) as unknown as typeof fetch;
    const stars = await loadBsc5Catalog(fetcher);
    expect(stars).toHaveLength(8404);
    const again = await loadBsc5Catalog(fetcher);
    expect(again).toBe(stars);
    expect((fetcher as any).mock.calls).toHaveLength(1);
  });

  it("fetchPlanetariumState 使用真实星表；无原生星历时显式未取数（不再产近似行星）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        expect(String(url)).toContain("data/planetarium/bsc5-horosa.json");
        return Response.json(bsc5Rows as unknown[]);
      })
    );
    const state = await fetchPlanetariumState({
      date: "2026-10-07",
      time: "12:00:00",
      lat: 39.9,
      lon: 116.4,
    });
    expect(state.stars.catalog).toHaveLength(8404);
    expect(state.meta.starCatalogSource).toBe("astropy/bsc5-horosa.json");
    expect(state.meta.renderedCatalogCount).toBe(8404);
    expect(state.meta.ephemerisNotice).toMatch(/真实星历不可用|未取数/);
    expect(state.meta.ephemerisSource).toBe("unavailable");
    // 无 chart3d（测试环境）→ 不给任何近似行星点
    expect(state.bodies).toEqual([]);
  });

  it("行星说明文案与真实来源一致：真实星历标瑞士星历，缺来源标未取数", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(bsc5Rows as unknown[]))
    );
    const state = await fetchPlanetariumState({
      date: "2026-10-07",
      time: "12:00:00",
      lat: 39.9,
      lon: 116.4,
    });
    // 无原生星历 → 场景无行星点
    expect(state.bodies).toEqual([]);
    // 说明文案按来源如实：真实 chart3d → 瑞士星历；无来源 → 未取数
    const real = { id: "Sun", name: "太阳", layer: "body", ephemerisSource: "chart3d (Swiss Ephemeris)" };
    expect(objectDescription(real)).toMatch(/瑞士星历/);
    const missing = { id: "Moon", name: "月亮", layer: "body", ephemerisSource: "" };
    expect(objectDescription(missing)).toMatch(/未取数/);
    const descRow = detailRowsForItem({ ...real, displayName: real.name }, null).find((row) => row[0] === "说明");
    expect(descRow).toBeTruthy();
    expect(descRow![1]).toMatch(/瑞士星历/);
  });

  it("星表加载失败时不静默降级：空星表 + 明确错误", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 404 }))
    );
    const state = await fetchPlanetariumState({
      date: "2026-10-07",
      time: "12:00:00",
      lat: 39.9,
      lon: 116.4,
    });
    expect(state.stars.catalog).toEqual([]);
    expect(state.meta.starCatalogError).toMatch(/BSC5 星表加载失败/);
  });
});
