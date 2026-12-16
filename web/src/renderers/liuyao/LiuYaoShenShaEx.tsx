import { annotateShenShaEx } from "../../platform/liuyao/liuyaoShenShaEx.js";
import { isLiuYaoCoreConsistent } from "../../platform/liuyao/duanJueResult";
import { readRiYue } from "../../platform/liuyao/riYueResult";
import { isRecord } from "./liuyaoTypes";

type Row = { pos: number; zhi: string; shensha: string[] };

/** 逐爻神煞按本次六爻、月日年和选中项复核，不把旧盘注记显示为当前结果。 */
export function LiuYaoShenShaEx({ analysis, context }: { analysis: unknown; context?: unknown }) {
  if (!isRecord(analysis) || !isRecord(analysis.settings) || !isRecord(analysis.settings.shenshaEx)) {
    return <p role="status" aria-label="扩展神煞结果">扩展神煞暂无数据，或与当前卦盘不一致。</p>;
  }
  const config = analysis.settings.shenshaEx;
  if (config.on === false) return null;
  const invalid = () => <p role="status" aria-label="扩展神煞结果">扩展神煞暂无数据，或与当前卦盘不一致。</p>;
  if (config.on !== true || !isRecord(context) || !isRecord(analysis.shenShaEx) ||
      !Array.isArray(analysis.shenShaEx.perYao) || analysis.shenShaEx.perYao.length !== 6 ||
      readRiYue(analysis, context).status !== "valid" || !isLiuYaoCoreConsistent(analysis, context)) return invalid();
  try {
    const palaceType = isRecord(analysis.palaceType) ? analysis.palaceType : null;
    const shi = typeof palaceType?.shi === "number" ? palaceType.shi : 0;
    const yaos = Array.isArray(analysis.yaos) ? analysis.yaos : [];
    const shiYao = shi ? yaos[shi - 1] : null;
    const shiZhi = isRecord(shiYao) && typeof shiYao.zhi === "string" ? shiYao.zhi : "";
    const expected = annotateShenShaEx(yaos, {
      monthNum: context.monthNum, monthZhi: context.monthZhi, dayGan: context.dayGan,
      dayZhi: context.dayZhi, yearZhi: context.yearZhi,
      shiZhi,
    }, config.set) as { perYao: Row[] };
    const rows: unknown[] = analysis.shenShaEx.perYao;
    const valid = Array.from(rows).every((row, index) => {
      const target = expected.perYao[index];
      if (!(index in rows) || !isRecord(row) || row.pos !== target.pos || row.zhi !== target.zhi) return false;
      const actualSha = row.shensha;
      return Array.isArray(actualSha) && actualSha.length === target.shensha.length &&
        Array.from(target.shensha).every((name, i) => i in actualSha && actualSha[i] === name);
    });
    if (!valid) return invalid();
    const visible = (rows as Row[]).filter(row => row.shensha.length);
    if (!visible.length) return null;
    return <section className="xy-liuyao-opening" aria-label="扩展神煞 · 月令神煞（逐爻）">
      <strong>扩展神煞 · 月令神煞（逐爻）</strong>
      {visible.toReversed().map(row => <div key={row.pos}>第{row.pos}爻 {row.zhi}：{row.shensha.join("、")}</div>)}
    </section>;
  } catch {
    return invalid();
  }
}
