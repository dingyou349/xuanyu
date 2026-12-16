import { TAIYI_GONG_INFO, shenMeaning } from "../../platform/taiyi/taiyiDuanfa.js";
import { situationPositions } from "../../platform/taiyi/taiyiGeju.js";
import { asTaiyiPan, type TaiyiGejuItem, type TaiyiPanData } from "./taiyiTypes";

const LAYER2_NUMS = ["二", "七", "六", "一", "八", "三", "四", "九"];
export const LAYER3_BRANCH_GUA = ["午", "未", "坤", "申", "酉", "戌", "乾", "亥", "子", "丑", "艮", "寅", "卯", "辰", "巽", "巳"];
const LAYER4_FIXED = [
  "大威", "天道", "大武", "武德", "太簇", "阴主", "阴德", "大义",
  "地主", "阳德", "和德", "吕申", "高丛", "太阳", "大炅", "大神",
];
const PALACE_NUMBERS: Readonly<Record<string, number>> = { 午: 2, 坤: 7, 酉: 6, 乾: 1, 子: 8, 艮: 3, 卯: 4, 巽: 9 };
const PALACE_ROLES = [
  { field: "taiyiPalace", name: "太乙", mark: "", color: "var(--xy-accent)" },
  { field: "skyeyes", name: "文昌", mark: "昌", color: "var(--xy-accent)" },
  { field: "sf", name: "始击", mark: "击", color: "var(--taiyi-cool)" },
  { field: "jigod", name: "计神", mark: "计", color: "var(--xy-text-secondary)" },
  { field: "se", name: "定目", mark: "定", color: "var(--xy-text-secondary)" },
  { field: "homeGeneralPalace", name: "主大将", mark: "主", color: "var(--xy-accent)" },
  { field: "homeVGenPalace", name: "主参将", mark: "", color: "var(--xy-accent)" },
  { field: "awayGeneralPalace", name: "客大将", mark: "客", color: "var(--taiyi-cool)" },
  { field: "awayVGenPalace", name: "客参将", mark: "", color: "var(--taiyi-cool)" },
] as const;
export const TAIYI_MARK_LEGEND = PALACE_ROLES.filter(role => role.mark);
export const TAIYI_FONT = "var(--xy-font-ui)";

function palacePositions(pan: TaiyiPanData | null): Record<string, string> {
  const sp = (situationPositions(pan || {}) ?? {}) as Record<string, string | undefined>;
  return {
    太乙: pan?.taiyiPalace || "",
    文昌: sp.文昌 || pan?.skyeyes || "",
    始击: sp.始擊 || pan?.sf || "",
    计神: pan?.jigod || "",
    定目: pan?.se || "",
    主大将: sp.主大將 || pan?.homeGeneralPalace || "",
    主参将: sp.主參將 || pan?.homeVGenPalace || "",
    客大将: sp.客大將 || pan?.awayGeneralPalace || "",
    客参将: sp.客參將 || pan?.awayVGenPalace || "",
  };
}

export function taiyiPalaceDetails(
  rawPan: TaiyiPanData | Record<string, unknown> | null | undefined,
  index: number,
  patterns: readonly TaiyiGejuItem[],
) {
  const pan = asTaiyiPan(rawPan);
  const palace = LAYER3_BRANCH_GUA[index];
  const number = PALACE_NUMBERS[palace];
  const info = (TAIYI_GONG_INFO as Record<number, { gua: string; men: string; zhou: string; qi: string }>)[number];
  const positions = palacePositions(pan);
  return {
    palace,
    title: `${palace}宫 · ${LAYER4_FIXED[index]}`,
    kind: number ? `正宫 · ${number}宫` : "间神",
    fenye: info && [info.gua, info.men, info.zhou, info.qi].join(" · "),
    meaning: shenMeaning(palace),
    occupants: (pan?.palace16 || []).find((row) => row.palace === palace)?.items,
    roles: Object.keys(positions).filter((role) => positions[role] === palace),
    patterns: patterns
      .filter((pattern) => (pattern.from && positions[pattern.from] === palace) || (pattern.to && positions[pattern.to] === palace))
      .map((pattern) => String(pattern.name ?? "")),
  };
}

