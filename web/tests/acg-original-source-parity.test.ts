import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import * as d3 from "d3";
import oracle from "./fixtures/acg-original-source-oracle.json";
import uiSharingSource from "./fixtures/ui-sharing-source-adaptations.json";
import shadcnOverrides from "./fixtures/shadcn-source-overrides.json";
import glassySourceOverrides from "./fixtures/acg-glassy-source-overrides.json";
import appearanceV3132Override from "./fixtures/acg-v3132-appearance-override.json";
import layersV314Override from "./fixtures/acg-v314-layers-source.json";
import classicalV314Source from "./fixtures/astro-classical-v314-source.json";
import AcgD3Map, { STYLES, acgColors } from "../src/platform/acg/AcgD3Map.jsx";
import * as AcgHelper from "../src/platform/acg/AcgHelper.js";
import * as Interp from "../src/platform/acg/interpretations.zh.js";
import AstroAcg, { ACG_PAGE_SETTINGS, resolveRelZone } from "../src/platform/acg/AstroAcg.jsx";
import * as PageSettings from "../src/platform/acg/pageSettingsStore.js";
import * as AcgSnapshot from "../src/platform/acg/acgSnapshot.js";
import { restoreV314AcgSource } from "./support/acgV315Source";

/**
 * 占星地图 / ACG 逐字移植验收。
 *
 * 原版链路（星阙 Windows astrostudyui）：
 *   components/acg/{AstroAcg,AcgD3Map,AcgCompassDial,AcgPointPanel,AcgReferencePanel,AstroLinesSelector,AcgHelper}.js
 *     + components/acg/interpretations.zh.js + components/acg/world.geo.json
 *     → utils/{acgSnapshot,zoomDomain,chartDrawGuard,appearance,safeStorage,pageSettingsStore}.js
 *   线数据来源: **后端** /location/acg（astrostudysrv → Python astrostudy/acg/ACGraph.py，Swiss Ephemeris）。
 *     本仓未移植该引擎 → 面板 fail-closed 显式「未取数」；本测试冻结原版 Python 实算结果（≥200 组）作为金标，
 *     供面板测试以**真实线数值**渲染（严禁以近似算法冒充本地可算）。
 *
 * 1) meta.files[*] 整文件逐字副本：头记录原版路径 + 原版 sha256；声明的 import 归一化逐条逆向回放后
 *    （JSX 文件另记 .js→.jsx 模块格式改动，内容不变）字节 sha256 必须等于原版 sha256。world.geo.json 逐字节。
 * 2) meta.shims[*] 移动端 shim（xq-ui / antd / moment / request / constants / timezone / perfMark / dateTimeInfo）
 *    单独登记，不被冒充为原版逐字副本；astroHelper.js 为原版 AstroHelper 两个函数的逐字提取。
 * 3) jsCases[*] 由**未改动原版文件**经 esbuild 独立执行产出的金标（含 splitAtDateline 逐字提取段）。
 * 4) acgBackend 为原版 Python ACGraph.py 的实算结果（线数值），本测试核对几何不变量与完整性。
 */

type Op = { op: "sub"; from: string; to: string; count: number };

const META = (oracle as any).meta as any;
// 保留原版冻结金标；本地 UI 适配单独登记，并仍逐项逆向还原到原版校验值。
const FILES = { ...Object.fromEntries(Object.entries(META.files).filter(([name]) => name !== "safeStorage.js")),
  "AcgCompassDial.jsx": { ...META.files["AcgCompassDial.jsx"],
    vendoredSha256: shadcnOverrides.acg.files["AcgCompassDial.jsx"].vendoredSha256,
    normalizations: [...META.files["AcgCompassDial.jsx"].normalizations, ...shadcnOverrides.acg.files["AcgCompassDial.jsx"].normalizations],
  }, "appearance.js": { ...META.files["appearance.js"],
  vendoredSha256: appearanceV3132Override.vendoredSha256,
  normalizations: [...META.files["appearance.js"].normalizations, ...appearanceV3132Override.normalizations],
}, ...layersV314Override.files, ...classicalV314Source.acgFiles } as Record<string, any>;
const SHIMS = { ...META.shims, "antd.jsx": { ...META.shims["antd.jsx"], ...shadcnOverrides.acg.shims["antd.jsx"] }, "xq-ui.jsx": { ...META.shims["xq-ui.jsx"], ...glassySourceOverrides.xqUi, ...shadcnOverrides.acg.shims["xq-ui.jsx"] }, ...Object.fromEntries(Object.entries(layersV314Override.shims).filter(([name])=>/\.[jt]sx?$/.test(name))), "safeStorage.js": classicalV314Source.acgStorageShim, ...uiSharingSource.acgShims } as Record<string, any>;
const ROOT = path.resolve(process.cwd(), "src/platform/acg");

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

