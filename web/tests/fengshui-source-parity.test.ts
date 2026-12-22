import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import liqiOracle from "./fixtures/fengshui-engine-liqi-original-source-oracle.json";
import remainderOracle from "./fixtures/fengshui-remainder-original-source-oracle.json";
import v3170Updates from "./fixtures/frontend-v3170-reference-updates.json";
import uiSharingSource from "./fixtures/ui-sharing-source-adaptations.json";
import shadcnOverrides from "./fixtures/shadcn-source-overrides.json";
import liqiDisplay from "./fixtures/liqi-display-source-adaptations.json";
import liqiTimeControl from "./fixtures/liqi-time-control-adaptations.json";
import liqiHeadless from "./fixtures/liqi-headless-source-adaptations.json";
import { sha256, undoNormalizations, bodyOf } from "./helpers/vendoredSourceParity";
import { restoreProjectDisplaySource, withoutRecordedDisplayGlyphs } from "./helpers/restoreProjectDisplaySource";
import { restoreV3170Source } from "./helpers/restoreV3161Source";
import { liqiDisplayResult } from "../src/platform/fengshui/liqiDisplay.js";
import FengShuiEngine, { MARKER_TYPES, BAGUA_MARKER_TYPES, DISK_SKINS, SECTORS } from "../src/platform/fengshui/fengshuiEngine.js";
import * as zoomDomain from "../src/platform/fengshui/zoomDomain.js";
import * as shellZoomShim from "../src/platform/fengshui/shellZoom.js";
import * as moduleAiSnapshotShim from "../src/platform/fengshui/moduleAiSnapshot.js";
import LiqiWorkspace, { buildSnapshot, luopanReading, zuoShanYearCheck, SCHOOL_CN } from "../src/platform/fengshui/LiqiWorkspace.jsx";
import { implOf, REGISTRY_KEYS } from "../src/platform/fengshui/liqi/registry.js";
import * as fengshuiData from "../src/platform/fengshui/fengshuiData.js";
import * as liqiCore from "../src/platform/fengshui/liqiCore.js";
import * as fengshuiGeom from "../src/platform/fengshui/fengshuiGeom.js";
import * as fengshuiDaguaDeepData from "../src/platform/fengshui/fengshuiDaguaDeepData.js";
import * as fengshuiDeclinationData from "../src/platform/fengshui/fengshuiDeclinationData.js";
import * as fengshuiDuanyuData from "../src/platform/fengshui/fengshuiDuanyuData.js";
import * as fengshuiHuashaData from "../src/platform/fengshui/fengshuiHuashaData.js";
import * as fengshuiJinsuoDuanjue from "../src/platform/fengshui/fengshuiJinsuoDuanjue.js";
import * as fengshuiLiqiDeepData from "../src/platform/fengshui/fengshuiLiqiDeepData.js";
import * as fengshuiLuopanData from "../src/platform/fengshui/fengshuiLuopanData.js";
import * as fengshuiSanheShuifa from "../src/platform/fengshui/fengshuiSanheShuifa.js";
import * as fengshuiShuilongData from "../src/platform/fengshui/fengshuiShuilongData.js";
import * as fengshuiStanceData from "../src/platform/fengshui/fengshuiStanceData.js";
import * as fengshuiXingshiData from "../src/platform/fengshui/fengshuiXingshiData.js";
import * as fengshuiZeriDeepData from "../src/platform/fengshui/fengshuiZeriDeepData.js";
import * as fengshuiZhaiduanData from "../src/platform/fengshui/fengshuiZhaiduanData.js";
import * as baguaData from "../src/platform/fengshui/baguaData.js";
import * as baguaCore from "../src/platform/fengshui/baguaCore.js";
import * as bazhai from "../src/platform/fengshui/bazhai.js";
import * as dagua from "../src/platform/fengshui/dagua.js";
import * as daxuankong from "../src/platform/fengshui/daxuankong.js";
import * as fuxing from "../src/platform/fengshui/fuxing.js";
import * as huasha from "../src/platform/fengshui/huasha.js";
import * as jingyin from "../src/platform/fengshui/jingyin.js";
import * as jinsuo from "../src/platform/fengshui/jinsuo.js";
import * as luopanTools from "../src/platform/fengshui/luopanTools.js";
import * as mingli from "../src/platform/fengshui/mingli.js";
import * as naqiRules from "../src/platform/fengshui/naqiRules.js";
import * as neijuGeometry from "../src/platform/fengshui/neijuGeometry.js";
import * as qiankun from "../src/platform/fengshui/qiankun.js";
import * as sanhe from "../src/platform/fengshui/sanhe.js";
import * as shuilong from "../src/platform/fengshui/shuilong.js";
import * as xingshi from "../src/platform/fengshui/xingshi.js";
import * as xuankong from "../src/platform/fengshui/xuankong.js";
import * as xuankongLiufa from "../src/platform/fengshui/xuankongLiufa.js";
import * as zeri from "../src/platform/fengshui/zeri.js";
import * as zeriDeep from "../src/platform/fengshui/zeriDeep.js";
import * as zhaiduan from "../src/platform/fengshui/zhaiduan.js";
import * as zibai from "../src/platform/fengshui/zibai.js";

