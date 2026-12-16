import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { PlanetariumLayersPanel } from "../src/renderers/planetarium/PlanetariumLayersPanel";
import {
  nodeTypeLabel, planetariumBeidou, planetariumNodes, projectBeidou, projectRealBodies,
} from "../src/platform/planetarium/planetariumState";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import type { PlanetariumRpc } from "../src/platform/planetarium";

const catalogMock = vi.hoisted(() => ({ list: [] as any[], error: "" as string }));
vi.mock("../src/planetarium/bsc5Catalog", () => ({
  loadBsc5Catalog: async () => {
    if (catalogMock.error) throw new Error(catalogMock.error);
    return catalogMock.list;
  },
}));

const oracle: any = JSON.parse(readFileSync(path.resolve(process.cwd(), "tests/fixtures/planetarium-original-source-oracle.json"), "utf8"));
const SAMPLE = oracle.meta.backendContract.sample as any;
const JD = Number(SAMPLE.observer.jd);
const PLANET_IDS = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];
const BEIDOU_GOLDEN = SAMPLE.traditions.beidou as any[];
const CHART_PARAMS = { date: "2026-10-17", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4 };
const REQUEST = { date: "2026-10-17", time: "12:00:00", zone: "+08:00", lat: 39.9, lon: 116.4 };

const planetBodies = () => SAMPLE.bodies.filter((body: any) => PLANET_IDS.includes(body.id))
  .map((body: any) => ({ id: body.id, lon: body.lon, lat: body.lat, dist: body.dist }));

function makePanelRpc(chart3dResult: (calls: any[]) => Record<string, any>): { rpc: PlanetariumRpc; calls: { chart3d: any[] } } {
  const calls = { chart3d: [] as any[] };
  return {
    calls,
    rpc: {
      chart3d: async (payload) => { calls.chart3d.push(payload); return { jd: JD, source: "swiss-ephemeris", ...chart3dResult(calls.chart3d) }; },
      natalChart: async () => ({ chart: { houses: SAMPLE.overlays.houses.map((house: any) => ({ id: house.id, name: house.name, lon: house.lon })) } }),
      derivedChart: async () => ({ chart: { chart: { fixedStarSu28: SAMPLE.traditions.su28 } } }),
    },
  };
}

async function renderPanel(rpc: PlanetariumRpc, selector: string) {
  const view = render(<PlanetariumLayersPanel active rpc={rpc} chartParams={CHART_PARAMS} height={360} />);
  await waitFor(() => expect(view.container.querySelector("[data-sky-map]")).toBeTruthy());
  await waitFor(() => expect(view.container.querySelector(selector)).toBeTruthy());
  return view;
}

beforeEach(() => {
  cleanup();
  catalogMock.list = [];
  catalogMock.error = "";
  __resetAiSnapshots();
});

