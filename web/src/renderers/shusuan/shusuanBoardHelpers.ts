import { asRecord, type ShuSuanSchool } from "./shusuanConstants";
import { isCompletePillarSet, isShuSuanGanzhi, type ShuSuanFourPillars } from "./shusuanLocalCalendar";
import { canpingModelFromNative, zhengchuanModelFromSchools } from "../../ai/original/shusuan/adapters-b";

export function buildShuSuanSnapshotModels(input: {
  canping?: Record<string, unknown> | null;
  schools?: Record<string, Record<string, unknown>> | null;
}): {
  canping: Record<string, unknown> | null;
  zhengchuan: Record<string, unknown> | null;
} {
  return {
    canping: canpingModelFromNative(input.canping || null),
    zhengchuan: zhengchuanModelFromSchools(input.schools || null),
  };
}

export const SCHOOL_UNAVAILABLE_REASON: Record<string, { need: string; note: string }> = {
  fendjing: { need: "鬼谷分定经结果", note: "请核对出生信息后点击「起盘」生成完整盘面。" },
  beiji: { need: "北极神数结果", note: "请核对出生信息后点击「起盘」生成完整盘面。" },
  nanji: { need: "南极神数结果", note: "请核对出生信息后点击「起盘」生成完整盘面。" },
  chunzi: { need: "蠢子数结果", note: "请核对出生信息后点击「起盘」生成完整盘面。" },
  zhengchuan: { need: "可用的神数正传流派", note: "请选择已提供的正传流派。" },
  zhengguan: { need: "条文库与起数服务", note: "当前门派暂未开放。" },
  canping: { need: "参评盘数据", note: "请点击上方「起盘」生成完整命盘与大运条文。" },
  heluo: { need: "河洛盘数据", note: "请点击上方「起盘」生成河洛理数盘面。" },
  shaozi: { need: "邵子神数数据", note: "请点击上方「起盘」生成邵子神数盘面与条文。" },
  tieban: { need: "铁板条文数据", note: "已排定基础框架，完整条文号请点击起盘生成。" },
};

export function coerceNativeGanzhi(value: unknown): string {
  if (isShuSuanGanzhi(value)) return value;
  if (typeof value === "string" && isShuSuanGanzhi(value.trim())) return value.trim();
  const rec = asRecord(value);
  for (const key of ["ganzhi", "ganZhi", "gz", "yearGz", "monthGz", "dayGz", "hourGz", "value"]) {
    const candidate = typeof rec[key] === "string" ? rec[key].trim() : "";
    if (isShuSuanGanzhi(candidate)) return candidate;
  }
  return "";
}

export function coerceShuSuanGender(value: unknown): "male" | "female" {
  if (value === 0 || value === false) return "female";
  const text = String(value ?? "").trim().toLowerCase();
  return text.includes("女") || text === "female" || text === "f" || text === "0" ? "female" : "male";
}

export function resolveTiebanPillarState(input: {
  tiebanAutoPillars: ShuSuanFourPillars;
  autoPillarSourceLabel: string;
  pillarOverride: boolean;
  overridePillars: ShuSuanFourPillars;
}) {
  const { tiebanAutoPillars, autoPillarSourceLabel, pillarOverride, overridePillars } = input;
  const tiebanPillarValues: ShuSuanFourPillars = { ...tiebanAutoPillars };
  let overridePillarCount = 0;
  const tiebanOverrides: Record<string, string> = {};
  if (pillarOverride) {
    for (const [key, field] of [
      ["year", "yearGz"],
      ["month", "monthGz"],
      ["day", "dayGz"],
      ["hour", "hourGz"],
    ] as const) {
      const raw = String(overridePillars[key] || "").trim();
      if (isShuSuanGanzhi(raw)) {
        tiebanPillarValues[key] = raw;
        tiebanOverrides[field] = raw;
        overridePillarCount += 1;
      }
    }
  }
  const tiebanPillars = isCompletePillarSet(tiebanPillarValues) ? tiebanPillarValues : null;
  const tiebanPillarSourceLabel = !tiebanPillars
    ? "暂无数据（四柱不齐）"
    : overridePillarCount === 4
      ? "手动覆写（四柱全覆写）"
      : overridePillarCount > 0
        ? `手动覆写 ${overridePillarCount} 柱，其余按自动换算`
        : autoPillarSourceLabel;
  const impossibleOverride = pillarOverride
    ? Object.entries(overridePillars).find(
        ([, value]) =>
          /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(String(value).trim()) &&
          !isShuSuanGanzhi(String(value).trim()),
      )
    : undefined;
  const labels: Record<string, string> = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" };
  const pillarOverrideError = impossibleOverride
    ? `${labels[impossibleOverride[0]]}“${impossibleOverride[1]}”不属于六十甲子，请修正后起盘。`
    : "";
  return { tiebanPillars, tiebanPillarSourceLabel, pillarOverrideError, tiebanOverrides };
}

