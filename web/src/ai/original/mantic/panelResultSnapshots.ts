/**
 * 卜术族「面板结果 → 原版快照」adapter（task-26）
 *
 * 四键：`wuzhao`（五兆）/ `taixuan`（太玄）/ `jingjue`（荆诀）/ `shenyishu`（神易数）。
 *
 * ## 为什么需要这层 adapter
 * 这四家的原版 builder（逐字提取件见同目录 `<key>Snapshot.ts`，来源与 sha256 都在各自文件头）吃的是
 * **后端原版 `Result`**：优先 `pan.snapshot`（引擎已排好版的全文本），否则用 `pan.sections[]`
 * （`[段头]` + `label：value` 行）。本仓这四家的真实结果对象由固定核心后端的 39 模块产出
 * （`ModuleResults.tsx` 的通用字段块消费它，`wuzhao` 另走 `LiuYaoBoard`），其形状与上述 `pan` **同构**
 * ——本仓实测 `Result` 同时带 `snapshot`（例如五兆 3205 字 / 太玄 367 字）与 `sections[]`。
 * 因此这里**只搬形状**：把 `result` 原样交给原版 builder，不重排、不改写、不补字段。
 *
 * ## 严禁造假
 * - `hasRealManticPanelResult()` 是唯一放行闸：必须有 `snapshot` 非空字符串，或有含真实行的 `sections`，
 *   或有太玄全文 `taixuan.allLines`；null / `{}` / 只有元信息（source/engine/dateStr…）的结果一律不放行。
 * - 原版 builder 在 `pan` 为空时返回的固定占位句（`暂无五兆数据` 等）**不当作快照落库**。
 * - 空文本不写、不覆盖旧快照（`saveTechniqueSnapshot` 自身语义）。
 *
 * ## 与 `MANTIC_VERBATIM_BUILDERS` 的关系
 * task-17 的 `mantic/index.ts` 维护的是「**chart 侧**可派发 builder」白名单（qimen/taiyi/liureng/
 * sanshiunited/jinkou/geomancy），其键集被 `tests/ai-snapshot-mantic.test.tsx` 逐项锁定；本文件是
 * 「**面板侧**结果 → 快照」的独立注册表，不改动那份白名单，避免语义混淆。
 */
import { saveTechniqueSnapshot, type TechniqueSnapshotRecord } from "../../techniqueSnapshots";
import { buildWuzhaoSnapshotText } from "./wuzhaoSnapshot";
import { buildTaixuanSnapshotText } from "./taixuanSnapshot";
import { buildJingjueSnapshotText } from "./jingjueSnapshot";
import { buildShenyishuSnapshotText } from "./shenyishuSnapshot";

/** 面板侧四键 → 原版逐字 builder。 */
export const MANTIC_PANEL_SNAPSHOT_BUILDERS = {
  wuzhao: buildWuzhaoSnapshotText,
  taixuan: buildTaixuanSnapshotText,
  jingjue: buildJingjueSnapshotText,
  shenyishu: buildShenyishuSnapshotText,
} as const;

export type ManticPanelSnapshotKey = keyof typeof MANTIC_PANEL_SNAPSHOT_BUILDERS;

export const MANTIC_PANEL_SNAPSHOT_KEYS = Object.keys(MANTIC_PANEL_SNAPSHOT_BUILDERS) as ManticPanelSnapshotKey[];

/** 原版 builder 在「无 pan」时自带的占位句（不是真实结果，不得落库）。 */
const NO_DATA_PLACEHOLDERS = new Set(["暂无五兆数据", "暂无太玄数据", "暂无荆诀数据", "暂无神易数数据"]);

export function isManticPanelSnapshotKey(key: string): key is ManticPanelSnapshotKey {
  return Object.prototype.hasOwnProperty.call(MANTIC_PANEL_SNAPSHOT_BUILDERS, key);
}

/** 结果对象里是否有**真实**可供原版 builder 排版的数据。 */
export function hasRealManticPanelResult(result: unknown): boolean {
  if (!result || typeof result !== "object" || Array.isArray(result)) return false;
  const pan = result as Record<string, unknown>;
  const snapshot = typeof pan.snapshot === "string" ? pan.snapshot.trim() : "";
  if (snapshot) return true;
  if (Array.isArray(pan.sections) && pan.sections.some((s) => {
    const sec = s && typeof s === "object" ? (s as { rows?: unknown }) : null;
    return sec !== null && Array.isArray(sec.rows) && sec.rows.length > 0;
  })) return true;
  const taixuan = pan.taixuan && typeof pan.taixuan === "object" ? (pan.taixuan as { allLines?: unknown }) : null;
  if (taixuan && Array.isArray(taixuan.allLines) && taixuan.allLines.length > 0) return true;
  return false;
}

/**
 * 由真实结果产出原版快照文本。
 * @returns 快照文本；无真实结果、或 builder 只吐占位句/空串时返回 `''`（调用方不写键）。
 */
export function buildManticPanelResultSnapshot(key: string, result: unknown): string {
  if (!isManticPanelSnapshotKey(key)) return "";
  if (!hasRealManticPanelResult(result)) return "";
  let text = "";
  try {
    text = `${(MANTIC_PANEL_SNAPSHOT_BUILDERS[key] as (pan: unknown) => string)(result) ?? ""}`.trim();
  } catch {
    return ""; /* builder 异常只丢本次快照，不写半截文本 */
  }
  if (!text || NO_DATA_PLACEHOLDERS.has(text)) return "";
  return text;
}

/** 真实结果才落库；返回写入记录或 null。 */
export function saveManticPanelResultSnapshot(
  key: string,
  result: unknown,
  meta?: Record<string, unknown>,
): TechniqueSnapshotRecord | null {
  const text = buildManticPanelResultSnapshot(key, result);
  if (!text) return null;
  return saveTechniqueSnapshot(key, text, {
    tab: "pan",
    builder: `build${key.charAt(0).toUpperCase()}${key.slice(1)}SnapshotText`,
    ...(meta || {}),
  });
}
