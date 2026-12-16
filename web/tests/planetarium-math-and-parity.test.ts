import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { sha256, undoNormalizations } from "./helpers/vendoredSourceParity";
import * as Projection from "../src/platform/planetarium/planetariumProjection.js";
import * as Layers from "../src/platform/planetarium/planetariumLayers.js";
import * as LayerHost from "../src/platform/planetarium/layerHost.js";
import { SEVEN_LAYER_DEFINITIONS, SEVEN_LAYER_KEYS } from "../src/platform/planetarium/sevenLayers";
import { buildOverlayGeometry, originalRequestParams } from "../src/platform/planetarium/planetariumState";
import { northBasedAzimuth, skyPositionText } from "../src/planetarium/planetariumFormatters";
import {
  degToRad, radToDeg, normalizeDegrees, normalizeAzimuth, clamp, shortestArcDeg,
  calibBlendFactor, starTemperatureColor, inverseRefractionDeg, skyDirectionFromVector,
  angularSeparationDeg, parseGeoDegree, observerFromFields, observerFromData,
  easeInOutCubic, lerpNumber, formatDeg, formatNumber, su28SequenceIndex,
} from "../src/planetarium/planetariumMath";
import {
  SKY_RADIUS, BODY_RADIUS, STAR_RADIUS, LINE_RADIUS, BODY_LABELS, BODY_ENGLISH_LABELS,
  BODY_COLOR_RGB, SU28_SEQUENCE, STAR_MAG_LIMIT_MIN, STAR_MAG_LIMIT_MAX,
  DEFAULT_LAYERS, LAYER_GROUPS, PLANETARIUM_PRESETS, defaultPlanetariumMagLimit,
} from "../src/planetarium/planetariumConstants";

type Op = { op: "sub"; from: string; to: string; count: number };

const oracle: any = JSON.parse(readFileSync(path.resolve(process.cwd(), "tests/fixtures/planetarium-original-source-oracle.json"), "utf8"));
const META = oracle.meta as any;
const FILES = META.files as Record<string, any>;
const ROOT = path.resolve(process.cwd(), "src/platform/planetarium");
const BODY_MARK = META.bodyMark as string;

function replayOriginalBody(name: string): { meta: any; text: string } {
  const meta = FILES[name];
  const bytes = readFileSync(path.join(ROOT, name));
  expect(sha256(bytes), `${name} 落盘 sha256 与 fixture 不符`).toBe(meta.vendoredSha256);
  const text = bytes.toString("utf8");
  expect(text.startsWith(META.headerBegin), `${name} 必须带来源头`).toBe(true);
  expect(text.includes(meta.source), `${name} 头部必须记录原版路径`).toBe(true);
  expect(text.includes(meta.originalSha256), `${name} 头部必须记录原版 sha256`).toBe(true);
  const at = text.indexOf(BODY_MARK);
  expect(at, `${name} 缺正文开始标记`).toBeGreaterThanOrEqual(0);
  let body = text.slice(at + BODY_MARK.length);
  if (meta.trailer) {
    expect(body.endsWith(meta.trailer), `${name} 生成尾部与登记不符`).toBe(true);
    body = body.slice(0, body.length - meta.trailer.length);
  }
  return { meta, text: undoNormalizations(body, (meta.normalizations || []) as Op[], name) };
}

const colorShape = (value: any): any => {
  if (Array.isArray(value)) {
    if (value.length === 3 && value.every((item) => typeof item === "number" && Number.isFinite(item))) {
      return { r: value[0], g: value[1], b: value[2] };
    }
    return value.map(colorShape);
  }
  if (value && typeof value === "object") {
    const out: Record<string, any> = {};
    for (const key of Object.keys(value)) out[key] = colorShape(value[key]);
    return out;
  }
  return value;
};

const jsonify = (value: unknown) => (value === undefined ? null : JSON.parse(JSON.stringify(value)));
const allSevenLayers = (): Record<string, boolean> => {
  const layers: Record<string, boolean> = { ...(Layers.DEFAULT_LAYERS as any) };
  SEVEN_LAYER_KEYS.forEach((key) => { layers[key] = true; });
  return layers;
};
const GEOMETRY_FNS = new Set(["createOverlayLines", "createHouseLabels", "createZodiacSectors", "createSu28Sectors", "createTraditionalLayer"]);

