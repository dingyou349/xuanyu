import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as Projection from "../src/platform/planetarium/planetariumProjection.js";
import * as Layers from "../src/platform/planetarium/planetariumLayers.js";
import * as LayerHost from "../src/platform/planetarium/layerHost.js";
import { SEVEN_LAYER_DEFINITIONS, SEVEN_LAYER_KEYS } from "../src/platform/planetarium/sevenLayers";
import { buildOverlayGeometry, originalRequestParams } from "../src/platform/planetarium/planetariumState";

/**
 * 天文馆 vendored 文件来源校验 + 原版金标逐例回放。
 *
 * 证明方式（fixture 由 scripts/generate-planetarium-oracle.cjs 生成）：
 *  1) 整文件副本：头记录原版路径 + 原版 sha256；**剥头**（取 bodyMark 之后）+ 登记的
 *     归一化（import 路径 / Color3/Vector3 / 类方法→函数）逐条**逆向回放**后，sha256
 *     必须等于原版 sha256（planetariumLayers.js 为「原版行区间逐字节连接」的提取段
 *     sha256；其头同时记录 PlanetariumBabylon.js 原版 sha256，逐块偏移/哈希见 meta.blocks）。
 *  2) cases[*] 金标 —— 由 esbuild/vm 直接执行**未改动的原版**冻结（投影为原版模块；
 *     图层为 PlanetariumBabylon.js 的逐字切片 + 记录型宿主；后端样本为 python 直执行
 *     未改动 webplanetariumsrv.py 的真实 swisseph 值）。此处用 vendored 模块按同一
 *     (module, fn, args) 回放，结果必须一致（颜色表示按归一化镜像对齐）。
 */

type Op = { op: "sub"; from: string; to: string; count: number };

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/planetarium-original-source-oracle.json"), "utf8"),
);
const META = oracle.meta as any;
const FILES = META.files as Record<string, any>;
const ROOT = path.resolve(process.cwd(), "src/platform/planetarium");
const BODY_MARK = META.bodyMark as string;

const sha256 = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");

function occurrences(text: string, needle: string): number {
  if (!needle) return 0;
  let n = 0;
  let at = text.indexOf(needle);
  while (at >= 0) {
    n += 1;
    at = text.indexOf(needle, at + needle.length);
  }
  return n;
}

/** 逆向回放声明变更：从 vendored 正文还原原版正文。 */
function undoNormalizations(vendoredBody: string, ops: Op[], label: string): string {
  let text = vendoredBody;
  for (let i = ops.length - 1; i >= 0; i -= 1) {
    const op = ops[i];
    expect(op.op, `${label} 只登记 sub 归一化`).toBe("sub");
    expect(occurrences(text, op.to), `${label} 逆向(${i}) 期望 ${op.count} 处 ${JSON.stringify(op.to).slice(0, 60)}`).toBe(op.count);
    text = text.split(op.to).join(op.from);
  }
  return text;
}

/** 正文（剥头、剥生成尾部）→ 逆向归一化 → 原版字节。 */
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

/**
 * 颜色形状对齐：vendored 归一化把 Color3 记成 [r,g,b]，原版金标记成 {r,g,b}。
 * 仅对「恰好 3 个有限数字」的数组做镜像映射（其余数组按元素递归）。
 */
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

/** 与生成脚本同式的调用：const 取常量；几何方法走记录型宿主；其余直接调用。 */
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
  if (fn === "SU28_PALACE_COLORS") {
    // 常量（原版为 BABYLON.Color3[4]，vendored 归一化为 [r,g,b][]；颜色形状由 colorShape 对齐）
    return (Layers as any).SU28_PALACE_COLORS;
  }
  if (fn === "buildRequestParams") {
    // 记录时 time 为对象（format 函数被 JSON 化掉）——按生成脚本同式重建。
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
  if (fn === "layerAllowsMesh") {
    return (Layers as any).layerAllowsMesh({ layers: args[1] }, args[0]);
  }
  if (fn === "magVisible") {
    return (Layers as any).magVisible({ magLimit: args[1] }, args[0]);
  }
  const target = (Layers as any)[fn];
  expect(typeof target, `vendored layers.${fn} 必须是函数`).toBe("function");
  return target(...args);
}

describe("天文馆 vendored 文件 · 原版 sha256 逐文件核对", () => {
  it("整文件副本：剥头 + 逆向归一化回放后与原版逐字节一致", () => {
    const whole = ["planetariumProjection.js", "planetariumStarNames.js", "planetariumStarSearch.js"];
    for (const name of whole) {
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
      "zodiacInfoForLon", "starLimitForMag", "buildRequestParams",
      "createLine", "createShortRadialLine", "createOverlayLines", "createHouseLabels",
      "createZodiacSectors", "createSu28Sectors", "createTraditionalLayer", "magVisible", "layerAllowsMesh",
    ]) {
      expect(names.has(required), `提取块必须包含 ${required}`).toBe(true);
    }
  });
});