type Op = { op: "sub"; from: string; to: string; count: number };

const META = (liqiOracle as any).meta as any;
const FILES = {
  ...META.files,
  ...Object.fromEntries(Object.entries(shadcnOverrides.fengshui.files).map(([name, change]) => [name, {
    ...META.files[name],
    vendoredSha256: change.vendoredSha256,
    normalizations: [...META.files[name].normalizations, ...change.normalizations, ...(name === "LiqiWorkspace.jsx" ? liqiDisplay.normalizations : [])],
  }])),
} as Record<string, any>;
const SHIMS = {
  ...META.shims,
  "liqiXqUi.jsx": { ...META.shims["liqiXqUi.jsx"], ...shadcnOverrides.fengshui.shims["liqiXqUi.jsx"], ...uiSharingSource.fengshuiShims["liqiXqUi.jsx"] },
} as Record<string, any>;
const ROOT = path.resolve(process.cwd(), "src/platform/fengshui");
const jsonStable = (value: any) => JSON.parse(JSON.stringify(value === undefined ? null : value));
const normalizeSnapshotText = (text: string) => text.replace(/^生成时间：.*$/m, "生成时间：__normalized__");

const MODULES: Record<string, any> = {
  fengshuiData, liqiCore, fengshuiGeom, fengshuiDaguaDeepData, fengshuiDeclinationData,
  fengshuiDuanyuData, fengshuiHuashaData, fengshuiJinsuoDuanjue, fengshuiLiqiDeepData,
  fengshuiLuopanData, fengshuiSanheShuifa, fengshuiShuilongData, fengshuiStanceData,
  fengshuiXingshiData, fengshuiZeriDeepData, fengshuiZhaiduanData, baguaData,
  baguaCore, bazhai, dagua, daxuankong, fuxing, huasha, jingyin, jinsuo,
  luopanTools, mingli, naqiRules, neijuGeometry, qiankun, sanhe, shuilong,
  xingshi, xuankong, xuankongLiufa, zeri, zeriDeep, zhaiduan, zibai,
};

function restoreLiqiWorkspace(bytes: Buffer): Buffer {
  for (const change of [liqiHeadless.workbenchPresentation, liqiHeadless]) {
    expect(sha256(bytes)).toBe(change.afterSha256);
    for (const edit of [...change.operations].reverse()) {
      const to = Buffer.from(edit.to);
      expect(bytes.subarray(edit.start, edit.start + to.length).equals(to)).toBe(true);
      bytes = Buffer.concat([bytes.subarray(0, edit.start), Buffer.from(edit.from), bytes.subarray(edit.start + to.length)]);
    }
    expect(sha256(bytes)).toBe(change.beforeSha256);
  }
  return bytes;
}

