import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PlanetariumLayersPanel } from "../src/renderers/planetarium/PlanetariumLayersPanel";
import {
  planetariumBeidou,
  projectBeidou,
} from "../src/platform/planetarium/planetariumState";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import type { PlanetariumRpc } from "../src/platform/planetarium";

/**
 * 天文馆北斗七星（T12）：真实值来自 chart3d 回包 `beidou` 段（Rust Swiss `swe_fixstar_ut`，
 *  `flatlib const.LIST_BEIDOU` 七星）→ 面板 2D 天图真实连线 + 详情 + AI 快照；
 * 缺段 / `included:false` / 星数不足 → 显式未取数（fail-closed），不造星位。
 *
 * 金标（全部为真实录制值，不手写坐标）：
 *  - 七星位置 ← `web/tests/fixtures/planetarium-original-source-oracle.json`
 *    `meta.backendContract.sample.traditions.beidou`（python 直执行**未改动**
 *    webplanetariumsrv.py，2026/10/17 12:00:00 +08:00，JD 2461330.6666666665）；
 *  - 本仓 Rust 侧由 Swiss `swe_fixstar_ut` 求值，与上述录制值逐位一致
 *    （见 `chart3d_state::tests::beidou_stars_match_recorded_swiss_goldens`）。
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
const JD = Number(SAMPLE.observer.jd);
const PLANET_IDS = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];
/** 录制北斗七星（真实 Swiss 值 +  name/星等）。 */
const BEIDOU_GOLDEN = SAMPLE.traditions.beidou as any[];
const CHART_PARAMS = { date: "2026-10-17", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4 };

function planetBodies() {
  return SAMPLE.bodies
    .filter((body: any) => PLANET_IDS.includes(body.id))
    .map((body: any) => ({ id: body.id, lon: body.lon, lat: body.lat, dist: body.dist }));
}

/** 按 Rust `chart3d.beidou` 的实际回包形状装配（位置取录制真值）。 */
function beidouStars(overrides: Record<string, any> = {}) {
  return BEIDOU_GOLDEN.map((star: any) => {
    const [nameZh, bayerZh] = String(star.name).split("，");
    return {
      id: star.id,
      type: "Fixed Star",
      name: star.name,
      nameZh,
      nameEn: star.id,
      bayer: String(star.mag[1]).split(",")[1],
      bayerZh,
      mag: star.mag[0],
      epoch: "date",
      lon: star.lon,
      lat: star.lat,
      ra: star.ra,
      decl: star.decl,
      ...overrides,
    };
  });
}

function beidouEnvelope(options: { stars?: any[]; included?: boolean; reason?: string } = {}) {
  if (options.included === false) {
    return { included: false, reason: options.reason || "includeBeidou=false：调用方显式关闭北斗七星" };
  }
  return {
    included: true,
    source: "swiss-ephemeris swe_fixstar_ut",
    coordinate: "黄道 lon/lat（tropical）+ 赤道 ra/decl，均为请求 JD 当日真值",
    starList: "flatlib-ctrad2/flatlib/const.py:375-383 LIST_BEIDOU",
    nameSource: " PerChart.getBeiDou 回包 name 字段（中文星名+拜耳名）",
    magSource: " flatlib 固定星表常量（非星历求值）",
    stars: options.stars || beidouStars(),
  };
}

function makeRpc(beidou: any | undefined) {
  const calls = { chart3d: [] as any[] };
  const rpc: PlanetariumRpc = {
    chart3d: async (payload) => {
      calls.chart3d.push(payload);
      return {
        jd: JD,
        source: "swiss-ephemeris",
        bodies: planetBodies(),
        ...(beidou === undefined ? {} : { beidou }),
      };
    },
    natalChart: async () => ({
      chart: { houses: SAMPLE.overlays.houses.map((house: any) => ({ id: house.id, name: house.name, lon: house.lon })) },
    }),
    derivedChart: async () => ({ chart: { chart: { fixedStarSu28: SAMPLE.traditions.su28 } } }),
  };
  return { rpc, calls };
}

async function renderPanel(rpc: PlanetariumRpc) {
  const view = render(<PlanetariumLayersPanel active rpc={rpc} chartParams={CHART_PARAMS} height={360} />);
  await waitFor(() => expect(view.container.querySelector("[data-sky-map]")).toBeTruthy());
  await waitFor(() => expect(view.container.querySelector("[data-beidou-status]")).toBeTruthy());
  return view;
}

beforeEach(() => {
  cleanup();
  catalogMock.list = [];
  catalogMock.error = "";
  __resetAiSnapshots();
});

