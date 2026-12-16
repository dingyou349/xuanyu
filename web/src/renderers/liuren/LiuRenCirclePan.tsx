import type { buildLiurenWorkbenchPan } from "../../platform/liureng/workbench";

type Course = ReturnType<typeof buildLiurenWorkbenchPan>;

export function CirclePan({ course, enabled = false, selected = "", onPick }: {
  course: Course; enabled?: boolean; selected?: string; onPick?: (branch: string) => void;
}) {
  const { layout, meta, sanChuan, panels } = course;
  const point = (radius: number, angle: number) => ({
    x: 180 + Math.cos(angle * Math.PI / 180) * radius,
    y: 180 + Math.sin(angle * Math.PI / 180) * radius,
  });
  const sector = (inner: number, outer: number, angle: number) => {
    const a = point(inner, angle - 15), b = point(outer, angle - 15);
    const c = point(outer, angle + 15), d = point(inner, angle + 15);
    return `M ${a.x} ${a.y} L ${b.x} ${b.y} A ${outer} ${outer} 0 0 1 ${c.x} ${c.y} L ${d.x} ${d.y} A ${inner} ${inner} 0 0 0 ${a.x} ${a.y} Z`;
  };
  const rings = [
    { name: "地盘", inner: 68, outer: 102, values: layout.downZi },
    { name: "天盘", inner: 102, outer: 136, values: layout.upZi },
    { name: "天将", inner: 136, outer: 170, values: layout.houseTianJiang },
  ];
  return <svg viewBox="0 0 360 360" role={enabled ? "group" : "img"} aria-label="六壬圆形盘" className="liuren-circle-pan">
    {layout.downZi.map((ground: string, index: number) => {
      // 子在下、午在上；三层始终按相同的地盘位置排列。
      const angle = -90 + (index - 6) * 30;
      const branch = layout.upZi[index];
      const interactive = enabled && Boolean(onPick);
      return <g key={ground} className={selected === branch ? "is-selected" : undefined} role={interactive ? "button" : undefined}
        aria-label={interactive ? `地盘${ground}，天盘${branch}，天将${layout.houseTianJiang[index]}` : undefined} tabIndex={interactive ? 0 : undefined}
        onClick={interactive ? () => onPick?.(branch) : undefined} onKeyDown={interactive ? event => {
          if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onPick?.(branch); }
        } : undefined}>
        {rings.map(ring => {
          const value: string = ring.values[index];
          const highlighted = ring.name === "地盘" ? value === meta.hourZhi : ring.name === "天盘" && value === meta.yue;
          const labelPoint = point((ring.inner + ring.outer) / 2, angle);
          return <g key={ring.name} data-ring={ring.name} data-branch={value} data-highlight={String(highlighted)}>
            <path d={sector(ring.inner, ring.outer, angle)} className="liuren-circle-segment" />
            {ring.name === "天将" ? Array.from(value).map((char, charIndex, chars) => {
              const p = point((ring.inner + ring.outer) / 2, angle + (charIndex - (chars.length - 1) / 2) * 8);
              return <text key={charIndex} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" className="liuren-circle-jiang">{char}</text>;
            }) : <text x={labelPoint.x} y={labelPoint.y} textAnchor="middle" dominantBaseline="central">{value}</text>}
          </g>;
        })}
      </g>;
    })}
    <text x="180" y="163" textAnchor="middle" fontSize="15">{meta.dayGanZi}日</text>
    <text x="180" y="185" textAnchor="middle" fontSize="15">{sanChuan.name}</text>
    {panels.context?.panStyle?.name && <text x="180" y="207" textAnchor="middle" fontSize="13">{panels.context.panStyle.name}</text>}
  </svg>;
}

