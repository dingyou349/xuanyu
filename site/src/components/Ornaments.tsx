import { BrandMark } from "./BrandMark";

const ZODIAC = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];

function polar(cx: number, cy: number, radius: number, angleDeg: number) {
  const angle = ((angleDeg - 90) * Math.PI) / 180;
  return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)] as const;
}

/**
 * 印章位。旧版是「玄」字方章；主人定下印章也算品牌标志后，一律改用官方双主题标志。
 * 尺寸/位置仍由 .seal 的各个上下文规则控制（卷首 28px、页脚 42px 等）。
 */
export function Seal({ className = "" }: { className?: string }) {
  return <BrandMark className={`seal ${className}`.trim()} />;
}

export function Astrolabe({ className = "" }: { className?: string }) {
  const ticks = Array.from({ length: 96 }, (_, index) => {
    const angle = index * 3.75;
    const length = index % 8 === 0 ? 15 : index % 4 === 0 ? 10 : 5;
    const [x1, y1] = polar(260, 260, 228, angle);
    const [x2, y2] = polar(260, 260, 228 - length, angle);
    return <line key={`tick-${index}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
  });

  const rays = Array.from({ length: 12 }, (_, index) => {
    const angle = index * 30;
    const [x1, y1] = polar(260, 260, 53, angle);
    const [x2, y2] = polar(260, 260, 222, angle);
    return <line key={`ray-${index}`} x1={x1} y1={y1} x2={x2} y2={y2} className="astrolabe__ray" />;
  });

  const stars = [
    [99, 113, 2.1],
    [407, 92, 1.4],
    [462, 202, 1.7],
    [411, 428, 2.4],
    [130, 394, 1.5],
    [67, 265, 1.2],
    [330, 54, 1.2],
    [481, 338, 1.1],
    [202, 468, 1.3],
  ];

  return (
    <svg
      className={`astrolabe ${className}`.trim()}
      viewBox="0 0 520 520"
      aria-hidden="true"
      focusable="false"
    >
      <g className="astrolabe__static">
        <circle cx="260" cy="260" r="248" className="astrolabe__ring astrolabe__ring--thin" />
        <circle cx="260" cy="260" r="232" className="astrolabe__ring" />
        <circle cx="260" cy="260" r="170" className="astrolabe__ring astrolabe__ring--faint" />
        <circle cx="260" cy="260" r="96" className="astrolabe__ring astrolabe__ring--thin" />
        <circle cx="260" cy="260" r="54" className="astrolabe__ring" />
      </g>
      <g className="astrolabe__rotate-slow">{ticks}</g>
      <g className="astrolabe__rotate-fast">{rays}</g>
      <g className="astrolabe__static">
        <path d="M12 260h496M260 12v496" className="astrolabe__axis" />
        <path d="M96 96 424 424M424 96 96 424" className="astrolabe__axis astrolabe__axis--soft" />
        {stars.map(([cx, cy, r], index) => (
          <circle key={`star-${index}`} cx={cx} cy={cy} r={r} className="astrolabe__star" />
        ))}
        {ZODIAC.map((label, index) => {
          const [x, y] = polar(260, 260, 205, index * 30);
          return (
            <text key={label} x={x} y={y} className="astrolabe__glyph" textAnchor="middle" dominantBaseline="central">
              {label}
            </text>
          );
        })}
        {STEMS.map((label, index) => {
          const [x, y] = polar(260, 260, 128, index * 36 + 18);
          return (
            <text key={label} x={x} y={y} className="astrolabe__stem" textAnchor="middle" dominantBaseline="central">
              {label}
            </text>
          );
        })}
        <image x="238" y="238" width="44" height="44" className="astrolabe__seal-tile" data-scheme="dark" href="/favicon.svg" />
        <image x="238" y="238" width="44" height="44" className="astrolabe__seal-tile" data-scheme="light" href="/favicon-light.svg" />
      </g>
    </svg>
  );
}

function StarField() {
  return (
    <div className="star-field" aria-hidden="true">
      {Array.from({ length: 18 }, (_, index) => (
        <span key={index} className={`star-field__dot star-field__dot--${(index % 5) + 1}`} />
      ))}
    </div>
  );
}

export function RuleMark({ className = "" }: { className?: string }) {
  return (
    <div className={`rule-mark ${className}`.trim()} aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  );
}
