import { lunarBasisFromLateZi } from "../../platform/zeri/ziweiOptions.js";
import { isPlaceDate } from "../readOnlyTools";
import { isRecord, own } from "../readOnlyToolHelpers";

export const SAVE_ZERI_CASE_SCHOOLS = [
  "huangli",
  "bazi",
  "ziwei",
  "liureng",
  "taiyi",
  "qimen",
  "sanshi",
  "qizheng",
  "india",
  "tianxing",
] as const;
export type SaveZeriCaseSchool = (typeof SAVE_ZERI_CASE_SCHOOLS)[number];

export const ZERI_SCHOOL_META: Record<SaveZeriCaseSchool, { scope: string; label: string; localEngine: boolean }> = {
  huangli: { scope: "huanglizeri", label: "黄历择日", localEngine: true },
  bazi: { scope: "bazizeri", label: "八字择日", localEngine: true },
  ziwei: { scope: "ziweizeri", label: "紫微择日", localEngine: true },
  liureng: { scope: "liurengzeri", label: "六壬择日", localEngine: true },
  taiyi: { scope: "taiyizeri", label: "太乙择日", localEngine: true },
  qimen: { scope: "qimenzeri", label: "奇门择日", localEngine: true },
  sanshi: { scope: "sanshizeri", label: "三式择日", localEngine: true },
  qizheng: { scope: "qizhengzeri", label: "七政择日", localEngine: false },
  india: { scope: "indiazeri", label: "印度择日", localEngine: false },
  tianxing: { scope: "tianxing", label: "天星择日", localEngine: false },
};

export interface SaveZeriCaseArgs {
  school: SaveZeriCaseSchool;
  start: string;
  end: string;
  conditions: Record<string, unknown>;
  pick: number;
  event?: string;
  question?: string;
  zone: string;
  place?: string;
  gpsLat: number;
  gpsLon: number;
  tags: string[];
  options?: Record<string, unknown>;
  allowDuplicate: boolean;
}

export type UiConditionNode =
  | { kind: "group"; negate: boolean; joiner: string; children: UiConditionNode[] }
  | { kind: "leaf"; type: string; negate: boolean; joiner: string; params: Record<string, unknown> };

type ConditionRegistry = Record<string, { defaults?: Record<string, unknown>; fields?: Array<{ key: string }> }>;
export type ZeriScanRow = { start: string; end: string; pick?: string; [key: string]: unknown };
type ZeriScanOutput = { intervals?: ZeriScanRow[]; truncated?: boolean } | null | undefined;

interface LocalZeriEngine {
  registry: ConditionRegistry;
  compile: (tree: UiConditionNode) => unknown;
  scan: (args: Record<string, unknown>) => Promise<ZeriScanOutput>;
  explainAt: (args: Record<string, unknown>) => unknown;
  snapshot: (args: Record<string, unknown>) => string;
}

type ModuleBag = Record<string, unknown>;

const zeriLoader =
  (
    load: () => Promise<[ModuleBag, ModuleBag, ModuleBag]>,
    reg: string,
    comp: string,
    scan: string,
    exp: string,
    snap: string,
  ) =>
  async (): Promise<LocalZeriEngine> => {
    const [c, s, n] = await load();
    return {
      registry: c[reg] as ConditionRegistry,
      compile: c[comp] as LocalZeriEngine["compile"],
      scan: s[scan] as LocalZeriEngine["scan"],
      explainAt: s[exp] as LocalZeriEngine["explainAt"],
      snapshot: n[snap] as LocalZeriEngine["snapshot"],
    };
  };

export function pickTextOf(row: { pick?: unknown; start?: unknown } | null | undefined): string {
  const raw = String((row && (row.pick || row.start)) || "")
    .trim()
    .replace(/\//g, "-");
  if (/^-?\d{1,5}-\d{2}-\d{2}$/.test(raw)) return `${raw} 12:00:00`;
  if (/^-?\d{1,5}-\d{2}-\d{2} \d{2}:\d{2}$/.test(raw)) return `${raw}:00`;
  return raw;
}

export function minuteTextOf(value: string): string {
  const text = String(value || "").trim();
  const match = /^(-?\d{1,5}-\d{2}-\d{2} \d{2}:\d{2})(?::\d{2})?$/.exec(text);
  return match ? match[1] : text;
}

export function parseZeriBound(value: unknown, fallbackTime: string): { date: string; time: string } {
  if (typeof value !== "string") throw new Error("起止时间须为 YYYY-MM-DD 或 YYYY-MM-DD HH:mm。");
  const trimmed = value.trim().replace(/\//g, "-");
  const match = /^(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2})(?::\d{2})?)?$/.exec(trimmed);
  if (!match || !isPlaceDate(match[1])) throw new Error(`日期格式无效：${trimmed}`);
  const time = match[2] || fallbackTime;
  const [hh, mm] = time.split(":").map(Number);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) throw new Error(`时间格式无效：${trimmed}`);
  return { date: match[1], time };
}

