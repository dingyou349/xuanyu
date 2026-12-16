import { resolveSolarTermGlyph } from "../../../../shared/design/easternGlyphs";

const SOLAR_TERMS = [
  "立春", "雨水", "惊蛰", "春分", "清明", "谷雨",
  "立夏", "小满", "芒种", "夏至", "小暑", "大暑",
  "立秋", "处暑", "白露", "秋分", "寒露", "霜降",
  "立冬", "小雪", "大雪", "冬至", "小寒", "大寒",
];

const MANSIONS_28 = [
  "角", "亢", "氐", "房", "心", "尾", "箕",
  "斗", "牛", "女", "虚", "危", "室", "壁",
  "奎", "娄", "胃", "昴", "毕", "觜", "参",
  "井", "鬼", "柳", "星", "张", "翼", "轸",
];

const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

const CENTER = 410;

function polar(radius: number, angleDeg: number) {
  const angle = ((angleDeg - 90) * Math.PI) / 180;
  return [CENTER + radius * Math.cos(angle), CENTER + radius * Math.sin(angle)] as const;
}

/**
 * 四重精密天文浑天仪：
 * 外环 180 道游标分度（顺时针缓转），二环二十四节气与物候徽记，
 * 三环二十八宿星官（逆向差速缓转），内环十二地支与子午准星。
 */
export function HeroPlate({ className = "" }: { className?: string }) {
  const vernierTicks = Array.from({ length: 180 }, (_, index) => {
    const angle = index * 2;
    const cardinal = index % 15 === 0;
    const major = index % 5 === 0;
    const [x1, y1] = polar(398, angle);
    const [x2, y2] = polar(cardinal ? 372 : major ? 380 : 388, angle);
    return (
      <line
        key={`tick-${index}`}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        className={cardinal ? "is-cardinal" : major ? "is-major" : undefined}
      />
    );
  });

  const termDividers = Array.from({ length: 24 }, (_, index) => {
    const angle = index * 15 + 7.5;
    const [x1, y1] = polar(366, angle);
    const [x2, y2] = polar(334, angle);
    return <line key={`term-div-${index}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
  });

  return (
    <svg
      className={`xy-plate ${className}`.trim()}
      viewBox="0 0 820 820"
      role="presentation"
      focusable="false"
      aria-hidden="true"
    >
      <g className="xy-plate__ring">
        <circle cx={CENTER} cy={CENTER} r="398" className="is-outer" />
        <circle cx={CENTER} cy={CENTER} r="366" />
        <circle cx={CENTER} cy={CENTER} r="334" />
        <circle cx={CENTER} cy={CENTER} r="292" className="is-dashed" />
        <circle cx={CENTER} cy={CENTER} r="252" />
        <circle cx={CENTER} cy={CENTER} r="218" className="is-inner" />
      </g>

      <g className="xy-plate__spin xy-plate__spin--cw">
        <g className="xy-plate__ticks">{vernierTicks}</g>
      </g>

      <g className="xy-plate__ticks xy-plate__ticks--term">{termDividers}</g>

      <g>
        {SOLAR_TERMS.map((term, index) => {
          const [x, y] = polar(350, index * 15);
          return (
            <text key={term} x={x} y={y} className="xy-plate__term" textAnchor="middle" dominantBaseline="central">
              {term}
            </text>
          );
        })}
      </g>

      <g className="xy-plate__spin xy-plate__spin--ccw">
        {MANSIONS_28.map((mansion, index) => {
          const angle = (index * 360) / 28;
          const [x, y] = polar(312, angle);
          return (
            <text key={mansion} x={x} y={y} className="xy-plate__mansion" textAnchor="middle" dominantBaseline="central">
              {mansion}
            </text>
          );
        })}
      </g>

      <g>
        {BRANCHES.map((branch, index) => {
          const [x, y] = polar(272, index * 30);
          return (
            <text key={branch} x={x} y={y} className="xy-plate__branch" textAnchor="middle" dominantBaseline="central">
              {branch}
            </text>
          );
        })}
      </g>

      <g className="xy-plate__emblem">
        {SOLAR_TERMS.map((term, index) => {
          const spec = resolveSolarTermGlyph(term);
          if (!spec) return null;
          const [x, y] = polar(234, index * 15);
          return (
            <g key={`emblem-${term}`} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(0.5) translate(-12 -12)`}>
              {spec.paths.map((d, pathIdx) => (
                <path key={pathIdx} d={d} fillRule="evenodd" clipRule="evenodd" />
              ))}
            </g>
          );
        })}
      </g>

      <g className="xy-plate__axis">
        <path d={`M${CENTER - 408} ${CENTER}h20M${CENTER + 388} ${CENTER}h20`} />
        <path d={`M${CENTER} ${CENTER - 408}v20M${CENTER} ${CENTER + 388}v20`} />
        <circle cx={CENTER} cy={CENTER - 398} r="3.4" className="xy-plate__jewel" />
      </g>
    </svg>
  );
}