function invoke(item: { module: string; fn: string; args: any[] }): unknown {
  const { module, fn, args } = item;
  if (module === "projection") {
    const target = (Projection as any)[fn];
    expect(typeof target, `vendored projection.${fn} 必须是函数`).toBe("function");
    return target(...args);
  }
  if (module !== "layers") throw new Error(`未知金标模块 ${module}`);
  if (fn === "const") {
    const value = (Layers as any)[args[0]];
    expect(value, `vendored layers.${args[0]} 必须存在`).toBeDefined();
    return value;
  }
  if (fn === "SU28_PALACE_COLORS") return (Layers as any).SU28_PALACE_COLORS;
  if (fn === "buildRequestParams") {
    const time = { format: (pattern: string) => (pattern === "YYYY/MM/DD" ? "2026/10/17" : "12:00:00"), ad: 1, zone: "+08:00" };
    return (Layers as any).buildRequestParams(args[0], time, args[2]);
  }
  if (GEOMETRY_FNS.has(fn)) {
    const host = LayerHost.createLayerHost({ layers: allSevenLayers() });
    LayerHost.attachLayerMethods(host, Layers);
    LayerHost.resetLayerRecord(host.record);
    (Layers as any)[fn](host, ...args);
    return LayerHost.snapshotLayerRecord(host.record);
  }
  if (fn === "layerAllowsMesh") return (Layers as any).layerAllowsMesh({ layers: args[1] }, args[0]);
  if (fn === "magVisible") return (Layers as any).magVisible({ magLimit: args[1] }, args[0]);
  const target = (Layers as any)[fn];
  expect(typeof target, `vendored layers.${fn} 必须是函数`).toBe("function");
  return target(...args);
}

describe("planetariumConstants", () => {
  it("按 v3.15 统一显示北起方位，并保留后端南起坐标", () => {
    expect([180, 270, 0, 90].map(northBasedAzimuth)).toEqual([0, 90, 180, 270]);
    expect(northBasedAzimuth(null)).toBeNull();
    expect(northBasedAzimuth("")).toBeNull();
    const item = { altitudeAppa: 12, azimuth: 303.09 };
    expect(skyPositionText(item)).toBe("高度 12° · 方位 123.09°");
    expect(item.azimuth).toBe(303.09);
  });

  it("defines standard celestial sphere radii hierarchy", () => {
    expect(SKY_RADIUS).toBeGreaterThan(BODY_RADIUS);
    expect(BODY_RADIUS).toBeGreaterThan(STAR_RADIUS);
    expect(STAR_RADIUS).toBeGreaterThan(LINE_RADIUS);
  });

  it("contains bilingual labels and RGB color vectors for all primary bodies", () => {
    for (const b of ["Sun", "Moon", "Mars", "Jupiter", "Saturn", "Venus", "Mercury"]) {
      expect(BODY_LABELS[b as keyof typeof BODY_LABELS]).toBeDefined();
      expect(BODY_ENGLISH_LABELS[b as keyof typeof BODY_ENGLISH_LABELS]).toBeDefined();
      const rgb = BODY_COLOR_RGB[b as keyof typeof BODY_COLOR_RGB];
      expect(rgb).toHaveLength(3);
      expect(rgb[0]).toBeGreaterThanOrEqual(0);
      expect(rgb[0]).toBeLessThanOrEqual(1);
    }
  });

  it("defines 28 lunar mansions in canonical order starting with Jiao", () => {
    expect(SU28_SEQUENCE).toHaveLength(28);
    expect(SU28_SEQUENCE[0]).toBe("角");
    expect(SU28_SEQUENCE[27]).toBe("轸");
  });

  it("has valid star magnitude bounds and default layers", () => {
    expect(STAR_MAG_LIMIT_MIN).toBe(1.0);
    expect(STAR_MAG_LIMIT_MAX).toBe(6.5);
    for (const key of ["stars", "threeEnclosures", "galacticEquator", "milkyWayGlow", "bodies", "atmosphere", "ground"] as const) {
      expect(DEFAULT_LAYERS[key]).toBe(true);
    }
    expect(LAYER_GROUPS.length).toBeGreaterThanOrEqual(5);
    expect(PLANETARIUM_PRESETS).toHaveLength(5);
    expect([5.2, 4.5]).toContain(defaultPlanetariumMagLimit());
  });
});