const TOUCH_BLOCK_BEGIN = "// ── mobile-touch-pointer-begin ──";
const TOUCH_BLOCK_END = "// ── mobile-touch-pointer-end ──";
function stripTouchInteractionBlock(raw: string): string {
  let text = raw, removed = false;
  for (;;) {
    const begin = text.indexOf(TOUCH_BLOCK_BEGIN);
    if (begin < 0) break;
    const end = text.indexOf(TOUCH_BLOCK_END, begin);
    expect(end, "触屏交互块必须有结束标记").toBeGreaterThanOrEqual(0);
    text = text.slice(0, begin) + text.slice(end + TOUCH_BLOCK_END.length);
    removed = true;
  }
  if (!removed) return raw;
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  return `${text.replace(/\s+$/, "")}${eol}`;
}

function seedEngine(Engine: any, sc: any): any {
  const eng = Object.create(Engine.prototype);
  Object.assign(eng, {
    scale: 1, viewScale: 1, viewOffset: { x: 0, y: 0 }, rect: { ...sc.rect },
    unitAzimuth: sc.unitAzimuth, doorImageAngle: sc.doorImageAngle, periodMode: sc.periodMode,
    diskCenterMode: sc.diskCenterMode, customCenter: sc.customCenter ? { ...sc.customCenter } : null,
    selectedMarkerId: sc.selectedMarkerId, markers: sc.markers.map((m: any) => ({ ...m })),
    snapEnabled: true, techMode: sc.techMode, baguaOrient: sc.baguaOrient,
    diskSkin: "draw", globalAlpha: 0.3, diskScale: 1,
  });
  return eng;
}

function replayScenario(sc: any) {
  const eng = seedEngine(FengShuiEngine, sc);
  const naqi = sc.techMode !== "bagua";
  const neiju = eng.buildNeijuGeoInput();
  const snapped = (sc.snapSamples || []).map(([x, y]: [number, number]) => {
    const p = eng.snapPointToRect({ x, y });
    return [p.x, p.y];
  });
  return {
    sectorAtPoints: (sc.queryPoints || []).map(([x, y]: [number, number]) => { const s = eng.getSectorForPoint({ x, y }); return s ? s.num : null; }),
    gongAtPoints: neiju ? (sc.queryPoints || []).map(([x, y]: [number, number]) => neiju.gongAt(x, y)) : null,
    markerEvaluations: sc.markers.map((m: any) => jsonStable(eng.evaluateMarker(m))),
    naqi: naqi ? jsonStable(eng.buildNaqiAnalysis()) : null,
    bagua: naqi ? null : jsonStable(eng.buildBaguaAnalysis()),
    neiju: jsonStable(neiju),
    naqiText: naqi ? normalizeSnapshotText(eng.buildNaqiSnapshotText()) : null,
    baguaText: naqi ? null : normalizeSnapshotText(eng.buildBaguaSnapshotText()),
    report: jsonStable(eng.reportSections()),
    snapped,
  };
}

