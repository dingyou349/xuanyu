import type { IfaResult } from "../../platform/geomancy/ifa";

/** Structural comparison only; the notice remains visible above the diagram. */
export function GeoMancyIfa({ result }: { result: IfaResult }) {
  const column = (side: "right" | "left") => {
    const value = result[side], tag = side === "right" ? "右列（资深）" : "左列";
    return <article className="xy-geomancy-ifa-column" aria-label={tag}>
      <strong>{tag}</strong>
      <div className="xy-geomancy-ifa-marks" role="img" aria-label={`从上到下${value.marks.map((mark) => mark === "I" ? "单线" : "双线").join("、")}`}>
        {value.marks.map((mark, index) => <span className="xy-geomancy-ifa-mark" aria-hidden="true" key={index}>
          <i />{mark === "II" && <i />}</span>)}
      </div>
      <b>{value.odu_name}</b><small>对应图形 · {value.figure}</small>
    </article>;
  };
  return <section className="xy-geomancy-ifa" aria-label="结构对照盘">
    <p className="xy-geomancy-ifa-notice">{result.cultural_notice}</p>
    <h3>结构对照盘 · {result.label}{result.is_meji ? "（主形）" : ""} · 自右向左读</h3>
    <div className="xy-geomancy-ifa-columns">{column("right")}{column("left")}</div>
    <h4>十六主形 · 比特对照</h4>
    <ul className="xy-geomancy-ifa-reference" aria-label="十六主形比特对照">
      {result.meji_reference.map((entry) => <li key={entry.seniority}>
        <span>{entry.seniority}</span><strong>{entry.name}</strong><small>{entry.figure}</small>
      </li>)}
    </ul>
  </section>;
}
