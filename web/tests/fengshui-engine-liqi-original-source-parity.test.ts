import { describe, expect, it } from "vitest";
import { restoreProjectDisplaySource, withoutRecordedDisplayGlyphs } from "./helpers/restoreProjectDisplaySource";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import oracle from "./fixtures/fengshui-engine-liqi-original-source-oracle.json";
import shadcnOverrides from "./fixtures/shadcn-source-overrides.json";
import liqiDisplay from "./fixtures/liqi-display-source-adaptations.json";
import liqiTimeControl from "./fixtures/liqi-time-control-adaptations.json";
import liqiHeadless from "./fixtures/liqi-headless-source-adaptations.json";

import FengShuiEngine, { MARKER_TYPES, BAGUA_MARKER_TYPES, DISK_SKINS, SECTORS } from "../src/platform/fengshui/fengshuiEngine.js";
import * as zoomDomain from "../src/platform/fengshui/zoomDomain.js";
import * as shellZoomShim from "../src/platform/fengshui/shellZoom.js";
import * as moduleAiSnapshotShim from "../src/platform/fengshui/moduleAiSnapshot.js";
import LiqiWorkspace, { buildSnapshot, luopanReading, zuoShanYearCheck, SCHOOL_CN } from "../src/platform/fengshui/LiqiWorkspace.jsx";
import { implOf, REGISTRY_KEYS } from "../src/platform/fengshui/liqi/registry.js";
import * as fengshuiData from "../src/platform/fengshui/fengshuiData.js";
import { xuankong } from "../src/platform/fengshui/xuankong.js";
import { xuankongLiufa } from "../src/platform/fengshui/xuankongLiufa.js";
import { mingli } from "../src/platform/fengshui/mingli.js";
import { sanhe } from "../src/platform/fengshui/sanhe.js";
import { zibai } from "../src/platform/fengshui/zibai.js";
import { qiankun } from "../src/platform/fengshui/qiankun.js";
import { bazhai } from "../src/platform/fengshui/bazhai.js";
import { jinsuo } from "../src/platform/fengshui/jinsuo.js";
import { fuxing } from "../src/platform/fengshui/fuxing.js";
import { jingyin } from "../src/platform/fengshui/jingyin.js";
import { dagua } from "../src/platform/fengshui/dagua.js";
import { xingshi } from "../src/platform/fengshui/xingshi.js";
import { yearGods, dayCourse, zaoMing } from "../src/platform/fengshui/zeri.js";

/**
 * 风水纳气盘/八卦阳宅画布引擎（fengshuiEngine.js 1626 行）与理气工作台（LiqiWorkspace.js 1487 行）
 * 逐字移植验收。
 *
 * 1) meta.files[*]：原版整文件逐字副本（charts/ 与 liqi/ 子目录同），头内记录原版路径 + 原版 sha256；
 *    声明的 import 归一化逐条逆向回放后，字节 sha256 必须等于原版 sha256（JSX 文件另记 .js→.jsx 模块格式改动）。
 * 2) meta.shims[*]：移动端 shim（xq-ui 子集 / shellZoom 视口高 / moduleAiSnapshot 存储）单独登记，
 *    不被冒充为原版逐字副本。
 * 3) engineScenarios[*]：由**未改动原版 fengshuiEngine.js**经 esbuild 独立执行产出的金标——
 *    以同一 scenario 数据在移植副本上重放（getSectorForPoint / evaluateMarker / buildNaqiAnalysis /
 *    buildBaguaAnalysis / buildNeijuGeoInput / snapPointToRect / 快照文本 / 判定报告），逐字段一致。
 *    快照文本含实时「生成时间」行，两侧一律以同式归一化后再比对。
 * 4) liqiSnapshotCases[*] / luopanReadingCase：原版 LiqiWorkspace 导出的 buildSnapshot /
 *    luopanReading / zuoShanYearCheck 金标（segment 头与正文由原版单点冠）。
 * 5) 盘面皮肤 PNG：原版 public/fengshui/skins/*.png 逐字节随包（web/public/fengshui/skins/）。
 */

type Op = { op: "sub"; from: string; to: string; count: number };

const META = (oracle as any).meta as any;
const FILES = { ...META.files, ...Object.fromEntries(Object.entries(shadcnOverrides.fengshui.files).map(([name, change]) => [name, {
  ...META.files[name], vendoredSha256: change.vendoredSha256,
  normalizations: [...META.files[name].normalizations, ...change.normalizations, ...(name === "LiqiWorkspace.jsx" ? liqiDisplay.normalizations : [])],
}])) } as Record<string, any>;
const SHIMS = { ...META.shims, "liqiXqUi.jsx": { ...META.shims["liqiXqUi.jsx"], ...shadcnOverrides.fengshui.shims["liqiXqUi.jsx"] } } as Record<string, any>;
const ROOT = path.resolve(process.cwd(), "src/platform/fengshui");

const sha256 = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");

