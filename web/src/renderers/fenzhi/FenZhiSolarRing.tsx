import { ArrowUpRight, Compass, Globe, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SOLAR_TERMS } from "../../design/solarTerms";
import type { SolarTermItem } from "./fenZhiEngine";
import { FENZHI_CARDINAL_META, getSolarTermRichMeta } from "./fenzhiPlainCopy";

const CARDINAL_SET = new Set(["春分", "夏至", "秋分", "冬至"]);

/** Solar longitude to SVG polar coordinate: 0° 春分 at 9 o'clock (East), 90° 夏至 at 12 o'clock (South), clockwise. */
function polarPoint(cx: number, cy: number, radius: number, longitudeDeg: number): { x: number; y: number } {
  const rad = ((longitudeDeg - 180) * Math.PI) / 180;
  return {
    x: cx + Math.cos(rad) * radius,
    y: cy + Math.sin(rad) * radius,
  };
}

export interface FenZhiSolarRingProps {
  rows: SolarTermItem[];
  selectedTerm: string;
  currentRealTerm?: string | null;
  yearLabel: string;
  placeLabel: string;
  hideBrief?: boolean;
  onSelectTerm: (term: string) => void;
  onOpenView: (term: string, view: "星盘" | "宿盘" | "3D盘") => void;
  onAskAi?: (term: string) => void;
}

