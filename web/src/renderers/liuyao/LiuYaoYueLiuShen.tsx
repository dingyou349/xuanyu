import { readYueLiuShen, YUE_LIUSHEN_NAMES } from "../../platform/liuyao/yueLiuShenResult";

const POSITIONS = ["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"];

export function LiuYaoYueLiuShen({ analysis, settings }: { analysis: unknown; settings: unknown }) {
  const result = readYueLiuShen(analysis, settings);
  if (result.status === "off") return null;
  if (result.status === "invalid") return <p role="status">月建六神暂无数据，或与当前卦盘不一致。</p>;
  return (
    <section className="xy-liuyao-yueliushen" aria-label="月建六神（月令定局）">
      <strong>月建六神（月令定局）</strong>
      <ul aria-label="月建六神定局">
        {YUE_LIUSHEN_NAMES.map(name => <li key={name}>{name} {result.map[name]}</li>)}
      </ul>
      <ol aria-label="月建六神逐爻">
        {[...result.rows].sort((a, b) => b.pos - a.pos).map(row =>
          <li key={row.pos}>{POSITIONS[row.pos - 1]} {row.zhi} {row.hits.length ? row.hits.join("、") : "不临"}</li>)}
      </ol>
      {result.rows.every(row => row.hits.length === 0) ? <span>本卦六爻均未落在本月六神之支，未临属常态。</span> : null}
    </section>
  );
}
