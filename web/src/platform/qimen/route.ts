/**
 * 奇门遁甲「模式路由」单一真值源（前端）。
 *
 * 背景（实测事实，勿凭记忆改动）：
 * 1. 后端 `/charts/calculate` 的 `ModuleInput` 白名单只接受
 *    `date/time/zone/latitude/longitude/gender/hsys/zodiacal/options`，且 qimen 的 `options`
 *    只认 `qimenMode / qijuMethod / school` —— 其余本地口径键（paiPanType、kongMode、fengJu…）
 *    一律 400。
 * 2. 后端 `qimenMode ∈ {hour, year, minute, golden, overall}`；**不支持月家/日家**（month/day 400；
 *    capabilities.unsupportedByKinqimen 亦标注月家完整盘不可用）。
 * 3. 本地引擎 `computeQimenFull`（platform/qimen/qimenAdapter）支持全部 7 种 paiPanType
 *    （0 年 / 1 月 / 2 日 / 3 时 / 4 刻 / 5 综合 / 6 日家·金函）。
 * 4. 后端 `qijuMethod` 只支持 `zhirun | chaibu`；`maoshan / wurun / shuzi` 属本地口径。
 *
 * 因此本文件提供唯一路由：
 *   - `paiPanTypeToBackendMode()`  盘家 → 后端模式（月/日 → null，即无后端模式）
 *   - `resolveQimenRoute()`        给定重算参数，判定「走后端核心」还是「走本地原版引擎」，并给出原因
 *   - `buildBackendQimenParams()`  只发后端合法键（本地口径键全部剥离）
 *   - `buildLocalQimenChart()`     本地引擎出盘并打 provenance（不得冒充核心）
 *
 * 铁律：**不得静默改口径**（maoshan/wurun 绝不偷换成 chaibu）。用户选的口径本地引擎都能算，
 * 需要时就走本地；走不了本地就报「不可用」，不做降级替换。
 */
import { isKinqimenMode, isQimenLocalRoute } from "./DunJiaCalc";

/** 后端核心支持的 qimen 模式（capabilities.qimenModes 的真值副本，仅用于前端路由判定）。 */
export const BACKEND_QIMEN_MODES = ["hour", "year", "minute", "golden", "overall"] as const;
export type BackendQimenMode = (typeof BACKEND_QIMEN_MODES)[number];

/** 后端 options 白名单（模块字段）；本文件以下所有「剥离」都以它为准。 */
export const BACKEND_QIMEN_OPTION_KEYS = ["qimenMode", "qijuMethod", "school"] as const;

/**
 * 盘家 → 后端 payload 里的 `qimenMode` 名。
 *
 * 与参考端 `DunJiaCalc.js::getKinqimenMode` 逐字同映射。**它不等于「会走后端」**：
 * 是否走后端由 `isQimenLocalRoute` 决定，而年(0)/月(1)/日(2)/刻(4)/金函(6) 家一律走本地，
 * 所以实际只有 时家(3)→hour、综合(5)→overall 这两个模式会被真正发出。
 * 保留全表是为了与参考端同形（`normalizeKinqimenData` 重建 cells 时也读它）。
 */
const PAIPAN_TYPE_TO_BACKEND_MODE: Record<number, BackendQimenMode | null> = {
  0: "year", // 年家（本地路由；此名仅同形保留）
  1: null, // 月家：后端不支持
  2: null, // 日家：后端不支持
  3: "hour", // 时家
  4: "minute", // 刻家（本地路由；此名仅同形保留）
  5: "overall", // 综合
  6: "golden", // 日家·古籍金函系（本地路由；此名仅同形保留）
};

/**
 * 本地引擎支持的盘家全集（含综合 5：引擎/后端分支保留）。
 * 「引擎能算」与「UI 暴露哪些」是两件事，见 `PAIPAN_UI_OPTIONS`。
 */
export const QIMEN_PAIPAN_TYPES = [0, 1, 2, 3, 4, 5, 6] as const;