describe("天文馆北斗七星", () => {
  function beidouStars(overrides: Record<string, any> = {}) {
    return BEIDOU_GOLDEN.map((star: any) => {
      const [nameZh, bayerZh] = String(star.name).split("，");
      return {
        id: star.id, type: "Fixed Star", name: star.name, nameZh, nameEn: star.id,
        bayer: String(star.mag[1]).split(",")[1], bayerZh, mag: star.mag[0], epoch: "date",
        lon: star.lon, lat: star.lat, ra: star.ra, decl: star.decl, ...overrides,
      };
    });
  }

  function beidouEnvelope(options: { stars?: any[]; included?: boolean; reason?: string } = {}) {
    if (options.included === false) return { included: false, reason: options.reason || "includeBeidou=false：调用方显式关闭北斗七星" };
    return {
      included: true, source: "swiss-ephemeris swe_fixstar_ut",
      coordinate: "黄道 lon/lat（tropical）+ 赤道 ra/decl，均为请求 JD 当日真值",
      starList: "flatlib-ctrad2/flatlib/const.py:375-383 LIST_BEIDOU",
      nameSource: " PerChart.getBeiDou 回包 name 字段（中文星名+拜耳名）",
      magSource: " flatlib 固定星表常量（非星历求值）", stars: options.stars || beidouStars(),
    };
  }

  const makeBeidouRpc = (beidou: any | undefined) => makePanelRpc(() => ({ bodies: planetBodies(), ...(beidou === undefined ? {} : { beidou }) }));

  describe("天文馆北斗七星 · 真实值装配（不补默认、不近似）", () => {
    it("projectBeidou：7 颗真实恒星位置 → 追加地平坐标（ createTraditionalLayer 消费）", () => {
      const stars = projectBeidou({ beidou: beidouEnvelope() }, JD, REQUEST);
      expect(stars.length).toBe(7);
      expect(stars.map((star: any) => star.id)).toEqual(["Dubhe", "Merak", "Phecda", "Megrez", "Alioth", "Mizar", "Alkaid"]);
      for (let i = 0; i < 7; i += 1) {
        const star: any = stars[i];
        expect(star.lon).toBeCloseTo(BEIDOU_GOLDEN[i].lon, 9);
        expect(star.lat).toBeCloseTo(BEIDOU_GOLDEN[i].lat, 9);
        expect(star.ra).toBeCloseTo(BEIDOU_GOLDEN[i].ra, 9);
        expect(star.decl).toBeCloseTo(BEIDOU_GOLDEN[i].decl, 9);
        expect(star.epoch).toBe("date");
        expect(Number.isFinite(Number(star.altitudeAppa))).toBe(true);
        expect(Number.isFinite(Number(star.azimuth))).toBe(true);
      }
      const lons = stars.map((star: any) => Number(star.lon));
      for (let i = 1; i < lons.length; i += 1) expect(lons[i]).toBeGreaterThan(lons[i - 1]);
      expect(new Set(lons.map((lon: number) => Math.floor(lon))).size).toBe(7);
    });

    it("projectBeidou：缺段 / included:false / 星数不足 / 非法坐标 一律抛错（fail-closed）", () => {
      expect(() => projectBeidou({}, JD, REQUEST)).toThrow(/未返回北斗七星/);
      expect(() => projectBeidou({ beidou: beidouEnvelope({ included: false }) }, JD, REQUEST)).toThrow(/includeBeidou=false/);
      expect(() => projectBeidou({ beidou: beidouEnvelope({ stars: beidouStars().slice(0, 6) }) }, JD, REQUEST)).toThrow(/不是 7/);
      const broken = beidouStars(); broken[3] = { ...broken[3], ra: Number.NaN };
      expect(() => projectBeidou({ beidou: beidouEnvelope({ stars: broken }) }, JD, REQUEST)).toThrow(/ra 不是有限真实值/);
      expect(() => projectBeidou({ beidou: beidouEnvelope() }, 0, REQUEST)).toThrow(/缺少真实儒略日/);
    });

    it("planetariumBeidou：七颗齐且来源 ok → ready；否则 missing 并给出原因", () => {
      const stars = beidouStars();
      expect(planetariumBeidou(stars, true).status).toBe("ready");
      expect(planetariumBeidou(stars, true).stars.length).toBe(7);
      const missing = planetariumBeidou([], false, "chart3d 未返回北斗七星（无 beidou 段）");
      expect(missing.status).toBe("missing"); expect(missing.reason).toContain("未返回北斗七星");
      expect(planetariumBeidou(stars.slice(0, 6), true).status).toBe("missing");
    });
  });

  describe("天文馆北斗七星 · 面板真实渲染", () => {
    it("beidou 段齐 7 星：详情显示真实黄经、北斗连线真实绘制、来源为真实取数", async () => {
      const { rpc, calls } = makeBeidouRpc(beidouEnvelope());
      const view = await renderPanel(rpc, "[data-beidou-status]");
      expect(calls.chart3d.length).toBe(1);
      expect(calls.chart3d[0]).toEqual({ date: "2026-10-17", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, gender: "male", options: { center: "geo", includeMoon: true } });
      const status = view.container.querySelector("[data-beidou-status]") as HTMLElement;
      expect(status.getAttribute("data-beidou-status")).toBe("ready");
      expect(status.getAttribute("data-beidou-count")).toBe("7");
      for (const [index, id] of ["Dubhe", "Merak", "Phecda", "Megrez", "Alioth", "Mizar", "Alkaid"].entries()) {
        const star = BEIDOU_GOLDEN[index];
        expect(status.textContent).toContain(`${String(star.name).split("，")[0]} ${Number(star.lon).toFixed(2)}°`);
        expect(star.id).toBe(id);
      }
      expect(status.textContent).toContain("按北斗七星顺序排列");
      expect(status.textContent).toContain("当日恒星实际位置");
      expect(status.textContent).not.toContain("暂无数据");
      expect(view.container.querySelector('[data-layer-key="beidou"]')!.getAttribute("data-layer-status")).toBe("ready");
      expect((view.container.querySelector('[data-source="beidou"]') as HTMLElement).getAttribute("data-ok")).toBe("1");
      await waitFor(() => expect(view.container.querySelectorAll('[data-line-name="beidou-line"]').length).toBe(1));
      await waitFor(() => expect(collectAiSnapshots().find((item) => item.id === "planetarium.sky")).toBeTruthy());
      const snapshot = collectAiSnapshots().find((item) => item.id === "planetarium.sky")!;
      expect(snapshot.text).toContain("北斗：7 星真实恒星位置（Swiss swe_fixstar_ut，LIST_BEIDOU 序：天枢、天璇、天玑…）");
      expect(snapshot.text).not.toContain("Rust 无生产者");
    });

    it("chart3d 无 beidou 段：显式未取数、不画连线、不冒充（快照写明 getBeiDou 口径）", async () => {
      const { rpc } = makeBeidouRpc(undefined);
      const view = await renderPanel(rpc, "[data-beidou-status]");
      const status = view.container.querySelector("[data-beidou-status]") as HTMLElement;
      expect(status.getAttribute("data-beidou-status")).toBe("missing"); expect(status.getAttribute("data-beidou-count")).toBe("0");
      expect(status.textContent).toContain("暂无数据"); expect(status.textContent).toContain("暂未返回北斗七星");
      expect((view.container.querySelector('[data-source="beidou"]') as HTMLElement).getAttribute("data-ok")).toBe("0");
      expect(view.container.querySelector('[data-layer-key="beidou"]')!.getAttribute("data-layer-status")).toBe("missing");
      expect(view.container.querySelectorAll('[data-line-name="beidou-line"]').length).toBe(0);
      const hint = view.container.querySelector('[data-layer-hint="beidou"]');
      expect(hint!.textContent).toContain("暂无数据"); expect(hint!.textContent).toContain("北斗七星"); expect(hint!.textContent).not.toContain("Rust 无生产者");
      await waitFor(() => expect(collectAiSnapshots().find((item) => item.id === "planetarium.sky")).toBeTruthy());
      const snapshot = collectAiSnapshots().find((item) => item.id === "planetarium.sky")!;
      expect(snapshot.text).toContain("未取数（getBeiDou 口径；"); expect(snapshot.text).not.toContain("Rust 无生产者");
    });

    it("included:false（调用方显式关闭）：同样 fail-closed，原因写明 includeBeidou=false", async () => {
      const { rpc } = makeBeidouRpc(beidouEnvelope({ included: false }));
      const view = await renderPanel(rpc, "[data-beidou-status]");
      const status = view.container.querySelector("[data-beidou-status]") as HTMLElement;
      expect(status.getAttribute("data-beidou-status")).toBe("missing"); expect(status.textContent).toContain("includeBeidou=false");
      expect(view.container.querySelectorAll('[data-line-name="beidou-line"]').length).toBe(0);
      expect((view.container.querySelector('[data-source="beidou"]') as HTMLElement).getAttribute("data-ok")).toBe("0");
    });

    it("星数不足（6 颗）：整段 fail-closed，不画半套北斗", async () => {
      const { rpc } = makeBeidouRpc(beidouEnvelope({ stars: beidouStars().slice(0, 6) }));
      const view = await renderPanel(rpc, "[data-beidou-status]");
      const status = view.container.querySelector("[data-beidou-status]") as HTMLElement;
      expect(status.getAttribute("data-beidou-status")).toBe("missing"); expect(status.textContent).toContain("不是 7");
      expect(view.container.querySelectorAll('[data-line-name="beidou-line"]').length).toBe(0);
    });
  });
});

