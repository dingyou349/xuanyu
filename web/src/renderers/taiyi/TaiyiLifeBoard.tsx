import { useId } from "react";
import { TAIYI_FONT, taiyiSectionValue } from "./TaiyiBoardSvg";
import { asTaiyiPan, type TaiyiPanData } from "./taiyiTypes";

// 星阙十二宫命盘的固定格位；宫名和落神只取当前后端盘的数据。
const BRANCHES = "子丑寅卯辰巳午未申酉戌亥".split("");
const GRID: Record<string, [number, number]> = {
  巳: [0, 0], 午: [0, 1], 未: [0, 2], 申: [0, 3],
  酉: [1, 3], 戌: [2, 3], 亥: [3, 3], 子: [3, 2],
  丑: [3, 1], 寅: [3, 0], 卯: [2, 0], 辰: [1, 0],
};

function sectionValue(pan: unknown, ...keys: string[]): string {
  for (const key of keys) {
    const value = taiyiSectionValue(pan, key, "");
    if (value && value !== "—") return value;
  }
  return "";
}

export function TaiyiLifeBoard({ pan: rawPan, pending = false }: { pan: TaiyiPanData | Record<string, unknown> | null | undefined; pending?: boolean }) {
  const pan = asTaiyiPan(rawPan);
  const descriptionId = useId();
  const arrangement = sectionValue(pan, "十二命宫", "十二命宮排列");
  const palaces: Record<string, string> = {};
  arrangement.split(/[、,，]/).forEach((part) => {
    const text = part.trim();
    if (text.length >= 2 && BRANCHES.includes(text[0])) palaces[text[0]] = text.slice(1);
  });
  if (!Object.keys(palaces).length) {
    return <div role="status" className="xuanyu-taiyi-empty xuanyu-taiyi-board-empty">
      {pending ? "正在读取太乙命法盘…" : "命法盘数据未取到，请检查计算服务后重试。"}
    </div>;
  }

  const ming = sectionValue(pan, "命宫", "安命宮");
  const shen = sectionValue(pan, "身宫", "安身宮");
  const lu = sectionValue(pan, "飞禄", "飛祿");
  const ma = sectionValue(pan, "飞马", "飛馬");
  const fu = sectionValue(pan, "黑符");
  const yearGua = sectionValue(pan, "年卦");
  const monthGua = sectionValue(pan, "月卦");
  const sex = String(pan?.options?.sexLabel || pan?.sex || "");
  const zao = pan?.zhao || (sex.includes("女") ? "坤造" : sex.includes("男") ? "乾造" : "");
  const center = [
    [zao, sex].filter(Boolean).join(" · ") || "暂无数据",
    `命宫 ${ming || "—"}　身宫 ${shen || "—"}`,
    String(pan?.kook?.text || sectionValue(pan, "命局") || "暂无数据"),
    ...(yearGua || monthGua ? [`年卦 ${yearGua || "—"}　月卦 ${monthGua || "—"}`] : []),
  ];
  const itemsByBranch = new Map<string, string[]>();
  if (Array.isArray(pan?.branch12)) {
    pan.branch12.forEach((entry) => {
      if (entry?.branch && Array.isArray(entry.items)) {
        itemsByBranch.set(String(entry.branch), entry.items.filter(Boolean).map(String));
      }
    });
  }
  const accent = "var(--xy-accent)";
  const border = "var(--xy-border)";
  const strongBorder = "var(--xy-border-strong)";
  const text = "var(--xy-text)";
  const muted = "var(--xy-text-secondary)";
  const cell = 180;
  const description = [center.join("，"), ...BRANCHES.map((zhi) => {
    const markers = [zhi === lu ? "飞禄" : "", zhi === ma ? "飞马" : "", zhi === fu ? "黑符" : ""].filter(Boolean);
    return [zhi, palaces[zhi] || "宫名暂无数据", ...(itemsByBranch.get(zhi) || []), ...markers].join("、");
  })].join("；");

  return <div className="xuanyu-taiyi-board-canvas">
    <div className="xuanyu-taiyi-board-svg-wrap">
      <svg className="xuanyu-taiyi-board-svg" role="img" aria-label="太乙十二宫命法盘" aria-describedby={descriptionId}
        viewBox="-8 -8 736 736" preserveAspectRatio="xMidYMid meet">
        <desc id={descriptionId}>{description}</desc>
        {BRANCHES.map((zhi) => {
          const [row, column] = GRID[zhi];
          const x = column * cell, y = row * cell;
          const isMing = zhi === ming, isShen = zhi === shen;
          const badge = isMing && isShen ? "命身" : isMing ? "命" : isShen ? "身" : "";
          const markers = [
            ...(zhi === lu ? [["禄", "var(--xy-gold)"]] : []),
            ...(zhi === ma ? [["马", "var(--taiyi-cool)"]] : []),
            ...(zhi === fu ? [["符", "var(--xy-danger)"]] : []),
          ];
          return <g key={zhi} data-life-branch={zhi}>
            <rect x={x} y={y} width={cell} height={cell} fill={isMing || isShen ? accent : "transparent"}
              fillOpacity={isMing ? .13 : isShen ? .07 : 0} stroke={isMing ? accent : border} strokeWidth={isMing ? 2 : 1} />
            <text x={x + 12} y={y + 30} dominantBaseline="middle" fill={isMing ? accent : text}
              fontSize="24" fontWeight={isMing ? 700 : 600} fontFamily={TAIYI_FONT}>{palaces[zhi] || "暂无数据"}</text>
            <text x={x + cell - 10} y={y + 26} textAnchor="end" dominantBaseline="middle"
              fill={badge ? accent : muted} fontSize="19" fontFamily={TAIYI_FONT}>{zhi}{badge ? `·${badge}` : ""}</text>
            {(itemsByBranch.get(zhi) || []).slice(0, 5).map((item, index) =>
              <text key={`${item}-${index}`} x={x + 12} y={y + 60 + index * 20} dominantBaseline="middle"
                fill={muted} fontSize="18" fontFamily={TAIYI_FONT}>{item.length > 7 && <title>{item}</title>}{item.slice(0, 7)}</text>)}
            {markers.map(([label, color], index) => {
              const mx = x + cell - 16 - index * 25, my = y + cell - 16;
              return <g key={label}><circle cx={mx} cy={my} r="10.5" fill="var(--xy-surface)" stroke={color} />
                <text x={mx} y={my} textAnchor="middle" dominantBaseline="middle"
                  fill={color} fontSize="15" fontFamily={TAIYI_FONT}>{label}</text></g>;
            })}
          </g>;
        })}
        <rect x={cell} y={cell} width={cell * 2} height={cell * 2} fill="var(--xy-surface-sunken)"
          fillOpacity=".5" stroke={strongBorder} strokeWidth="1.5" />
        <text x="360" y={360 - (center.length - 1) * 15} textAnchor="middle" fill={text} fontFamily={TAIYI_FONT}>
          {center.map((line, index) => <tspan key={index} x="360" dy={index === 0 ? 0 : 30}
            fontSize={index === 0 ? 25 : index >= 2 ? 18 : 22} fill={index >= 2 ? muted : text}>{line}</tspan>)}
        </text>
        <rect x="0" y="0" width="720" height="720" fill="none" stroke={strongBorder} strokeWidth="2.5" />
      </svg>
    </div>
  </div>;
}
