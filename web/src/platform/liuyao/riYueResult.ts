import { riYueYinDong, sanCengEnv } from "./liuyaoDuanJue.js";
import { ganForYaos, nayinOf } from "./liuyaoGuFa.js";
import { parseYaoName } from "./LiuYaoEngine.js";
import { guaFromLines } from "./liuyaoFacade.js";

export interface RiYueTag {
  t: string;
  tone?: string;
  why?: string;
}

export interface RiYueSide {
  tags: RiYueTag[];
}

export interface RiYuePerYao {
  pos: number;
  gan: string;
  zhi: string;
  wuxing?: string;
  liuqin: string;
  day: RiYueSide;
  month: RiYueSide;
}

export interface RiYueData {
  dayGan: string;
  dayZhi: string;
  monthGan: string;
  monthZhi: string;
  perYao: RiYuePerYao[];
}

export type RiYueValue = {
  env: Record<string, string>;
  nayinDay: { name: string; wuxing: string } | null;
  riYue: RiYueData;
};
type Result = { status: "invalid" } | { status: "valid"; value: RiYueValue };
const record = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));

function sameValue(actual: unknown, expected: unknown): boolean {
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && actual.length === expected.length &&
      Array.from(expected).every((item, index) => index in actual && sameValue(actual[index], item));
  }
  if (record(expected)) {
    if (!record(actual)) return false;
    const keys = Object.keys(expected).sort();
    const actualKeys = Object.keys(actual).sort();
    return keys.length === actualKeys.length && keys.every((key, index) =>
      key === actualKeys[index] && sameValue(actual[key], expected[key]));
  }
  return actual === expected;
}

/** 以同盘六爻、纳甲、四柱及土长生口径复核三层环境与日月引动。 */
export function readRiYue(analysis: unknown, context?: unknown): Result {
  if (!record(analysis) || !record(analysis.env) || !record(analysis.riYue) ||
      !record(analysis.gua) || !record(analysis.settings) ||
      !Array.isArray(analysis.yaos) || analysis.yaos.length !== 6 ||
      !Array.isArray(analysis.gans) || analysis.gans.length !== 6) return { status: "invalid" };
  const ry = analysis.riYue;
  const dayGan = ry.dayGan;
  const dayZhi = ry.dayZhi;
  const monthGan = ry.monthGan;
  const monthZhi = ry.monthZhi;
  if (typeof dayGan !== "string" || typeof dayZhi !== "string" ||
      typeof monthGan !== "string" || typeof monthZhi !== "string") return { status: "invalid" };
  if (typeof analysis.env.taiSui !== "string") return { status: "invalid" };
  const tuMode = analysis.settings.tuChangsheng;
  if (typeof tuMode !== "string" || !["water", "fire", "off"].includes(tuMode)) return { status: "invalid" };
  const source = {
    yearZhi: analysis.env.taiSui, monthGan, monthZhi,
    dayGan, dayZhi, tuMode,
  };
  if (context !== undefined && context !== null) {
    if (!record(context)) return { status: "invalid" };
    for (const key of ["yearZhi", "monthGan", "monthZhi", "dayGan", "dayZhi"] as const) {
      if ((context[key] || "") !== source[key]) return { status: "invalid" };
    }
  }
  try {
    const values = analysis.gua.value;
    if (!Array.isArray(values) || values.length !== 6 || Array.from(values).some(value => value !== 0 && value !== 1)) return { status: "invalid" };
    const gua = guaFromLines(values);
    if (!gua || gua.name !== analysis.gua.name || !Array.isArray(gua.yaoname) || gua.yaoname.length !== 6) return { status: "invalid" };
    for (let index = 0; index < 6; index++) {
      const yao = analysis.yaos[index];
      const expected = parseYaoName(gua.yaoname[index]);
      if (!record(yao) || yao.pos !== index + 1 || yao.yin !== (values[index] === 0) ||
          yao.zhi !== expected.zhi || yao.wuxing !== expected.wuxing || yao.liuqin !== expected.liuqin) return { status: "invalid" };
    }
    const gans = ganForYaos(gua);
    const env = sanCengEnv(source) as Record<string, string>;
    const riYue = riYueYinDong(analysis.yaos, gans, source);
    const nayinDay = source.dayGan && source.dayZhi ? nayinOf(source.dayGan, source.dayZhi) : null;
    if (!sameValue(analysis.gans, gans) || !sameValue(analysis.env, env) ||
        !sameValue(ry, riYue) || !sameValue(analysis.nayinDay, nayinDay)) return { status: "invalid" };
    return { status: "valid", value: { env, nayinDay, riYue: ry as unknown as RiYueData } };
  } catch {
    return { status: "invalid" };
  }
}

/** 参考端 AI 所用的同盘环境与逐爻摘要。 */
export function riYueSummaryLines({ env, nayinDay, riYue }: RiYueValue): string[] {
  const lines = [`三层环境：太岁${env.taiSui || "—"}(岁破${env.suiPo || "—"})　月建${env.yueJian || "—"}(月破${env.yuePo || "—"})　日建${env.riZhi || "—"}(日破${env.riPo || "—"})`];
  if (nayinDay) lines.push(`日辰纳音：${nayinDay.name}(${nayinDay.wuxing})`);
  const rows = riYue.perYao.filter((p) => p.day.tags.length || p.month.tags.length).map((p) => {
    const day = p.day.tags.map((tag) => tag.t).join("");
    const month = p.month.tags.map((tag) => tag.t).join("");
    return `第${p.pos}爻${p.gan}${p.zhi}${p.liuqin}[日:${day || "平"}·月:${month || "平"}]`;
  });
  if (rows.length) lines.push(`日月生克：${rows.join("　")}`);
  return lines;
}