export function FenZhiSolarRing({
  rows,
  selectedTerm,
  currentRealTerm,
  yearLabel,
  placeLabel,
  hideBrief = false,
  onSelectTerm,
  onOpenView,
  onAskAi,
}: FenZhiSolarRingProps) {
  const rowByName = new Map(rows.map((item) => [item.jieqi, item]));
  const selectedRow = rowByName.get(selectedTerm);
  const rich = getSolarTermRichMeta(selectedTerm);
  const selectedLon = selectedRow?.solarLongitude ?? ((315 + (rich.def?.index ?? 3) * 15) % 360);

  const cx = 180;
  const cy = 180;
  const outerR = 166;
  const tickOuterR = 152;
  const nodeR = 114;
  const labelR = 136;
  const innerHubR = 76;

  const pointerOuter = polarPoint(cx, cy, nodeR - 7, selectedLon);
  const pointerInner = polarPoint(cx, cy, innerHubR + 4, selectedLon);

  return (
    <section
      className={`fenzhi-solar-stage${hideBrief ? " is-ring-only" : ""}`}
      data-testid="fenzhi-solar-ring-stage"
      aria-label="岁时太阳黄经环与当选节气遥测"
    >
      <div className="fenzhi-ring-canvas-wrap">
        <svg
          className="fenzhi-solar-ring-svg"
          viewBox="0 0 360 360"
          role="img"
          aria-label={`${yearLabel}二十四节气太阳黄经交互仪，当前选中${selectedTerm}，太阳黄经${selectedLon}度`}
        >
          {/* Outer Song-codex & horological concentric rings */}
          <circle cx={cx} cy={cy} r={outerR} className="fenzhi-ring-outer" />
          <circle cx={cx} cy={cy} r={tickOuterR} className="fenzhi-ring-track" />
          <circle cx={cx} cy={cy} r={nodeR} className="fenzhi-ring-orbit" />
          <circle cx={cx} cy={cy} r={innerHubR} className="fenzhi-ring-hub-bg" />
          <circle cx={cx} cy={cy} r={innerHubR - 4} className="fenzhi-ring-hub-inner" />

          {/* Cardinal crosshairs */}
          {[0, 90, 180, 270].map((deg) => {
            const p1 = polarPoint(cx, cy, innerHubR + 2, deg);
            const p2 = polarPoint(cx, cy, tickOuterR, deg);
            return (
              <line
                key={deg}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                className="fenzhi-ring-cardinal-axis"
              />
            );
          })}

          {/* 72 vernier micro-ticks (every 5°) */}
          {Array.from({ length: 72 }, (_, idx) => {
            const deg = idx * 5;
            const isCardinal = deg % 90 === 0;
            const isTerm = deg % 15 === 0;
            const r1 = tickOuterR;
            const r2 = isCardinal ? tickOuterR - 10 : isTerm ? tickOuterR - 6 : tickOuterR - 3;
            const p1 = polarPoint(cx, cy, r1, deg);
            const p2 = polarPoint(cx, cy, r2, deg);
            return (
              <line
                key={deg}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                className={
                  isCardinal
                    ? "fenzhi-ring-tick is-cardinal"
                    : isTerm
                    ? "fenzhi-ring-tick is-major"
                    : "fenzhi-ring-tick"
                }
              />
            );
          })}

          {/* Selected longitude pointer */}
          <line
            x1={pointerInner.x}
            y1={pointerInner.y}
            x2={pointerOuter.x}
            y2={pointerOuter.y}
            className="fenzhi-ring-pointer"
          />

          {/* 24 Solar Term interactive nodes */}
          {SOLAR_TERMS.map((def) => {
            const row = rowByName.get(def.name);
            const lon = row?.solarLongitude ?? ((315 + def.index * 15) % 360);
            const dotPos = polarPoint(cx, cy, nodeR, lon);
            const labelPos = polarPoint(cx, cy, labelR, lon);
            const isSelected = def.name === selectedTerm;
            const isCurrent = Boolean(currentRealTerm && def.name === currentRealTerm);
            const isCardinal = CARDINAL_SET.has(def.name);
            return (
              <g
                key={def.name}
                role="button"
                tabIndex={0}
                aria-label={`选择${def.name}，太阳黄经${lon}度`}
                aria-pressed={isSelected}
                className={`fenzhi-ring-term-node${isSelected ? " is-selected" : ""}${isCardinal ? " is-cardinal" : ""}${isCurrent ? " is-current" : ""}`}
                onClick={() => onSelectTerm(def.name)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelectTerm(def.name);
                  }
                }}
              >
                <circle cx={labelPos.x} cy={labelPos.y} r={14} className="fenzhi-ring-hit" />
                {isSelected && <circle cx={dotPos.x} cy={dotPos.y} r={7.5} className="fenzhi-ring-selected-halo" />}
                <circle
                  cx={dotPos.x}
                  cy={dotPos.y}
                  r={isSelected ? 4.4 : isCardinal ? 3.5 : 2.6}
                  className="fenzhi-ring-dot"
                  data-season={def.season}
                  style={!isSelected ? { fill: `var(--xy-term-dot-${def.season})` } : undefined}
                />
                {isCurrent && !isSelected && (
                  <circle cx={dotPos.x} cy={dotPos.y} r={6} className="fenzhi-ring-current-ring" />
                )}
                <text
                  x={labelPos.x}
                  y={labelPos.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="fenzhi-ring-term-label"
                >
                  {def.name}
                </text>
              </g>
            );
          })}

          {/* Center telemetry hub */}
          <text x={cx} y={cy - 34} textAnchor="middle" className="fenzhi-ring-hub-eyebrow">
            {rich.season ? `${rich.season.name} · ${rich.def?.month ?? ""}` : "太阳黄经"}
          </text>
          <text x={cx} y={cy - 4} textAnchor="middle" className="fenzhi-ring-hub-title">
            {selectedTerm}
          </text>
          <text x={cx} y={cy + 18} textAnchor="middle" className="fenzhi-ring-hub-lon">
            {`☉ ${selectedLon}°${rich.def ? ` · ${rich.def.hexagram}卦` : ""}`}
          </text>
          <text x={cx} y={cy + 36} textAnchor="middle" className="fenzhi-ring-hub-time">
            {selectedRow ? selectedRow.time.slice(5, 16) : "待实算交节"}
          </text>
        </svg>
      </div>

      {/* Right telemetry readout inside solar stage (hidden on phone where mobile inline strip sits directly below) */}
      {!hideBrief && (
      <div className="fenzhi-ring-brief">
        <div className="fenzhi-ring-brief-head">
          <span className="fenzhi-eyebrow">
            {yearLabel} · {placeLabel}
            {currentRealTerm === selectedTerm ? " · 当令" : ""}
          </span>
          <div className="fenzhi-ring-brief-title-row">
            <strong className="fenzhi-ring-brief-term">{selectedTerm}</strong>
            <span className="fenzhi-telemetry-pill xy-telemetry-num">☉ {selectedLon}°</span>
            {rich.def && (
              <span className="fenzhi-meta-pill">
                {rich.def.month} · {rich.def.hexagram}卦
              </span>
            )}
            {FENZHI_CARDINAL_META[selectedTerm] && (
              <span className="fenzhi-seal-pill">{FENZHI_CARDINAL_META[selectedTerm].roleTitle}</span>
            )}
          </div>
          {rich.def?.motto && <p className="fenzhi-ring-brief-motto">{rich.def.motto}</p>}
        </div>

        <div className="fenzhi-ring-brief-grid">
          <div className="fenzhi-ring-kv">
            <span>精确交节时刻</span>
            <strong className="xy-telemetry-num">{selectedRow?.time ?? "等待星历年表…"}</strong>
          </div>
          <div className="fenzhi-ring-kv">
            <span>交节四柱</span>
            <strong className="fenzhi-ring-pillars-text">
              {selectedRow
                ? `${selectedRow.yearGanZhi} · ${selectedRow.monthGanZhi} · ${selectedRow.dayGanZhi} · ${selectedRow.hourGanZhi}`
                : "暂无数据"}
            </strong>
          </div>
        </div>

        {rich.def && (
          <div className="fenzhi-pentad-strip" aria-label="七十二候三候物候">
            {rich.def.pentads.map((pentad, idx) => (
              <span key={pentad} className="fenzhi-pentad-chip">
                <small>{idx === 0 ? "初候" : idx === 1 ? "二候" : "三候"}</small>
                <span>{pentad}</span>
              </span>
            ))}
          </div>
        )}

        <div className="fenzhi-ring-actions">
          <Button
            type="button"
            size="sm"
            variant="default"
            onClick={() => onOpenView(selectedTerm, "星盘")}
          >
            <Compass size={14} aria-hidden="true" />
            <span>排{selectedTerm}星盘</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onOpenView(selectedTerm, "宿盘")}
          >
            <ArrowUpRight size={14} aria-hidden="true" />
            <span>宿盘</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onOpenView(selectedTerm, "3D盘")}
          >
            <Globe size={14} aria-hidden="true" />
            <span>3D盘</span>
          </Button>
          {onAskAi && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onAskAi(selectedTerm)}
            >
              <Sparkles size={14} aria-hidden="true" />
              <span>AI 解此节气</span>
            </Button>
          )}
        </div>
      </div>
      )}
    </section>
  );
}
