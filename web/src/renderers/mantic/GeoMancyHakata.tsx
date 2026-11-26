import type { HakataResult } from "../../platform/geomancy/hakata";

export function GeoMancyHakata({ result }: { result: HakataResult }) {
  return <section className="xy-geomancy-hakata" aria-label="四片盘">
    <div className="xy-geomancy-hakata-tablets">
      {result.tablets.map((tablet) => <article className={`xy-geomancy-hakata-tablet ${tablet.open ? "is-open" : "is-closed"}`} key={tablet.id}>
        <strong>{tablet.label}</strong>
        <span>{tablet.open ? "开（单）" : "合（双）"}</span>
      </article>)}
    </div>
    <div className="xy-geomancy-hakata-result"><strong data-tone={result.tone}>{result.figure_zh}</strong><span>{result.figure}</span>
      <p>{result.reading}</p><small>{result.orientation}</small></div>
  </section>;
}