describe("天文馆七图层 · 原版定义与数据契约", () => {
  it("七图层键 = 原版 DEFAULT_LAYERS 中「默认开、移动端此前无数据」的七项", () => {
    expect(SEVEN_LAYER_KEYS).toEqual(["horizon", "equator", "ecliptic", "zodiacSectors", "houses", "su28Sectors", "beidou"]);
    for (const definition of SEVEN_LAYER_DEFINITIONS) {
      expect((Layers.DEFAULT_LAYERS as any)[definition.key], `${definition.key} 必须在原版 DEFAULT_LAYERS`).toBe(true);
      expect(definition.defaultOn, `${definition.key} 出厂开关必须与原版一致`).toBe(true);
      expect(definition.cn.length).toBeGreaterThan(0);
    }
    // 中文名逐字取自原版 LAYER_GROUPS chips
    const chips = new Map<string, string>();
    for (const group of Layers.LAYER_GROUPS as any[]) {
      for (const chip of group.chips || []) chips.set(chip[0], chip[1]);
    }
    for (const definition of SEVEN_LAYER_DEFINITIONS) {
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
    const params = originalRequestParams({ date: "2026-10-17", time: "12:00:00", zone: "+08:00", lat: 39.9, lon: 116.4, name: "观测地", pos: "北京", hsys: 1 });
    expect(params.date).toBe("2026/10/17");
    expect(params.time).toBe("12:00:00");
    expect(params.ad).toBe(1);
    expect(params.hsys).toBe(1);
    expect(params.zodiacal).toBe(0);
    expect(params.siderealAyanamsa).toBe("");
    expect(params.doubingSu28).toBe(0);
    expect(params.southchart).toBe(0);
    expect(params.starLimit).toBe(9000);
    expect(params.lat).toBe(39.9);
    expect(params.lon).toBe(116.4);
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
    for (const required of ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]) {
      expect(ids, `后端样本必须包含 ${required}`).toContain(required);
    }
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
      const got = colorShape(jsonify(invoke(item)));
      expect(got, `${item.module}.${item.fn}(${JSON.stringify(item.args).slice(0, 120)}) 与金标不符`)
        .toEqual(colorShape(item.expected));
      checked += 1;
    }
    expect(checked).toBe(cases.length);
  });

  it("宿区间几何 = 原版 createSu28Sectors（28 个真实际星区间，逐条线段与标签核销）", () => {
    const geometry = cases.filter((c) => c.fn === "createSu28Sectors");
    expect(geometry.length).toBeGreaterThanOrEqual(3);
    const first = geometry[0].expected as any;
    expect(first.lines.length).toBe(28);
    expect(first.texts.length).toBe(28);
    for (const line of first.lines) {
      expect(line.name.startsWith("su28-sector-")).toBe(true);
      expect(line.points.length).toBe(2);
      expect(line.metadata.layerKind).toBe("su28Sector");
    }
    for (const text of first.texts) {
      expect(text.text.endsWith("区间")).toBe(true);
      expect(text.parentName).toBe("su28-sector-layer");
    }
    // 恒星以外的元素（原版 fillPlanetSu28 行星标记）不得分界：28 恒星 + 1 行星标记 → 仍 28 区间。
    const withPlanetMarker = geometry.find((c) => c.args[0].length === 29);
    expect(withPlanetMarker, "必须冻结含行星标记的宿区间例").toBeTruthy();
    expect((withPlanetMarker!.expected as any).lines.length).toBe(28);
  });

  it("北斗几何 = 原版 createTraditionalLayer（7 星 + 连线），宫位标签 = 原版 createHouseLabels", () => {
    const traditional = cases.filter((c) => c.fn === "createTraditionalLayer");
    const beidou = traditional.find((c) => c.args[0] === "beidou")!;
    const beidouExpected = beidou.expected as any;
    expect(beidouExpected.spheres.length).toBe(7);
    expect(beidouExpected.lines.length).toBe(1);
    expect(beidouExpected.lines[0].name).toBe("beidou-line");
    const labels = cases.find((c) => c.fn === "createHouseLabels")!.expected as any;
    expect(labels.texts.length).toBe(12);
    for (const text of labels.texts) {
      expect(text.text.endsWith("宫")).toBe(true);
      expect(text.metadata.labelKind).toBe("houseSector");
    }
    const overlaysCase = cases.find((c) => c.fn === "createOverlayLines")!.expected as any;
    const names = overlaysCase.lines.map((line: any) => line.name);
    for (const required of ["horizon", "meridian", "equator", "ecliptic"]) {
      expect(names, `createOverlayLines 必须画出 ${required}`).toContain(required);
    }
  });

  it("图层门控（layerAllowsMesh）逐层开关回到原版语义", () => {
    const gates = cases.filter((c) => c.fn === "layerAllowsMesh");
    const evalGate = (mesh: any, layers: any) => (Layers as any).layerAllowsMesh({ layers }, mesh);
    expect(evalGate({ name: "horizon", parent: { name: "overlay-layer" } }, { horizon: false })).toBe(false);
    expect(evalGate({ name: "ecliptic", parent: { name: "overlay-layer" } }, { ecliptic: true })).toBe(true);
    expect(evalGate({ name: "su28-sector-x", parent: { name: "su28-sector-layer" } }, { su28Sectors: false })).toBe(false);
    expect(evalGate({ name: "zodiac-3", parent: { name: "zodiac-sector-layer" } }, { zodiacSectors: true })).toBe(true);
    expect(gates.length).toBeGreaterThanOrEqual(10);
  });

  it("星等/星表筛选口径（starLimitForMag / magVisible）与原版逐档一致", () => {
    const limit = Layers.starLimitForMag as (mag: unknown) => number;
    expect(limit(6.5)).toBe(9000);
    expect(limit(6)).toBe(6000);
    expect(limit(5)).toBe(2200);
    expect(limit(4)).toBe(800);
    expect(limit(1)).toBe(800);
    expect((Layers as any).magVisible({ magLimit: 4 }, 3.9)).toBe(true);
    expect((Layers as any).magVisible({ magLimit: 4 }, 4.1)).toBe(false);
    expect((Layers as any).magVisible({ magLimit: 6.5 }, 6.4)).toBe(true);
  });
});