describe("planetariumMath", () => {
  it("converts between degrees and radians accurately", () => {
    expect(degToRad(180)).toBeCloseTo(Math.PI, 8);
    expect(radToDeg(Math.PI / 2)).toBeCloseTo(90, 8);
  });

  it("normalizes degrees to [0, 360)", () => {
    expect(normalizeDegrees(370)).toBeCloseTo(10);
    expect(normalizeDegrees(-30)).toBeCloseTo(330);
    expect(normalizeDegrees(720)).toBeCloseTo(0);
  });

  it("normalizes azimuth correctly", () => {
    expect(normalizeAzimuth(0)).toBe(180);
    expect(normalizeAzimuth(180)).toBe(0);
    expect(normalizeAzimuth(-90)).toBe(90);
  });

  it("clamps values within [min, max]", () => {
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(5, 0, 10)).toBe(5);
  });

  it("calculates shortest arc difference across 0/360 boundary", () => {
    expect(shortestArcDeg(10 - 350)).toBeCloseTo(20);
    expect(shortestArcDeg(350 - 10)).toBeCloseTo(-20);
    expect(shortestArcDeg(0)).toBe(0);
  });

  it("evaluates calibration blend factor smoothly", () => {
    const src = { _blendAt: 1000 };
    expect(calibBlendFactor(src, 1000)).toBeCloseTo(1);
    expect(calibBlendFactor(src, 1350)).toBeCloseTo(0.5);
    expect(calibBlendFactor(src, 1700)).toBe(0);
    expect(calibBlendFactor(src, 2000)).toBe(0);
  });

  it("computes star temperature RGB color according to Kelvin value", () => {
    const cool = starTemperatureColor({ colorTemperature: 3000 }, 1);
    expect(cool.r).toBeGreaterThan(cool.b);
    const hot = starTemperatureColor({ colorTemperature: 12000 }, 1);
    expect(hot.b).toBeGreaterThan(hot.r);
  });

  it("computes Bennett atmospheric refraction inverse mapping", () => {
    expect(inverseRefractionDeg(0)).toBeGreaterThan(0.4);
    expect(inverseRefractionDeg(90)).toBeCloseTo(0, 3);
  });

  it("converts sky vector back to altitude and azimuth", () => {
    expect(skyDirectionFromVector({ x: 0, y: 1, z: 0 })?.altitudeAppa).toBeCloseTo(90, 4);
    expect(skyDirectionFromVector({ x: 0, y: 0, z: -1 })?.altitudeAppa).toBeCloseTo(0, 4);
  });

  it("computes angular separation between unit vectors", () => {
    const a = { x: 1, y: 0, z: 0 }, b = { x: 0, y: 1, z: 0 };
    expect(angularSeparationDeg(a, b)).toBeCloseTo(90, 4);
    expect(angularSeparationDeg(a, a)).toBeCloseTo(0, 4);
  });

  it("parses diverse geographic coordinate string formats", () => {
    expect(parseGeoDegree(116.4)).toBe(116.4);
    expect(parseGeoDegree("39.9042")).toBeCloseTo(39.9042);
    expect(parseGeoDegree("116° 24' 00\" E")).toBeCloseTo(116.4, 2);
    expect(parseGeoDegree("73° 59' 00\" W")).toBeCloseTo(-73.9833, 2);
  });

  it("resolves observer geographic coordinates from form fields or data object", () => {
    expect(observerFromFields({ gpsLat: { value: 30.5 }, gpsLon: { value: 120.5 } }, null)).toMatchObject({ lat: 30.5, lon: 120.5 });
    expect(observerFromData({ lat: "22.5", lon: "114.0", jd: 2451545.0 })).toMatchObject({ lat: 22.5, lon: 114.0, jd: 2451545.0 });
  });

  it("indexes 28 lunar mansions in su28SequenceIndex", () => {
    expect(su28SequenceIndex({ name: "角宿" })).toBe(0);
    expect(su28SequenceIndex({ id: "角" })).toBe(0);
    expect(su28SequenceIndex({ displayName: "斗宿" })).toBe(7);
    expect(su28SequenceIndex({ name: "轸" })).toBe(27);
    expect(su28SequenceIndex({ name: "未知" })).toBe(-1);
  });

  it("formats degrees and numbers cleanly", () => {
    expect(formatDeg(12.3456)).toBe("12.346°");
    expect(formatDeg(null)).toBe("--");
    expect(formatNumber(12.3456, 2, "m")).toBe("12.35m");
    expect(formatNumber(undefined)).toBe("--");
  });

  it("performs cubic ease and number interpolation", () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
    expect(lerpNumber(10, 20, 0.5)).toBe(15);
  });
});

