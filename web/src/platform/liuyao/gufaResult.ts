import { analyzeLiuyao, guaFromLines } from "./liuyaoFacade.js";

type Result = { status: "off" } | { status: "invalid" } | { status: "valid"; value: Record<string, any> };
const record = (value: unknown): value is Record<string, any> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));

/** 对象键顺序无关；缺项、稀疏数组和额外字段都不视为同一结果。 */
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

/** 按原引擎从同盘卦象、动爻、时地上下文和设置复核七项；允许引擎应有的 null。 */
export function readGuFa(analysis: unknown, context: unknown, fallbackSettings?: unknown): Result {
  if (!record(analysis)) return { status: "invalid" };
  const settings = record(analysis.settings) ? analysis.settings : record(fallbackSettings) ? fallbackSettings : {};
  if (record(fallbackSettings) && fallbackSettings.gufa !== undefined && settings.gufa !== undefined &&
      fallbackSettings.gufa !== settings.gufa) return { status: "invalid" };
  if (settings.gufa === false || settings.gufa === undefined) return { status: "off" };
  if (settings.gufa !== true || !record(context) || !record(analysis.gufa) || !record(analysis.env)) return { status: "invalid" };
  const values = analysis.gua?.value;
  const yaos = analysis.yaos;
  const moves = analysis.dongBian?.moves;
  if (!Array.isArray(values) || values.length !== 6 || Array.from(values).some(v => v !== 0 && v !== 1) ||
      !Array.isArray(yaos) || yaos.length !== 6 || !Array.isArray(moves)) return { status: "invalid" };
  for (const [envKey, contextKey] of [["taiSui", "yearZhi"], ["yueJian", "monthZhi"], ["riZhi", "dayZhi"]]) {
    if ((analysis.env[envKey] || "") !== (context[contextKey] || "")) return { status: "invalid" };
  }
  const moving: number[] = [];
  for (const move of moves) {
    if (!record(move) || !Number.isInteger(move.pos) || move.pos < 1 || move.pos > 6 || moving.includes(move.pos)) return { status: "invalid" };
    moving.push(move.pos);
  }
  const positions = new Set<number>();
  for (const yao of yaos) {
    if (!record(yao) || !Number.isInteger(yao.pos) || yao.pos < 1 || yao.pos > 6 || positions.has(yao.pos) ||
        typeof yao.moving !== "boolean" || yao.moving !== moving.includes(yao.pos)) return { status: "invalid" };
    positions.add(yao.pos);
  }
  try {
    const gua = guaFromLines(values);
    if (!gua || gua.name !== analysis.gua?.name) return { status: "invalid" };
    const expected = analyzeLiuyao(gua, moving, context, settings)?.gufa;
    return record(expected) && sameValue(analysis.gufa, expected)
      ? { status: "valid", value: analysis.gufa }
      : { status: "invalid" };
  } catch {
    return { status: "invalid" };
  }
}

/** 参考端七项摘要，供 AI 与 TXT 共用；仅接收已核对的引擎结果。 */
export function guFaSummaryLines(gf: Record<string, any>): string[] {
  const out: string[] = [];
  if (gf.sixteenPos) out.push(`十六变：第${gf.sixteenPos.step}变·${gf.sixteenPos.vname}${gf.sixteenPos.duan ? `(${gf.sixteenPos.duan})` : ""}`);
  if (gf.shengJiang) {
    const sj = gf.shengJiang;
    out.push(`升降(${sj.zhongqi})：${sj.upYao.name}=第${sj.upYao.pos}爻(${sj.upYao.zhi})${sj.upMatch ? "·得度" : "·阴阳反度(主退损)"}；${sj.downYao.name}=第${sj.downYao.pos}爻(${sj.downYao.zhi})${sj.keSheng ? `；动爻第${sj.keSheng.fromPos}爻克升爻,应${sj.keSheng.atZhi}月凶` : ""}`);
  }
  if (gf.guaSheng?.hits.length) out.push(`卦生：卦身${gf.guaSheng.body}(${gf.guaSheng.bodyWx})生${gf.guaSheng.target} → ${gf.guaSheng.hits.map((h: any) => `第${h.pos}爻${h.liuqin}${h.liushen ? `(${h.liushen})` : ""}`).join("、")}`);
  if (gf.zhiFu?.perFu.length) out.push(`直符四建：${gf.zhiFu.perFu.map((f: any) => `${f.jian}${f.name}(${f.zhi}${f.wuxing})${f.yaoPos.length ? `临第${f.yaoPos.join("/")}爻` : "不上卦"}`).join("；")}${gf.zhiFu.noneOn ? "；四直皆不上卦(所为先聚后相抛)" : ""}`);
  if (gf.sanXian?.seg.length) out.push(`三限荣枯：${gf.sanXian.seg.map((sg: any) => `${sg.side}·第${sg.pos}爻${sg.zhi}${sg.wuxing}${sg.liuqin}管${sg.years}年${sg.moving ? "·动" : ""}`).join("；")}`);
  if (gf.baJie?.map) out.push(`八节卦气(${gf.baJie.jie})：${Object.keys(gf.baJie.map).map(k => `${k}${gf.baJie.map[k]}`).join(" ")}${gf.baJie.neiTai ? `；内卦气=${gf.baJie.neiTai.state || "—"}${gf.baJie.neiTai.isTai ? "(内胎之象)" : ""}` : ""}`);
  if (gf.pastFuture?.perYao.length) out.push(`过去未来(以卦身为界)：${gf.pastFuture.perYao.map((p: any) => `${p.pos}爻${p.phase}`).join("、")}`);
  return out;
}

/** TXT 同时保留页面上比参考端 AI 摘要更完整的变序、之卦和流年。 */
export function guFaDetailLines(gf: Record<string, any>): string[] {
  const out = guFaSummaryLines(gf);
  if (gf.sixteenPos) out.push(`十六变序：${gf.sixteen.map((sq: any) => `${sq.step}${sq.vname}·${sq.name}`).join(" → ")}`);
  if (gf.sanXian?.bianSeg) out.push(`三限之卦：${gf.sanXian.bianSeg.map((b: any) => `${b.pos}爻${b.zhi}(${b.zhu})`).join("、")}`);
  if (gf.sanXian) out.push(`流年(${gf.sanXian.shiYang ? "阳世顺行" : "阴世逆行"})：${gf.sanXian.liuNian.map((n: any) => `${n.year}年${n.zhi}`).join("、")}`);
  return out;
}