describe("风水纳气盘/八卦阳宅画布引擎 + 理气工作台 · 原版源码逐字移植", () => {
  it("vendored 文件（引擎/工作台/charts/liqi 子模块）逐字节一致（归一化逆向回放）", async () => {
    const liqiStateFile = path.join(ROOT, "liqiWorkspaceState.js");
    expect(sha256(restoreV3170Source(await readFile(liqiStateFile), liqiStateFile))).toBe(liqiHeadless.sharedSha256);
    expect(Object.keys(FILES).length).toBeGreaterThanOrEqual(17);
    for (const [name, meta] of Object.entries(FILES) as Array<[string, any]>) {
      const pathName = path.join(ROOT, name);
      const bytes = await readFile(pathName);
      const originalControls = name === "LiqiWorkspace.jsx"
        ? Buffer.from(undoNormalizations(restoreLiqiWorkspace(bytes).toString("utf8"), liqiTimeControl as Op[], name))
        : bytes;
      const raw = restoreProjectDisplaySource(originalControls, pathName).toString("utf8");
      const parityRaw = stripTouchInteractionBlock(raw);
      const restored = undoNormalizations(bodyOf(parityRaw, META.bodyMark, name), meta.normalizations as Op[], name);
      expect(sha256(Buffer.from(restored, "utf8")), `${name} 逆向归一化后必须等于原版 sha256`).toBe(meta.originalSha256);
      expect(sha256(Buffer.from(parityRaw, "utf8")), `${name} 剥离触屏接线块后的落盘 sha256 与登记一致`).toBe(meta.vendoredSha256);
      expect(raw).toContain(`原版路径: ${meta.source}`);
    }
  });

  it("移动端 shim 单独登记（不被冒充为原版逐字副本）", async () => {
    for (const [name, meta] of Object.entries(SHIMS) as Array<[string, any]>) {
      const raw = restoreProjectDisplaySource(await readFile(path.join(ROOT, name)), path.join(ROOT, name)).toString("utf8");
      expect(sha256(Buffer.from(raw, "utf8")), `${name} shim sha256`).toBe(meta.sha256);
      if (meta.uiBaselineSha256) expect(sha256(Buffer.from(undoNormalizations(raw, meta.normalizations as Op[], name), "utf8")), `${name} shared UI adapters restore pre-task bytes`).toBe(meta.uiBaselineSha256);
      expect(meta.kind, `${name} 必须登记为 mobile-shim`).toBe("mobile-shim");
      expect(meta.originalSha256, `${name} shim 不得登记原版 sha`).toBeNull();
      expect(raw).toContain("移动端 shim");
    }
    expect(typeof shellZoomShim.getLayoutViewportHeight).toBe("function");
    expect(String(shellZoomShim.getLayoutViewportHeight()).length).toBeGreaterThan(0);
    expect(typeof moduleAiSnapshotShim.saveModuleAISnapshot).toBe("function");
    expect(typeof moduleAiSnapshotShim.loadModuleAISnapshot).toBe("function");
  });

  it("引擎导出常量与原版一致（MARKER_TYPES/BAGUA_MARKER_TYPES/DISK_SKINS/SECTORS/ADVICE）", () => {
    expect(jsonStable(MARKER_TYPES)).toEqual(META.engineConstants.MARKER_TYPES);
    expect(jsonStable(BAGUA_MARKER_TYPES)).toEqual(META.engineConstants.BAGUA_MARKER_TYPES);
    expect(jsonStable(DISK_SKINS)).toEqual(META.engineConstants.DISK_SKINS);
    expect(jsonStable(SECTORS)).toEqual(META.engineConstants.SECTORS);
    expect(META.engineConstants.ADVICE).toContain("气位建议放置");
  });

  it.each(((liqiOracle as any).engineScenarios as Array<{ name: string }>).map((s) => s.name))(
    "引擎场景「%s」：扇区/评分/龙虎/移动盘/形势卦象/太极盘心/快照/报告逐字段等于原版直执行金标",
    (name) => {
      const sc = (liqiOracle as any).engineScenarios.find((s: any) => s.name === name);
      const actual = replayScenario(sc);
      for (const field of ["sectorAtPoints", "gongAtPoints", "markerEvaluations", "naqi", "bagua", "neiju", "naqiText", "baguaText", "report", "snapped"] as const) {
        expect(actual[field]).toEqual(sc.expected[field]);
      }
    },
  );

  it.each(((liqiOracle as any).liqiSnapshotCases as Array<{ school: string }>).map((c) => c.school))(
    "理气工作台「%s」：原版 compute + buildSnapshot 快照逐字一致",
    (school) => {
      const c = (liqiOracle as any).liqiSnapshotCases.find((x: any) => x.school === school);
      let result: any;
      if (c.kind === "engine") {
        const mod = MODULES[c.method];
        const fn = typeof mod === "function" ? mod : mod?.[c.method];
        expect(typeof fn, `缺少原版导出 ${c.method}`).toBe("function");
        result = fn(...c.args);
      } else if (c.kind === "registry") {
        const impl = implOf(c.school);
        expect(impl, `registry 缺 ${c.school}`).toBeTruthy();
        result = impl.compute({ ...impl.defaults, ...c.params }, { geo: c.geo });
      } else if (c.kind === "zeri") {
        const yg = zeri.yearGods(c.args.year);
        result = { available: true, isZeri: true, yg, course: zeri.dayCourse(c.args.year, c.args.m, c.args.d),
          zaoming: zeri.zaoMing({ zuoShan: c.args.zuoShan, y: c.args.year, m: c.args.m, d: c.args.d }), zuoShan: c.args.zuoShan, zuoShanCheck: zuoShanYearCheck(c.args.zuoShan, yg) };
      } else if (c.kind === "luopan") {
        result = luopanReading(c.args[0]);
      } else {
        throw new Error(`未知 kind ${c.kind}`);
      }
      expect(buildSnapshot(school, liqiDisplayResult(result))).toBe(withoutRecordedDisplayGlyphs(c.expected));
    },
  );

  it("综合罗经 reading 逐字段等于原版金标；zuoShanYearCheck 语义一致", () => {
    const c = (liqiOracle as any).luopanReadingCase;
    const reading = jsonStable(luopanReading(c.input));
    expect(reading).toEqual(c.expectedReading);
    expect(liqiDisplayResult(reading)).toEqual(withoutRecordedDisplayGlyphs(c.expectedReading));
    for (const [zuoShan, yg, expected] of c.zuoShanYearCases as Array<[string, any, any]>) expect(jsonStable(zuoShanYearCheck(zuoShan, yg))).toEqual(expected);
    expect(jsonStable(SCHOOL_CN)).toEqual(META.schoolCn);
    expect(REGISTRY_KEYS.slice().sort()).toEqual(Object.keys(META.registrySchools).slice().sort());
    expect(LiqiWorkspace).toBeTruthy();
    expect(jsonStable(fengshuiData.LUOPAN_DEFAULT_LAYERS)).toEqual(c.input.layers);
  });

  it("zoomDomain 为原版 utils/zoomDomain.js 的逐字副本（pointerToLocal 可用）", () => {
    const el = document.createElement("div");
    const p = (zoomDomain as any).pointerToLocal({ clientX: 10, clientY: 20 }, el, { left: 0, top: 0, width: 100, height: 100 });
    expect(typeof p.x).toBe("number");
    expect(typeof p.y).toBe("number");
    expect(typeof (zoomDomain as any).getEffectiveScale()).toBe("number");
  });

  it("盘面皮肤 PNG 逐字节随包（原版 public/fengshui/skins/*.png）", async () => {
    for (const [name, meta] of Object.entries(META.skinAssets) as Array<[string, any]>) {
      const bytes = await readFile(path.resolve(process.cwd(), "public/fengshui/skins", name));
      expect(sha256(bytes), `${name} 皮肤资产 sha256`).toBe(meta.sha256);
      expect(meta.source).toContain("public/fengshui/skins");
    }
  });
});

