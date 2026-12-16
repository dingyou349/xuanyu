/**
 * 数术族 A（shusuan-a）AI 模块快照入口 —— task-24。
 *
 * 负责原版键（ANALYSIS_TECHNIQUE_LABELS 里同名的六个）：shaozi / tieban / fendjing / beiji / nanji / chunzi。
 *
 * ## 原版出处（sha256 为**原版源文件**指纹，可复核）
 * 这六个键在原版 PC 端同属「数术（kinastro）」一族，全部由 `components/kinastro/KinAstroMain.js`
 * 按同一套 `[段名] + 标签：值` 排版产出快照：
 *   来源（相对 astrostudyui/src）：components/kinastro/KinAstroMain.js
 *   源文件 sha256：158acc4d03f261e28134bd2895304ee24827948f393ba871fd56a53296288ba3
 *   原版 builder：`buildSnapshotText(pan)`（`pan.snapshot` 优先，否则按 `pan.sections` 排版）
 *   本仓逐字端口：`web/src/ai/original/eastern/kinAstroSnapshot.ts`（task-16 机械提取，含同 sha256 头）
 * 故本文件**不再抄第二份** builder，只做：provenance 登记 + 结果对象 → 原版 `sections` 形状的 adapter
 * + 统一的 `saveShusuanSnapshot()`（空内容不写、沿用 `saveTechniqueSnapshotLazy` 语义）。
 *
 * ## 六键状态（如实）
 * | 键 | 本仓数据源 | 状态 |
 * |---|---|---|
 * | shaozi | `renderers/shusuan/ShaoziNativePanel.tsx` 的原生 `shusuan/shaozi-natal` + `shaozi-foundations` 结果 | **端到端**（adapter 把真实字段搬成原版 sections，再交原版 builder 排版） |
 * | tieban | `renderers/shusuan/TiebanFrameworkPanel.tsx` 的本地框架层实算 `buildTiebanFrameworkSnapshot` | **端到端**（同构改写：原版条文号需「经计算服务」，本仓只有可复原的框架层，故文本为本仓真实框架快照） |
 * | fendjing / beiji / nanji / chunzi | `renderers/shusuan/KinastroNativePanel.tsx` 读取 Rust 契约结果的原生 `snapshot` | **端到端**（M3 契约 12/12 金标；空快照不写） |
 *
 * 严禁造假：adapter 只搬字段形状（标题/标签/值都取自真实结果），不新增数值、不补默认值。
 */
import { saveTechniqueSnapshotLazy } from "../../techniqueSnapshots";
import { buildKinAstroSnapshotText } from "../eastern/kinAstroSnapshot";

export type ShusuanSnapshotKey = "shaozi" | "tieban" | "fendjing" | "beiji" | "nanji" | "chunzi";

/** 本批次负责的原版键（顺序与原版 ANALYSIS_TECHNIQUE_LABELS 的「数术」组一致）。 */
export const SHUSUAN_A_KEYS: readonly ShusuanSnapshotKey[] = [
  "shaozi",
  "tieban",
  "fendjing",
  "beiji",
  "nanji",
  "chunzi",
] as const;

/** All six keys now read a real native result and can persist a snapshot. */
export const SHUSUAN_A_WIRED_KEYS: readonly ShusuanSnapshotKey[] = [
  "shaozi",
  "tieban",
  "fendjing",
  "beiji",
  "nanji",
  "chunzi",
] as const;

/** Kept as an explicit empty set so callers/tests can assert the gap is gone. */
export const SHUSUAN_A_NO_SOURCE_KEYS: readonly ShusuanSnapshotKey[] = [] as const;

/** 原版 `pan.sections` 的条目形状（见 kinAstroSnapshot.ts 的 buildSnapshotText）。 */
export type OriginalSnapshotSection = { title: string; rows: Array<{ label: string; value: unknown }> };

type UnknownRecord = Record<string, unknown>;

/** 把任意值转成可读文本（与 adapter 的「只搬形状」一致；空值一律 '—'，不做数值推算）。 */
function show(value: unknown): string {
  if (value === undefined || value === null || value === "") return "—";
  if (Array.isArray(value)) {
    const parts = value.map((v) => show(v)).filter((v) => v !== "—");
    return parts.length ? parts.join("、") : "—";
  }
  if (typeof value === "object") {
    const parts = Object.entries(value as UnknownRecord)
      .map(([k, v]) => {
        const text = show(v);
        return text === "—" ? "" : `${k}：${text}`;
      })
      .filter(Boolean);
    return parts.length ? parts.join("；") : "—";
  }
  return String(value);
}