function undoNormalizations(vendoredBody: string, ops: Op[], label: string): string {
  let text = vendoredBody;
  for (let i = ops.length - 1; i >= 0; i -= 1) {
    const op = ops[i];
    expect(op.op, `${label} 只登记 sub 归一化`).toBe("sub");
    expect(occurrences(text, op.to), `${label} 逆向(${i}) 期望 ${op.count} 处`).toBe(op.count);
    text = text.split(op.to).join(op.from);
  }
  return text;
}

/** 与生成脚本同式的函数体抠取（行首 `function NAME(`，大括号配平）。 */
function extractFunctionText(text: string, name: string): string {
  const lines = text.split(/\r?\n/);
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (new RegExp(`^(export )?function ${name}\\s*\\(`).test(lines[i])) { start = i; break; }
  }
  expect(start, `${name} 在 vendored 文件中必须存在`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let i = start; i < lines.length; i += 1) {
    for (const ch of lines[i]) {
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
    }
    if (depth === 0 && i > start) return lines.slice(start, i + 1).join("\n");
  }
  throw new Error(`${name} 未闭合`);
}

/** 逐字抠出并以真值执行（正文与 vendored 文件一致 → 执行的就是随包逻辑）。 */
function evalExtractedFunction<T = any>(text: string, name: string): T {
  const body = extractFunctionText(text, name);
  // eslint-disable-next-line no-new-func
  return new Function(`${body}; return ${name};`)() as T;
}

const jsonStable = (value: any) => JSON.parse(JSON.stringify(value === undefined ? null : value, (_k, v) => {
  if (typeof v === "number" && !Number.isFinite(v)) return Number.isNaN(v) ? "__NaN__" : (v > 0 ? "__Infinity__" : "__-Infinity__");
  return v;
}));

/** 与生成期同式的字段包（date/time 仅暴露 format）。 */
function rehydrateFields(plain: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [key, value] of Object.entries(plain)) {
    if (key === "date") {
      out[key] = { value: { ad: plain.ad === undefined ? 1 : plain.ad, zone: plain.zone, format: (fmt: string) => (fmt === "YYYY/MM/DD" ? value : `${value}`) } };
    } else if (key === "time") {
      out[key] = { value: { format: (fmt: string) => (fmt === "HH:mm:ss" ? value : `${value}`) } };
    } else {
      out[key] = { value };
    }
  }
  return out;
}

function rehydrateState(plain: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = { ...plain };
  const momentLike = (text: string) => {
    const m: any = { format: () => text };
    m.clone = () => m;
    m.add = () => m;
    return m;
  };
  if (typeof plain.ccgDate === "string") out.ccgDate = momentLike(plain.ccgDate);
  if (typeof plain.relDate === "string") out.relDate = momentLike(plain.relDate);
  return out;
}

const mapModule = () => {
  const instance = new (AcgD3Map as any)({ value: null, lines: null, mapStyle: "classic" });
  instance.size = { w: 960, h: 480 };
  return instance;
};

let vendoredMapText: string | null = null;
async function mapText(): Promise<string> {
  if (!vendoredMapText) vendoredMapText = await readFile(path.join(ROOT, "AcgD3Map.jsx"), "utf8");
  return vendoredMapText;
}
let worldGeo: any = null;
async function world(): Promise<any> {
  if (!worldGeo) worldGeo = (await import("../src/platform/acg/world.geo.json")).default;
  return worldGeo;
}
let vendoredPageText: string | null = null;
async function pageText(): Promise<string> {
  if (!vendoredPageText) vendoredPageText = await readFile(path.join(ROOT, "AstroAcg.jsx"), "utf8");
  return vendoredPageText;
}

