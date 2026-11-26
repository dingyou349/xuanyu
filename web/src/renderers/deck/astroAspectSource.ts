/**
 * 「相位」页签（DeckAspectsTab）的原生取数面 + 视图模型。
 *
 * 原版 `components/astro/AstroAspect.js` 的四个分区直接读原生 Result：
 *   · `result.aspects.normalAsp` —— 按星分桶 `{Applicative[], Separative[], Exact[], None[], Obvious[]}`，
 *     每项 `{id, asp, orb}`（Obvious 是前三桶中 orb≤3 的子集副本，原版不渲染该桶）；
 *   · `result.aspects.immediateAsp` —— 每星一项 `[最近离相, 最近入相]`（后端固定 sep 在前、app 在后）；
 *   · `result.aspects.signAsp` —— 每星一项 `[{asp, id}]`（整座相位，不计容许度）；
 *   · `result.chart.antiscias` —— `{antiscia: [[a, b, orb]…], cantiscia: [[a, b, orb]…]}`。
 *
 * 父级（AstroInfoDeck）只把 normalAsp 摊平成三份扁平数组传给本页签，无法还原分区形状；
 * 因此 AstroResultStudio 在渲染工作台时把当前盘发布到这个轻量外部 store（只传引用，不复制、不重算），
 * 本页签用 `useSyncExternalStore` 订阅。父级旧数组仍作为无原生结果时的兜底。
 */

import { isPartileByValues } from "../../platform/election/accidentalDignity.js";
import { CLASSICAL_GLOBAL_DEFAULTS, classicalGlobalValue } from "../astroClassical/classicalChartGlobals.js";
import * as AstroConst from "../astroClassical/astroConst.js";

/** 相位字形（本仓既有约定：direction/directionConstants.PD_ASPECT_GLYPHS + 45° 之于 AstroPlanetaryArcNativePanel）。 */
export const ASPECT_GLYPH: Record<number, string> = {
  0: "☌",
  45: "∠",
  60: "✶",
  90: "□",
  120: "△",
  180: "☍",
};

export interface AspectRowVM {
  key: string;
  asp: number;
  /** 入相 / 离相 / 正合；None 桶无标（原版不渲染相位标） */
  phase: "入相" | "离相" | "正合" | null;
  phaseKind: "applying" | "separating" | "exact" | "none";
  target: string;
  orb: number | null;
  /** 正相位（partile）：判据与卜卦尊贵计分同源（classicalGlobalValue('partileDef') + isPartileByValues）。 */
  partile: boolean;
}

export interface AspectGroupVM {
  key: string;
  body: string;
  rows: AspectRowVM[];
}

export interface ImmediateSideVM {
  target: string;
  asp: number;
  orb: number | null;
}

export interface ImmediateRowVM {
  key: string;
  body: string;
  /** 最近一次离相（原版 obj[0]） */
  separating: ImmediateSideVM | null;
  /** 最近一次入相（原版 obj[1]） */
  applying: ImmediateSideVM | null;
}

export interface SignRowVM {
  key: string;
  asp: number;
  target: string;
}

export interface SignGroupVM {
  key: string;
  body: string;
  rows: SignRowVM[];
}

export interface AntisciaRowVM {
  key: string;
  mark: "映" | "反映";
  source: string;
  target: string;
  orb: number | null;
}

export interface AntisciaVM {
  /** 本盘是否带映点数据（原版：无数据时整段不渲染） */
  present: boolean;
  antiscia: AntisciaRowVM[];
  cantiscia: AntisciaRowVM[];
}

export interface AspectSectionsVM {
  standard: AspectGroupVM[];
  immediate: ImmediateRowVM[];
  sign: SignGroupVM[];
  antiscia: AntisciaVM;
}

