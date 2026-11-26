import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PlanetariumLayersPanel } from "../src/renderers/planetarium/PlanetariumLayersPanel";
import {
  nodeTypeLabel,
  planetariumNodes,
  projectRealBodies,
} from "../src/platform/planetarium/planetariumState";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import type { PlanetariumRpc } from "../src/platform/planetarium";

/**
 * 天文馆南北交点（T1）：真实 Swiss 真交点 → 面板/2D 天图/快照真实渲染；
 * 缺数据或口径未标注时一律 fail-closed（不许出现平均运动点、不许把平交点写成真交点）。
 *
 * 金标来源（与 Rust 侧同一批真实 Swiss 值，JD 2461330.6666666665 = 2026-10-17 12:00 +08:00）：
 *  - 原版录制平交点（python 直执行未改动原版 webplanetariumsrv.py）：
 *    North Node 326.85902103008874 / South Node 146.85902103008874
 *    ← tests/fixtures/planetarium-original-source-oracle.json meta.backendContract.sample.bodies
 *  - 同刻 Swiss SE_TRUE_NODE 真交点：328.06234394816516 / 148.06234394816516
 *    （Rust `chart3d_state::tests::chart3d_node_longitudes_match_recorded_swiss_goldens`
 *      金标 + 月球密切轨道独立推导交叉验证，残差 < 0.001°）
 * 本文件只用这些真实值，不写任何近似/手造坐标。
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

/** 同刻真实 Swiss 值（见文件头金标来源）。 */
const TRUE_NODE = {
  north: 328.06234394816516,
  south: 148.06234394816516,
  speed: -0.04468836384629658,
  /** Swiss 对真交点返回的该处月球轨道半径（AU），≈393 700 km */
  dist: 0.0026321442355638053,
};
const MEAN_NODE = {
  north: 326.85902103008874,
  south: 146.85902103008874,
  speed: -0.05293601294490727,
  /** Swiss 对平交点返回的月球轨道半长轴（AU）= 384 400 km */
  dist: 0.0025695552897999907,
};
const NODE_DIST_NOTE = "交点＝月球轨道上的点，Swiss 返回该处月轨半径";

const CHART_PARAMS = { date: "2026-10-17", time: "12:00:00", zone: "+08:00", latitude: 39.9, longitude: 116.4 };

function planetBodies() {
  return SAMPLE.bodies
    .filter((body: any) => PLANET_IDS.includes(body.id))
    .map((body: any) => ({ id: body.id, lon: body.lon, lat: body.lat, dist: body.dist }));
}

function nodeBodies(
  values: { north: number; south: number; speed: number; dist: number },
  options: { nodeType?: "true" | "mean"; withNodeType?: boolean; only?: "north" | "south" } = {},
) {
  const withNodeType = options.withNodeType !== false;
  const type = options.nodeType || "true";
  const make = (id: string, lon: number) => ({
    id,
    lon,
    lat: 0,
    dist: values.dist,
    distDefined: true,
    distNote: NODE_DIST_NOTE,
    ...(withNodeType
      ? { nodeType: type, nodeSource: type === "true" ? "swiss-ephemeris SE_TRUE_NODE" : "swiss-ephemeris SE_MEAN_NODE" }
      : {}),
    lonspeed: values.speed,
  });
  const all = [make("North Node", values.north), make("South Node", values.south)];
  if (options.only === "north") return [all[0]];
  if (options.only === "south") return [all[1]];
  return all;
}