async function runCase(item: any): Promise<any> {
  const input = item.input;
  switch (item.fn) {
    case "getAllLines":
      return AcgHelper.getAllLines();
    case "getAsteroidLines":
      return AcgHelper.getAsteroidLines();
    case "hasAsteroidLine":
      return AcgHelper.hasAsteroidLine(input);
    case "getInterp":
      return Interp.getInterp(input[0], input[1]);
    case "planetAngle":
      return Interp.planetAngle(input[0], input[1]);
    case "lsDirection":
      return Interp.lsDirection(input);
    case "paranStage":
      return Interp.paranStage(input);
    case "starMeaning":
      return Interp.starMeaning(input);
    case "sensitiveMeaning":
      return Interp.sensitiveMeaning(input);
    case "zoneMeaning":
      return Interp.zoneMeaning(input);
    case "splitAtDateline": {
      const fn = await mapText().then((text) => evalExtractedFunction<(points: any[]) => any>(text, "splitAtDateline"));
      return fn(input.points);
    }
    case "buildCurveLUT": {
      const map = mapModule();
      const lut = map.buildCurveLUT(input.pts, input.w);
      return Array.from(lut.lut);
    }
    case "lineVisible": {
      const map = new (AcgD3Map as any)({ value: null, lines: input.lines === null ? null : new Set(input.lines), mapStyle: "classic" });
      return map.lineVisible(input.planet, input.field);
    }
    case "makeProjection": {
      const map = mapModule();
      map.props = { ...map.props, projection: input.projection };
      const proj = map.makeProjection(input.w, input.h);
      return input.points.map((pt: number[]) => {
        const xy = proj(pt);
        return Array.isArray(xy) ? [Number(xy[0].toFixed(6)), Number(xy[1].toFixed(6))] : null;
      });
    }
    case "geoPath": {
      const map = mapModule();
      map.props = { ...map.props, projection: input.projection };
      const proj = map.makeProjection(input.w, input.h);
      const p = d3.geoPath(proj);
      const geo = await world();
      const ds = geo.features.map((f: any) => p(f) || "");
      return {
        featureCount: geo.features.length,
        dLenTotal: ds.join("").length,
        dSha: sha256(ds.join("|")),
        firstFeatureD: ds[0],
      };
    }
    case "validateSettingValue":
      return PageSettings.validateSettingValue(input.spec, input.value);
    case "acgPageSettings": {
      const defaults = ACG_PAGE_SETTINGS.defaults();
      return { key: ACG_PAGE_SETTINGS.key, fields: ACG_PAGE_SETTINGS.fields.slice().sort(), defaults: jsonStable(defaults) };
    }
    case "resolveRelZone":
      return resolveRelZone(input.relZone, input.relPos, input.relDate ? { format: () => input.relDate } : null, input.fallbackZone);
    case "fieldsToParams": {
      const fn = await pageText().then((text) => evalExtractedFunction<(fields: any) => any>(text, "fieldsToParams"));
      return fn(rehydrateFields(input.fields));
    }
    case "genParams": {
      const page: any = new (AstroAcg as any)({ fields: rehydrateFields(input.fields) });
      page.state = { ...page.state, ...rehydrateState(input.state) };
      return page.genParams();
    }
    case "acgSnapshotText": {
      const data = (oracle as any).acgBackend.full[input.fullIndex].data;
      AcgSnapshot.setAcgSnapshot(data, input.uiState || {});
      const text = AcgSnapshot.buildAcgSectionText();
      AcgSnapshot.clearAcgSnapshot();
      return text;
    }
    case "acgArgs": {
      return { colors: acgColors(!!input.dark), styles: Object.keys(STYLES) };
    }
    default:
      throw new Error(`未知金标 fn: ${item.fn}`);
  }
}