/**
 * 排盘家下拉的 UI 选项 = **参考端暴露的那 6 项**。
 *
 * 参考端 `DunJiaCalc.js::PAIPAN_OPTIONS` 里 5（综合）被显式注释掉：
 * 「综合(5):暂无确切算法,不暴露(引擎/后端分支保留,待校准后再开)」。
 * 本端此前在 UI 上多放了一项「综合排盘」——按参考端口径逐项比对时会看到 7 项 vs 6 项。
 * 现收敛为 6 项：引擎与后端对 5 的支持保留，只是不在下拉里暴露。
 */
export const PAIPAN_UI_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: "年家奇门" },
  { value: 1, label: "月家奇门" },
  { value: 2, label: "日家奇门" },
  { value: 3, label: "时家奇门" },
  { value: 4, label: "刻家奇门" },
  { value: 6, label: "日家·古籍金函系" },
];

/**
 * **本地独有**的起局口径：只有「阴盘·报数」(shuzi)。
 *
 * 此前这里写着 `["maoshan","wurun","shuzi"]` —— **是错的**，与两端后端都不符：
 * - 参考端后端 `astropy/websrv/webqimensrv.py:217` 的 `_qm_option_map` = 拆补1/置闰2/茅山3/无闰4，
 *   即茅山与无闰后端**认**；
 * - 本端契约 `rust/xuanyu-contract/src/lib.rs:178` 的 `QIJU_METHODS` = zhirun/chaibu/maoshan/wurun，同样认。
 * 参考端 `isQimenLocalRoute` 也只把 `shuzi` 单列为本地旁路（另有盘式飞盘/混合）。
 * 误判的后果：选茅山/无闰时本端走本地引擎、参考端走后端 —— 两条链路结果不同。
 */
const LOCAL_ONLY_QIJU_METHODS = ["shuzi", "yinpan_time"] as const;

/** 后端支持的起局口径（与契约 `QIJU_METHODS` 同集，四项）。 */
const BACKEND_QIJU_METHODS = ["zhirun", "chaibu", "maoshan", "wurun"] as const;

export type QimenSource = "backend-core" | "local-original-engine";

export interface QimenRouteDecision {
  /** 需要走本地原版引擎吗。 */
  needsLocalEngine: boolean;
  /** 走后端时使用的 qimenMode（走本地为 null）。 */
  backendMode: BackendQimenMode | null;
  /** 盘家（未知/缺省按 3 时家处理，与后端 hour 缺省一致）。 */
  paiPanType: number;
  /** 起因（测试与 UI 提示都用它，短句、可直接展示）。 */
  reason:
    | "month-local-only"
    | "day-local-only"
    | "paipan-local-only"
    | "school-local-only"
    | "qiju-method-local-only"
    | "local-only-override"
    | "related-people"
    | "backend-unavailable"
    | "backend-core";
}

export interface QimenRouteOptions {
  /** 后端是否可用；纯浏览器静态预览时为 false。 */
  backendAvailable?: boolean;
}

const PAIPAN_LABELS: Record<number, string> = {
  0: "年家",
  1: "月家",
  2: "日家",
  3: "时家",
  4: "刻家",
  5: "综合",
  6: "日家·古籍金函系",
};

function qimenPaiPanLabel(paiPanType: unknown): string {
  const n = Number(paiPanType);
  return PAIPAN_LABELS[Number.isInteger(n) ? n : 3] || `盘家${String(paiPanType)}`;
}

/** 盘家 → 后端模式；非整数/未知盘家返回 null（调用方应按本地处理）。 */
export function paiPanTypeToBackendMode(paiPanType: unknown): BackendQimenMode | null {
  const n = Number(paiPanType);
  if (!Number.isInteger(n)) return null;
  return PAIPAN_TYPE_TO_BACKEND_MODE[n] ?? null;
}

function normalizePaiPanType(paiPanType: unknown): number {
  const n = Number(paiPanType);
  return Number.isInteger(n) ? n : 3;
}

function normalizeQijuMethod(qijuMethod: unknown): string {
  const s = `${qijuMethod ?? ""}`.trim();
  return s || "chaibu";
}

