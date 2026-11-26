/** 周易六十四卦序；按本项目随包卦库的六爻值（由初爻至上爻）索引。
 * Gua64.index 是八宫内部数组下标，不能用作周易卦序。
 */
const ORDINAL_BY_LINES = [
  2, 24, 7, 19, 15, 36, 46, 11,
  16, 51, 40, 54, 62, 55, 32, 34,
  8, 3, 29, 60, 39, 63, 48, 5,
  45, 17, 47, 58, 31, 49, 28, 43,
  23, 27, 4, 41, 52, 22, 18, 26,
  35, 21, 64, 38, 56, 30, 50, 14,
  20, 42, 59, 61, 53, 37, 57, 9,
  12, 25, 6, 10, 33, 13, 44, 1,
] as const;

/** 线值缺失或不是六个数字 0/1 时，不推断卦序。 */
export function zhouyiOrdinal(lines: unknown): number | null {
  if (!Array.isArray(lines) || lines.length !== 6) return null;
  let key = 0;
  for (let index = 0; index < 6; index += 1) {
    const line: unknown = lines[index];
    if (line !== 0 && line !== 1) return null;
    key += line * 2 ** index;
  }
  return ORDINAL_BY_LINES[key] ?? null;
}