describe("占星地图 / ACG vendored 文件 · 原版 sha256 逐文件核对", () => {
  it("每个整文件副本：头记录来源 + 原版 sha256，正文逆向归一化后与原版逐字节一致", async () => {
    const names = Object.keys(FILES).sort();
    expect(names.length, "vendored 文件数").toBeGreaterThanOrEqual(14);
    for (const name of names) {
      const entry = FILES[name];
      const text = restoreV314AcgSource(name, await readFile(path.join(ROOT, name), "utf8"));
      const bytes = Buffer.from(text, "utf8");
      expect(sha256(bytes), `${name} 落盘 sha256 与 fixture 不符`).toBe(entry.vendoredSha256);
      expect(text.startsWith(META.headerBegin), `${name} 必须带来源头`).toBe(true);
      expect(text.includes(entry.source), `${name} 头部必须记录原版路径`).toBe(true);
      expect(text.includes(entry.originalSha256), `${name} 头部必须记录原版 sha256`).toBe(true);
      const body = text.slice(text.indexOf(META.bodyMark) + META.bodyMark.length);
      const original = undoNormalizations(body, entry.normalizations as Op[], name);
      expect(sha256(Buffer.from(original, "utf8")), `${name} 正文还原后必须与原版逐字节一致`)
        .toBe(entry.originalSha256);
    }
  });

  it("world.geo.json 逐字节随包（无头），要素数 / bbox 与生成期一致", async () => {
    const bytes = await readFile(path.join(ROOT, "world.geo.json"));
    expect(sha256(bytes)).toBe(META.worldGeo.originalSha256);
    expect(sha256(bytes)).toBe(META.worldGeo.vendoredSha256);
    const geo = JSON.parse(bytes.toString("utf8"));
    expect(geo.type).toBe("FeatureCollection");
    expect(geo.features.length).toBe(META.worldGeo.featureCount);
    expect(META.worldGeo.featureCount).toBeGreaterThan(100);
  });

  it("移动端 shim 单独登记（不被冒充为原版逐字副本），astroHelper 为原版函数逐字提取", async () => {
    const names = Object.keys(SHIMS).sort();
    expect(names.length).toBeGreaterThanOrEqual(8);
    for (const name of names) {
      const entry = SHIMS[name];
      const text = await readFile(path.join(ROOT, name), "utf8");
      expect(sha256(text), `${name} 整文件 sha256`).toBe(entry.sha256);
      if (entry.uiBaselineSha256) expect(sha256(undoNormalizations(text, entry.normalizations, name)), `${name} shared UI adapters restore pre-task bytes`).toBe(entry.uiBaselineSha256);
      expect(["mobile-shim", "extracted-shim"]).toContain(entry.kind);
      if (entry.kind === "mobile-shim") {
        expect(entry.source, `${name} 若声称为原版提取必须给出原版路径`).toBeNull();
        expect(text.includes("移动端 shim") || text.includes("移动端"), `${name} 必须自证为移动端实现`).toBe(true);
      } else {
        expect(text).toContain(entry.source);
        expect(text).toContain(entry.originalSha256);
        for (const [fn, slice] of Object.entries(entry.slices as Record<string, any>)) {
          expect((slice as any).source).toBe(entry.source);
          expect(sha256(extractFunctionText(text, fn)), `${name}#${fn}（原版行 ${(slice as any).startLine}-${(slice as any).endLine}）`)
            .toBe((slice as any).sha256);
        }
      }
    }
    const helper = SHIMS["astroHelper.js"];
    expect(helper.kind).toBe("extracted-shim");
    expect(Object.keys(helper.slices).sort()).toEqual(["convertLatStrToDegree", "convertLonStrToDegree"]);
    expect(helper.source).toBe("components/astro/AstroHelper.js");
  });

  it("目录内所有 js/jsx 文件都已在 fixture 登记（无匿名副本）", async () => {
    const listed = (await readdir(ROOT)).filter((f) => f.endsWith(".js") || f.endsWith(".jsx")).sort();
    const declared = [...Object.keys(FILES), ...Object.keys(SHIMS)].sort();
    expect(listed).toEqual(declared);
  });
});

