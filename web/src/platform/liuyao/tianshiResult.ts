import { guaFromLines } from "./liuyaoFacade.js";
import { guaShenOf } from "./LiuYaoEngine.js";
import { bianGuaOf } from "./liuyaoDongBian.js";
import { analyzeTianshiAncient } from "./liuyaoTianshi.js";

type Hit = { rule: string; detail: string; tag: string };
type Tianshi = { houses: { source: string; hits: Hit[] }[]; disclaimer: string; notImplemented: { source: string; why: string }[] };
type Result = { status: "off" } | { status: "invalid" } | { status: "valid"; value: Tianshi };
const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const nonempty = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;

/** 固定键序并检查完整字段，避免把损坏或不同盘的条目写入快照。 */
function readValue(raw: unknown): Tianshi | null {
  if (!record(raw) || !nonempty(raw.disclaimer) || !Array.isArray(raw.houses) || !Array.isArray(raw.notImplemented)) return null;
  const houses: Tianshi["houses"] = [];
  for (const house of raw.houses) {
    if (!record(house) || !nonempty(house.source) || !Array.isArray(house.hits) || !house.hits.length) return null;
    const hits: Hit[] = [];
    for (const hit of house.hits) {
      if (!record(hit) || !nonempty(hit.rule) || !nonempty(hit.detail) || typeof hit.tag !== "string") return null;
      hits.push({ rule: hit.rule, detail: hit.detail, tag: hit.tag });
    }
    houses.push({ source: house.source, hits });
  }
  const notImplemented: Tianshi["notImplemented"] = [];
  for (const item of raw.notImplemented) {
    if (!record(item) || !nonempty(item.source) || !nonempty(item.why)) return null;
    notImplemented.push({ source: item.source, why: item.why });
  }
  return { houses, disclaimer: raw.disclaimer, notImplemented };
}

/** 从同盘字段复核原引擎结果；通行口径不使用古法结果。 */
export function readTianshi(analysis: unknown, fallbackSettings?: unknown): Result {
  if (!record(analysis)) return { status: "invalid" };
  const settings = record(analysis.settings) ? analysis.settings : record(fallbackSettings) ? fallbackSettings : {};
  const school = settings.tianshiSchool ?? "fumu";
  if (school === "fumu") return { status: "off" };
  if (school !== "ancient") return { status: "invalid" };
  const value = readValue(analysis.tianshi);
  const values = record(analysis.gua) ? analysis.gua.value : undefined;
  const yaos = analysis.yaos;
  const moves = record(analysis.dongBian) ? analysis.dongBian.moves : undefined;
  const gans = analysis.gans;
  const pt = analysis.palaceType;
  const dayZhi = record(analysis.env) ? analysis.env.riZhi : undefined;
  if (!value || !Array.isArray(values) || values.length !== 6 || values.some((v: unknown) => v !== 0 && v !== 1) ||
      !Array.isArray(yaos) || yaos.length !== 6 || !Array.isArray(moves) || !Array.isArray(gans) || gans.length !== 6 ||
      !record(pt) || !Number.isInteger(pt.shi) || !Number.isInteger(pt.ying) || !nonempty(dayZhi)) return { status: "invalid" };
  const positions = new Set<number>();
  const checkedYaos: Array<{ pos: number; moving: boolean }> = [];
  for (const yao of yaos) {
    if (!record(yao) || typeof yao.pos !== "number" || !Number.isInteger(yao.pos) || yao.pos < 1 || yao.pos > 6 || positions.has(yao.pos) ||
        !nonempty(yao.zhi) || !nonempty(yao.wuxing) || typeof yao.moving !== "boolean") return { status: "invalid" };
    positions.add(yao.pos);
    checkedYaos.push({ pos: yao.pos, moving: yao.moving });
  }
  if ((settings.sixGods === true && !Array.isArray(analysis.liuShen)) ||
      (settings.sixGods === false && analysis.liuShen !== null)) return { status: "invalid" };
  if (analysis.liuShen !== null) {
    if (!Array.isArray(analysis.liuShen) || analysis.liuShen.length !== 6) return { status: "invalid" };
    const godPositions = new Set<number>();
    for (const god of analysis.liuShen) {
      if (!record(god) || typeof god.pos !== "number" || !Number.isInteger(god.pos) || !positions.has(god.pos) ||
          godPositions.has(god.pos) || typeof god.liushen !== "string") return { status: "invalid" };
      godPositions.add(god.pos);
    }
  }
  const movingRaw = moves.map((move: unknown) => record(move) ? move.pos : null);
  if (!movingRaw.every((pos): pos is number => typeof pos === "number" && Number.isInteger(pos) && positions.has(pos)) ||
      new Set(movingRaw).size !== movingRaw.length ||
      checkedYaos.some((yao) => yao.moving !== movingRaw.includes(yao.pos))) return { status: "invalid" };
  const gua = guaFromLines(values);
  if (!gua) return { status: "invalid" };
  const expected = readValue(analyzeTianshiAncient({
    yaos, liuShen: analysis.liuShen, gans, guaShen: guaShenOf(gua), palaceType: pt,
    moves: movingRaw, gua, bianGua: bianGuaOf(gua, movingRaw), ctx: { dayZhi },
  }));
  return expected && JSON.stringify(value) === JSON.stringify(expected) ? { status: "valid", value } : { status: "invalid" };
}
