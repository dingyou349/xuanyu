import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor, fireEvent } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PlanetariumLayersPanel, skyToScreen, skyVectorToAltAz } from "../src/renderers/planetarium/PlanetariumLayersPanel";
import { eclipticToEquatorial, equatorialToHorizontal, projectedEquatorialItem } from "../src/platform/planetarium/planetariumProjection.js";
import { SEVEN_LAYER_DEFINITIONS } from "../src/platform/planetarium/sevenLayers";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import type { PlanetariumRpc } from "../src/platform/planetarium";

/**
 * 天文馆七图层面板：七图层开关 / 真实星历端点 / 缺端点 fail-closed / AI 快照。
 *
 * mock 端点的固定真值全部来自冻结 fixture 的 meta.backendContract.sample ——
 * 由 python 直执行**未改动** webplanetariumsrv.py（swisseph）产出，
 * 因此「真实值」不是不可核验的手写常量（测试不做本地近似）。
 */

const catalogMock = vi.hoisted(() => ({ list: [] as any[], error: "" as string }));
vi.mock("../src/planetarium/bsc5Catalog", () => ({
  loadBsc5Catalog: async () => {
    if (catalogMock.error) throw new Error(catalogMock.error);
    return catalogMock.list;
  },
}));

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/planetarium-original-source-oracle.json"), "utf8"),
);
const SAMPLE = oracle.meta.backendContract.sample as any;
const OBSERVER = { lat: 39.9, lon: 116.4 };
/** Rust chart3d 的真实体集（日月 + 八大行星；后端另有南北交点，chart3d 不提供 → 显式未取数）。 */
const CHART3D_IDS = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];
const JD = Number(SAMPLE.observer.jd);
const CHART_PARAMS = { date: "2026-10-17", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4 };

// 真实亮星（J2000 赤经赤纬；用于恒星层渲染核对）
const REAL_STARS = [
  { id: "HR2491", hr: "2491", name: "Sirius", ra: 101.28715533, decl: -16.71611586, mag: -1.44, bv: 0.0, k: null, spectral: "A1V" },
  { id: "HR7001", hr: "7001", name: "Vega", ra: 279.23473479, decl: 38.78368896, mag: 0.03, bv: 0.0, k: null, spectral: "A0V" },
  { id: "HR1708", hr: "1708", name: "Capella", ra: 79.17232794, decl: 45.99799147, mag: 0.08, bv: 0.8, k: null, spectral: "G8III" },
  { id: "HR5340", hr: "5340", name: "Arcturus", ra: 213.91530029, decl: 19.18240916, mag: -0.05, bv: 1.24, k: null, spectral: "K1.5III" },
  { id: "HR7557", hr: "7557", name: "Altair", ra: 297.6958273, decl: 8.8683212, mag: 0.77, bv: 0.22, k: null, spectral: "A7V" },
  { id: "HR7924", hr: "7924", name: "Deneb", ra: 310.35797975, decl: 45.28033881, mag: 1.25, bv: 0.09, k: null, spectral: "A2Ia" },
  { id: "HR3982", hr: "3982", name: "Regulus", ra: 152.09296244, decl: 11.96720877, mag: 1.35, bv: -0.11, k: null, spectral: "B8IV" },
  { id: "HR1457", hr: "1457", name: "Aldebaran", ra: 68.98016279, decl: 16.50930235, mag: 0.85, bv: 1.54, k: null, spectral: "K5III" },
  { id: "HR2061", hr: "2061", name: "Betelgeuse", ra: 88.79293899, decl: 7.407064, mag: 0.45, bv: 1.85, k: null, spectral: "M2Iab" },
  { id: "HR424", hr: "424", name: "Polaris", ra: 37.95456067, decl: 89.26410897, mag: 1.98, bv: 0.6, k: null, spectral: "F7Ib" },
];