describe("占星地图 / ACG 原版金标逐例回放（esbuild 执行未改动原版文件）", () => {
  const cases = (oracle as any).jsCases as any[];

  it("金标规模与覆盖面", () => {
    expect(cases.length).toBeGreaterThanOrEqual(200);
    const fns = new Set(cases.map((c) => c.fn));
    for (const fn of ["splitAtDateline", "buildCurveLUT", "lineVisible", "makeProjection", "geoPath", "getAllLines", "getInterp", "genParams", "fieldsToParams", "resolveRelZone", "acgPageSettings", "acgSnapshotText", "validateSettingValue", "hasAsteroidLine"]) {
      expect(fns.has(fn), `金标必须覆盖 ${fn}`).toBe(true);
    }
  });

  it("逐例比对（函数体与随包文件一致）", async () => {
    for (const item of cases) {
      const actual = await runCase(item);
      let expected = item.expected;
      // Preserve the older independent captures. v3.14 adds four preferences
      // and removes the unused vibration preference in favour of showVibration.
      if (item.fn === 'acgPageSettings') {
        const defaults = { ...expected.defaults, eclipse: 'off', eclipseFilter: 'any', climes: 'off', climesObliquity: 'date' };
        delete defaults.vibration;
        expected = { ...expected, fields: [...expected.fields.filter((key: string) => key !== 'vibration'), 'eclipse', 'eclipseFilter', 'climes', 'climesObliquity'].sort(), defaults };
      } else if (item.fn === 'genParams') {
        expected = { ...expected, vibration: item.input.state?.showVibration ? '1' : '0' };
      }
      expect(jsonStable(actual), `${item.fn}${item.label ? ` · ${item.label}` : ""}`).toEqual(expected);
    }
  });

  it("interpretations.zh 全部导出表与随包副本逐字段一致", () => {
    const tables = (oracle as any).interpTables as Record<string, any>;
    expect(Object.keys(tables).sort()).toEqual(
      ["PLANET_THEME", "ANGLE_THEME", "ANGLE_NAME", "PLANET_ANGLE", "LS_DIRECTION", "PARAN_STAGE", "STAR_MEANING", "ANGLE_EXTRA", "SENSITIVE_MEANING", "SPECIAL_MEANING", "ZONE_MEANING"].sort(),
    );
    for (const [name, table] of Object.entries(tables)) {
      expect(jsonStable((Interp as any)[name]), `interpretations.zh#${name}`).toEqual(table);
    }
  });
});