/**
 * 参与路由判定的口径键（参考端把它们放在同一个 options 对象里）。
 * 本端兼容两种存放：顶层优先，其次 `params.options`（与 `qimenAdapter` 的取值优先级一致，
 * 否则「算盘用哪个口径」与「路由判哪个口径」会分叉）。
 */
const ROUTE_OPTION_KEYS = [
  "paiPanType",
  "qijuMethod",
  "school",
  "zhiShiType",
  "zhirunLeapDays",
  "godsPreset",
  "jiGongMode",
  "anGanMode",
  "kongMarkBoth",
  "shiftPalace",
  "shiftZhiFuMode",
] as const;

export interface QimenRouteParams {
  name?: unknown;
  date?: unknown;
  time?: unknown;
  zone?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  lat?: unknown;
  lon?: unknown;
  gender?: string | number;
  hsys?: number;
  zodiacal?: number;
  paiPanType?: unknown;
  qijuMethod?: unknown;
  school?: unknown;
  zhiShiType?: unknown;
  zhirunLeapDays?: unknown;
  godsPreset?: unknown;
  jiGongMode?: unknown;
  anGanMode?: unknown;
  kongMarkBoth?: unknown;
  shiftPalace?: unknown;
  shiftZhiFuMode?: unknown;
  faRelatedPeople?: unknown;
  options?: Record<string, unknown>;
}

export type QimenRouteParamsInput = QimenRouteParams | Record<string, unknown> | undefined | null;

export interface StrippedQimenOptions {
  qimenMode?: BackendQimenMode;
  qijuMethod?: string;
  school?: string;
  [key: string]: unknown;
}

const asRec = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

function routeOptions(params: QimenRouteParamsInput): Record<string, unknown> {
  const src = asRec(params);
  const opts = asRec(src.options);
  const out: Record<string, unknown> = {};
  for (const key of ROUTE_OPTION_KEYS) {
    const top = src[key];
    const inner = opts[key];
    if (top !== undefined && top !== null && top !== "") out[key] = top;
    else if (inner !== undefined && inner !== null && inner !== "") out[key] = inner;
  }
  return out;
}

/** 判定走本地的**起因**（按参考端 `isQimenLocalRoute` 的分支顺序，取第一个命中者）。 */
function localReason(route: Record<string, unknown>): QimenRouteDecision["reason"] {
  const paiPanType = normalizePaiPanType(route.paiPanType);
  if (paiPanType === 1) return "month-local-only";
  if (paiPanType === 2) return "day-local-only";
  if (!isKinqimenMode(paiPanType)) return "paipan-local-only"; // 年0 / 刻4 / 金函6
  if (route.school === "飞盘" || route.school === "混合") return "school-local-only";
  const qm = normalizeQijuMethod(route.qijuMethod);
  if (qm === "shuzi" || qm === "yinpan_time") return "qiju-method-local-only";
  return "local-only-override"; // 七组本地口径任一非缺省
}

/**
 * 路由判定：**单一真值源 = 参考端 `DunJiaCalc.js::isQimenLocalRoute`（逐字移植）**。
 *
 * 走本地的情形（与参考端逐条对应，参考端自带测试 `dunjia/__tests__/DunJiaCalc.test.js` 钉住）：
 *   1. 盘家 ∉ {时家(3), 综合(5)} —— 年/月/日/刻/金函 家一律本地；
 *   2. 盘式 `飞盘` / `混合`；
 *   3. 起局口径 `shuzi`（阴盘·报数）；
 *   4. 七组本地专有口径任一非缺省（值使取法 / 置闰天数 / 八神取神 / 中宫寄宫 / 暗干 /
 *      空亡并标 / 移星后重定值符值使）—— 后端白名单不收这些键，走后端会「页面按缺省出盘、
 *      快照却标所选」，故必须切本地；
 *   5. 无核心后端可用（纯浏览器静态预览）。
 * 其余（时家/综合 · 转盘 · 全缺省口径）→ 后端，即参考端所称的「转盘字节护栏」。
 */
