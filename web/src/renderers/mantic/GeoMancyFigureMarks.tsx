/** Marks are shared by the shield and generation tree. */
export function GeoMancyFigureMarks({ name, dots, style, x, y, width, height, decorative = false }: {
  name: string; dots: (0 | 1)[]; style: string; x?: number; y?: number; width?: number; height?: number; decorative?: boolean;
}) {
  const kind = style === "lines" ? "线形" : style === "bindu" || style === "bindu_rekha" ? "点线" : style === "tablets" ? "片形" : "点阵";
  return <svg viewBox="0 0 70 80" x={x} y={y} width={width} height={height}
    role={decorative ? undefined : "img"} aria-hidden={decorative || undefined} aria-label={decorative ? undefined : `${name}${kind}`}>
    {dots.map((dot, row) => {
      const y = 12 + row * 18;
      if (kind === "线形") return dot === 1
        ? <rect data-mark key={row} x="20" y={y - 2} width="30" height="4" rx="2" />
        : <g key={row}><rect data-mark x="17" y={y - 2} width="14" height="4" rx="2" /><rect data-mark x="39" y={y - 2} width="14" height="4" rx="2" /></g>;
      if (kind === "点线") return dot === 1 ? <circle data-mark key={row} cx="35" cy={y} r="3" />
        : <rect data-mark key={row} x="20" y={y - 2} width="30" height="4" rx="2" />;
      if (kind === "片形") return <g key={row}><rect data-mark x="21" y={y - 5} width="28" height="10" rx="3" />
        {dot === 1 && <path d={`M27 ${y}h16`} stroke="var(--xy-bg)" strokeWidth="2" />}</g>;
      return <g key={row}>{(dot === 0 ? [25, 45] : [35]).map((cx) => <circle data-mark key={cx} cx={cx} cy={y} r="3" />)}</g>;
    })}
  </svg>;
}
