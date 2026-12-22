import type { OptionField } from "../../types";

// These controls live in the Vedic result sidebar, rather than the birth form.
export const INDIA_CONTRACT_FIELDS: OptionField[] = [
  ["chartnum", "分盘", "integer"], ["indiaHsys", "宫制", "integer"],
  ["indiaAyanamsa", "岁差", "text"], ["indiaNodeType", "交点", "text"],
  ["dashaSystem", "大运体系", "text"], ["dashaSeed", "起运点", "text"],
  ["dashaYearLength", "年长", "number"], ["dashaVariants", "流派", "text"],
  ["vargaVariant", "分盘变体", "text"], ["vargaSet", "分盘组", "text"],
  ["karakaScheme", "指示星", "text"], ["yuddhaCriterion", "行星战争", "text"],
  ["panelBasis", "右栏取盘", "text"],
  ["sthiraStart", "定座起点", "text"], ["transitDate", "过运日期", "date"],
  ["tripataki", "三旗图", "boolean"], ["returnYear", "回归年", "integer"],
  ["tajakaYear", "年度盘年份", "integer"], ["annualChartType", "年度盘类型", "text"],
].map(([key, label, type]) => ({ key, label, type: type as OptionField["type"], required: false, hidden: true }));

export function indiaContractParams(source: Record<string, unknown>): Record<string, unknown> {
  const options = { ...((source.options && typeof source.options === "object") ? source.options : {}) } as Record<string, unknown>;
  for (const { key } of INDIA_CONTRACT_FIELDS) {
    if (source[key] !== undefined && source[key] !== null) options[key] = source[key];
  }
  for (const key of ["vargaVariant", "dashaVariants"]) {
    if (options[key] && typeof options[key] === "object") options[key] = JSON.stringify(options[key]);
  }
  if (Array.isArray(options.vargaSet)) options.vargaSet = options.vargaSet.join(",");
  // Reference RPC accepts slash dates and 0/1 flags; the calculate contract
  // requires ISO option dates and JSON booleans as well as typed top-level input.
  if (typeof options.transitDate === "string") options.transitDate = options.transitDate.trim().replace(/[/.]/g, "-");
  if (([1, "1", "true"] as readonly unknown[]).includes(options.tripataki)) options.tripataki = true;
  else if (([0, "0", "false"] as readonly unknown[]).includes(options.tripataki)) options.tripataki = false;
  return { ...source, options };
}
