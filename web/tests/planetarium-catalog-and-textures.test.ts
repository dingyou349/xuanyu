import { afterEach, describe, expect, it, vi } from "vitest";
import bsc5Rows from "../public/data/planetarium/bsc5-horosa.json";
import {
  parseBsc5Rows, parseBsc5RightAscension, parseBsc5Declination, loadBsc5Catalog, __resetBsc5Cache,
} from "../src/planetarium/bsc5Catalog";
import { fetchPlanetariumState } from "../src/planetarium/planetariumService";
import { detailRowsForItem, objectDescription } from "../src/planetarium/planetariumFormatters";
import {
  planetTextureSize, planetTextureQuality, setPlanetTextureQuality,
  renderPlanetSurfacePixels, renderMoonPhasePixels, renderMilkyWayPixels,
} from "../src/planetarium/planetariumTextures";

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
    expect(Math.min(...stars.map((s) => s.mag))).toBeLessThan(-1);
  });

  it("loadBsc5Catalog 通过资产路径加载并缓存真实星表", async () => {
    const fetcher = vi.fn(async () => Response.json(bsc5Rows as unknown[])) as unknown as typeof fetch;
    const stars = await loadBsc5Catalog(fetcher);
    expect(stars).toHaveLength(8404);
    expect(await loadBsc5Catalog(fetcher)).toBe(stars);
    expect((fetcher as any).mock.calls).toHaveLength(1);
  });

  it("fetchPlanetariumState 使用真实星表；无原生星历时显式未取数（不再产近似行星）", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      expect(String(url)).toContain("data/planetarium/bsc5-horosa.json");
      return Response.json(bsc5Rows as unknown[]);
    }));
    const state = await fetchPlanetariumState({ date: "2026-10-07", time: "12:00:00", lat: 39.9, lon: 116.4 });
    expect(state.stars.catalog).toHaveLength(8404);
    expect(state.meta.starCatalogSource).toBe("astropy/bsc5-horosa.json");
    expect(state.meta.renderedCatalogCount).toBe(8404);
    expect(state.meta.ephemerisNotice).toMatch(/真实星历不可用|暂缺数据|暂未加载|未取数/);
    expect(state.meta.ephemerisSource).toBe("unavailable");
    expect(state.bodies).toEqual([]);
  });

  it("行星说明文案与真实来源一致：真实星历标瑞士星历，缺来源标未取数", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(bsc5Rows as unknown[])));
    const state = await fetchPlanetariumState({ date: "2026-10-07", time: "12:00:00", lat: 39.9, lon: 116.4 });
    expect(state.bodies).toEqual([]);
    const real = { id: "Sun", name: "太阳", layer: "body", ephemerisSource: "chart3d (Swiss Ephemeris)" };
    expect(objectDescription(real)).toMatch(/瑞士星历/);
    expect(objectDescription({ id: "Moon", name: "月亮", layer: "body", ephemerisSource: "" })).toMatch(/暂未加载|暂缺数据|未取数/);
    const descRow = detailRowsForItem({ ...real, displayName: real.name }, null).find((row) => row[0] === "说明");
    expect(descRow).toBeTruthy();
    expect(descRow![1]).toMatch(/瑞士星历/);
  });

  it("星表加载失败时不静默降级：空星表 + 明确错误", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 404 })));
    const state = await fetchPlanetariumState({ date: "2026-10-07", time: "12:00:00", lat: 39.9, lon: 116.4 });
    expect(state.stars.catalog).toEqual([]);
    expect(state.meta.starCatalogError).toMatch(/BSC5 星表加载失败/);
  });
});