describe("风水其余流派 · 原版源码逐字移植", () => {
  const v314 = JSON.parse(readFileSync(path.resolve("tests/fixtures/eastasia-zhufang-v314.json"), "utf8"));
  const zibaiDelta = JSON.parse(readFileSync(path.resolve("tests/fixtures/eastasia-zhufang-v314-source.json"), "utf8")).fengshui;
  const stanceV314 = JSON.parse(readFileSync(path.resolve("tests/fixtures/help-port-v314-source.json"), "utf8")).files["web/src/platform/fengshui/fengshuiStanceData.js"];

  function resolveFunction(fn: string): (...args: any[]) => any {
    const [modName, methodName] = fn.includes(".") ? fn.split(".") : [null, fn];
    if (modName) {
      const candidate = MODULES[modName]?.[methodName];
      if (typeof candidate !== "function") throw Error(`缺少原版导出 ${fn}`);
      return candidate;
    }
    for (const mod of Object.values(MODULES)) {
      if (typeof mod[methodName] === "function") return mod[methodName];
    }
    throw Error(`缺少原版导出 ${fn}`);
  }

  it("39 个原版文件按版本及显示适配记录逐字节校验", async () => {
    const files = remainderOracle.meta.originalFiles as Record<string, string>;
    expect(Object.keys(files).length).toBe(39);
    for (const [name, expected] of Object.entries(files)) {
      let bytes = await readFile(path.join(ROOT, name));
      if (name === "fengshuiStanceData.js") {
        expect(stanceV314.previousOracleSha256).toBe(expected);
        const text = bytes.toString("utf8").replace(/\r\n/g, "\n");
        expect(createHash("sha256").update(text).digest("hex")).toBe(stanceV314.normalizedPortedSha256);
        const split = (value: string) => value.match(/[^\n]*\n|[^\n]+$/g) ?? [];
        const restored = split(text);
        for (const edit of [...stanceV314.edits].reverse()) {
          const count = split(edit.to).length;
          expect(restored.slice(edit.portedLine, edit.portedLine + count).join("")).toBe(edit.to);
          restored.splice(edit.portedLine, count, ...split(edit.from));
        }
        const value = restored.join("");
        const previous = Buffer.from(stanceV314.originalLineEndings === "crlf" ? value.replace(/\n/g, "\r\n") : value);
        expect(createHash("sha256").update(previous).digest("hex")).toBe(stanceV314.originalSha256);
        continue;
      }
      if (name === "zibai.js") {
        expect(createHash("sha256").update(bytes).digest("hex"), "3.14 shared purple-white engine").toBe(zibaiDelta.updatedSha256);
        for (const edit of [...zibaiDelta.changes].reverse()) {
          const after = Buffer.from(edit.after, "base64");
          expect(bytes.subarray(edit.start, edit.end).equals(after)).toBe(true);
          bytes = Buffer.concat([bytes.subarray(0, edit.start), Buffer.from(edit.before, "base64"), bytes.subarray(edit.end)]);
        }
        expect(createHash("sha256").update(bytes).digest("hex")).toBe(zibaiDelta.beforeSha256);
      }
      expect(createHash("sha256").update(restoreProjectDisplaySource(bytes, path.join(ROOT, name))).digest("hex"), `${name} 必须与原版逐字节一致`).toBe(expected);
    }
  });

  it("全部 460 组原版函数输出逐字段一致", () => {
    const cases = remainderOracle.cases as Array<any>;
    expect(cases.length).toBeGreaterThan(400);
    const v3170Map = new Map(
      (v3170Updates.fengshui as Array<{ fn: string; args: unknown[]; expected: unknown }>).map(
        (u) => [`${u.fn}:${JSON.stringify(u.args)}`, u.expected],
      ),
    );
    let checked = 0;
    for (const item of cases) {
      const fn = resolveFunction(item.fn);
      let actual: any;
      try {
        actual = fn(...item.args);
        actual = actual === undefined ? null : JSON.parse(JSON.stringify(actual));
      } catch (error: any) {
        actual = { __error: String(error?.message ?? error) };
      }
      const v3170Key = `${item.fn}:${JSON.stringify(item.args)}`;
      let expected = v3170Map.has(v3170Key) ? v3170Map.get(v3170Key) : item.expected;
      if (["zibai", "dayCenter", "hourCenter"].includes(item.fn)) {
        const updated = v314.zibaiReplay.find((sample: any) => sample.fn === item.fn && JSON.stringify(sample.args) === JSON.stringify(item.args));
        expect(updated, `3.14 reference required for ${item.fn} ${JSON.stringify(item.args)}`).toBeDefined();
        expected = updated.expected;
      }
      expect(actual, `${item.fn} ${JSON.stringify(item.args).slice(0, 120)}`).toEqual(expected);
      checked += 1;
    }
    expect(checked).toBe(cases.length);
  });

  it("覆盖的流派入口完整（乾坤/金锁/紫白/辅星/净阴净阳/大卦/形势/择日/化煞/宅断/水龙/命理/玄空/六法/三合/八宅/大玄空/罗盘工具）", () => {
    const functions = new Set((remainderOracle.meta.functions as string[]).flatMap((f) => [f, f.split(".").pop()!]));
    for (const expected of [
      "qiankun", "jinsuo", "zibai", "fuxing", "jingyin", "dagua", "xingshi", "yearGods",
      "huasha", "zhaiduan", "shuilong", "mingli", "xuankong", "xuankongLiufa", "sanhe",
      "dayouNian", "yuanOf", "computeRankShift", "fenjinPick",
    ]) {
      expect(functions.has(expected), `缺少 ${expected} 覆盖`).toBe(true);
    }
  });
});