export interface AspectBuildOptions {
  onlyApplying: boolean;
  separatingOrbCap: number;
  partileDef: string;
  visibleStars?: string[];
  visibleLots?: string[];
  /** 兜底：无原生 Result 时用父级传入的扁平相位数组（normalAsp 的摊平结果）。 */
  legacy?: { allExact?: any[]; allApp?: any[]; allSep?: any[] };
}

type DisplaySelection = { enabled: boolean; planets: Set<string>; lots: Set<string> };
function displaySelection(opts: AspectBuildOptions): DisplaySelection {
  return {
    enabled: Array.isArray(opts.visibleStars) || Array.isArray(opts.visibleLots),
    planets: new Set(opts.visibleStars || []),
    lots: new Set(opts.visibleLots || []),
  };
}

// The reference requires a selected planet on each end. Pars targets must also
// be selected in the lots list; antiscia uses its own either-end rule below.
function selectedTarget(id: string, display: DisplaySelection): boolean {
  return !display.enabled || (display.planets.has(id) && (!id.includes("Pars") || display.lots.has(id)));
}
function sourceOrder(source: Record<string, any>, referenceOrder: string[], display: DisplaySelection): string[] {
  return display.enabled ? referenceOrder.filter(id => display.planets.has(id) && source[id] != null) : Object.keys(source);
}

/** 误差取三位小数（原版 `Math.round(orb * 1000) / 1000`，如 0.5597246… → 0.56）。 */
export function round3(value: any): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null;
}

/** 相位字形：未收录的度数退化为「N°」文本（不做二次换算）。 */
export function aspectGlyph(asp: any): string {
  return ASPECT_GLYPH[Number(asp)] || `${asp}°`;
}

/* ── 原生 Result 外部 store（AstroResultStudio 发布 → 本页签订阅） ───────────── */

let currentChart: any = null;
const listeners = new Set<() => void>();

/** 发布当前盘（同引用直接短路，不触发订阅者）。 */
export function setDeckAspectChart(chart: any): void {
  const next = chart || null;
  if (next === currentChart) return;
  currentChart = next;
  for (const listener of Array.from(listeners)) {
    try {
      listener();
    } catch {
      /* 单个订阅者异常不阻断发布 */
    }
  }
}

export function getDeckAspectChart(): any {
  return currentChart;
}