describe("天文馆南北交点", () => {
  const TRUE_NODE = { north: 328.06234394816516, south: 148.06234394816516, speed: -0.04468836384629658, dist: 0.0026321442355638053 };
  const MEAN_NODE = { north: 326.85902103008874, south: 146.85902103008874, speed: -0.05293601294490727, dist: 0.0025695552897999907 };
  const NODE_DIST_NOTE = "交点＝月球轨道上的点，Swiss 返回该处月轨半径";

  function nodeBodies(values: { north: number; south: number; speed: number; dist: number }, options: { nodeType?: "true" | "mean"; withNodeType?: boolean; only?: "north" | "south" } = {}) {
    const withNodeType = options.withNodeType !== false, type = options.nodeType || "true";
    const make = (id: string, lon: number) => ({
      id, lon, lat: 0, dist: values.dist, distDefined: true, distNote: NODE_DIST_NOTE, lonspeed: values.speed,
      ...(withNodeType ? { nodeType: type, nodeSource: type === "true" ? "swiss-ephemeris SE_TRUE_NODE" : "swiss-ephemeris SE_MEAN_NODE" } : {}),
    });
    const all = [make("North Node", values.north), make("South Node", values.south)];
    return options.only === "north" ? [all[0]] : options.only === "south" ? [all[1]] : all;
  }

  const makeNodesRpc = (bodies: any[]) => makePanelRpc(() => ({ bodies }));

  describe("天文馆南北交点 · 星历口径转发（不补默认值）", () => {
    it("projectRealBodies 逐体转发 nodeType/nodeSource/distDefined；星历没给就保持 undefined", () => {
      const bodies = projectRealBodies({ source: "swiss-ephemeris", bodies: [...nodeBodies(TRUE_NODE), planetBodies().find((body: any) => body.id === "Sun")!] }, JD, REQUEST);
      const north = bodies.find((body) => body.id === "North Node")!;
      expect(north).toMatchObject({ name: "北交点", nodeType: "true", nodeSource: "swiss-ephemeris SE_TRUE_NODE", dist: TRUE_NODE.dist, distDefined: true, distNote: NODE_DIST_NOTE, lon: TRUE_NODE.north, lat: 0 });
      const sun = bodies.find((body) => body.id === "Sun")!;
      expect(sun.nodeType).toBeUndefined(); expect(sun.distDefined).toBeUndefined(); expect(sun.distNote).toBeUndefined();
      const unlabeled = projectRealBodies({ source: "swiss-ephemeris", bodies: nodeBodies(TRUE_NODE, { withNodeType: false }) }, JD, REQUEST);
      expect(unlabeled.every((body) => body.nodeType === undefined)).toBe(true);
    });

    it("planetariumNodes：两体齐且口径标注 → ready 且互差 180°；缺体/未标注 → fail-closed", () => {
      const bodiesOf = (payload: any[]) => projectRealBodies({ source: "swiss-ephemeris", bodies: payload }, JD, REQUEST);
      const ready = planetariumNodes(bodiesOf(nodeBodies(TRUE_NODE)));
      expect(ready.status).toBe("ready"); expect(ready.gap).toBeCloseTo(180, 9); expect(ready.north!.lon).toBeCloseTo(TRUE_NODE.north, 9);
      expect(nodeTypeLabel(ready.north!.nodeType)).toContain("真交点");
      expect(nodeTypeLabel("mean")).toContain("平交点");
      expect(nodeTypeLabel(undefined)).toBe("口径未标注");
      const onlyNorth = planetariumNodes(bodiesOf(nodeBodies(TRUE_NODE, { only: "north" })));
      expect(onlyNorth.status).toBe("missing"); expect(onlyNorth.gap).toBeNull(); expect(onlyNorth.reason).toContain("南交点"); expect(onlyNorth.south).toBeUndefined();
      const unlabeled = planetariumNodes(bodiesOf(nodeBodies(TRUE_NODE, { withNodeType: false })));
      expect(unlabeled.status).toBe("unlabeled"); expect(unlabeled.gap).toBeCloseTo(180, 9); expect(nodeTypeLabel(unlabeled.north!.nodeType)).toBe("口径未标注");
      expect(planetariumNodes([]).status).toBe("missing");
    });
  });

  describe("天文馆南北交点 · 真实渲染", () => {
    it("真交点：面板显示真实黄经与互差 180°，南交点按真实地平高度绘制为空心交点标记", async () => {
      const { rpc, calls } = makeNodesRpc([...planetBodies(), ...nodeBodies(TRUE_NODE)]);
      const view = await renderPanel(rpc, "[data-node-status]");
      expect(calls.chart3d.length).toBe(1);
      expect(calls.chart3d[0]).toEqual({ date: "2026-10-17", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4, gender: "male", options: { center: "geo", includeMoon: true } });
      const status = view.container.querySelector("[data-node-status]") as HTMLElement;
      expect(status.getAttribute("data-node-status")).toBe("ready"); expect(status.getAttribute("data-node-type")).toBe("true");
      expect(status.getAttribute("data-node-gap")).toBe("180.000000");
      expect(status.textContent).toContain(`北交点 ${TRUE_NODE.north.toFixed(2)}°`); expect(status.textContent).toContain(`南交点 ${TRUE_NODE.south.toFixed(2)}°`);
      expect(status.textContent).toContain("真交点"); expect(status.textContent).toContain("SE_TRUE_NODE"); expect(status.textContent).not.toContain("平交点");
      expect((view.container.querySelector('[data-source="nodes"]') as HTMLElement).getAttribute("data-ok")).toBe("1");
      const southMarker = view.container.querySelector('[data-body-id="South Node"]') as SVGGElement;
      expect(southMarker).toBeTruthy(); expect(southMarker.getAttribute("data-body-kind")).toBe("node"); expect(southMarker.getAttribute("data-node-type")).toBe("true");
      expect(southMarker.querySelector("text")!.textContent).toBe("☋南交点"); expect(southMarker.querySelector("circle")!.getAttribute("fill")).toBe("none");
      await waitFor(() => expect(collectAiSnapshots().find((item) => item.id === "planetarium.sky")).toBeTruthy());
      const snapshot = collectAiSnapshots().find((item) => item.id === "planetarium.sky")!;
      expect(snapshot.text).toContain(`南北交点：北交点 ${TRUE_NODE.north.toFixed(2)}°`); expect(snapshot.text).toContain(`南交点 ${TRUE_NODE.south.toFixed(2)}°`);
      expect(snapshot.text).toContain("真交点"); expect(snapshot.text).toContain("地心距 0.00263 AU（交点＝月球轨道上的点");
    });

    it("平交点（显式 nodeType:mean）：如实标成平交点，绝不写成真交点", async () => {
      const { rpc } = makeNodesRpc([...planetBodies(), ...nodeBodies(MEAN_NODE, { nodeType: "mean" })]);
      const view = await renderPanel(rpc, "[data-node-status]");
      const status = view.container.querySelector("[data-node-status]") as HTMLElement;
      expect(status.getAttribute("data-node-status")).toBe("ready"); expect(status.getAttribute("data-node-type")).toBe("mean");
      expect(status.textContent).toContain(`北交点 ${MEAN_NODE.north.toFixed(2)}°`); expect(status.textContent).toContain("平交点");
      expect(status.textContent).toContain("SE_MEAN_NODE"); expect(status.textContent).not.toContain("真交点");
      await waitFor(() => expect(collectAiSnapshots().find((item) => item.id === "planetarium.sky")).toBeTruthy());
      const snapshot = collectAiSnapshots().find((item) => item.id === "planetarium.sky")!;
      expect(snapshot.text).toContain("平交点（平均运动口径）"); expect(snapshot.text).not.toContain("真交点");
    });

    it("星历未标注口径：显示真实值但标「口径未标注」，不判定真/平交点", async () => {
      const { rpc } = makeNodesRpc([...planetBodies(), ...nodeBodies(TRUE_NODE, { withNodeType: false })]);
      const view = await renderPanel(rpc, "[data-node-status]");
      const status = view.container.querySelector("[data-node-status]") as HTMLElement;
      expect(status.getAttribute("data-node-status")).toBe("unlabeled"); expect(status.textContent).toContain(`北交点 ${TRUE_NODE.north.toFixed(2)}°`);
      expect(status.textContent).toContain("当前口径暂未标注"); expect(status.textContent).not.toContain("真交点");
      expect((view.container.querySelector('[data-source="nodes"]') as HTMLElement).getAttribute("data-ok")).toBe("0");
    });
  });

  describe("天文馆南北交点 · 缺数据 fail-closed", () => {
    it("chart3d 只出日月行星（无交点）：显式未取数，不补任何交点坐标", async () => {
      const { rpc } = makeNodesRpc(planetBodies());
      const view = await renderPanel(rpc, "[data-node-status]");
      const status = view.container.querySelector("[data-node-status]") as HTMLElement;
      expect(status.getAttribute("data-node-status")).toBe("missing"); expect(status.textContent).toContain("暂无数据");
      expect(status.textContent).toContain("北交点"); expect(status.textContent).not.toContain("真交点：");
      expect((view.container.querySelector('[data-source="nodes"]') as HTMLElement).getAttribute("data-ok")).toBe("0");
      expect(view.container.querySelector('[data-body-id="North Node"]')).toBeFalsy();
      expect(view.container.querySelector('[data-body-id="South Node"]')).toBeFalsy();
      await waitFor(() => expect(collectAiSnapshots().find((item) => item.id === "planetarium.sky")).toBeTruthy());
      const snapshot = collectAiSnapshots().find((item) => item.id === "planetarium.sky")!;
      expect(snapshot.text).toContain("南北交点：未取数"); expect(snapshot.text).not.toContain("真交点（Swiss SE_TRUE_NODE）");
    });

    it("只缺南交点：整体 fail-closed（不半真半假）", async () => {
      const { rpc } = makeNodesRpc([...planetBodies(), ...nodeBodies(TRUE_NODE, { only: "north" })]);
      const view = await renderPanel(rpc, "[data-node-status]");
      const status = view.container.querySelector("[data-node-status]") as HTMLElement;
      expect(status.getAttribute("data-node-status")).toBe("missing"); expect(status.textContent).toContain("南交点"); expect(status.textContent).toContain("暂无数据");
    });
  });
});