function toUiTree(input: unknown, registry: ConditionRegistry): UiConditionNode {
  if (!isRecord(input) || JSON.stringify(input).length > 10_000) {
    throw new Error("择日条件树无效或过长。");
  }
  let count = 0;
  function walk(node: unknown, joiner: string, depth: number): UiConditionNode {
    if (!isRecord(node) || ++count > 32 || depth > 8) throw new Error("择日条件树无效、过深或节点过多。");
    if (own(node, "children") && Array.isArray(node.children)) {
      const op =
        typeof node.joiner === "string" && ["all", "any", "xor"].includes(node.joiner) ? node.joiner : joiner;
      return {
        kind: "group",
        negate: node.negate === true,
        joiner: op,
        children: node.children.map((child) => walk(child, op, depth + 1)),
      };
    }
    if (own(node, "conditions") && Array.isArray(node.conditions)) {
      const op = typeof node.op === "string" && ["all", "any", "xor"].includes(node.op) ? node.op : "all";
      if (!node.conditions.length || node.conditions.length > 24) throw new Error("择日条件分组无效。");
      return {
        kind: "group",
        negate: node.negate === true,
        joiner,
        children: node.conditions.map((child) => walk(child, op, depth + 1)),
      };
    }
    if (typeof node.type !== "string" || !own(registry, node.type)) {
      throw new Error(`未知或不支持的择日条件类：${String(node.type || "")}`);
    }
    const spec = registry[node.type];
    const given = isRecord(node.params) ? node.params : {};
    const defaults = structuredClone(spec.defaults || {}) as Record<string, unknown>;
    return {
      kind: "leaf",
      type: node.type,
      negate: node.negate === true,
      joiner,
      params: { ...defaults, ...given },
    };
  }
  return walk(input, "all", 0);
}

const LOCAL_ENGINE_LOADERS: Record<
  "bazi" | "ziwei" | "liureng" | "taiyi" | "qimen" | "sanshi",
  () => Promise<LocalZeriEngine>
> = {
  bazi: zeriLoader(
    () =>
      Promise.all([
        import("../../platform/zeri/baziZeriConditionTypes.js"),
        import("../../platform/zeri/baziZeriScanEngine.js"),
        import("../../platform/zeri/baziZeriSnapshot.js"),
      ]),
    "BAZI_CONDITION_TYPES",
    "compileBaziTree",
    "scanBazi",
    "explainBaziAt",
    "buildBaziZeriSnapshotExtra",
  ),
  ziwei: zeriLoader(
    () =>
      Promise.all([
        import("../../platform/zeri/ziweiZeriConditionTypes.js"),
        import("../../platform/zeri/ziweiZeriScanEngine.js"),
        import("../../platform/zeri/ziweiZeriSnapshot.js"),
      ]),
    "ZIWEI_CONDITION_TYPES",
    "compileZiweiTree",
    "scanZiwei",
    "explainZiweiAt",
    "buildZiweiZeriSnapshotExtra",
  ),
  liureng: zeriLoader(
    () =>
      Promise.all([
        import("../../platform/zeri/liurengZeriConditionTypes.js"),
        import("../../platform/zeri/liurengZeriScanEngine.js"),
        import("../../platform/zeri/liurengZeriSnapshot.js"),
      ]),
    "LIURENG_CONDITION_TYPES",
    "compileLiurengTree",
    "scanLiureng",
    "explainLiurengAt",
    "buildLiurengZeriSnapshotExtra",
  ),
  taiyi: zeriLoader(
    () =>
      Promise.all([
        import("../../platform/zeri/taiyiZeriConditionTypes.js"),
        import("../../platform/zeri/taiyiZeriScanEngine.js"),
        import("../../platform/zeri/taiyiZeriSnapshot.js"),
      ]),
    "TAIYI_CONDITION_TYPES",
    "compileTaiyiTree",
    "scanTaiyi",
    "explainTaiyiAt",
    "buildTaiyiZeriSnapshotExtra",
  ),
  qimen: zeriLoader(
    () =>
      Promise.all([
        import("../../platform/zeri/qimenConditionTypes.js"),
        import("../../platform/zeri/qimenScanEngine.js"),
        import("../../platform/zeri/qimenZeriSnapshot.js"),
      ]),
    "QIMEN_CONDITION_TYPES",
    "compileQimenTree",
    "scanQimen",
    "explainQimenAt",
    "buildQimenZeriSnapshotExtra",
  ),
  sanshi: zeriLoader(
    () =>
      Promise.all([
        import("../../platform/zeri/sanshiZeriConditionTypes.js"),
        import("../../platform/zeri/sanshiZeriScanEngine.js"),
        import("../../platform/zeri/sanshiZeriSnapshot.js"),
      ]),
    "SANSHI_CONDITION_TYPES",
    "compileSanshiTree",
    "scanSanshi",
    "explainSanshiAt",
    "buildSanshiZeriSnapshotExtra",
  ),
};