function restoreLiqiWorkspace(bytes: Buffer): Buffer {
  expect(sha256(bytes)).toBe(liqiHeadless.afterSha256);
  for (const edit of [...liqiHeadless.operations].reverse()) {
    const to = Buffer.from(edit.to);
    expect(bytes.subarray(edit.start, edit.start + to.length).equals(to)).toBe(true);
    bytes = Buffer.concat([bytes.subarray(0, edit.start), Buffer.from(edit.from), bytes.subarray(edit.start + to.length)]);
  }
  expect(sha256(bytes)).toBe(liqiHeadless.beforeSha256);
  return bytes;
}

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

const jsonStable = (value: any) => JSON.parse(JSON.stringify(value === undefined ? null : value));

/** 与生成期同式：快照「生成时间」行含实时时间戳，比对前剔除。 */
const normalizeSnapshotText = (text: string) => text.replace(/^生成时间：.*$/m, "生成时间：__normalized__");

function bodyOf(raw: string): string {
  const mark = META.bodyMark as string;
  const at = raw.indexOf(mark);
  expect(at, "vendored 文件必须带头部 body mark").toBeGreaterThanOrEqual(0);
  return raw.slice(at + mark.length);
}

/**
 * 移动端触屏交互层（P4）：fengshuiEngine.js 末尾追加的 pointer 事件接线块。
 * 该块只做事件转发，不改算法/几何/评分；逐字 parity 校验前先剥离，
 * 其余正文仍必须与原版逐字节一致（防止借交互层夹带算法改动）。
 */
const TOUCH_BLOCK_BEGIN = "// ── mobile-touch-pointer-begin ──";
const TOUCH_BLOCK_END = "// ── mobile-touch-pointer-end ──";
function stripTouchInteractionBlock(raw: string): string {
  let text = raw;
  let removed = false;
  for (;;) {
    const begin = text.indexOf(TOUCH_BLOCK_BEGIN);
    if (begin < 0) break;
    const end = text.indexOf(TOUCH_BLOCK_END, begin);
    expect(end, "触屏交互块必须有结束标记").toBeGreaterThanOrEqual(0);
    const after = end + TOUCH_BLOCK_END.length;
    text = text.slice(0, begin) + text.slice(after);
    removed = true;
  }
  if (!removed) return raw;
  // 追加块前后的空行不计入 parity：剥块后恢复原版文件末尾的单个换行。
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  return `${text.replace(/\s+$/, "")}${eol}`;
}

