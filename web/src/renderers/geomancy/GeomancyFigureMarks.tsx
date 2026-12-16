/** Marks are shared by the shield, house layouts, info panel, and generation tree. */
export function GeoMancyFigureMarks({ name, dots, style, x, y, width, height, decorative = false }: {
  name: string; dots: (0 | 1)[]; style: string; x?: number; y?: number; width?: number; height?: number; decorative?: boolean;
}) {
  const kind = style === "lines" ? "线形" : style === "bindu" || style === "bindu_rekha" ? "点线" : style === "tablets" ? "片形" : "点阵";
  return (
    <svg
      viewBox="0 0 70 80"
      x={x}
      y={y}
      width={width}
      height={height}
      data-mark-style={style || "dots"}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : `${name}${kind}`}
    >
      {dots.map((dot, row) => {
        const cy = 12 + row * 18;
        if (kind === "线形") {
          // Song-carved beveled bamboo bars
          return dot === 1 ? (
            <g key={row}>
              <rect data-mark x="16.5" y={cy - 2.6} width="37" height="5.2" rx="1.6" />
              <line x1="20" y1={cy} x2="50" y2={cy} stroke="var(--xy-bg)" strokeWidth="0.7" strokeOpacity="0.34" />
              <line x1="19.2" y1={cy - 1.8} x2="19.2" y2={cy + 1.8} stroke="var(--xy-bg)" strokeWidth="0.8" strokeOpacity="0.52" />
              <line x1="50.8" y1={cy - 1.8} x2="50.8" y2={cy + 1.8} stroke="var(--xy-bg)" strokeWidth="0.8" strokeOpacity="0.52" />
            </g>
          ) : (
            <g key={row}>
              <rect data-mark x="14.5" y={cy - 2.6} width="16.5" height="5.2" rx="1.6" />
              <rect data-mark x="39" y={cy - 2.6} width="16.5" height="5.2" rx="1.6" />
              <line x1="17.2" y1={cy} x2="28.3" y2={cy} stroke="var(--xy-bg)" strokeWidth="0.7" strokeOpacity="0.34" />
              <line x1="41.7" y1={cy} x2="52.8" y2={cy} stroke="var(--xy-bg)" strokeWidth="0.7" strokeOpacity="0.34" />
              <circle cx="35" cy={cy} r="1.15" fillOpacity="0.35" />
            </g>
          );
        }
        if (kind === "点线") {
          // Sacred Indian Bindu (point + halo) & Rekha (tapered horizontal bar)
          return dot === 1 ? (
            <g key={row}>
              <circle cx="35" cy={cy} r="6.3" fill="none" stroke="currentColor" strokeWidth="0.95" strokeOpacity="0.46" />
              <circle data-mark cx="35" cy={cy} r="3.4" />
              <circle cx="35" cy={cy} r="0.95" fill="var(--xy-bg)" fillOpacity="0.72" />
            </g>
          ) : (
            <g key={row}>
              <path d={`M13 ${cy} L17.5 ${cy - 2.3} L17.5 ${cy + 2.3} Z M57 ${cy} L52.5 ${cy - 2.3} L52.5 ${cy + 2.3} Z`} fillOpacity="0.72" />
              <rect data-mark x="17.5" y={cy - 2.3} width="35" height="4.6" rx="1.8" />
              <line x1="21" y1={cy} x2="49" y2={cy} stroke="var(--xy-bg)" strokeWidth="0.85" strokeOpacity="0.48" />
            </g>
          );
        }
        if (kind === "片形") {
          // Southern African Hakata carved ivory divination tablets
          return (
            <g key={row}>
              <rect data-mark x="17.5" y={cy - 5.4} width="35" height="10.8" rx="3" />
              <rect
                x="19.8"
                y={cy - 3.6}
                width="30.4"
                height="7.2"
                rx="1.8"
                fill="none"
                stroke="var(--xy-bg)"
                strokeWidth="0.7"
                strokeOpacity="0.42"
              />
              {dot === 1 ? (
                <>
                  <path d={`M24 ${cy}h22`} stroke="var(--xy-bg)" strokeWidth="1.7" strokeLinecap="round" />
                  <path d={`M35 ${cy - 2.6} L38 ${cy} L35 ${cy + 2.6} L32 ${cy} Z`} fill="var(--xy-bg)" />
                </>
              ) : (
                <>
                  <path
                    d={`M23.5 ${cy - 2.2} L27.5 ${cy} L23.5 ${cy + 2.2} M46.5 ${cy - 2.2} L42.5 ${cy} L46.5 ${cy + 2.2}`}
                    fill="none"
                    stroke="var(--xy-bg)"
                    strokeWidth="1.45"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <line x1="35" y1={cy - 2.6} x2="35" y2={cy + 2.6} stroke="var(--xy-bg)" strokeWidth="1.2" strokeOpacity="0.75" />
                </>
              )}
            </g>
          );
        }
        // Renaissance copperplate starry dots (default)
        return (
          <g key={row}>
            {(dot === 0 ? [24.5, 45.5] : [35]).map((cx) => (
              <g key={cx}>
                <circle cx={cx} cy={cy} r="5.9" fill="none" stroke="currentColor" strokeWidth="0.65" strokeOpacity="0.34" />
                <path
                  d={`M${cx} ${cy - 6.8} L${cx + 1.15} ${cy - 1.15} L${cx + 6.8} ${cy} L${cx + 1.15} ${cy + 1.15} L${cx} ${cy + 6.8} L${cx - 1.15} ${cy + 1.15} L${cx - 6.8} ${cy} L${cx - 1.15} ${cy - 1.15} Z`}
                  fillOpacity="0.44"
                />
                <circle data-mark cx={cx} cy={cy} r="3.2" />
                <circle cx={cx - 1} cy={cy - 1} r="0.8" fill="var(--xy-bg)" fillOpacity="0.65" />
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