export async function runLocalZeriSchoolScan(
  args: SaveZeriCaseArgs,
  signal?: AbortSignal,
): Promise<{
  rows: ZeriScanRow[];
  truncated: boolean;
  uiTree: UiConditionNode;
  cfg: { startDate: string; startTime: string; endDate: string; endTime: string };
  geo: { zone: string; gpsLat: number; gpsLon: number; pos: string };
  explain: (row: { start: string; end: string; pick?: string }) => unknown;
  snapshotText: string;
}> {
  const start = parseZeriBound(args.start, "00:00");
  const end = parseZeriBound(args.end, "23:59");
  const cfg = { startDate: start.date, startTime: start.time, endDate: end.date, endTime: end.time };
  const geo = { zone: args.zone, gpsLat: args.gpsLat, gpsLon: args.gpsLon, pos: args.place || "北京" };
  const geoParams = { zone: args.zone, gpsLat: args.gpsLat, gpsLon: args.gpsLon, ad: 1 };
  const common = (await import("../../platform/zeri/conditionTypes.js")) as {
    auditTreeAgainstRegistry: (tree: UiConditionNode, registry: ConditionRegistry) => string[] | undefined;
  };

  if (args.school === "huangli") {
    const [condMod, scanMod, snapMod] = (await Promise.all([
      import("../../platform/zeri/huangliZeriConditionTypes.js"),
      import("../../platform/zeri/huangliZeriScanEngine.js"),
      import("../../platform/zeri/huangliZeriSnapshot.js"),
    ])) as [ModuleBag, ModuleBag, ModuleBag];
    const registry = condMod.HUANGLI_CONDITION_TYPES as ConditionRegistry;
    const compileHuangliTree = condMod.compileHuangliTree as (t: UiConditionNode) => unknown;
    const scanHuangli = scanMod.scanHuangli as (a: Record<string, unknown>) => Promise<ZeriScanOutput>;
    const explainHuangliAt = scanMod.explainHuangliAt as (a: Record<string, unknown>) => unknown;
    const buildHuangliZeriSnapshotExtra = snapMod.buildHuangliZeriSnapshotExtra as (a: Record<string, unknown>) => string;
    const uiTree = toUiTree(args.conditions, registry);
    const issues = common.auditTreeAgainstRegistry(uiTree, registry) || [];
    if (issues.length) throw new Error(`择日条件无效：${issues.slice(0, 3).join("；")}`);
    const compiled = compileHuangliTree(uiTree);
    const output = await scanHuangli({ cfg: { startDate: start.date, endDate: end.date }, tree: compiled, signal });
    const rows = Array.isArray(output?.intervals) ? output.intervals : [];
    const explain = (row: { start: string; pick?: string }) =>
      explainHuangliAt({ tree: compiled, t: String(row.pick || row.start).slice(0, 10) });
    const snapshotText = String(
      buildHuangliZeriSnapshotExtra({
        cfg,
        geo,
        tree: uiTree,
        results: rows,
        truncated: Boolean(output?.truncated),
        explainAt: explain,
      }) || "",
    ).trim();
    return { rows, truncated: Boolean(output?.truncated), uiTree, cfg, geo, explain, snapshotText };
  }

  if (!(args.school in LOCAL_ENGINE_LOADERS)) {
    throw new Error(`「${ZERI_SCHOOL_META[args.school].label}」依赖星历后端扫描，请在对应择日工作台执行并保存事盘。`);
  }
  const engine = await LOCAL_ENGINE_LOADERS[args.school as keyof typeof LOCAL_ENGINE_LOADERS]();
  const uiTree = toUiTree(args.conditions, engine.registry);
  const issues = common.auditTreeAgainstRegistry(uiTree, engine.registry) || [];
  if (issues.length) throw new Error(`择日条件无效：${issues.slice(0, 3).join("；")}`);
  const compiled = engine.compile(uiTree);
  const rawOpts = args.options || {};
  const scanOptions =
    args.school === "ziwei" && "lateZi" in rawOpts && !("ziweiLunarBasis" in rawOpts)
      ? { ...rawOpts, ziweiLunarBasis: lunarBasisFromLateZi(rawOpts.lateZi) }
      : rawOpts;
  const output = await engine.scan({ cfg, geoParams, options: scanOptions, tree: compiled, signal });
  const rows = Array.isArray(output?.intervals) ? output.intervals : [];
  const explain = (row: { start: string; pick?: string }) =>
    engine.explainAt({ geoParams, options: scanOptions, tree: compiled, t: pickTextOf(row) });
  let snapshotText = "";
  try {
    snapshotText = String(
      engine.snapshot({
        cfg,
        geo,
        options: scanOptions,
        natal: null,
        tree: uiTree,
        results: rows,
        truncated: Boolean(output?.truncated),
        explainAt: explain,
      }) || "",
    ).trim();
  } catch {
    snapshotText = "";
  }
  return { rows, truncated: Boolean(output?.truncated), uiTree, cfg, geo, explain, snapshotText };
}