describe("天文馆 vendored 文件 · 原版 sha256 逐文件核对", () => {
  it("整文件副本：剥头 + 逆向归一化回放后与原版逐字节一致", () => {
    for (const name of ["planetariumProjection.js", "planetariumStarNames.js", "planetariumStarSearch.js"]) {
      const { meta, text } = replayOriginalBody(name);
      expect(meta.kind, `${name} 应为整文件随包`).toBe("js");
      expect(sha256(Buffer.from(text, "utf8")), `${name} 还原后必须与原版 sha256 一致`).toBe(meta.originalSha256);
    }
  });

  it("planetariumLayers.js：头记录原版 sha256 + 提取段 sha256，逆向回放后与提取段逐字节一致", () => {
    const { meta, text } = replayOriginalBody("planetariumLayers.js");
    expect(meta.kind).toBe("extracted-js");
    expect(meta.source).toBe("components/planetarium/PlanetariumBabylon.js");
    expect(sha256(Buffer.from(text, "utf8")), "提取段还原后 sha256 不符").toBe(meta.extractSha256);
    const bytes = readFileSync(path.join(ROOT, "planetariumLayers.js"), "utf8");
    expect(bytes.includes(`原版 sha256: ${meta.originalSha256}`), "头部必须记录 PlanetariumBabylon.js 原版 sha256").toBe(true);
    expect(bytes.includes(`提取段 sha256: ${meta.extractSha256}`), "头部必须记录提取段 sha256").toBe(true);
  });

  it("提取段 = 逐块原版行区间拼接（块 sha256/偏移逐块核对，七图层逻辑全部在列）", () => {
    const { meta, text } = replayOriginalBody("planetariumLayers.js");
    const buf = Buffer.from(text, "utf8");
    expect(buf.length, "提取段字节长度").toBe(meta.extractByteLength);
    const names = new Set<string>();
    for (const block of meta.blocks as Array<{ name: string; startLine: number; endLine: number; offset: number; length: number; sha256: string }>) {
      expect(sha256(buf.subarray(block.offset, block.offset + block.length)), `提取块 ${block.name} 哈希不符`).toBe(block.sha256);
      expect(block.startLine, `${block.name} 行号必须有效`).toBeGreaterThan(0);
      expect(block.endLine).toBeGreaterThanOrEqual(block.startLine);
      names.add(block.name);
    }
    for (const required of [
      "DEFAULT_LAYERS", "LAYER_GROUPS", "PROFESSIONAL_LAYERS", "SU28_SEQUENCE", "SU28_PALACE_COLORS",
      "su28SequenceIndex", "circularMidpoint", "houseDisplayName", "su28DisplayName", "preferredVisiblePoint",
      "allAboveHorizon", "shouldShowModeBoundItem", "toSkyVector", "observerFromData", "houseForLon",
      "zodiacInfoForLon", "starLimitForMag", "buildRequestParams", "createLine", "createShortRadialLine",
      "createOverlayLines", "createHouseLabels", "createZodiacSectors", "createSu28Sectors", "createTraditionalLayer",
      "magVisible", "layerAllowsMesh",
    ]) {
      expect(names.has(required), `提取块必须包含 ${required}`).toBe(true);
    }
  });
});

