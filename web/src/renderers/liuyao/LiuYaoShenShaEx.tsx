import { annotateShenShaEx } from "../../platform/liuyao/liuyaoShenShaEx.js";
import { isLiuYaoCoreConsistent } from "../../platform/liuyao/duanJueResult";
import { readRiYue } from "../../platform/liuyao/riYueResult";

const record = (value: unknown): value is Record<string, any> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
type Row = { pos: number; zhi: string; shensha: string[] };

/** 逐爻神煞按本次六爻、月日年和选中项复核，不把旧盘注记显示为当前结果。 */
export function LiuYaoShenShaEx({ analysis, context }: { analysis: unknown; context?: unknown }) {
  if (!record(analysis) || !record(analysis.settings) || !record(analysis.settings.shenshaEx)) {
    return <p role="status" aria-label="扩展神煞结果">扩展神煞未取数或与本盘不一致。</p>;
  }
  const config = analysis.settings.shenshaEx;
  if (config.on === false) return null;
  const invalid = () => <p role="status" aria-label="扩展神煞结果">扩展神煞未取数或与本盘不一致。</p>;
  if (config.on !== true || !record(context) || !record(analysis.shenShaEx) ||
      !Array.isArray(analysis.shenShaEx.perYao) || analysis.shenShaEx.perYao.length !== 6 ||
      readRiYue(analysis, context).status !== "valid" || !isLiuYaoCoreConsistent(analysis, context)) return invalid();
  try {
    const shi = analysis.palaceType.shi;
    const expected = annotateShenShaEx(analysis.yaos, {
      monthNum: context.monthNum, monthZhi: context.monthZhi, dayGan: context.dayGan,
      dayZhi: context.dayZhi, yearZhi: context.yearZhi,
      shiZhi: shi ? analysis.yaos[shi - 1].zhi : "",
    }, config.set);
    const rows: unknown[] = analysis.shenShaEx.perYao;
    const valid = Array.from(rows).every((row, index) => {
      const target = expected.perYao[index];
      return index in rows && record(row) && row.pos === target.pos && row.zhi === target.zhi &&
        Array.isArray(row.shensha) && row.shensha.length === target.shensha.length &&
        Array.from(target.shensha).every((name, i) => i in row.shensha && row.shensha[i] === name);
    });
    if (!valid) return invalid();
    const visible = (rows as Row[]).filter(row => row.shensha.length);
    if (!visible.length) return null;
    return <section className="xy-liuyao-opening" aria-label="扩展神煞 · 月令神煞（逐爻）">
      <strong>扩展神煞 · 月令神煞（逐爻）</strong>
      {[...visible].reverse().map(row => <div key={row.pos}>第{row.pos}爻 {row.zhi}：{row.shensha.join("、")}</div>)}
    </section>;
  } catch {
    return invalid();
  }
}