describe("天文馆北斗七星 · 真实值装配（不补默认、不近似）", () => {
  it("projectBeidou：7 颗真实恒星位置 → 追加地平坐标（ createTraditionalLayer 消费）", () => {
    const request = { date: "2026-10-17", time: "12:00:00", zone: "+08:00", lat: 39.9, lon: 116.4 };
    const stars = projectBeidou({ beidou: beidouEnvelope() }, JD, request);
    expect(stars.length).toBe(7);
    expect(stars.map((star: any) => star.id)).toEqual(["Dubhe", "Merak", "Phecda", "Megrez", "Alioth", "Mizar", "Alkaid"]);
    for (let i = 0; i < 7; i += 1) {
      const star: any = stars[i];
      // 位置逐位等于录制 Swiss 值（非近似）
      expect(star.lon).toBeCloseTo(BEIDOU_GOLDEN[i].lon, 9);
      expect(star.lat).toBeCloseTo(BEIDOU_GOLDEN[i].lat, 9);
      expect(star.ra).toBeCloseTo(BEIDOU_GOLDEN[i].ra, 9);
      expect(star.decl).toBeCloseTo(BEIDOU_GOLDEN[i].decl, 9);
      expect(star.epoch).toBe("date");
      expect(Number.isFinite(Number(star.altitudeAppa))).toBe(true);
      expect(Number.isFinite(Number(star.azimuth))).toBe(true);
    }
    // 黄经严格递增（ LIST_BEIDOU 序）且两两落在不同整数度区间
    const lons = stars.map((star: any) => Number(star.lon));
    for (let i = 1; i < lons.length; i += 1) expect(lons[i]).toBeGreaterThan(lons[i - 1]);
    expect(new Set(lons.map((lon: number) => Math.floor(lon))).size).toBe(7);
  });

  it("projectBeidou：缺段 / included:false / 星数不足 / 非法坐标 一律抛错（fail-closed）", () => {
    const request = { date: "2026-10-17", time: "12:00:00", zone: "+08:00", lat: 39.9, lon: 116.4 };
    expect(() => projectBeidou({}, JD, request)).toThrow(/未返回北斗七星/);
    expect(() => projectBeidou({ beidou: beidouEnvelope({ included: false }) }, JD, request)).toThrow(/includeBeidou=false/);
    expect(() => projectBeidou({ beidou: beidouEnvelope({ stars: beidouStars().slice(0, 6) }) }, JD, request)).toThrow(/不是 7/);
    const broken = beidouStars();
    broken[3] = { ...broken[3], ra: Number.NaN };
    expect(() => projectBeidou({ beidou: beidouEnvelope({ stars: broken }) }, JD, request)).toThrow(/ra 不是有限真实值/);
    // 缺真实儒略日也不许投影（jd=0 是公元前 4712 年，会造出「看起来有值」的伪坐标）
    expect(() => projectBeidou({ beidou: beidouEnvelope() }, 0, request)).toThrow(/缺少真实儒略日/);
  });

  it("planetariumBeidou：七颗齐且来源 ok → ready；否则 missing 并给出原因", () => {
    const stars = beidouStars();
    expect(planetariumBeidou(stars, true).status).toBe("ready");
    expect(planetariumBeidou(stars, true).stars.length).toBe(7);
    const missing = planetariumBeidou([], false, "chart3d 未返回北斗七星（无 beidou 段）");
    expect(missing.status).toBe("missing");
    expect(missing.reason).toContain("未返回北斗七星");
    // 来源自称 ok 但星数不足 ⇒ 仍按 missing（星数是一等校验）
    expect(planetariumBeidou(stars.slice(0, 6), true).status).toBe("missing");
  });
});