/** 与生成期同式：以 scenario 数据在移植引擎上重建同态桩（原型法，无需 canvas）。 */
function seedEngine(Engine: any, sc: any): any {
  const eng = Object.create(Engine.prototype);
  eng.scale = 1;
  eng.viewScale = 1;
  eng.viewOffset = { x: 0, y: 0 };
  eng.rect = { ...sc.rect };
  eng.unitAzimuth = sc.unitAzimuth;
  eng.doorImageAngle = sc.doorImageAngle;
  eng.periodMode = sc.periodMode;
  eng.diskCenterMode = sc.diskCenterMode;
  eng.customCenter = sc.customCenter ? { ...sc.customCenter } : null;
  eng.selectedMarkerId = sc.selectedMarkerId;
  eng.markers = sc.markers.map((m: any) => ({ ...m }));
  eng.snapEnabled = true;
  eng.techMode = sc.techMode;
  eng.baguaOrient = sc.baguaOrient;
  eng.diskSkin = "draw";
  eng.globalAlpha = 0.3;
  eng.diskScale = 1;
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
    sectorAtPoints: (sc.queryPoints || []).map(([x, y]: [number, number]) => {
      const s = eng.getSectorForPoint({ x, y });
      return s ? s.num : null;
    }),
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

const MODULE_MAP: Record<string, any> = {
  xuankong, xuankongLiufa, mingli, sanhe, zibai, qiankun, bazhai, jinsuo, fuxing, jingyin, dagua, xingshi,
  yearGods, dayCourse, zaoMing,
};

describe("风水纳气盘/八卦阳宅画布引擎 + 理气工作台 · 原版源码逐字移植", () => {
  it("vendored 文件（引擎/工作台/charts/liqi 子模块）逐字节一致（归一化逆向回放）", async () => {
    expect(sha256(await readFile(path.join(ROOT, "liqiWorkspaceState.js")))).toBe(liqiHeadless.sharedSha256);
    const names = Object.keys(FILES);
    expect(names.length).toBeGreaterThanOrEqual(17);
    for (const [name, meta] of Object.entries(FILES) as Array<[string, any]>) {
      const pathName = path.join(ROOT, name);
      const bytes = await readFile(pathName);
      const originalControls = name === "LiqiWorkspace.jsx"
        ? Buffer.from(undoNormalizations(restoreLiqiWorkspace(bytes).toString("utf8"), liqiTimeControl as Op[], name))
        : bytes;
      const raw = restoreProjectDisplaySource(originalControls, pathName).toString("utf8");
      // P4：仅 fengshuiEngine.js 允许在末尾追加「触屏 pointer 接线」块；剥离后仍须逐字节等于原版。
      const parityRaw = stripTouchInteractionBlock(raw);
      const body = bodyOf(parityRaw);
      const restored = undoNormalizations(body, meta.normalizations as Op[], name);
      expect(sha256(Buffer.from(restored, "utf8")), `${name} 逆向归一化后必须等于原版 sha256`).toBe(meta.originalSha256);
      expect(sha256(Buffer.from(parityRaw, "utf8")), `${name} 剥离触屏接线块后的落盘 sha256 与登记一致`).toBe(meta.vendoredSha256);
      expect(raw).toContain(`原版路径: ${meta.source}`);
    }
  });

  it("移动端 shim 单独登记（不被冒充为原版逐字副本）", async () => {
    for (const [name, meta] of Object.entries(SHIMS) as Array<[string, any]>) {
      const raw = restoreProjectDisplaySource(await readFile(path.join(ROOT, name)), path.join(ROOT, name)).toString("utf8");
      expect(sha256(Buffer.from(raw, "utf8")), `${name} shim sha256`).toBe(meta.sha256);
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

  it.each(((oracle as any).engineScenarios as Array<{ name: string }>).map((s) => s.name))(
    "引擎场景「%s」：扇区/评分/龙虎/移动盘/形势卦象/太极盘心/快照/报告逐字段等于原版直执行金标",
    (name) => {
      const sc = (oracle as any).engineScenarios.find((s: any) => s.name === name);
      const actual = replayScenario(sc);
      expect(actual.sectorAtPoints).toEqual(sc.expected.sectorAtPoints);
      expect(actual.gongAtPoints).toEqual(sc.expected.gongAtPoints);
      expect(actual.markerEvaluations).toEqual(sc.expected.markerEvaluations);
      expect(actual.naqi).toEqual(sc.expected.naqi);
      expect(actual.bagua).toEqual(sc.expected.bagua);
      expect(actual.neiju).toEqual(sc.expected.neiju);
      expect(actual.naqiText).toEqual(sc.expected.naqiText);
      expect(actual.baguaText).toEqual(sc.expected.baguaText);
      expect(actual.report).toEqual(sc.expected.report);
      expect(actual.snapped).toEqual(sc.expected.snapped);
    }
  );

  it.each(((oracle as any).liqiSnapshotCases as Array<{ school: string }>).map((c) => c.school))(
    "理气工作台「%s」：原版 compute + buildSnapshot 快照逐字一致",
    (school) => {
      const c = (oracle as any).liqiSnapshotCases.find((x: any) => x.school === school);
      let result: any;
      if (c.kind === "engine") {
        const fn = MODULE_MAP[c.method];
        expect(typeof fn, `缺少原版导出 ${c.method}`).toBe("function");
        result = fn(...c.args);
      } else if (c.kind === "registry") {
        const impl = implOf(c.school);
        expect(impl, `registry 缺 ${c.school}`).toBeTruthy();
        result = impl.compute({ ...impl.defaults, ...c.params }, { geo: c.geo });
      } else if (c.kind === "zeri") {
        const yg = yearGods(c.args.year);
        result = {
          available: true, isZeri: true, yg,
          course: dayCourse(c.args.year, c.args.m, c.args.d),
          zaoming: zaoMing({ zuoShan: c.args.zuoShan, y: c.args.year, m: c.args.m, d: c.args.d }),
          zuoShan: c.args.zuoShan,
          zuoShanCheck: zuoShanYearCheck(c.args.zuoShan, yg),
        };
      } else if (c.kind === "luopan") {
        result = luopanReading(c.args[0]);
      } else {
        throw new Error(`未知 kind ${c.kind}`);
      }
      const text = buildSnapshot(school, result);
      expect(text).toBe(withoutRecordedDisplayGlyphs(c.expected));
    }
  );

  it("综合罗经 reading 逐字段等于原版金标；zuoShanYearCheck 语义一致", () => {
    const c = (oracle as any).luopanReadingCase;
    const reading = jsonStable(luopanReading(c.input));
    expect(reading).toEqual(withoutRecordedDisplayGlyphs(c.expectedReading));
    for (const [zuoShan, yg, expected] of c.zuoShanYearCases as Array<[string, any, any]>) {
      expect(jsonStable(zuoShanYearCheck(zuoShan, yg))).toEqual(expected);
    }
    expect(jsonStable(SCHOOL_CN)).toEqual(META.schoolCn);
    expect(REGISTRY_KEYS.slice().sort()).toEqual(Object.keys(META.registrySchools).slice().sort());
    expect(LiqiWorkspace).toBeTruthy();
    expect(jsonStable(fengshuiData.LUOPAN_DEFAULT_LAYERS)).toEqual(c.input.layers);
  });

  it("zoomDomain 为原版 utils/zoomDomain.js 的逐字副本（pointerToLocal 可用）", () => {
    const el = document.createElement("div");
    const evt: any = { clientX: 10, clientY: 20 };
    const p = (zoomDomain as any).pointerToLocal(evt, el, { left: 0, top: 0, width: 100, height: 100 });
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