describe("占星地图 / ACG 线数据金标（原版后端 Python ACGraph.py 实算）", () => {
  const backend = (oracle as any).acgBackend as any;

  it("引擎来源与 sha256 登记，强调本仓无本地引擎（fail-closed）", () => {
    expect(backend.engine.source).toContain("astrostudy/acg/ACGraph.py");
    expect(backend.engine.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(backend.engine.entry).toContain("compute()");
    expect(backend.note).toContain("后端");
  });

  it("≥200 组不同出生时刻/经纬度/黄道制", () => {
    expect(backend.caseCount).toBeGreaterThanOrEqual(200);
    expect(backend.cases.length).toBe(backend.caseCount);
    const modes = new Set(backend.cases.map((c: any) => c.input.mode || "mundo"));
    expect(modes.size).toBeGreaterThanOrEqual(2);
    const lats = new Set(backend.cases.map((c: any) => c.input.lat));
    expect(lats.size).toBeGreaterThanOrEqual(5);
    const dates = new Set(backend.cases.map((c: any) => c.input.date));
    expect(dates.size).toBeGreaterThanOrEqual(10);
  });

  it("每条行星线：四线齐全，MC/IC 与升落曲线端点满足原版几何不变量", () => {
    for (const item of backend.cases) {
      const meta = item.meta;
      expect(typeof meta.gmst).toBe("number");
      expect(typeof meta.obliquity).toBe("number");
      // 日心档只保留绕日天体（原版 HELIO_OBJECTS），其余档 15 体齐全
      expect(Object.keys(item.planets).length).toBeGreaterThanOrEqual(item.meta.coord === "helio" ? 9 : 14);
      for (const [id, p] of Object.entries<any>(item.planets)) {
        const where = `${item.input.date} ${item.input.time} ${id}`;
        expect(typeof p.ra, where).toBe("number");
        expect(typeof p.decl, where).toBe("number");
        // ic = mc + 180（norm180）
        const mc = p.lines.mc.lon;
        const ic = p.lines.ic.lon;
        const diff = ((ic - mc - 180) % 360 + 540) % 360 - 180;
        expect(Math.abs(diff), `${where} ic-mc=180`).toBeLessThan(1e-6);
        // 升线两端点：原版在 |φ|=band 处 H=0 或 180 → 端点必落在 MC/IC 子午线上；
        // 首点(=-band)落在 MC 还是 IC 由赤纬符号决定（δ≥0: 首 MC 末 IC；δ<0: 首 IC 末 MC）。
        const angDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
        // horizon='apparent'（折射 −34′）时升落判据不再在 |φ|=band 处闭合（原版 _ascDescLines 的
        // h0=−0.5667° 分支）；|δ|≲0.5° 时 band 被 89.5° 截断、曲线端点也不落到 MC/IC
        // （±tan89.5°·tanδ 达不到 ±1）——两种情形都不到端点闭合，跳过该式。
        if (item.meta.horizon !== "apparent" && Math.abs(p.decl) >= 0.6 && p.lines.asc.pts.length > 0) {
          const first = p.decl >= 0 ? mc : ic;
          const last = p.decl >= 0 ? ic : mc;
          expect(angDiff(p.lines.asc.pts[1], first), `${where} asc 首点(${p.decl >= 0 ? "MC" : "IC"})`).toBeLessThan(0.05);
          expect(angDiff(p.lines.asc.pts[p.lines.asc.pts.length - 1], last), `${where} asc 末点`).toBeLessThan(0.05);
          expect(angDiff(p.lines.desc.pts[1], first), `${where} desc 首点`).toBeLessThan(0.05);
          expect(angDiff(p.lines.desc.pts[p.lines.desc.pts.length - 1], last), `${where} desc 末点`).toBeLessThan(0.05);
          // 降线 = 升线沿纬度镜像后在经度上对径（desc(φ)=asc(−φ)+180）：末点 ≡ 首点+180
          expect(angDiff(p.lines.desc.pts[p.lines.desc.pts.length - 1], p.lines.asc.pts[1] + 180), `${where} desc 末点≡asc 首点+180`).toBeLessThan(0.05);
        }
        // 采样点 sha 与完整曲线登记（防夹具篡改），采样密度与完整长度自洽
        expect(p.lines.asc.sha, where).toMatch(/^[0-9a-f]{64}$/);
        expect(p.lines.desc.sha, where).toMatch(/^[0-9a-f]{64}$/);
        expect(Math.abs(p.lines.asc.n - (p.lines.asc.pts.length / 2) * backend.sampleStep), where)
          .toBeLessThanOrEqual(2 * backend.sampleStep);
        expect(p.lines.asc.pts.length % 2, where).toBe(0);
        expect(p.lines.asc.pts[0], where).toBeCloseTo(-p.lines.asc.pts[p.lines.asc.pts.length - 2], 6);
      }
      for (const key of ["equator", "ecliptic", "tropicN", "tropicS"]) {
        expect(Array.isArray(item.geo[key]), `${item.input.date} geo.${key}`).toBe(true);
      }
    }
  });

  it("完整盘（供面板渲染真实线数值）至少 2 组，含完整升落曲线", () => {
    expect(backend.full.length).toBeGreaterThanOrEqual(2);
    for (const item of backend.full) {
      expect(Object.keys(item.data.planets).length).toBeGreaterThanOrEqual(14);
      const sun = item.data.planets.Sun;
      expect(sun.lines.asc.length).toBeGreaterThan(100);
      // 完整曲线：首点 lat=-band、末点 lat=+band，且每点 {lat,lon} 均为有限数
      expect(sun.lines.asc[0].lat).toBeCloseTo(-sun.lines.asc[sun.lines.asc.length - 1].lat, 6);
      expect(typeof sun.lines.mc.lon).toBe("number");
      expect(sun.lines.asc.every((p: any) => Number.isFinite(p.lat) && Number.isFinite(p.lon))).toBe(true);
      expect(item.data.geo.ecliptic.length).toBeGreaterThan(100);
    }
  });
});
