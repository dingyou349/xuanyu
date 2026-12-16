import { ANALYSIS_CHART_TECHNIQUES, ANALYSIS_TECHNIQUE_LABELS } from "../ai/originalTechniqueRegistry";

export interface VerifyTechniqueOption {
  readonly value: string;
  readonly label: string;
}

export interface VerifyCaseFieldOption {
  readonly value: string;
  readonly label: string;
  readonly op: string;
  readonly hint?: string;
  readonly options?: ReadonlyArray<{ readonly value: string; readonly label: string }>;
}

export const CASE_FIELDS: readonly VerifyCaseFieldOption[] = Object.freeze([
  {
    value: "gender",
    label: "性别",
    op: "是",
    options: [
      { value: "male", label: "男" },
      { value: "female", label: "女" },
      { value: "unknown", label: "不详" },
    ],
  },
  {
    value: "rodden",
    label: "资料等级",
    op: "是",
    options: ["AA", "A", "B", "C", "DD", "X", "XX"].map((v) => ({ value: v, label: v })),
  },
  {
    value: "birthYear",
    label: "出生年",
    op: "是",
    hint: "如 1900（要比大小可在高级 JSON 中写 gte / lte）",
  },
  {
    value: "hasTime",
    label: "有出生时刻",
    op: "是",
    options: [
      { value: "true", label: "有" },
      { value: "false", label: "没有" },
    ],
  },
  {
    value: "summary",
    label: "简介",
    op: "里含",
    hint: "按字面匹配、不分大小写；空格隔开表示含其中任一个",
  },
]);

const FEATURED_VERIFY_TECHNIQUES = [
  "bazi",
  "ziwei",
  "astrochart",
  "guolao",
  "indiachart",
  "germany",
  "suzhan",
  "heluo",
  "yizhangjing",
  "canping",
  "zhengchuan",
];

let cachedTechOptions: readonly VerifyTechniqueOption[] | null = null;

/** Ordered chart-technique options backed by the single registry source of truth. */
export function listVerifyTechniqueOptions(): readonly VerifyTechniqueOption[] {
  if (cachedTechOptions) return cachedTechOptions;
  const seen = new Set<string>();
  const out: VerifyTechniqueOption[] = [];
  const push = (key: string) => {
    if (seen.has(key)) return;
    const label = ANALYSIS_TECHNIQUE_LABELS[key];
    if (!label) return;
    seen.add(key);
    out.push({ value: key, label });
  };
  for (const key of FEATURED_VERIFY_TECHNIQUES) push(key);
  for (const key of ANALYSIS_CHART_TECHNIQUES) push(key);
  cachedTechOptions = Object.freeze(out);
  return cachedTechOptions;
}

export function techniqueLabelOf(key: string): string {
  return ANALYSIS_TECHNIQUE_LABELS[key] || key;
}

/** Suggests an initial chart technique from a Dianji book category (explicitly editable by you). */
export function suggestTechniqueForCategory(category?: string | null): string {
  const raw = `${category || ""}`;
  if (/紫微|斗数/.test(raw)) return "ziwei";
  if (/七政|果老|星宗|政余/.test(raw)) return "guolao";
  if (/占星|西洋|古典占星|星盘/.test(raw)) return "astrochart";
  if (/印度|吠陀/.test(raw)) return "indiachart";
  if (/河洛/.test(raw)) return "heluo";
  if (/一掌/.test(raw)) return "yizhangjing";
  if (/宿/.test(raw)) return "suzhan";
  return "bazi";
}