export function subscribeDeckAspectChart(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 仅供测试重置。 */
export function __resetDeckAspectChart(): void {
  currentChart = null;
  listeners.clear();
}

/** 从 chart / Result / 空值中解析原生 Result（不复制、不重算）。 */
export function resolveAstroResult(source: any): any {
  if (!source || typeof source !== "object") return null;
  if (source.result && typeof source.result === "object") return source.result;
  if (source.aspects || source.chart) return source;
  return null;
}

/** 相位表显示口径（纯前端全局仓；读取异常一律回默认=全显）。 */
export function readAspectGlobals(): { onlyApplying: boolean; separatingOrbCap: number; partileDef: string } {
  let onlyApplying = false;
  let separatingOrbCap = 0;
  let partileDef = "same_degree";
  try {
    onlyApplying = Number(classicalGlobalValue("aspectShowOnlyApplying")) === 1;
    const cap = Number(classicalGlobalValue("separatingOrbCap"));
    separatingOrbCap = Number.isFinite(cap) ? cap : 0;
    const def = classicalGlobalValue("partileDef");
    partileDef = def ? String(def) : "same_degree";
  } catch {
    partileDef = String((CLASSICAL_GLOBAL_DEFAULTS as any)?.partileDef || "same_degree");
  }
  return { onlyApplying, separatingOrbCap, partileDef };
}

/* ── 视图模型构建 ───────────────────────────────────────────────────────── */

function objectsById(result: any): Map<string, any> {
  const map = new Map<string, any>();
  const objects = result?.chart?.objects;
  if (Array.isArray(objects)) {
    for (const object of objects) {
      const id = object?.id;
      if (typeof id === "string") map.set(id, object);
    }
  }
  return map;
}

function isRowPartile(partileDef: string, objects: Map<string, any>, source: string, target: string, orb: any): boolean {
  try {
    const a = objects.get(source);
    const b = objects.get(target);
    return isPartileByValues(a?.signlon, b?.signlon, orb, partileDef);
  } catch {
    return false;
  }
}

/** 标准相位：按星分组，组内顺序 入相(Applicative) → 正合(Exact) → 离相(Separative) → 无标(None)。 */
function buildStandard(result: any, opts: AspectBuildOptions): AspectGroupVM[] {
  const normalAsp = result?.aspects?.normalAsp;
  const groups: AspectGroupVM[] = [];
  if (!normalAsp || typeof normalAsp !== "object" || Array.isArray(normalAsp)) return groups;
  const objects = objectsById(result);
  const display = displaySelection(opts);

  for (const body of sourceOrder(normalAsp, AstroConst.LIST_POINTS, display)) {
    const buckets = (normalAsp as Record<string, any>)[body];
    if (!buckets || typeof buckets !== "object") continue;
    const rows: AspectRowVM[] = [];

    const push = (
      bucket: string,
      phase: AspectRowVM["phase"],
      phaseKind: AspectRowVM["phaseKind"],
    ) => {
      const list = buckets[bucket];
      if (!Array.isArray(list)) return;
      list.forEach((item: any, index: number) => {
        const target = item?.id;
        if (typeof target !== "string" || !target || !selectedTarget(target, display)) return;
        if (phaseKind === "separating") {
          if (opts.onlyApplying) return;                                     // 「相位表只显入相」
          if (opts.separatingOrbCap > 0 && Number(item.orb) > opts.separatingOrbCap) return; // 「离相显示上限」
        }
        rows.push({
          key: `${body}-${bucket}-${target}-${index}`,
          asp: Number(item?.asp),
          phase,
          phaseKind,
          target,
          orb: round3(item?.orb),
          partile: isRowPartile(opts.partileDef, objects, body, target, item?.orb),
        });
      });
    };

    push("Applicative", "入相", "applying");
    push("Exact", "正合", "exact");
    push("Separative", "离相", "separating");
    push("None", null, "none");

    if (rows.length) groups.push({ key: body, body, rows });
  }
  return groups;
}

/** 无原生 Result 时的兜底：父级摊平数组（{p1, id, asp, orb}）按源星重建标准相位分组。 */
function buildStandardFromLegacy(legacy: AspectBuildOptions["legacy"], opts: AspectBuildOptions): AspectGroupVM[] {
  if (!legacy) return [];
  const display = displaySelection(opts);
  const byBody = new Map<string, AspectRowVM[]>();
  const add = (list: any[] | undefined, phase: AspectRowVM["phase"], phaseKind: AspectRowVM["phaseKind"]) => {
    if (!Array.isArray(list)) return;
    list.forEach((item: any, index: number) => {
      const body = item?.p1;
      const target = item?.id;
      if (typeof body !== "string" || typeof target !== "string" ||
          (display.enabled && !display.planets.has(body)) || !selectedTarget(target, display)) return;
      const rows = byBody.get(body) || [];
      rows.push({
        key: `${body}-legacy-${phaseKind}-${target}-${index}`,
        asp: Number(item?.asp),
        phase,
        phaseKind,
        target,
        orb: round3(item?.orb),
        partile: false,
      });
      byBody.set(body, rows);
    });
  };
  add(legacy.allApp, "入相", "applying");
  add(legacy.allExact, "正合", "exact");
  add(legacy.allSep, "离相", "separating");
  const bodies = display.enabled ? AstroConst.LIST_POINTS.filter((id: string) => byBody.has(id)) : Array.from(byBody.keys());
  return bodies.map((body: string) => ({ key: body, body, rows: byBody.get(body)! }));
}

/** 立即相位：每星一行 = 最近离相 + 最近入相（后端 `[sep, app]`）。 */
function buildImmediate(result: any, display: DisplaySelection): ImmediateRowVM[] {
  const immediateAsp = result?.aspects?.immediateAsp;
  if (!immediateAsp || typeof immediateAsp !== "object" || Array.isArray(immediateAsp)) return [];
  const rows: ImmediateRowVM[] = [];
  for (const body of sourceOrder(immediateAsp, AstroConst.LIST_OBJECTS, display)) {
    const pair = (immediateAsp as Record<string, any>)[body];
    if (!Array.isArray(pair) || pair.length < 2) continue;
    if (display.enabled && (typeof pair[0]?.id !== "string" || typeof pair[1]?.id !== "string" ||
        !selectedTarget(pair[0].id, display) || !selectedTarget(pair[1].id, display))) continue;
    const side = (item: any): ImmediateSideVM | null => {
      if (!item || typeof item.id !== "string" || !item.id) return null;
      return { target: item.id, asp: Number(item.asp), orb: round3(item.orb) };
    };
    const separating = side(pair[0]);
    const applying = side(pair[1]);
    if (!separating && !applying) continue;
    rows.push({ key: body, body, separating, applying });
  }
  return rows;
}

/** 星座相位：每星一格，列其全部整座相位。 */
function buildSign(result: any, display: DisplaySelection): SignGroupVM[] {
  const signAsp = result?.aspects?.signAsp;
  if (!signAsp || typeof signAsp !== "object" || Array.isArray(signAsp)) return [];
  const groups: SignGroupVM[] = [];
  for (const body of sourceOrder(signAsp, AstroConst.LIST_OBJECTS, display)) {
    const list = (signAsp as Record<string, any>)[body];
    const rows: SignRowVM[] = [];
    if (Array.isArray(list)) {
      list.forEach((item: any, index: number) => {
        const target = item?.id;
        if (typeof target !== "string" || !target || !selectedTarget(target, display)) return;
        rows.push({ key: `${body}-${target}-${index}`, asp: Number(item?.asp), target });
      });
    }
    groups.push({ key: body, body, rows });
  }
  return groups;
}

/** 映点 / 反映点：`chart.antiscias.{antiscia,cantiscia}` = [[a, b, orb]…]。 */
function buildAntiscia(result: any, display: DisplaySelection): AntisciaVM {
  const antiscias = result?.chart?.antiscias;
  const antisciaArr = Array.isArray(antiscias?.antiscia) ? antiscias.antiscia : [];
  const cantisciaArr = Array.isArray(antiscias?.cantiscia) ? antiscias.cantiscia : [];
  const toRows = (list: any[], mark: AntisciaRowVM["mark"]): AntisciaRowVM[] =>
    list
      .filter((pair: any) => Array.isArray(pair) && typeof pair[0] === "string" && typeof pair[1] === "string" &&
        (!display.enabled || (!display.planets.size && !display.lots.size) ||
          display.planets.has(pair[0]) || display.lots.has(pair[0]) || display.planets.has(pair[1]) || display.lots.has(pair[1])))
      .map((pair: any, index: number) => ({
        key: `${mark}-${index}`,
        mark,
        source: pair[0],
        target: pair[1],
        orb: round3(pair[2]),
      }));
  const antiscia = toRows(antisciaArr, "映");
  const cantiscia = toRows(cantisciaArr, "反映");
  return { present: antiscia.length > 0 || cantiscia.length > 0, antiscia, cantiscia };
}

/** 四个分区的完整视图模型（纯函数，无副作用）。 */
export function buildAspectSections(result: any, opts: AspectBuildOptions): AspectSectionsVM {
  const display = displaySelection(opts);
  const standard = result ? buildStandard(result, opts) : buildStandardFromLegacy(opts.legacy, opts);
  return {
    standard,
    immediate: result ? buildImmediate(result, display) : [],
    sign: result ? buildSign(result, display) : [],
    antiscia: result
      ? buildAntiscia(result, display)
      : { present: false, antiscia: [], cantiscia: [] },
  };
}