function polarPoint(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

export function formatTaiyiDisplayValue(value: unknown): string {
  if (value === undefined || value === null || value === "") {
    return "—";
  }
  if (Array.isArray(value)) {
    return value.map((item) => formatTaiyiDisplayValue(item)).filter((item) => item && item !== "—").join("、") || "—";
  }
  if (typeof value === "object") {
    const text = Object.keys(value as Record<string, unknown>).map((key) => {
      const item = formatTaiyiDisplayValue((value as Record<string, unknown>)[key]);
      if (!item || item === "—") {
        return "";
      }
      return `${key}：${item}`;
    }).filter(Boolean).join("；");
    return text || "—";
  }
  return `${value}`.replace(/得None/g, "未得").replace(/None/g, "未得");
}

export function taiyiSectionValue(rawPan: unknown, sourceKey: string, fallback = "—"): string {
  const pan = asTaiyiPan(rawPan);
  const sections = pan && Array.isArray(pan.sections) ? pan.sections : [];
  for (let i = 0; i < sections.length; i += 1) {
    const rows = Array.isArray(sections[i]?.rows) ? sections[i].rows! : [];
    for (let j = 0; j < rows.length; j += 1) {
      if (rows[j].sourceKey === sourceKey || rows[j].label === sourceKey) {
        return formatTaiyiDisplayValue(rows[j].value);
      }
    }
  }
  return fallback;
}

export interface TaiyiBoardSvgProps {
  pan?: TaiyiPanData | Record<string, unknown> | null;
  showBoardMark?: boolean;
  selectedPalace?: number | null;
  onSelectPalace?: (idx: number | null, trigger: SVGElement) => void;
  gejuList?: readonly TaiyiGejuItem[];
}

export function TaiyiBoardSvg(props: TaiyiBoardSvgProps) {
  const gejuList = props.gejuList ?? [];
  const pan = asTaiyiPan(props.pan);
  if (!pan) {
    return <div className="xuanyu-taiyi-empty xuanyu-taiyi-board-empty">暂无太乙盘数据</div>;
  }
  const centerX = 0;
  const centerY = 0;
  const r0 = 78;
  const r1 = 124;
  const r2 = 172;
  const r3 = 222;
  const r4 = 304;
  const stroke = "var(--xy-border-strong)";
  const textColor = "var(--xy-text)";
  const textWeight = "500";
  const palaceInfo: Record<string, string[]> = {};
  (pan.palace16 || pan.palaces || []).forEach((p) => {
    palaceInfo[p.palace] = p.items || [];
  });
  const layer5 = LAYER3_BRANCH_GUA.map((p) => (palaceInfo[p] ? palaceInfo[p].slice(0) : []));
  const extent = r4 + (props.showBoardMark ? 79 : 12);
  const positions = palacePositions(pan);
  const gongInfo = TAIYI_GONG_INFO as Record<number, { gua: string; men: string; zhou: string; qi: string }>;
  const qiColor: Record<string, string> = {
    绝阳: "var(--xy-danger)",
    绝阴: "var(--taiyi-cool)",
    绝气: "var(--xy-text-muted)",
    易气: "var(--xy-accent)",
    和: "var(--xy-success)",
  };
  const palaceAngle = (palace: string) => {
    const index = LAYER3_BRANCH_GUA.indexOf(palace);
    return index < 0 ? null : -90 + index * 22.5;
  };
  const sectorPath = (angle: number) => {
    const start = angle - 11.25, end = angle + 11.25;
    const innerStart = polarPoint(centerX, centerY, r1, start), outerStart = polarPoint(centerX, centerY, r4, start);
    const outerEnd = polarPoint(centerX, centerY, r4, end), innerEnd = polarPoint(centerX, centerY, r1, end);
    return `M${innerStart.x},${innerStart.y} L${outerStart.x},${outerStart.y} A${r4},${r4} 0 0 1 ${outerEnd.x},${outerEnd.y} L${innerEnd.x},${innerEnd.y} A${r1},${r1} 0 0 0 ${innerStart.x},${innerStart.y} Z`;
  };

  return (
    <div className="xuanyu-taiyi-board-canvas">
      <div className="xuanyu-taiyi-board-svg-wrap">
        <svg
          className="xuanyu-taiyi-board-svg"
          viewBox={`${-extent} ${-extent} ${extent * 2} ${extent * 2}`}
          preserveAspectRatio="xMidYMid meet"
          role={props.showBoardMark ? "group" : "img"}
          aria-label="太乙十六宫式盘"
        >
          <circle cx={centerX} cy={centerY} r={r0} fill="none" stroke={stroke} strokeWidth="2.5" />
          <circle cx={centerX} cy={centerY} r={r1} fill="none" stroke={stroke} strokeWidth="2" />
          <circle cx={centerX} cy={centerY} r={r2} fill="none" stroke={stroke} strokeWidth="2" />
          <circle cx={centerX} cy={centerY} r={r3} fill="none" stroke={stroke} strokeWidth="2" />
          <circle cx={centerX} cy={centerY} r={r4} fill="none" stroke={stroke} strokeWidth="2.5" />

          {LAYER2_NUMS.map((_, idx) => {
            const angle = -112.5 + idx * 45;
            const p1 = polarPoint(centerX, centerY, r0, angle);
            const p2 = polarPoint(centerX, centerY, r1, angle);
            return (
              <line
                key={`l2_line_${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={stroke}
                strokeWidth="1.8"
              />
            );
          })}

          {LAYER3_BRANCH_GUA.map((_, idx) => {
            const angle = -101.25 + idx * 22.5;
            const p1 = polarPoint(centerX, centerY, r1, angle);
            const p2 = polarPoint(centerX, centerY, r4, angle);
            return (
              <line
                key={`l345_line_${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={stroke}
                strokeWidth="1.5"
              />
            );
          })}

          <text
            x={centerX}
            y={centerY - 12}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={textColor}
            stroke="none"
            fontSize="48"
            fontWeight={textWeight}
            fontFamily={TAIYI_FONT}
          >
            五
          </text>
          <text
            x={centerX}
            y={centerY + 30}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={textColor}
            stroke="none"
            fontSize="34"
            fontWeight={textWeight}
            fontFamily={TAIYI_FONT}
          >
            中宫
          </text>

          {LAYER2_NUMS.map((txt, idx) => {
            const angle = -90 + idx * 45;
            const p = polarPoint(centerX, centerY, (r0 + r1) / 2, angle);
            return (
              <text
                key={`l2_txt_${txt}_${idx}`}
                x={p.x}
                y={p.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={textColor}
                stroke="none"
                fontSize="36"
                fontWeight={textWeight}
                fontFamily={TAIYI_FONT}
              >
                {txt}
              </text>
            );
          })}

          {LAYER3_BRANCH_GUA.map((txt, idx) => {
            const angle = -90 + idx * 22.5;
            const p = polarPoint(centerX, centerY, (r1 + r2) / 2, angle);
            return (
              <text
                key={`l3_txt_${txt}_${idx}`}
                x={p.x}
                y={p.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={textColor}
                stroke="none"
                fontSize="34"
                fontWeight={textWeight}
                fontFamily={TAIYI_FONT}
              >
                {txt}
              </text>
            );
          })}

          {LAYER4_FIXED.map((txt, idx) => {
            const angle = -90 + idx * 22.5;
            const p = polarPoint(centerX, centerY, (r2 + r3) / 2, angle);
            return (
              <text
                key={`l4_txt_${txt}_${idx}`}
                x={p.x}
                y={p.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={textColor}
                stroke="none"
                fontSize="23"
                fontWeight={textWeight}
                fontFamily={TAIYI_FONT}
              >
                {txt}
              </text>
            );
          })}

          {layer5.map((lines, idx) => {
            const angle = -90 + idx * 22.5;
            const p = polarPoint(centerX, centerY, (r3 + r4) / 2, angle);
            const merged = (lines || []).filter(Boolean).slice(0, 3);
            const fontSize = merged.length >= 3 ? 14 : merged.length === 2 ? 15 : 16;
            const lineHeight = merged.length >= 3 ? 16 : 17;
            const firstDy = -((merged.length - 1) * lineHeight) / 2;
            if (!merged.length) {
              return null;
            }
            return (
              <text
                key={`l5_txt_${idx}`}
                x={p.x}
                y={p.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={textColor}
                stroke="none"
                fontSize={fontSize}
                fontWeight={textWeight}
                fontFamily={TAIYI_FONT}
              >
                {merged.map((ln: string, lnIdx: number) => (
                  <tspan key={`l5_tspan_${idx}_${lnIdx}`} x={p.x} dy={lnIdx === 0 ? firstDy : lineHeight}>
                    {ln}
                  </tspan>
                ))}
              </text>
            );
          })}


          {!props.showBoardMark && props.selectedPalace !== null && props.selectedPalace !== undefined && props.selectedPalace >= 0 && props.selectedPalace < LAYER3_BRANCH_GUA.length ? (
            <path
              aria-hidden="true"
              data-taiyi-selected-palace={LAYER3_BRANCH_GUA[props.selectedPalace]}
              d={sectorPath(-90 + props.selectedPalace * 22.5)}
              fill="var(--xy-accent)"
              fillOpacity={0.18}
              stroke="var(--xy-accent)"
              strokeWidth={2.5}
              pointerEvents="none"
            />
          ) : null}

          {props.showBoardMark && <>
            {Object.entries(PALACE_NUMBERS).map(([palace, number]) => {
              const angle = palaceAngle(palace)!;
              const info = gongInfo[number];
              const point = polarPoint(centerX, centerY, r4 + 27, angle);
              const highlight = palace === pan.taiyiPalace;
              return <g key={palace}>
                <path d={sectorPath(angle)} fill={highlight ? "var(--xy-accent)" : qiColor[info.qi]} fillOpacity={highlight ? .17 : .08}
                  stroke={highlight ? "var(--xy-accent)" : "none"} strokeWidth="2" />
                <text x={point.x} y={point.y - 12} textAnchor="middle" dominantBaseline="middle"
                  fill="var(--xy-text-secondary)" fontSize="12" fontFamily={TAIYI_FONT}>
                  {[info.men, info.zhou, info.qi].map((label, index) => <tspan key={label} x={point.x} dy={index ? 12 : 0}>{label}</tspan>)}
                </text>
              </g>;
            })}

            <g aria-hidden="true">
              {LAYER3_BRANCH_GUA.map((palace, index) => {
                const marks = TAIYI_MARK_LEGEND.filter(role => positions[role.name] === palace);
                return marks.map(({ mark, color, field }, i) => {
                  const angle = -90 + index * 22.5 + (i - (marks.length - 1) / 2) * 3.6;
                  const point = polarPoint(centerX, centerY, r4 + 61, angle);
                  return <g key={field}>
                    <circle cx={point.x} cy={point.y} r="10" fill="var(--xy-surface)" stroke={color} strokeWidth="1.5" />
                    <text x={point.x} y={point.y} textAnchor="middle" dominantBaseline="middle" fill={color}
                      fontSize="13" fontWeight="650" fontFamily={TAIYI_FONT}>{mark}</text>
                  </g>;
                });
              })}
              {gejuList.map((pattern, index) => {
                const from = pattern.from ? palaceAngle(positions[pattern.from]) : null;
                const to = pattern.to ? palaceAngle(positions[pattern.to]) : null;
                if (from === null || to === null) return null;
                const a = polarPoint(centerX, centerY, (r1 + r2) / 2, from);
                const b = polarPoint(centerX, centerY, (r1 + r2) / 2, to);
                const samePalace = from === to || pattern.kind === "qiu" || pattern.kind === "yan" || pattern.kind === "guan";
                return samePalace && from === to
                  ? <circle key={index} cx={a.x} cy={a.y} r="28" fill="none" stroke="var(--xy-danger)" strokeWidth="2" strokeDasharray="4 3" data-geju-kind={pattern.kind} />
                  : <line key={index} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--xy-danger)" strokeWidth="2"
                    strokeDasharray={pattern.kind === "dui" || pattern.kind === "ge" ? "9 5" : "4 3"} data-geju-kind={pattern.kind} />;
              })}
              <text x={centerX} y={centerY + 56} textAnchor="middle" dominantBaseline="middle"
                fill="var(--xy-text-muted)" fontSize="13" fontFamily={TAIYI_FONT}>考治不居</text>
            </g>

            {LAYER3_BRANCH_GUA.map((palace, index) => {
              const selected = props.selectedPalace === index;
              return <path key={palace} className="taiyi-palace-hit" role="button" tabIndex={0}
                aria-label={`${palace}宫`} aria-pressed={selected} d={sectorPath(-90 + index * 22.5)}
                onClick={(event) => props.onSelectPalace?.(selected ? null : index, event.currentTarget)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  props.onSelectPalace?.(selected ? null : index, event.currentTarget);
                }} />;
            })}
          </>}
        </svg>
      </div>
    </div>
  );
}
