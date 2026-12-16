import { yueLiuShen } from "./liuyaoGuFa.js";

export const YUE_LIUSHEN_NAMES = ["青龙", "朱雀", "勾陈", "螣蛇", "白虎", "玄武"] as const;
type God = (typeof YUE_LIUSHEN_NAMES)[number];
type Annotation = { pos: number; hits: God[] };
type Row = Annotation & { zhi: string };
type YueLiuShenResult =
  | { status: "off" }
  | { status: "invalid" }
  | { status: "valid"; map: Record<God, string>; perYao: Annotation[]; rows: Row[] };

const MONTHS = ["寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥", "子", "丑"];
const record = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));

/** 仅接收与当前月建、六爻一致的引擎结果；不补造缺失的注记。 */
export function readYueLiuShen(analysis: unknown, fallbackSettings?: unknown): YueLiuShenResult {
  if (!record(analysis)) return { status: "invalid" };
  const settings = record(analysis.settings) ? analysis.settings : record(fallbackSettings) ? fallbackSettings : {};
  if (settings.yueLiushen !== true) return { status: "off" };

  const yueJian = record(analysis.env) && typeof analysis.env.yueJian === "string" ? analysis.env.yueJian : "";
  const month = MONTHS.indexOf(yueJian) + 1;
  const expectedMap = month ? yueLiuShen(month) as Record<God, string> | null : null;
  const ann = analysis.yueLiuShenAnn;
  if (!expectedMap || !record(ann) || !record(ann.map) || Object.keys(ann.map).length !== 6) return { status: "invalid" };
  const annMap = ann.map;
  if (YUE_LIUSHEN_NAMES.some(name => annMap[name] !== expectedMap[name]) ||
      !Array.isArray(analysis.yaos) || analysis.yaos.length !== 6 ||
      !Array.isArray(ann.perYao) || ann.perYao.length !== 6) return { status: "invalid" };

  const yaoByPos = new Map<number, string>();
  for (const yao of analysis.yaos) {
    if (!record(yao) || typeof yao.pos !== "number" || !Number.isInteger(yao.pos) || yao.pos < 1 || yao.pos > 6 ||
        typeof yao.zhi !== "string" || !MONTHS.includes(yao.zhi) || yaoByPos.has(yao.pos)) return { status: "invalid" };
    yaoByPos.set(yao.pos, yao.zhi);
  }
  const seen = new Set<number>();
  const perYao: Annotation[] = [];
  const rows: Row[] = [];
  for (const item of ann.perYao) {
    if (!record(item) || typeof item.pos !== "number" || !Number.isInteger(item.pos) || !yaoByPos.has(item.pos) ||
        seen.has(item.pos) || !Array.isArray(item.hits)) return { status: "invalid" };
    const itemHits = item.hits;
    const zhi = yaoByPos.get(item.pos)!;
    const expectedHits = YUE_LIUSHEN_NAMES.filter(name => annMap[name] === zhi);
    if (itemHits.length !== expectedHits.length || new Set(itemHits).size !== itemHits.length ||
        expectedHits.some(name => !itemHits.includes(name))) return { status: "invalid" };
    const hits = [...itemHits] as God[];
    perYao.push({ pos: item.pos, hits });
    rows.push({ pos: item.pos, zhi, hits });
    seen.add(item.pos);
  }
  const map = Object.fromEntries(YUE_LIUSHEN_NAMES.map(name => [name, annMap[name]])) as Record<God, string>;
  return { status: "valid", map, perYao, rows };
}