describe("天文馆七图层 · 原版定义与数据契约", () => {
  it("七图层键 = 原版 DEFAULT_LAYERS 中「默认开、移动端此前无数据」的七项", () => {
    expect(SEVEN_LAYER_KEYS).toEqual(["horizon", "equator", "ecliptic", "zodiacSectors", "houses", "su28Sectors", "beidou"]);
    const chips = new Map<string, string>();
    for (const group of Layers.LAYER_GROUPS as any[]) {
      for (const chip of group.chips || []) chips.set(chip[0], chip[1]);
    }
    for (const definition of SEVEN_LAYER_DEFINITIONS) {
      expect((Layers.DEFAULT_LAYERS as any)[definition.key], `${definition.key} 必须在原版 DEFAULT_LAYERS`).toBe(true);
      expect(definition.defaultOn, `${definition.key} 出厂开关必须与原版一致`).toBe(true);
      expect(definition.cn.length).toBeGreaterThan(0);
      expect(definition.cn, `${definition.key} 中文名必须与原版 chips 一致`).toBe(chips.get(definition.key));
    }
  });

  it("后端契约：overlay 几何常量与原版 _build_overlays 一致（73/35 点与 2° 黄道采样）", () => {
    const overlays = buildOverlayGeometry(2461330.5, { date: "2026/10/17", time: "12:00:00", zone: "+08:00", lat: 39.9, lon: 116.4 });
    expect(overlays.horizon.points.length).toBe(73);
    expect(overlays.meridian.points.length).toBe(35);
    expect(overlays.equator.points.length).toBe(73);
    expect(overlays.ecliptic.points.length).toBe(181);
    expect(overlays.zodiac.length).toBe(12);
    for (const sector of overlays.zodiac) {
      expect(sector.points.length).toBe(16);
      expect(sector.endLon - sector.startLon).toBe(30);
    }
  });

  it("客户端请求参数与 vendored buildRequestParams 逐字一致（原版口径）", () => {
    expect(originalRequestParams({ date: "2026-10-17", time: "12:00:00", zone: "+08:00", lat: 39.9, lon: 116.4, name: "观测地", pos: "北京", hsys: 1 }))
      .toMatchObject({ date: "2026/10/17", time: "12:00:00", ad: 1, hsys: 1, zodiacal: 0, siderealAyanamsa: "", doubingSu28: 0, southchart: 0, starLimit: 9000, lat: 39.9, lon: 116.4 });
  });

  it("真实后端样本（python 直执行原版 webplanetariumsrv.py）：12 天体 / 28 距星 / 7 北斗 / 12 宫", () => {
    const sample = META.backendContract.sample as any;
    expect(sample.bodies.length).toBe(12);
    expect(sample.traditions.su28.length).toBe(28);
    expect(sample.traditions.beidou.length).toBe(7);
    expect(sample.overlays.houses.length).toBe(12);
    expect(sample.overlays.horizon.points.length).toBe(73);
    expect(sample.overlays.meridian.points.length).toBe(35);
    expect(sample.overlays.equator.points.length).toBe(73);
    expect(sample.overlays.ecliptic.points.length).toBe(181);
    const ids = sample.bodies.map((body: any) => body.id);
    for (const required of ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]) expect(ids).toContain(required);
    for (const star of sample.traditions.su28) {
      expect(star.type).toBe("Fixed Star");
      expect(Number.isFinite(Number(star.ra))).toBe(true);
    }
  });

  it("端点契约登记：原版 /planetarium/state 字段与移动端 Rust 端点映射", () => {
    const contract = META.endpointContract as any;
    expect(contract.requestParams).toContain("includeRiseSet");
    expect(contract.requestParams).toContain("includeTrails");
    expect(contract.responseSections).toContain("overlays");
    expect(contract.responseSections).toContain("traditions");
    expect(contract.sevenLayerFields.horizon).toContain("overlays.horizon");
    expect(contract.mobileMapping.bodies).toContain("chart3d");
    expect(contract.mobileMapping.houses).toContain("astrology");
    expect(contract.mobileMapping.su28Sectors).toContain("astro_predictive_native");
    expect(contract.mobileMapping.beidou).toContain("未取数");
  });
});

