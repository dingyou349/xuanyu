import { readRiYue } from "../../platform/liuyao/riYueResult";
import type { LiuYaoRiYueData, LiuYaoRiYueSide } from "./liuyaoTypes";

const POSITIONS = ["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"];

/** 概览与断诀使用同一张逐爻引动卡。 */
export function LiuYaoRiYue({ analysis, context }: { analysis: unknown; context?: unknown }) {
  const result = readRiYue(analysis, context);
  if (result.status === "invalid") return <p role="status" aria-label="日辰月建结果">日辰月建暂无数据，或与当前卦盘不一致。</p>;
  const ry = result.value.riYue as unknown as LiuYaoRiYueData;
  return (
    <section className="xy-liuyao-opening" aria-label="日辰月建逐爻引动">
      <strong>日辰 · 月建 对六爻的引动</strong>
      <div>日辰{ry.dayGan}{ry.dayZhi}为断卦之君，能生克冲合全卦；月建{ry.monthGan}{ry.monthZhi}司令，主一月旺衰。爻不反作用于月日。</div>
      <ol className="xy-liuyao-riyue-rows">
        {ry.perYao.toSorted((a, b) => b.pos - a.pos).map((row) => (
          <li key={row.pos}>
            <div><b>{POSITIONS[row.pos - 1]}</b> {row.gan}{row.zhi} {row.liuqin}</div>
            {([["日辰", row.day], ["月建", row.month]] as Array<[string, LiuYaoRiYueSide | undefined]>).map(([label, relation]) => {
              const tags = relation?.tags ?? [];
              const whys = [...new Set<string>(tags.map((tag) => tag.why).filter((why): why is string => Boolean(why)))];
              return <div key={label}>{label} {tags.length ? tags.map((tag) => tag.t).join(" ") : "不生不克(平)"}{whys.length ? ` ${whys.join("·")}` : ""}</div>;
            })}
          </li>
        ))}
      </ol>
    </section>
  );
}