export function formatShuSuanSummaryText(input: {
  techniqueLabel: string;
  dateStr: string;
  timeStr: string;
  gender: "male" | "female";
  displayPillars?: ShuSuanFourPillars;
  headline?: string;
  metrics: ReadonlyArray<{ label: string; value: string }>;
}): string {
  const { techniqueLabel, dateStr, timeStr, gender, displayPillars, headline, metrics } = input;
  return [
    `【命·数算】${techniqueLabel}`,
    `生辰：${dateStr || "未填"} ${timeStr || ""}（${gender === "female" ? "女" : "男"}）`,
    displayPillars
      ? `四柱：${displayPillars.year} ${displayPillars.month} ${displayPillars.day} ${displayPillars.hour}`
      : "状态：尚未起盘",
    headline ? `核心结论：${headline}` : "",
    ...metrics.map((m) => `${m.label}：${m.value}`),
  ]
    .filter(Boolean)
    .join("\n");
}

export function resolveZhengchuanDefaultTab(school: string): string {
  if (school === "tieban" || school === "shaozi") return "benming";
  if (school === "dading") return "ce";
  if (school === "liuqin") return "shengxiao";
  if (school === "xinyi") return "bake";
  return "overview";
}

export function resolveQuickDockTabs(input: {
  referenceTabs?: Array<{ key: string; label: string }>;
  activeSchool: ShuSuanSchool;
  zhengchuanSchool: string;
  hasDadingDeathMonth: boolean;
  xinyiItem: string;
}): Array<{ key: string; label: string }> | undefined {
  const { referenceTabs, activeSchool, zhengchuanSchool, hasDadingDeathMonth, xinyiItem } = input;
  if (referenceTabs) return referenceTabs;
  if (activeSchool === "zhengchuan") {
    if (zhengchuanSchool === "tieban") return [{ key: "benming", label: "本命" }, { key: "liunian", label: "流年" }];
    if (zhengchuanSchool === "shaozi") return [{ key: "benming", label: "断本命" }, { key: "dress", label: "装卦" }];
    if (zhengchuanSchool === "dading") {
      return [{ key: "ce", label: "七位策数" }, ...(hasDadingDeathMonth ? [{ key: "siyue", label: "死月扫描" }] : [])];
    }
    if (zhengchuanSchool === "liuqin") {
      return [
        { key: "shengxiao", label: "六亲属相" },
        { key: "xingshi", label: "妻室姓氏" },
        { key: "xuanji", label: "玄机卦" },
        { key: "gaps", label: "所缺" },
      ];
    }
    if (zhengchuanSchool === "xinyi") {
      return [
        { key: "bake", label: "八刻分命" },
        { key: "xiang", label: `${xinyiItem}项` },
        { key: "xingqing", label: "性情项" },
        { key: "gaps", label: "所缺" },
      ];
    }
  }
  if (activeSchool === "heluo" || activeSchool === "canping") return [];
  return undefined;
}