describe("天文馆金标回放 · 与未改动原版逐例一致（≥300 例）", () => {
  const cases = oracle.cases as Array<{ module: string; fn: string; args: any[]; expected: unknown }>;

  it("金标规模与构成（覆盖投影 22 函数 + 七图层逻辑/几何）", () => {
    expect(cases.length, "planetarium 金标例数").toBeGreaterThanOrEqual(300);
    const kinds = new Set(cases.map((c) => `${c.module}.${c.fn}`));
    for (const needed of [
      "projection.projectedEquatorialItem", "projection.equatorialToHorizontal", "projection.eclipticToEquatorial",
      "projection.precessJ2000ToDate", "projection.riseTransitSet", "projection.sunEclipticLongitude",
      "layers.const", "layers.su28SequenceIndex", "layers.circularMidpoint", "layers.houseDisplayName",
      "layers.su28DisplayName", "layers.preferredVisiblePoint", "layers.allAboveHorizon",
      "layers.shouldShowModeBoundItem", "layers.toSkyVector", "layers.observerFromData", "layers.houseForLon",
      "layers.zodiacInfoForLon", "layers.starLimitForMag", "layers.buildRequestParams",
      "layers.createOverlayLines", "layers.createHouseLabels", "layers.createZodiacSectors",
      "layers.createSu28Sectors", "layers.createTraditionalLayer", "layers.layerAllowsMesh", "layers.magVisible",
    ]) {
      expect(kinds.has(needed), `金标必须覆盖 ${needed}`).toBe(true);
    }
  });

  it("vendored 模块逐例输出与未改动原版完全一致", () => {
    let checked = 0;
    for (const item of cases) {
      expect(colorShape(jsonify(invoke(item))), `${item.module}.${item.fn}`).toEqual(colorShape(item.expected));
      checked += 1;
    }
    expect(checked).toBe(cases.length);
  });

  it("宿区间几何 = 原版 createSu28Sectors（28 个真实际星区间，逐条线段与标签核销）", () => {
    const geometry = cases.filter((c) => c.fn === "createSu28Sectors");
    expect(geometry.length).toBeGreaterThanOrEqual(3);
    const first = geometry[0].expected as any;
    expect(first.lines.length).toBe(28); expect(first.texts.length).toBe(28);
    for (const line of first.lines) {
      expect(line.name.startsWith("su28-sector-")).toBe(true);
      expect(line.points.length).toBe(2);
      expect(line.metadata.layerKind).toBe("su28Sector");
    }
    for (const text of first.texts) {
      expect(text.text.endsWith("区间")).toBe(true);
      expect(text.parentName).toBe("su28-sector-layer");
    }
    const withPlanetMarker = geometry.find((c) => c.args[0].length === 29);
    expect(withPlanetMarker).toBeTruthy();
    expect((withPlanetMarker!.expected as any).lines.length).toBe(28);
  });

  it("北斗几何 = 原版 createTraditionalLayer（7 星 + 连线），宫位标签 = 原版 createHouseLabels", () => {
    const traditional = cases.filter((c) => c.fn === "createTraditionalLayer");
    const beidouExpected = traditional.find((c) => c.args[0] === "beidou")!.expected as any;
    expect(beidouExpected.spheres.length).toBe(7); expect(beidouExpected.lines.length).toBe(1);
    expect(beidouExpected.lines[0].name).toBe("beidou-line");
    const labels = cases.find((c) => c.fn === "createHouseLabels")!.expected as any;
    expect(labels.texts.length).toBe(12);
    for (const text of labels.texts) {
      expect(text.text.endsWith("宫")).toBe(true);
      expect(text.metadata.labelKind).toBe("houseSector");
    }
    const names = (cases.find((c) => c.fn === "createOverlayLines")!.expected as any).lines.map((line: any) => line.name);
    for (const required of ["horizon", "meridian", "equator", "ecliptic"]) expect(names).toContain(required);
  });

  it("图层门控（layerAllowsMesh）逐层开关回到原版语义", () => {
    const evalGate = (mesh: any, layers: any) => (Layers as any).layerAllowsMesh({ layers }, mesh);
    expect(evalGate({ name: "horizon", parent: { name: "overlay-layer" } }, { horizon: false })).toBe(false);
    expect(evalGate({ name: "ecliptic", parent: { name: "overlay-layer" } }, { ecliptic: true })).toBe(true);
    expect(evalGate({ name: "su28-sector-x", parent: { name: "su28-sector-layer" } }, { su28Sectors: false })).toBe(false);
    expect(evalGate({ name: "zodiac-3", parent: { name: "zodiac-sector-layer" } }, { zodiacSectors: true })).toBe(true);
    expect(cases.filter((c) => c.fn === "layerAllowsMesh").length).toBeGreaterThanOrEqual(10);
  });

  it("星等/星表筛选口径（starLimitForMag / magVisible）与原版逐档一致", () => {
    const limit = Layers.starLimitForMag as (mag: unknown) => number;
    expect(limit(6.5)).toBe(9000); expect(limit(6)).toBe(6000); expect(limit(5)).toBe(2200);
    expect(limit(4)).toBe(800); expect(limit(1)).toBe(800);
    expect((Layers as any).magVisible({ magLimit: 4 }, 3.9)).toBe(true);
    expect((Layers as any).magVisible({ magLimit: 4 }, 4.1)).toBe(false);
    expect((Layers as any).magVisible({ magLimit: 6.5 }, 6.4)).toBe(true);
  });
});