export function resolveQimenRoute(
  params: QimenRouteParamsInput,
  options: QimenRouteOptions = {},
): QimenRouteDecision {
  const src = asRec(params);
  const srcOpts = asRec(src.options);
  const route = routeOptions(params);
  const paiPanType = normalizePaiPanType(route.paiPanType);
  const qijuMethod = normalizeQijuMethod(route.qijuMethod);
  const backendMode = paiPanTypeToBackendMode(paiPanType);

  // The legacy backend contract does not carry the people overlay. Use the
  // original local engine when it is present so the same pan drives the
  // protection analysis, export, AI snapshot and saved case.
  const related = src.faRelatedPeople ?? srcOpts.faRelatedPeople;
  if (Array.isArray(related) && related.length > 0) {
    return { needsLocalEngine: true, backendMode, paiPanType, reason: "related-people" };
  }
  if (isQimenLocalRoute({ ...route, paiPanType, qijuMethod })) {
    return { needsLocalEngine: true, backendMode, paiPanType, reason: localReason({ ...route, paiPanType, qijuMethod }) };
  }
  if (options.backendAvailable === false) {
    return { needsLocalEngine: true, backendMode, paiPanType, reason: "backend-unavailable" };
  }
  return { needsLocalEngine: false, backendMode, paiPanType, reason: "backend-core" };
}

/** 面向用户的一句话说明（UI 提示 / 结果页横幅）。 */
export function describeQimenRoute(decision: QimenRouteDecision, qijuMethod?: unknown): string {
  const label = qimenPaiPanLabel(decision.paiPanType);
  const method = normalizeQijuMethod(qijuMethod);
  if (decision.needsLocalEngine) {
    switch (decision.reason) {
      case "month-local-only":
      case "day-local-only":
      case "paipan-local-only":
        return `${label}盘由本地引擎计算（核心只承接时家/综合的转盘默认口径，其余盘家走本地），结果来源标注为本地引擎。`;
      case "school-local-only":
        return `盘式非「转盘（排宫）」时由本地引擎计算（核心仅承接转盘默认口径），结果来源标注为本地引擎。`;
      case "qiju-method-local-only":
        return `起局口径「${method}」为本地口径（核心仅支持置闰/拆补），由本地引擎计算，未替换口径。`;
      case "related-people":
        return `${label}盘含相关人员，由本地引擎计算并保留人员排盘记录。`;
      case "local-only-override":
        return `所选口径（值使取法 / 置闰天数 / 八神取神 / 中宫寄宫 / 暗干 / 空亡并标 / 移星重定）核心不承接，由本地引擎计算，结果来源标注为本地引擎。`;
      default:
        return `${label}盘由本地引擎计算（当前无核心后端可用），结果来源标注为本地引擎。`;
    }
  }
  return `${label}盘由核心（${decision.backendMode}模式）计算。`;
}

/** 只保留后端白名单内的 options 键（qimenMode/qijuMethod/school），其余本地口径键全部剥离。 */
export function stripLocalQimenOptions(options: Record<string, unknown> | undefined | null): StrippedQimenOptions {
  const src = options || {};
  const out: Record<string, unknown> = {};
  for (const key of BACKEND_QIMEN_OPTION_KEYS) {
    if (src[key] !== undefined && src[key] !== null && src[key] !== "") out[key] = src[key];
  }
  return out as StrippedQimenOptions;
}

export interface BackendQimenBody {
  kind: "qimen";
  name?: string;
  params: {
    date: string;
    time: string;
    zone: string;
    latitude: number;
    longitude: number;
    gender?: string | number;
    hsys?: number;
    zodiacal?: number;
    options: { qimenMode: BackendQimenMode; qijuMethod?: string; school?: string };
  };
}

/**
 * 构造 `/charts/calculate` 请求体：**只发后端合法键**。
 * `qijuMethod` 若为本地口径（maoshan/wurun/shuzi）直接抛错 —— 调用方应先 `resolveQimenRoute()`
 * 改走本地引擎，绝不在这里做口径替换。
 */
