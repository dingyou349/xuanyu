import { readRiYue } from "../../platform/liuyao/riYueResult";

const POSITIONS = ["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"];

/** 概览与断诀使用同一张逐爻引动卡。 */
export function LiuYaoRiYue({ analysis, context }: { analysis: unknown; context?: unknown }) {
  const result = readRiYue(analysis, context);
  if (result.status === "invalid") return <p role="status" aria-label="日辰月建结果">日辰月建未取数或与本盘不一致。</p>;
  const ry = result.value.riYue;
  return (
    <section className="xy-liuyao-opening" aria-label="日辰月建逐爻引动">
      <strong>日辰 · 月建 对六爻的引动</strong>
      <div>日辰{ry.dayGan}{ry.dayZhi}为断卦之君，能生克冲合全卦；月建{ry.monthGan}{ry.monthZhi}司令，主一月旺衰。爻不反作用于月日。</div>
      <ol className="xy-liuyao-riyue-rows">
        {[...ry.perYao].sort((a, b) => b.pos - a.pos).map((row: any) => (
          <li key={row.pos}>
            <div><b>{POSITIONS[row.pos - 1]}</b> {row.gan}{row.zhi} {row.liuqin}</div>
            {([["日辰", row.day], ["月建", row.month]] as Array<[string, any]>).map(([label, relation]) => {
              const whys = [...new Set<string>(relation.tags.map((tag: any) => tag.why).filter(Boolean))];
              return <div key={label}>{label} {relation.tags.length ? relation.tags.map((tag: any) => tag.t).join(" ") : "不生不克(平)"}{whys.length ? ` ${whys.join("·")}` : ""}</div>;
            })}
          </li>
        ))}
      </ol>
    </section>
  );
}