function makeRpc(overrides: Partial<PlanetariumRpc> = {}) {
  const calls = { chart3d: [] as any[], natalChart: [] as any[], derivedChart: [] as any[] };
  const rpc: PlanetariumRpc = {
    chart3d: async (payload) => {
      calls.chart3d.push(payload);
      return {
        jd: JD,
        source: "swiss-ephemeris",
        bodies: SAMPLE.bodies
          .filter((body: any) => CHART3D_IDS.includes(body.id))
          .map((body: any) => ({ id: body.id, lon: body.lon, lat: body.lat, dist: body.dist })),
      };
    },
    natalChart: async (payload) => {
      calls.natalChart.push(payload);
      return { chart: { houses: SAMPLE.overlays.houses.map((house: any) => ({ id: house.id, name: house.name, lon: house.lon })) } };
    },
    derivedChart: async (payload) => {
      calls.derivedChart.push(payload);
      return { chart: { chart: { fixedStarSu28: SAMPLE.traditions.su28 } } };
    },
    ...overrides,
  };
  return { rpc, calls };
}

async function renderPanel(rpc: PlanetariumRpc, props: Record<string, any> = {}) {
  const view = render(
    <PlanetariumLayersPanel active rpc={rpc} chartParams={CHART_PARAMS} height={360} {...props} />,
  );
  await waitFor(() => expect(view.container.querySelector("[data-sky-map]")).toBeTruthy());
  await waitFor(() => expect(view.container.querySelector("[data-layer-draw]")).toBeTruthy());
  return view;
}

beforeEach(() => {
  cleanup();
  localStorage.removeItem("horosa.planetarium.seven-layers.v1");
  catalogMock.list = [];
  catalogMock.error = "";
  __resetAiSnapshots();
});