function makeRpc(bodies: any[]) {
  const calls = { chart3d: [] as any[] };
  const rpc: PlanetariumRpc = {
    chart3d: async (payload) => {
      calls.chart3d.push(payload);
      return { jd: JD, source: "swiss-ephemeris", bodies };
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
  await waitFor(() => expect(view.container.querySelector("[data-node-status]")).toBeTruthy());
  return view;
}

beforeEach(() => {
  cleanup();
  catalogMock.list = [];
  catalogMock.error = "";
  __resetAiSnapshots();
});

describe("天文馆南北交点 · 星历口径转发（不补默认值）", () => {
  it("projectRealBodies 逐体转发 nodeType/nodeSource/distDefined；星历没给就保持 undefined", () => {
    const request = { date: "2026-10-17", time: "12:00:00", zone: "+08:00", lat: 39.9, lon: 116.4 };
    const bodies = projectRealBodies(
      {
        source: "swiss-ephemeris",
        bodies: [...nodeBodies(TRUE_NODE), planetBodies().find((body: any) => body.id === "Sun")!],
      },
      JD,
      request,
    );
    const north = bodies.find((body) => body.id === "North Node")!;
    expect(north.name).toBe("北交点");
    expect(north.nodeType).toBe("true");
    expect(north.nodeSource).toBe("swiss-ephemeris SE_TRUE_NODE");
    expect(north.dist).toBe(TRUE_NODE.dist);
    expect(north.distDefined).toBe(true);
    expect(north.distNote).toBe(NODE_DIST_NOTE);
    expect(north.lon).toBe(TRUE_NODE.north);
    expect(north.lat).toBe(0);
    // 行星不带交点字段（不臆造口径）
    const sun = bodies.find((body) => body.id === "Sun")!;
    expect(sun.nodeType).toBeUndefined();
    expect(sun.distDefined).toBeUndefined();
    expect(sun.distNote).toBeUndefined();
    // 星历未标注 nodeType 时不补默认值
    const unlabeled = projectRealBodies(
      { source: "swiss-ephemeris", bodies: nodeBodies(TRUE_NODE, { withNodeType: false }) },
      JD,
      request,
    );
    expect(unlabeled.every((body) => body.nodeType === undefined)).toBe(true);
  });

  it("planetariumNodes：两体齐且口径标注 → ready 且互差 180°；缺体/未标注 → fail-closed", () => {
    const request = { date: "2026-10-17", time: "12:00:00", zone: "+08:00", lat: 39.9, lon: 116.4 };
    const bodiesOf = (payload: any[]) => projectRealBodies({ source: "swiss-ephemeris", bodies: payload }, JD, request);

    const ready = planetariumNodes(bodiesOf(nodeBodies(TRUE_NODE)));
    expect(ready.status).toBe("ready");
    expect(ready.gap).toBeCloseTo(180, 9);
    expect(ready.north!.lon).toBeCloseTo(TRUE_NODE.north, 9);
    expect(nodeTypeLabel(ready.north!.nodeType)).toContain("真交点");
    expect(nodeTypeLabel("mean")).toContain("平交点");
    expect(nodeTypeLabel(undefined)).toBe("口径未标注");

    const onlyNorth = planetariumNodes(bodiesOf(nodeBodies(TRUE_NODE, { only: "north" })));
    expect(onlyNorth.status).toBe("missing");
    expect(onlyNorth.gap).toBeNull();
    expect(onlyNorth.reason).toContain("南交点");
    expect(onlyNorth.south).toBeUndefined();

    const unlabeled = planetariumNodes(bodiesOf(nodeBodies(TRUE_NODE, { withNodeType: false })));
    expect(unlabeled.status).toBe("unlabeled");
    expect(unlabeled.gap).toBeCloseTo(180, 9);
    // 未标注口径时不得被当作真交点
    expect(nodeTypeLabel(unlabeled.north!.nodeType)).toBe("口径未标注");

    expect(planetariumNodes([]).status).toBe("missing");
  });
});

describe("天文馆南北交点 · 真实渲染", () => {
  it("真交点：面板显示真实黄经与互差 180°，南交点按真实地平高度绘制为空心交点标记", async () => {
    const { rpc, calls } = makeRpc([...planetBodies(), ...nodeBodies(TRUE_NODE)]);
    const view = await renderPanel(rpc);
    expect(calls.chart3d.length).toBe(1);
    // 请求形态不变（不含 includeNodes：Rust 侧默认 true，改它要同步契约测试）
    expect(calls.chart3d[0]).toEqual({
      date: "2026-10-17",
      time: "12:00:00",
      zone: "+08:00",
      latitude: 39.9,
      longitude: 116.4,
      gender: "male",
      options: { center: "geo", includeMoon: true },
    });

    const status = view.container.querySelector("[data-node-status]") as HTMLElement;
    expect(status.getAttribute("data-node-status")).toBe("ready");
    expect(status.getAttribute("data-node-type")).toBe("true");
    // 前端渲染的互差严格 180°（真值来自真实星历，不是本地推算）
    expect(status.getAttribute("data-node-gap")).toBe("180.000000");
    expect(status.textContent).toContain(`北交点 ${TRUE_NODE.north.toFixed(2)}°`);
    expect(status.textContent).toContain(`南交点 ${TRUE_NODE.south.toFixed(2)}°`);
    expect(status.textContent).toContain("真交点");
    expect(status.textContent).toContain("SE_TRUE_NODE");
    expect(status.textContent).not.toContain("平交点");

    // 交点源状态显示为真实取数
    expect((view.container.querySelector('[data-source="nodes"]') as HTMLElement).getAttribute("data-ok")).toBe("1");

    // 该时刻南交点在真实地平线上（原版录制 altitudeAppa≈36°）→ 必须画出空心交点标记
    const southMarker = view.container.querySelector('[data-body-id="South Node"]') as SVGGElement;
    expect(southMarker).toBeTruthy();
    expect(southMarker.getAttribute("data-body-kind")).toBe("node");
    expect(southMarker.getAttribute("data-node-type")).toBe("true");
    expect(southMarker.querySelector("text")!.textContent).toBe("☋南交点");
    expect(southMarker.querySelector("circle")!.getAttribute("fill")).toBe("none");

    // AI 快照带真实交点黄经与口径，且不把交点 0 距离写成真实地心距
    await waitFor(() => {
      expect(collectAiSnapshots().find((item) => item.id === "planetarium.sky")).toBeTruthy();
    });
    const snapshot = collectAiSnapshots().find((item) => item.id === "planetarium.sky")!;
    expect(snapshot.text).toContain(`南北交点：北交点 ${TRUE_NODE.north.toFixed(2)}°`);
    expect(snapshot.text).toContain(`南交点 ${TRUE_NODE.south.toFixed(2)}°`);
    expect(snapshot.text).toContain("真交点（Swiss SE_TRUE_NODE）");
    // 交点距离照实标注为月球轨道半径（不是 0、不是实体天体地心距）
    expect(snapshot.text).toContain("地心距 0.00263 AU（交点＝月球轨道上的点");
  });

  it("平交点（显式 nodeType:mean）：如实标成平交点，绝不写成真交点", async () => {
    const { rpc } = makeRpc([...planetBodies(), ...nodeBodies(MEAN_NODE, { nodeType: "mean" })]);
    const view = await renderPanel(rpc);
    const status = view.container.querySelector("[data-node-status]") as HTMLElement;
    expect(status.getAttribute("data-node-status")).toBe("ready");
    expect(status.getAttribute("data-node-type")).toBe("mean");
    expect(status.textContent).toContain(`北交点 ${MEAN_NODE.north.toFixed(2)}°`);
    expect(status.textContent).toContain("平交点");
    expect(status.textContent).toContain("SE_MEAN_NODE");
    expect(status.textContent).not.toContain("真交点");
    await waitFor(() => {
      expect(collectAiSnapshots().find((item) => item.id === "planetarium.sky")).toBeTruthy();
    });
    const snapshot = collectAiSnapshots().find((item) => item.id === "planetarium.sky")!;
    expect(snapshot.text).toContain("平交点（Swiss SE_MEAN_NODE，平均运动口径）");
    expect(snapshot.text).not.toContain("真交点");
  });

  it("星历未标注口径：显示真实值但标「口径未标注」，不判定真/平交点", async () => {
    const { rpc } = makeRpc([...planetBodies(), ...nodeBodies(TRUE_NODE, { withNodeType: false })]);
    const view = await renderPanel(rpc);
    const status = view.container.querySelector("[data-node-status]") as HTMLElement;
    expect(status.getAttribute("data-node-status")).toBe("unlabeled");
    expect(status.textContent).toContain(`北交点 ${TRUE_NODE.north.toFixed(2)}°`);
    expect(status.textContent).toContain("未标注口径");
    expect(status.textContent).not.toContain("真交点");
    // 源状态不算「真实取数完成」
    expect((view.container.querySelector('[data-source="nodes"]') as HTMLElement).getAttribute("data-ok")).toBe("0");
  });
});

describe("天文馆南北交点 · 缺数据 fail-closed", () => {
  it("chart3d 只出日月行星（无交点）：显式未取数，不补任何交点坐标", async () => {
    const { rpc } = makeRpc(planetBodies());
    const view = await renderPanel(rpc);
    const status = view.container.querySelector("[data-node-status]") as HTMLElement;
    expect(status.getAttribute("data-node-status")).toBe("missing");
    expect(status.textContent).toContain("未取数");
    expect(status.textContent).toContain("North Node");
    expect(status.textContent).not.toContain("真交点：");
    expect((view.container.querySelector('[data-source="nodes"]') as HTMLElement).getAttribute("data-ok")).toBe("0");
    expect(view.container.querySelector('[data-body-id="North Node"]')).toBeFalsy();
    expect(view.container.querySelector('[data-body-id="South Node"]')).toBeFalsy();

    await waitFor(() => {
      expect(collectAiSnapshots().find((item) => item.id === "planetarium.sky")).toBeTruthy();
    });
    const snapshot = collectAiSnapshots().find((item) => item.id === "planetarium.sky")!;
    expect(snapshot.text).toContain("南北交点：未取数");
    expect(snapshot.text).not.toContain("真交点（Swiss SE_TRUE_NODE）");
  });

  it("只缺南交点：整体 fail-closed（不半真半假）", async () => {
    const { rpc } = makeRpc([...planetBodies(), ...nodeBodies(TRUE_NODE, { only: "north" })]);
    const view = await renderPanel(rpc);
    const status = view.container.querySelector("[data-node-status]") as HTMLElement;
    expect(status.getAttribute("data-node-status")).toBe("missing");
    expect(status.textContent).toContain("南交点");
    expect(status.textContent).toContain("未取数");
  });
});