describe("天文馆北斗七星 · 面板真实渲染", () => {
  it("beidou 段齐 7 星：详情显示真实黄经、北斗连线真实绘制、来源为真实取数", async () => {
    const { rpc, calls } = makeRpc(beidouEnvelope());
    const view = await renderPanel(rpc);
    expect(calls.chart3d.length).toBe(1);
    // 请求形态不变（includeBeidou 在 Rust 侧默认 true）
    expect(calls.chart3d[0]).toEqual({
      date: "2026-10-17",
      time: "12:00:00",
      zone: "+08:00",
      latitude: 39.9,
      longitude: 116.4,
      gender: "male",
      options: { center: "geo", includeMoon: true },
    });

    const status = view.container.querySelector("[data-beidou-status]") as HTMLElement;
    expect(status.getAttribute("data-beidou-status")).toBe("ready");
    expect(status.getAttribute("data-beidou-count")).toBe("7");
    // 逐星真实黄经（数值取自录制的真实 Swiss 值）
    for (const [index, id] of ["Dubhe", "Merak", "Phecda", "Megrez", "Alioth", "Mizar", "Alkaid"].entries()) {
      const star = BEIDOU_GOLDEN[index];
      const nameZh = String(star.name).split("，")[0];
      expect(status.textContent).toContain(`${nameZh} ${Number(star.lon).toFixed(2)}°`);
      expect(star.id).toBe(id);
    }
    expect(status.textContent).toContain("swe_fixstar_ut");
    expect(status.textContent).toContain("LIST_BEIDOU");
    expect(status.textContent).toContain("星等为固定常量（非星历求值）");
    expect(status.textContent).not.toContain("未取数");

    // 北斗图层状态 = ready（7 星）
    expect(view.container.querySelector('[data-layer-key="beidou"]')!.getAttribute("data-layer-status")).toBe("ready");
    expect((view.container.querySelector('[data-source="beidou"]') as HTMLElement).getAttribute("data-ok")).toBe("1");

    //  createTraditionalLayer 真实执行 → 北斗连线绘制
    await waitFor(() => {
      expect(view.container.querySelectorAll('[data-line-name="beidou-line"]').length).toBe(1);
    });

    // AI 快照同步真实星名与来源
    await waitFor(() => {
      expect(collectAiSnapshots().find((item) => item.id === "planetarium.sky")).toBeTruthy();
    });
    const snapshot = collectAiSnapshots().find((item) => item.id === "planetarium.sky")!;
    expect(snapshot.text).toContain("北斗：7 星真实恒星位置（Swiss swe_fixstar_ut，LIST_BEIDOU 序：天枢、天璇、天玑…）");
    expect(snapshot.text).not.toContain("Rust 无生产者");
  });

  it("chart3d 无 beidou 段：显式未取数、不画连线、不冒充（快照写明 getBeiDou 口径）", async () => {
    const { rpc } = makeRpc(undefined);
    const view = await renderPanel(rpc);
    const status = view.container.querySelector("[data-beidou-status]") as HTMLElement;
    expect(status.getAttribute("data-beidou-status")).toBe("missing");
    expect(status.getAttribute("data-beidou-count")).toBe("0");
    expect(status.textContent).toContain("未取数");
    expect(status.textContent).toContain("不以星表近似代替");
    expect((view.container.querySelector('[data-source="beidou"]') as HTMLElement).getAttribute("data-ok")).toBe("0");
    expect(view.container.querySelector('[data-layer-key="beidou"]')!.getAttribute("data-layer-status")).toBe("missing");
    expect(view.container.querySelectorAll('[data-line-name="beidou-line"]').length).toBe(0);
    // 图层 hint 仍写明口径（getBeiDou），但不写「Rust 无生产者」
    const hint = view.container.querySelector('[data-layer-hint="beidou"]');
    expect(hint!.textContent).toContain("getBeiDou");
    expect(hint!.textContent).not.toContain("Rust 无生产者");

    await waitFor(() => {
      expect(collectAiSnapshots().find((item) => item.id === "planetarium.sky")).toBeTruthy();
    });
    const snapshot = collectAiSnapshots().find((item) => item.id === "planetarium.sky")!;
    expect(snapshot.text).toContain("未取数（getBeiDou 口径；");
    expect(snapshot.text).not.toContain("Rust 无生产者");
  });

  it("included:false（调用方显式关闭）：同样 fail-closed，原因写明 includeBeidou=false", async () => {
    const { rpc } = makeRpc(beidouEnvelope({ included: false }));
    const view = await renderPanel(rpc);
    const status = view.container.querySelector("[data-beidou-status]") as HTMLElement;
    expect(status.getAttribute("data-beidou-status")).toBe("missing");
    expect(status.textContent).toContain("includeBeidou=false");
    expect(view.container.querySelectorAll('[data-line-name="beidou-line"]').length).toBe(0);
    expect((view.container.querySelector('[data-source="beidou"]') as HTMLElement).getAttribute("data-ok")).toBe("0");
  });

  it("星数不足（6 颗）：整段 fail-closed，不画半套北斗", async () => {
    const { rpc } = makeRpc(beidouEnvelope({ stars: beidouStars().slice(0, 6) }));
    const view = await renderPanel(rpc);
    const status = view.container.querySelector("[data-beidou-status]") as HTMLElement;
    expect(status.getAttribute("data-beidou-status")).toBe("missing");
    expect(status.textContent).toContain("不是 7");
    expect(view.container.querySelectorAll('[data-line-name="beidou-line"]').length).toBe(0);
  });
});