describe("天文馆七图层 · 开关", () => {
  it("切换视图或重新打开后保留所选图层，并可恢复默认", async () => {
    const { rpc } = makeRpc();
    const view = await renderPanel(rpc);
    fireEvent.click(view.container.querySelector('[data-layer-key="ecliptic"]') as HTMLElement);
    expect(view.container.querySelector('[data-layer-key="ecliptic"]')?.getAttribute("aria-checked")).toBe("false");
    view.unmount();
    const reopened = await renderPanel(rpc);
    expect(reopened.container.querySelector('[data-layer-key="ecliptic"]')?.getAttribute("aria-checked")).toBe("false");
    expect(reopened.container.querySelector('[data-layer-key="equator"]')?.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(reopened.getByRole("button", { name: "恢复默认图层" }));
    expect(reopened.container.querySelector('[data-layer-key="ecliptic"]')?.getAttribute("aria-checked")).toBe("true");
  });

  it("取数过程中显示加载中，完成前不误报图层缺失", () => {
    const { rpc } = makeRpc({ chart3d: () => new Promise(() => {}) });
    const view = render(<PlanetariumLayersPanel active rpc={rpc} chartParams={CHART_PARAMS} />);
    expect(view.getByText("正在取真实星历…")).toBeTruthy();
    expect(Array.from(view.container.querySelectorAll("[data-layer-key]")).every((el) => el.textContent?.includes("加载中"))).toBe(true);
    expect(view.container.querySelectorAll("[data-layer-hint]")).toHaveLength(0);
  });

  it("可一键关闭图层并恢复默认配置", async () => {
    const { rpc } = makeRpc();
    const view = await renderPanel(rpc);
    fireEvent.click(view.getByRole("button", { name: "全部关闭图层" }));
    expect(Array.from(view.container.querySelectorAll("[data-layer-key]")).every((el) => el.getAttribute("aria-checked") === "false")).toBe(true);
    fireEvent.click(view.getByRole("button", { name: "恢复默认图层" }));
    expect(Array.from(view.container.querySelectorAll("[data-layer-key]")).every((el) => el.getAttribute("aria-checked") === "true")).toBe(true);
  });

  it("七个默认开图层带出真实出厂开关（ DEFAULT_LAYERS），逐层可切换", async () => {
    const { rpc } = makeRpc();
    const view = await renderPanel(rpc);
    for (const definition of SEVEN_LAYER_DEFINITIONS) {
      const toggle = view.container.querySelector(`[data-layer-key="${definition.key}"]`) as HTMLElement;
      expect(toggle, `图层开关 ${definition.key} 必须存在`).toBeTruthy();
      expect(toggle.getAttribute("aria-checked"), `${definition.key} 出厂开关`).toBe("true");
      expect(toggle.textContent).toContain(definition.cn);
    }
    expect(view.container.querySelectorAll("[data-layer-key]").length).toBe(7);

    // 关掉宿区间 → aria-checked=false 且该层几何不再绘制，其它层不受影响
    const su28Toggle = view.container.querySelector('[data-layer-key="su28Sectors"]') as HTMLElement;
    fireEvent.click(su28Toggle);
    await waitFor(() => expect(su28Toggle.getAttribute("aria-checked")).toBe("false"));
    expect(view.container.querySelectorAll('[data-layer-draw="su28Sectors"]').length).toBe(0);
    expect(view.container.querySelectorAll('[data-layer-draw="ecliptic"]').length).toBeGreaterThan(0);

    // 再关黄道 → 黄道几何消失
    const eclipticToggle = view.container.querySelector('[data-layer-key="ecliptic"]') as HTMLElement;
    fireEvent.click(eclipticToggle);
    await waitFor(() => expect(view.container.querySelectorAll('[data-layer-draw="ecliptic"]').length).toBe(0));
  });

  it("宿区间/宫位/星座区间图层由图层代码真实绘制（28 区间 + 12 宫 + 12 区间）", async () => {
    const { rpc } = makeRpc();
    const view = await renderPanel(rpc);
    await waitFor(() => {
      expect(view.container.querySelectorAll('[data-line-name^="su28-sector-"]').length).toBe(28);
    });
    expect(view.container.querySelectorAll('[data-layer-label="su28Sectors"]').length).toBe(28);
    expect(view.container.querySelectorAll('[data-layer-label="houses"]').length).toBe(12);
    expect(view.container.querySelectorAll('[data-layer-label="zodiacSectors"]').length).toBe(12);
    for (const name of ["horizon", "meridian", "equator", "ecliptic"]) {
      expect(view.container.querySelector(`[data-line-name="${name}"]`), `必须绘制 ${name}`).toBeTruthy();
    }
    // 标签文本逐字来自 su28DisplayName/createHouseLabels
    const su28Labels = Array.from(view.container.querySelectorAll('[data-layer-label="su28Sectors"]')).map((el) => el.textContent);
    expect(su28Labels).toContain("角宿区间");
    const houseLabels = Array.from(view.container.querySelectorAll('[data-layer-label="houses"]')).map((el) => el.textContent);
    expect(houseLabels).toContain("1宫");
  });
});

describe("天文馆七图层 · 真实数据来源", () => {
  it("宫制变化后重新请求宫头，不继续显示旧宫位", async () => {
    const { rpc, calls } = makeRpc();
    const view = await renderPanel(rpc, { chartParams: { ...CHART_PARAMS, hsys: 1 } });
    expect(calls.natalChart[0].params.hsys).toBe(1);
    view.rerender(<PlanetariumLayersPanel active rpc={rpc} chartParams={{ ...CHART_PARAMS, hsys: 2 }} height={360} />);
    await waitFor(() => expect(calls.natalChart).toHaveLength(2));
    expect(calls.natalChart[1].params.hsys).toBe(2);
  });

  it("真实星历端点（chart3d）被调用，参数与口径一致；日月行星按真值投影渲染", async () => {
    const { rpc, calls } = makeRpc();
    const view = await renderPanel(rpc);
    expect(calls.chart3d.length).toBe(1);
    expect(calls.chart3d[0]).toEqual({
      date: "2026-10-17",
      time: "12:00:00",
      zone: "+08:00",
      // /api/v1/calculate 契约要求的完整出生参数（chart3d 计算本身只用 date/time/zone）
      latitude: 39.9,
      longitude: 116.4,
      gender: "male",
      options: { center: "geo", includeMoon: true },
    });
    expect(calls.natalChart.length).toBe(1);
    expect(calls.natalChart[0].kind).toBe("astrology");
    expect(calls.derivedChart.length).toBe(1);
    expect(calls.derivedChart[0].method).toBe("harmonic");
    expect(calls.derivedChart[0].params.harmonic).toBe(1);

    const map = view.container.querySelector("[data-sky-map]") as SVGElement;
    expect(map.getAttribute("data-bodies-count")).toBe(String(CHART3D_IDS.length));

    // 太阳位置与独立投影（vendored 模块 + 后端样本真值）一致
    const sunSample = SAMPLE.bodies.find((body: any) => body.id === "Sun");
    const eq = eclipticToEquatorial(sunSample.lon, sunSample.lat, JD)!;
    const horizontal = equatorialToHorizontal(eq.ra, eq.decl, JD, OBSERVER)!;
    const paneRadius = Math.max(120, Math.min(360, 420) / 2 - 12);
    const expected = skyToScreen(horizontal.altitudeAppa, horizontal.azimuth, paneRadius);
    const sunGroup = view.container.querySelector('[data-body-id="Sun"]') as SVGGElement;
    expect(sunGroup).toBeTruthy();
    const sunCircle = sunGroup.querySelector("circle")!;
    expect(Number(sunCircle.getAttribute("cx"))).toBeCloseTo(180 + expected.x, 6);
    expect(Number(sunCircle.getAttribute("cy"))).toBeCloseTo(180 + expected.y, 6);
    expect(sunGroup.querySelector("text")!.textContent).toBe("太阳");

    // 宿区间来自派生盘端点：28 真实距星
    const detail = view.container.querySelector('[data-layer-detail-row="su28Sectors"] [data-layer-ready]');
    expect(detail!.textContent).toContain("28");
    // 宫位来自命盘端点：12 真实宫头
    expect(view.container.querySelector('[data-layer-detail-row="houses"] [data-layer-ready]')!.textContent).toContain("12");
    expect((view.container.querySelector('[data-source="bodies"]') as HTMLElement).getAttribute("data-ok")).toBe("1");
    expect((view.container.querySelector('[data-source="houses"]') as HTMLElement).getAttribute("data-ok")).toBe("1");
    expect((view.container.querySelector('[data-source="su28"]') as HTMLElement).getAttribute("data-ok")).toBe("1");
    // Rust chart3d 只出日月与行星（无南北交点）→ 显式未取数提示，不以平均运动点代替
    expect(view.container.querySelector('[data-node-status="missing"]')!.textContent).toContain("未取数");
  });

  it("恒星层 =  BSC5 星表真实投影（位置与独立投影一致，地平线下不绘）", async () => {
    catalogMock.list = REAL_STARS;
    const { rpc } = makeRpc();
    const view = await renderPanel(rpc);
    await waitFor(() => {
      expect(view.container.querySelectorAll("[data-star-id]").length).toBeGreaterThan(0);
    });
    const expectedUp = REAL_STARS.filter((star) => {
      const projected = projectedEquatorialItem({ ...star, kind: "catalogStar", epoch: "J2000" }, JD, OBSERVER);
      return projected && Number(projected.altitudeAppa) > 0;
    });
    expect(expectedUp.length).toBeGreaterThan(0);
    const circles = Array.from(view.container.querySelectorAll("[data-star-id]"));
    expect(circles.length).toBe(expectedUp.length);
    // 织女一 Vega 的屏幕位置与独立投影逐像素一致
    const vega = expectedUp.find((star) => star.id === "HR7001")!;
    const projected = projectedEquatorialItem({ ...vega, kind: "catalogStar", epoch: "J2000" }, JD, OBSERVER)!;
    const paneRadius = Math.max(120, Math.min(360, 420) / 2 - 12);
    const expected = skyToScreen(projected.altitudeAppa, projected.azimuth, paneRadius);
    const circle = view.container.querySelector('[data-star-id="HR7001"]') as SVGCircleElement;
    expect(circle).toBeTruthy();
    expect(Number(circle.getAttribute("cx"))).toBeCloseTo(180 + expected.x, 6);
    expect(Number(circle.getAttribute("cy"))).toBeCloseTo(180 + expected.y, 6);
  });

  it("北斗（ getBeiDou，Rust 无生产者）显式 fail-closed：不绘制且给出未取数原因", async () => {
    const { rpc } = makeRpc();
    const view = await renderPanel(rpc);
    const hint = view.container.querySelector('[data-layer-hint="beidou"]');
    expect(hint).toBeTruthy();
    expect(hint!.textContent).toContain("未取数");
    expect(hint!.textContent).toContain("getBeiDou");
    expect(view.container.querySelectorAll('[data-line-name="beidou-line"]').length).toBe(0);
    expect((view.container.querySelector('[data-source="beidou"]') as HTMLElement).getAttribute("data-ok")).toBe("0");
    expect(view.container.querySelector('[data-layer-detail-row="beidou"] [data-layer-missing]')).toBeTruthy();
  });
});

describe("天文馆七图层 · 缺端点 fail-closed", () => {
  it("chart3d 端点缺失：无天体、无几何、七层全部显式未取数（绝不画近似位置）", async () => {
    const { rpc } = makeRpc({
      chart3d: async () => { throw new Error("Rust 原生接口 chart3d 调用失败"); },
    });
    const view = render(
      <PlanetariumLayersPanel active rpc={rpc} chartParams={CHART_PARAMS} height={360} />,
    );
    await waitFor(() => {
      expect(view.container.querySelector("[data-panel-error], [data-source='bodies']")).toBeTruthy();
    });
    await waitFor(() => {
      expect((view.container.querySelector('[data-source="bodies"]') as HTMLElement)!.getAttribute("data-ok")).toBe("0");
    });
    expect((view.container.querySelector("[data-sky-map]") as SVGElement).getAttribute("data-bodies-count")).toBe("0");
    expect(view.container.querySelectorAll("[data-body-id]").length).toBe(0);
    expect(view.container.querySelectorAll("[data-line-name]").length).toBe(0);
    for (const definition of SEVEN_LAYER_DEFINITIONS) {
      const status = view.container.querySelector(`[data-layer-key="${definition.key}"]`)!.getAttribute("data-layer-status");
      expect(status, `${definition.key} 缺数据必须显式 missing`).toBe("missing");
      expect(view.container.querySelector(`[data-layer-missing="${definition.key}"]`), `${definition.key} 必须显示未取数原因`).toBeTruthy();
    }
    const sourceText = view.container.querySelector('[data-source="bodies"]')!.textContent || "";
    expect(sourceText).toContain("chart3d");
  });

  it("命盘/派生盘端点缺失：宫位与宿区间分别 fail-closed，其余几何层不受影响", async () => {
    const { rpc } = makeRpc({
      natalChart: async () => { throw new Error("原生盘无星体列表"); },
      derivedChart: async () => { throw new Error("原始星体缺少黄经"); },
    });
    const view = await renderPanel(rpc);
    expect(view.container.querySelector('[data-layer-key="houses"]')!.getAttribute("data-layer-status")).toBe("missing");
    expect(view.container.querySelector('[data-layer-key="su28Sectors"]')!.getAttribute("data-layer-status")).toBe("missing");
    expect(view.container.querySelector('[data-layer-key="ecliptic"]')!.getAttribute("data-layer-status")).toBe("ready");
    expect(view.container.querySelectorAll('[data-layer-label="su28Sectors"]').length).toBe(0);
    expect(view.container.querySelector('[data-layer-draw="ecliptic"]')).toBeTruthy();
    expect((view.container.querySelector('[data-source="houses"]') as HTMLElement).getAttribute("data-ok")).toBe("0");
  });
});

describe("天文馆七图层 · AI 快照 planetarium.sky", () => {
  it("有真实结果时注册 planetarium.sky，文本来自真实字段（含真实黄经）", async () => {
    const { rpc } = makeRpc();
    await renderPanel(rpc);
    await waitFor(() => {
      const snapshot = collectAiSnapshots().find((item) => item.id === "planetarium.sky");
      expect(snapshot).toBeTruthy();
    });
    const snapshot = collectAiSnapshots().find((item) => item.id === "planetarium.sky")!;
    const sunSample = SAMPLE.bodies.find((body: any) => body.id === "Sun");
    expect(snapshot.text).toContain("太阳");
    expect(snapshot.text).toContain(Number(sunSample.lon).toFixed(2));
    expect(snapshot.text).toContain("真实星历");
    // 该用例的 chart3d mock 不含 beidou 段 → 北斗显式未取数（不再写「Rust 无生产者」过期表述）
    expect(snapshot.text).toContain("未取数（getBeiDou 口径；");
    expect(snapshot.text).toContain("七图层");
  });

  it("无真实结果（chart3d 失败）时不注册快照（不产伪造文案）", async () => {
    const { rpc } = makeRpc({ chart3d: async () => { throw new Error("端点缺失"); } });
    render(<PlanetariumLayersPanel active rpc={rpc} chartParams={CHART_PARAMS} height={360} />);
    await waitFor(() => {
      expect(collectAiSnapshots().find((item) => item.id === "planetarium.sky")).toBeFalsy();
    });
    expect(collectAiSnapshots().length).toBe(0);
  });
});

describe("天文馆七图层 · 投影换算（显示层）", () => {
  it(" toSkyVector 的逆变换：向量 → 视高度/方位往返一致", () => {
    for (const [alt, az] of [[0, 0], [45, 90], [-30, 270], [66.69, 329.83], [12.5, 180]]) {
      const rad = (az + 180) % 360 * Math.PI / 180;
      const altRad = alt * Math.PI / 180;
      const r = 760 * Math.cos(altRad);
      const vec = { x: r * Math.sin(rad), y: 760 * Math.sin(altRad), z: r * Math.cos(rad) };
      const back = skyVectorToAltAz(vec);
      expect(back.alt).toBeCloseTo(alt, 8);
      expect(back.az).toBeCloseTo(az, 8);
    }
  });

  it("天顶等距投影：天顶居中、地平在半径处、北向朝上", () => {
    expect(skyToScreen(90, 0, 100)).toEqual({ x: expect.closeTo(0, 10), y: expect.closeTo(0, 10) });
    const north = skyToScreen(0, 0, 100);
    expect(north.x).toBeCloseTo(0, 10);
    expect(north.y).toBeCloseTo(-100, 10);
    const south = skyToScreen(0, 180, 100);
    expect(south.y).toBeCloseTo(100, 10);
  });
});


describe("天文馆 · shared presentation contract", () => {
  it("keeps shared side cards, themed switches and native disclosure semantics", async () => {
    const {rpc} = makeRpc();
    const {container} = await renderPanel(rpc);
    expect(container.querySelectorAll(".planetarium-layer-sidebar [data-slot=card]")).toHaveLength(2);
    const toggle = container.querySelector('[data-layer-key="ecliptic"]');
    expect(toggle?.getAttribute("data-solid-glass")).toBe("button");
    expect(toggle?.getAttribute("style")).toBeNull();
    const detail = container.querySelector("details[data-layer-detail]");
    expect(detail?.querySelector(":scope > summary")?.textContent).toBe("图层详情与数据来源");
    expect(detail?.className).toContain("bg-xy-surface");
  });
});
