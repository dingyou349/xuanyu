import { readTianshi } from "../../platform/liuyao/tianshiResult";

export function LiuYaoTianshi({ analysis }: { analysis: unknown }) {
  if (!analysis) return null;
  const result = readTianshi(analysis);
  if (result.status === "off") return null;
  if (result.status === "invalid") return <p role="status">天时古法结果暂无数据，或与当前卦盘不一致。</p>;
  const { houses, disclaimer, notImplemented } = result.value;
  if (!houses.length) return null;
  return (
    <section className="xy-liuyao-tianshi" aria-label="占天时晴雨·古法分列">
      <div><strong>占天时（晴雨）·古法分列</strong> <span>{houses.length} 家命中</span></div>
      <p>{disclaimer}</p>
      {houses.map(house => (
        <section key={house.source} aria-label={`天时·${house.source}`}>
          <h4>《{house.source}》{house.hits.length} 条</h4>
          <ul>{house.hits.map((hit, index) => (
            <li key={index}><span>{hit.tag || "—"}</span><div>{hit.rule} <small>← {hit.detail}</small></div></li>
          ))}</ul>
        </section>
      ))}
      {notImplemented.length ? <div className="xy-liuyao-tianshi-unimplemented">{notImplemented.map(item => (
        <div key={item.source}>未采:{item.source} —— {item.why}</div>
      ))}</div> : null}
    </section>
  );
}