describe("planetariumTextures", () => {
  const BODIES = ["Sun", "Moon", "Mercury", "Venus", "Earth", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];

  function digest(data: Uint8ClampedArray): string {
    let hash = 2166136261;
    for (let i = 0; i < data.length; i += 1) hash = Math.imul(hash ^ data[i], 16777619);
    return (hash >>> 0).toString(16).padStart(8, "0");
  }
  const luminanceAt = (data: Uint8ClampedArray, width: number, x: number, y: number): number => {
    const index = (y * width + x) * 4;
    return 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2];
  };
  function regionMean(data: Uint8ClampedArray, width: number, _height: number, x0: number, y0: number, x1: number, y1: number, channel = -1): number {
    let total = 0, count = 0;
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(_height - 1, Math.ceil(y1)); y += 1) {
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(width - 1, Math.ceil(x1)); x += 1) {
        total += channel >= 0 ? data[(y * width + x) * 4 + channel] : luminanceAt(data, width, x, y);
        count += 1;
      }
    }
    return count ? total / count : 0;
  }
  function meanAndVariance(data: Uint8ClampedArray, width: number, height: number): { mean: number; variance: number } {
    let sum = 0, sumSq = 0;
    const count = width * height;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const value = luminanceAt(data, width, x, y);
        sum += value; sumSq += value * value;
      }
    }
    const mean = sum / count;
    return { mean, variance: sumSq / count - mean * mean };
  }
  function uniqueColors(data: Uint8ClampedArray, width: number, height: number): number {
    const seen = new Set<number>();
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = (y * width + x) * 4;
        seen.add((data[index] << 16) | (data[index + 1] << 8) | data[index + 2]);
      }
    }
    return seen.size;
  }

  describe("planetariumTextures resolution and quality", () => {
    it("bakes 1024x512 bodies and a 1024x1024 Moon by default", () => {
      expect(planetTextureSize("Moon")).toEqual({ width: 1024, height: 1024 });
      for (const body of ["Jupiter", "Sun", "Pluto"]) expect(planetTextureSize(body)).toEqual({ width: 1024, height: 512 });
    });

    it("offers balanced/low quality downgrades while keeping the API", () => {
      expect(planetTextureSize("Moon", "balanced")).toEqual({ width: 512, height: 512 });
      expect(planetTextureSize("Mars", "balanced")).toEqual({ width: 512, height: 256 });
      expect(planetTextureSize("Mars", "low")).toEqual({ width: 256, height: 128 });
      const original = planetTextureQuality();
      setPlanetTextureQuality("low"); expect(planetTextureQuality()).toBe("low");
      setPlanetTextureQuality(null); expect(planetTextureQuality()).toBe(original);
    });
  });

  describe("planetariumTextures determinism", () => {
    it("produces byte-identical pixels for repeated renders", () => {
      expect(digest(renderPlanetSurfacePixels("Jupiter", 256, 128))).toBe(digest(renderPlanetSurfacePixels("Jupiter", 256, 128)));
      expect(digest(renderMoonPhasePixels({ phaseAngle: 120 }, 192))).toBe(digest(renderMoonPhasePixels({ phaseAngle: 120 }, 192)));
    });

    it("gives each body its own surface", () => {
      expect(new Set(BODIES.map((id) => digest(renderPlanetSurfacePixels(id, 128, 64)))).size).toBe(BODIES.length);
    });
  });

  describe("planetariumTextures surface detail", () => {
    it("is never a flat single colour", () => {
      for (const id of BODIES) {
        const width = 192, height = id === "Moon" ? 192 : 96;
        const data = renderPlanetSurfacePixels(id, width, height);
        expect(meanAndVariance(data, width, height).variance, `${id} luminance variance`).toBeGreaterThan(12);
        expect(uniqueColors(data, width, height), `${id} unique colours`).toBeGreaterThan(40);
      }
    });

    it("keeps the longitude seam continuous", () => {
      for (const id of BODIES) {
        const width = 192, height = id === "Moon" ? 192 : 96;
        const data = renderPlanetSurfacePixels(id, width, height);
        let seamTotal = 0, neighbourTotal = 0, neighbourCount = 0, largestSeam = 0, largestNeighbour = 0;
        for (let y = 1; y < height - 1; y += 1) {
          const seam = Math.abs(luminanceAt(data, width, 0, y) - luminanceAt(data, width, width - 1, y));
          seamTotal += seam; largestSeam = Math.max(largestSeam, seam);
          for (let x = 1; x < width - 2; x += 1) {
            const step = Math.abs(luminanceAt(data, width, x, y) - luminanceAt(data, width, x + 1, y));
            neighbourTotal += step; largestNeighbour = Math.max(largestNeighbour, step); neighbourCount += 1;
          }
        }
        expect(seamTotal / (height - 2), `${id} seam mean`).toBeLessThan((neighbourTotal / Math.max(1, neighbourCount)) * 3 + 2.5);
        expect(largestSeam, `${id} worst seam row`).toBeLessThan(largestNeighbour * 1.6 + 8);
      }
    });

    it("renders granulation and spots on the Sun", () => {
      const width = 256, height = 128, data = renderPlanetSurfacePixels("Sun", width, height);
      let bright = 0, dark = 0;
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const value = luminanceAt(data, width, x, y);
          if (value > 185) bright += 1;
          if (value < 160) dark += 1;
        }
      }
      expect(bright).toBeGreaterThan(width * height * 0.05);
      expect(dark).toBeGreaterThan(600);
    });
  });

  describe("planetariumTextures key features", () => {
    it("puts a Great Red Spot on Jupiter at the documented longitude", () => {
      const width = 512, height = 256, data = renderPlanetSurfacePixels("Jupiter", width, height);
      const cx = width * 0.68, cy = height * 0.58, radius = 9;
      const spotRed = regionMean(data, width, height, cx - radius, cy - radius, cx + radius, cy + radius, 0);
      const spotGreen = regionMean(data, width, height, cx - radius, cy - radius, cx + radius, cy + radius, 1);
      const globalRed = regionMean(data, width, height, 0, 0, width - 1, height - 1, 0);
      expect(spotRed).toBeGreaterThan(globalRed + 12);
      expect(spotRed).toBeGreaterThan(spotGreen + 35);
    });

    it("dims the lunar maria against the highlands", () => {
      const size = 320, data = renderMoonPhasePixels({ phaseAngle: 180 }, size), radius = size * 0.45, half = radius * 0.13;
      const box = (nx: number, ny: number) => regionMean(data, size, size, size / 2 + nx * radius - half, size / 2 + ny * radius - half, size / 2 + nx * radius + half, size / 2 + ny * radius + half);
      expect(box(0.05, 0.55)).toBeGreaterThan(box(-0.34, -0.28) + 10);
    });

    it("keeps the original Moon phase alpha contract", () => {
      const size = 200, data = renderMoonPhasePixels({ phaseAngle: 180 }, size), radius = size * 0.45, cx = size / 2, cy = size / 2;
      for (let y = 0; y < size; y += 5) {
        for (let x = 0; x < size; x += 5) {
          const d = Math.hypot(x - cx, y - cy);
          const alpha = data[(y * size + x) * 4 + 3];
          if (d > radius + 1.5) expect(alpha).toBe(0);
          else if (d < radius - 1.5) expect(alpha).toBe(255);
        }
      }
      const fullLit = regionMean(data, size, size, cx - 8, cy - 8, cx + 8, cy + 8);
      const newDark = regionMean(renderMoonPhasePixels({ phaseAngle: 0 }, size), size, size, cx - 8, cy - 8, cx + 8, cy + 8);
      expect(fullLit).toBeGreaterThan(newDark + 70);
    });

    it("separates the lit and unlit half of a quarter Moon", () => {
      const size = 200, data = renderMoonPhasePixels({ phaseAngle: 90 }, size), radius = size * 0.45, cx = size / 2, cy = size / 2;
      expect(regionMean(data, size, size, cx + radius * 0.2, cy - 12, cx + radius * 0.7, cy + 12))
        .toBeGreaterThan(regionMean(data, size, size, cx - radius * 0.7, cy - 12, cx - radius * 0.2, cy + 12) + 60);
    });

    it("adds bright polar caps and dark albedo streaks to Mars", () => {
      const width = 256, height = 128, data = renderPlanetSurfacePixels("Mars", width, height);
      expect(regionMean(data, width, height, 0, 0, width - 1, 2)).toBeGreaterThan(regionMean(data, width, height, 0, 60, width - 1, 68) + 15);
    });

    it("shows Pluto's bright heart beside the dark Cthulhu region", () => {
      const width = 256, height = 128, data = renderPlanetSurfacePixels("Pluto", width, height);
      expect(regionMean(data, width, height, width * 0.55 - 7, height * 0.53 - 7, width * 0.55 + 7, height * 0.53 + 7))
        .toBeGreaterThan(regionMean(data, width, height, width * 0.18 - 7, height * 0.62 - 7, width * 0.18 + 7, height * 0.62 + 7) + 25);
    });

    it("keeps Uranus and Neptune visibly banded/stormy rather than flat", () => {
      for (const id of ["Uranus", "Neptune"]) {
        expect(meanAndVariance(renderPlanetSurfacePixels(id, 256, 128), 256, 128).variance, `${id} variance`).toBeGreaterThan(8);
      }
      const neptune = renderPlanetSurfacePixels("Neptune", 256, 128);
      expect(regionMean(neptune, 256, 128, 256 * 0.62 - 6, 128 * 0.62 - 6, 256 * 0.62 + 6, 128 * 0.62 + 6))
        .toBeLessThan(regionMean(neptune, 256, 128, 256 * 0.35 - 6, 128 * 0.5 - 6, 256 * 0.35 + 6, 128 * 0.5 + 6) - 8);
    });

    it("renders a deterministic procedural Milky Way band faded outside the galactic plane", () => {
      const a = renderMilkyWayPixels(256, 128);
      expect(digest(a)).toBe(digest(renderMilkyWayPixels(256, 128)));
      expect(regionMean(a, 256, 128, 0, 0, 255, 10, 3)).toBe(0);
      expect(regionMean(a, 256, 128, 0, 58, 255, 70, 3)).toBeGreaterThan(20);
    });
  });
});