type ShaoziNatal = {
  reading?: UnknownRecord;
  verses?: Record<string, { num?: unknown; text?: unknown }>;
};
type ShaoziFoundations = {
  tianMing?: unknown;
  diMing?: unknown;
  renMing?: unknown;
  houTian?: unknown;
  najia?: unknown;
} | null;

/**
 * 邵子神数：把**原生真实结果**（`shusuan/shaozi-natal` + `shusuan/shaozi-foundations`）搬成原版
 * `sections` 形状，再交原版 `buildSnapshotText` 排版。此处只做字段搬运与拼行，不做任何推算。
 */
export function shaoziSectionsFromResult(native: ShaoziNatal, foundations?: ShaoziFoundations): OriginalSnapshotSection[] {
  const reading = (native?.reading || {}) as UnknownRecord;
  const verses = (native?.verses || {}) as Record<string, { num?: unknown; text?: unknown }>;
  const xt = (reading.xianTian || {}) as UnknownRecord;
  const dress = (reading.dress || {}) as UnknownRecord;
  const yaos = Array.isArray(dress.yaos) ? (dress.yaos as UnknownRecord[]) : [];
  const sections: OriginalSnapshotSection[] = [];

  const start: OriginalSnapshotSection = {
    title: "起数",
    rows: [
      { label: "流派", value: reading.school },
      { label: "先天卦", value: (xt.gua as UnknownRecord | undefined)?.name },
      { label: "先天六爻", value: xt.lines },
    ],
  };
  sections.push(start);

  const ming: OriginalSnapshotSection = {
    title: "三命数",
    rows: [
      { label: "天命", value: reading.tianMing },
      { label: "地命", value: reading.diMing },
      { label: "人命", value: reading.renMing },
    ],
  };
  sections.push(ming);

  if (dress && Object.keys(dress).length) {
    sections.push({
      title: "卦身与六爻",
      rows: [
        { label: "卦名", value: (dress.gua as UnknownRecord | undefined)?.name },
        { label: "宫", value: dress.palace },
        { label: "宫卦序", value: dress.palaceType },
        ...yaos.map((y, i) => ({
          label: `第${i + 1}爻`,
          value: [y.zhi, y.wuxing, y.liuqin, y.shiYing].filter(Boolean).join("·") || y.gz,
        })),
      ],
    });
  }

  const verseRows = Object.entries(verses)
    .filter(([, v]) => v && (v.num !== undefined || v.text !== undefined))
    .map(([cat, v]) => ({
      label: cat,
      value: [v.num === null || v.num === undefined ? "" : `第${v.num}条`, v.text ?? ""].filter(Boolean).join(" · "),
    }));
  if (verseRows.length) sections.push({ title: "条文", rows: verseRows });

  if (Array.isArray(reading.notes) && reading.notes.length) {
    sections.push({ title: "说明", rows: (reading.notes as string[]).map((n, i) => ({ label: `注${i + 1}`, value: n })) });
  }

  if (foundations && Object.keys(foundations).length) {
    sections.push({
      title: "先后天根基",
      rows: [
        { label: "天命", value: foundations.tianMing },
        { label: "地命", value: foundations.diMing },
        { label: "人命", value: foundations.renMing },
        { label: "后天", value: foundations.houTian },
        { label: "纳甲", value: foundations.najia },
      ],
    });
  }

  return sections;
}

/** 邵子神数快照文本（原版 `buildSnapshotText` 排版）。无真实结果 → null（调用方不写）。 */
export function buildShaoziSnapshotText(native: ShaoziNatal | null | undefined, foundations?: ShaoziFoundations): string | null {
  if (!native || !native.reading || !Object.keys(native.reading).length) return null;
  const sections = shaoziSectionsFromResult(native, foundations);
  const text = buildKinAstroSnapshotText({ sections } as UnknownRecord);
  return typeof text === "string" && text.trim() ? text.trim() : null;
}

/**
 * 保存数术族 A 的模块快照：真实结果才写、空内容不覆盖旧值。
 * `tab` 固定 'shusuan'（AI 挂载时指出该段来自数术族）。
 */
export function saveShusuanSnapshot(
  key: ShusuanSnapshotKey,
  factory: () => string | null | undefined,
) {
  return saveTechniqueSnapshotLazy(key, factory, { tab: "shusuan" });
}

export { show as shusuanShowValue, buildKinAstroSnapshotText };
