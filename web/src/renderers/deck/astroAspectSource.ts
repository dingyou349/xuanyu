/**
 * 「相位」页签（DeckAspectsTab）的原生取数面 + 视图模型。
 */

import { isPartileByValues } from "../../platform/election/accidentalDignity.js";
import { CLASSICAL_GLOBAL_DEFAULTS, classicalGlobalValue } from "../astroClassical/classicalChartGlobals.js";
import * as AstroConst from "../astroClassical/astroConst.js";
import { asNullableRecord, type AstroRecord } from "../astro/astroTypes";

const ASPECT_GLYPH: Record<number, string> = {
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
  phase: "入相" | "离相" | "正合" | null;
  phaseKind: "applying" | "separating" | "exact" | "none";
  target: string;
  orb: number | null;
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
  separating: ImmediateSideVM | null;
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

export interface LegacyAspectItem {
  p1?: unknown;
  id?: unknown;
  asp?: unknown;
  orb?: unknown;
  [key: string]: unknown;
}

export interface AspectBuildOptions {
  onlyApplying: boolean;
  separatingOrbCap: number;
  partileDef: string;
  visibleStars?: string[];
  visibleLots?: string[];
  legacy?: { allExact?: LegacyAspectItem[]; allApp?: LegacyAspectItem[]; allSep?: LegacyAspectItem[] };
}

type DisplaySelection = { enabled: boolean; planets: Set<string>; lots: Set<string> };
function displaySelection(opts: AspectBuildOptions): DisplaySelection {
  return {
    enabled: Array.isArray(opts.visibleStars) || Array.isArray(opts.visibleLots),
    planets: new Set(opts.visibleStars || []),
    lots: new Set(opts.visibleLots || []),
  };
}

function selectedTarget(id: string, display: DisplaySelection): boolean {
  return !display.enabled || (display.planets.has(id) && (!id.includes("Pars") || display.lots.has(id)));
}
function sourceOrder(source: AstroRecord, referenceOrder: string[], display: DisplaySelection): string[] {
  return display.enabled ? referenceOrder.filter((id) => display.planets.has(id) && source[id] != null) : Object.keys(source);
}

function round3(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null;
}

export function aspectGlyph(asp: unknown): string {
  return ASPECT_GLYPH[Number(asp)] || `${asp}°`;
}

let currentChart: unknown = null;
const listeners = new Set<() => void>();

export function setDeckAspectChart(chart: unknown): void {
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

export function getDeckAspectChart(): unknown {
  return currentChart;
}

export function subscribeDeckAspectChart(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function __resetDeckAspectChart(): void {
  currentChart = null;
  listeners.clear();
}

export function resolveAstroResult(source: unknown): AstroRecord | null {
  const obj = asNullableRecord(source);
  if (!obj) return null;
  const nested = asNullableRecord(obj.result);
  if (nested) return nested;
  if (obj.aspects || obj.chart) return obj;
  return null;
}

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
    const defaults = asNullableRecord(CLASSICAL_GLOBAL_DEFAULTS);
    partileDef = String(defaults?.partileDef || "same_degree");
  }
  return { onlyApplying, separatingOrbCap, partileDef };
}

function objectsById(result: AstroRecord | null): Map<string, AstroRecord> {
  const map = new Map<string, AstroRecord>();
  const chart = asNullableRecord(result?.chart);
  const objects = chart?.objects;
  if (Array.isArray(objects)) {
    for (const raw of objects) {
      const object = asNullableRecord(raw);
      if (object && typeof object.id === "string") map.set(object.id, object);
    }
  }
  return map;
}

function isRowPartile(partileDef: string, objects: Map<string, AstroRecord>, source: string, target: string, orb: unknown): boolean {
  try {
    const a = objects.get(source);
    const b = objects.get(target);
    return isPartileByValues(a?.signlon, b?.signlon, orb, partileDef);
  } catch {
    return false;
  }
}

const LIST_POINTS = (AstroConst.LIST_POINTS || []) as string[];
const LIST_OBJECTS = (AstroConst.LIST_OBJECTS || []) as string[];

function buildStandard(result: AstroRecord, opts: AspectBuildOptions): AspectGroupVM[] {
  const aspects = asNullableRecord(result.aspects);
  const normalAsp = asNullableRecord(aspects?.normalAsp);
  const groups: AspectGroupVM[] = [];
  if (!normalAsp) return groups;
  const objects = objectsById(result);
  const display = displaySelection(opts);

  for (const body of sourceOrder(normalAsp, LIST_POINTS, display)) {
    const buckets = asNullableRecord(normalAsp[body]);
    if (!buckets) continue;
    const rows: AspectRowVM[] = [];

    const push = (
      bucket: string,
      phase: AspectRowVM["phase"],
      phaseKind: AspectRowVM["phaseKind"],
    ) => {
      const list = buckets[bucket];
      if (!Array.isArray(list)) return;
      list.forEach((raw, index) => {
        const item = asNullableRecord(raw);
        const target = item?.id;
        if (typeof target !== "string" || !target || !selectedTarget(target, display)) return;
        if (phaseKind === "separating") {
          if (opts.onlyApplying) return;
          if (opts.separatingOrbCap > 0 && Number(item?.orb) > opts.separatingOrbCap) return;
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

function buildStandardFromLegacy(legacy: AspectBuildOptions["legacy"], opts: AspectBuildOptions): AspectGroupVM[] {
  if (!legacy) return [];
  const display = displaySelection(opts);
  const byBody = new Map<string, AspectRowVM[]>();
  const add = (list: LegacyAspectItem[] | undefined, phase: AspectRowVM["phase"], phaseKind: AspectRowVM["phaseKind"]) => {
    if (!Array.isArray(list)) return;
    list.forEach((item, index) => {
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
  const bodies = display.enabled ? LIST_POINTS.filter((id) => byBody.has(id)) : Array.from(byBody.keys());
  return bodies.map((body) => ({ key: body, body, rows: byBody.get(body)! }));
}

function buildImmediate(result: AstroRecord, display: DisplaySelection): ImmediateRowVM[] {
  const aspects = asNullableRecord(result.aspects);
  const immediateAsp = asNullableRecord(aspects?.immediateAsp);
  if (!immediateAsp) return [];
  const rows: ImmediateRowVM[] = [];
  for (const body of sourceOrder(immediateAsp, LIST_OBJECTS, display)) {
    const pair = immediateAsp[body];
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const left = asNullableRecord(pair[0]);
    const right = asNullableRecord(pair[1]);
    if (display.enabled && (typeof left?.id !== "string" || typeof right?.id !== "string" ||
      !selectedTarget(left.id, display) || !selectedTarget(right.id, display))) continue;
    const side = (item: AstroRecord | null): ImmediateSideVM | null => {
      if (!item || typeof item.id !== "string" || !item.id) return null;
      return { target: item.id, asp: Number(item.asp), orb: round3(item.orb) };
    };
    const separating = side(left);
    const applying = side(right);
    if (!separating && !applying) continue;
    rows.push({ key: body, body, separating, applying });
  }
  return rows;
}

function buildSign(result: AstroRecord, display: DisplaySelection): SignGroupVM[] {
  const aspects = asNullableRecord(result.aspects);
  const signAsp = asNullableRecord(aspects?.signAsp);
  if (!signAsp) return [];
  const groups: SignGroupVM[] = [];
  for (const body of sourceOrder(signAsp, LIST_OBJECTS, display)) {
    const list = signAsp[body];
    const rows: SignRowVM[] = [];
    if (Array.isArray(list)) {
      list.forEach((raw, index) => {
        const item = asNullableRecord(raw);
        const target = item?.id;
        if (typeof target !== "string" || !target || !selectedTarget(target, display)) return;
        rows.push({ key: `${body}-${target}-${index}`, asp: Number(item?.asp), target });
      });
    }
    groups.push({ key: body, body, rows });
  }
  return groups;
}

function buildAntiscia(result: AstroRecord, display: DisplaySelection): AntisciaVM {
  const chart = asNullableRecord(result.chart);
  const antiscias = asNullableRecord(chart?.antiscias);
  const antisciaArr = Array.isArray(antiscias?.antiscia) ? antiscias.antiscia : [];
  const cantisciaArr = Array.isArray(antiscias?.cantiscia) ? antiscias.cantiscia : [];
  const toRows = (list: unknown[], mark: AntisciaRowVM["mark"]): AntisciaRowVM[] =>
    list
      .filter((pair): pair is [string, string, unknown] =>
        Array.isArray(pair) && typeof pair[0] === "string" && typeof pair[1] === "string" &&
        (!display.enabled || (!display.planets.size && !display.lots.size) ||
          display.planets.has(pair[0]) || display.lots.has(pair[0]) || display.planets.has(pair[1]) || display.lots.has(pair[1])))
      .map((pair, index) => ({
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

export function buildAspectSections(result: unknown, opts: AspectBuildOptions): AspectSectionsVM {
  const display = displaySelection(opts);
  const resolved = asNullableRecord(result);
  const standard = resolved ? buildStandard(resolved, opts) : buildStandardFromLegacy(opts.legacy, opts);
  return {
    standard,
    immediate: resolved ? buildImmediate(resolved, display) : [],
    sign: resolved ? buildSign(resolved, display) : [],
    antiscia: resolved
      ? buildAntiscia(resolved, display)
      : { present: false, antiscia: [], cantiscia: [] },
  };
}
