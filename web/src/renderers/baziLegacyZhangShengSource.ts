/**
 * PC astrostudyui/src/msg/bazimsg.js ZhangSheng.ganziInverse, .ganzi,
 * SuiTuTong.ganzi and ZhangSheng.nayinwxzhi encoded as compact cycles.
 * Type 0/1/2 here are the ORIGINAL BaZiZhangSheng.js local tab modes,
 * independent of the separate chart-settings phaseType numerical order.
 */
export const LEGACY_ZS_STEMS = [
  "甲","乙","丙","丁","戊","己","庚","辛","壬","癸",
  "纳音木","纳音火","纳音土","纳音金","纳音水",
] as const;
export const LEGACY_ZS_BRANCHES = [
  "子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥",
] as const;
export const LEGACY_ZS_STAGES = [
  "长生","沐浴","冠带","临官","帝旺","衰","病","死","墓","绝","胎","养",
] as const;
export const LEGACY_ZS_TYPES = [
  "阳顺阴逆火土同","阴阳同序火土同","阴阳同序水土同",
] as const;
const STARTS = [
  ["亥","午","寅","酉","寅","酉","巳","子","申","卯"],
  ["亥","亥","寅","寅","寅","寅","巳","巳","申","申"],
  ["亥","亥","寅","寅","申","申","巳","巳","申","申"],
] as const;
const NAYIN_STARTS: Record<string,string> = {
  "纳音木":"亥","纳音火":"寅","纳音土":"申","纳音金":"巳","纳音水":"申",
};
/** Exact source lookup: 3 modes * 10 stems * 12 branches plus 5 nayin * 12. */
export function getLegacyZhangSheng(
  stem: string, branch: string, type: number
): string {
  const zi = LEGACY_ZS_BRANCHES.indexOf(branch as typeof LEGACY_ZS_BRANCHES[number]);
  if (zi === -1 || !Number.isInteger(type) || type < 0 || type > 2) return "";
  const gan = LEGACY_ZS_STEMS.indexOf(stem as typeof LEGACY_ZS_STEMS[number]);
  if (gan < 0) return "";
  const start = gan >= 10 ? NAYIN_STARTS[stem] : STARTS[type][gan];
  if (!start) return "";
  const offset = LEGACY_ZS_BRANCHES.indexOf(start as typeof LEGACY_ZS_BRANCHES[number]);
  const reverse = gan < 10 && type === 0 && gan % 2 === 1;
  const dist = reverse ? offset - zi : zi - offset;
  return LEGACY_ZS_STAGES[(dist % 12 + 12) % 12];
}