export function buildBackendQimenParams(
  params: QimenRouteParamsInput,
  overrides: { name?: string } = {},
): BackendQimenBody {
  const src = asRec(params);
  const merged = routeOptions(src);
  const decision = resolveQimenRoute(src, { backendAvailable: true });
  const qijuMethod = normalizeQijuMethod(merged.qijuMethod);
  if (decision.needsLocalEngine) {
    throw new Error(`qimen route: ${describeQimenRoute(decision, qijuMethod)}不得构造核心请求。`);
  }
  if (!(BACKEND_QIJU_METHODS as readonly string[]).includes(qijuMethod)) {
    throw new Error(`qimen route: 起局口径「${qijuMethod}」核心不支持，且不得替换口径。`);
  }
  const stripped = stripLocalQimenOptions({ ...asRec(src.options), qijuMethod, school: merged.school });
  const gender = src.gender;
  return {
    kind: "qimen",
    ...(overrides.name ? { name: overrides.name } : {}),
    params: {
      date: `${src.date ?? ""}`,
      time: `${src.time ?? ""}`,
      zone: `${src.zone ?? "+08:00"}`,
      latitude: Number(src.latitude ?? src.lat ?? 0),
      longitude: Number(src.longitude ?? src.lon ?? 0),
      ...(typeof gender === "string" || typeof gender === "number" ? { gender } : {}),
      ...(typeof src.hsys === "number" ? { hsys: src.hsys } : {}),
      ...(typeof src.zodiacal === "number" ? { zodiacal: src.zodiacal } : {}),
      options: {
        qimenMode: decision.backendMode as BackendQimenMode,
        qijuMethod,
        ...(typeof stripped.school === "string" ? { school: stripped.school } : {}),
      },
    },
  };
}

export interface LocalQimenProvenance {
  source: QimenSource;
  engine: "computeQimenFull";
  reason: QimenRouteDecision["reason"];
  paiPanType: number;
  paiPanLabel: string;
  qijuMethod: string;
  /** 明确告知：这不是核心结果。 */
  note: string;
}

export interface LocalQimenChart<TResult extends Record<string, unknown> = Record<string, unknown>> {
  kind: "qimen";
  name: string;
  coreVersion: string;
  calculatedAt: string;
  params: Record<string, unknown>;
  result: TResult & { provenance: LocalQimenProvenance };
  provenance: LocalQimenProvenance;
}

/**
 * 本地原版引擎出盘（`computeQimenFull`，支持全部 7 盘家）。
 * 返回的 chart 与原版九宫渲染契约一致（`result.pan` 等由适配器直出），并打 `provenance`：
 * `source:"local-original-engine"` —— 前端任何展示/快照都必须能读出「不是核心」。
 */
export function buildLocalQimenChart<TResult extends Record<string, unknown> = Record<string, unknown>>(
  params: QimenRouteParamsInput,
  deps: { computeQimenFull: (p: Record<string, unknown>) => TResult; now?: () => Date },
): LocalQimenChart<TResult> {
  const src = asRec(params);
  const optionsObj = asRec(src.options);
  const decision = resolveQimenRoute(src, { backendAvailable: false });
  const qijuMethod = normalizeQijuMethod(src.qijuMethod ?? optionsObj.qijuMethod);
  const result = deps.computeQimenFull({
    ...src,
    options: { ...optionsObj, qijuMethod },
  });
  const provenance: LocalQimenProvenance = {
    source: "local-original-engine",
    engine: "computeQimenFull",
    reason: decision.reason,
    paiPanType: decision.paiPanType,
    paiPanLabel: qimenPaiPanLabel(decision.paiPanType),
    qijuMethod,
    note: describeQimenRoute(decision, qijuMethod),
  };
  return {
    kind: "qimen",
    // 盘名不再挂「（本地引擎）」后缀：用户要求「无需说明计算来源」，而这个名字会显示在
    // 技法页头、也会随存档落库 —— 不该把引擎出处写进用户可见的名称里。
    // 出处仍在 `provenance` / `coreVersion`（= local-original-engine-1.0）里可查。
    name: `${src.name || "奇门遁甲"}`,
    coreVersion: "local-original-engine-1.0",
    calculatedAt: (deps.now ? deps.now() : new Date()).toISOString(),
    params: src,
    result: { ...result, provenance },
    provenance,
  };
}

