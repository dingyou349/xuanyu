import React from "react";
import { dispatchOracleAsk } from "../../../ai/oracleBridge";
import type { BaZiColumnData, BaZiSchoolMark } from "./baziFineColumns";
import { resolveSchoolCellClass } from "./baziFineColumns";
import type { CellFocus, CellInteractionResult } from "./baziFineInteractions";
import {
  BRANCH_MAIN_STEM,
  ELEMENT_COLOR_VARS,
  ELEMENT_ZH_LABEL,
  STEM_ELEMENT,
  YANG_STEMS_SET,
  elementClass,
  interactionOf,
  type RelationItem,
} from "./baziFineRelations";

export interface HorizontalConn {
  i: number;
  rel: string;
}

export function BaZiFineRelationRow({
  kind,
  laid,
  gridH,
  colGrid,
  colCount,
  extraRowClass = "",
  activeCell,
  hasActiveFocus,
  partnerCols,
}: {
  kind: "stem" | "branch";
  laid: RelationItem[];
  gridH: number;
  colGrid: string;
  colCount: number;
  extraRowClass?: string;
  activeCell: CellFocus | null;
  hasActiveFocus: boolean;
  partnerCols: Set<number>;
}) {
  if (!laid.length) return null;
  const isRelHighlighted = (item: RelationItem): boolean => {
    if (!activeCell || activeCell.kind !== kind) return false;
    return (
      item.start === activeCell.colIdx ||
      item.end === activeCell.colIdx ||
      (partnerCols.has(item.start) && partnerCols.has(item.end))
    );
  };
  return (
    <div className={`xuanyu-bazi-fine-row xuanyu-bazi-fine-relation-row${extraRowClass}`} style={{ gridTemplateColumns: colGrid, minHeight: gridH }}>
      <div className="xuanyu-bazi-fine-label" />
      <div className="xuanyu-bazi-fine-relation-grid" style={{ gridColumn: `2 / span ${colCount}`, height: gridH }}>
        {laid.map((item) => {
          const left = ((item.start + 0.5) / colCount) * 100;
          const width = Math.max(0, ((item.end - item.start) / colCount) * 100);
          const lit = isRelHighlighted(item);
          const dim = hasActiveFocus && !lit;
          return (
            <div
              key={item.key}
              className={`xuanyu-bazi-fine-relation xuanyu-bazi-fine-relation-${elementClass(item.label)}${lit ? " is-rel-highlighted" : ""}${dim ? " is-rel-dimmed" : ""}`}
              style={{ left: `${left}%`, top: `${(item.lane || 0) * 22}px`, width: `${width}%` }}
            >
              <span>{item.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BaZiFineGlyphRow({
  kind,
  rowClass,
  rowLabel,
  conns,
  colGrid,
  columns,
  activeCell,
  pinnedCell,
  hasActiveFocus,
  interactionTelemetry,
  schoolMark,
  showSchoolMarks,
  isPlainView,
  onHoverCell,
  onTogglePinCell,
}: {
  kind: "stem" | "branch";
  rowClass: string;
  rowLabel: string;
  conns: HorizontalConn[];
  colGrid: string;
  columns: BaZiColumnData[];
  activeCell: CellFocus | null;
  pinnedCell: CellFocus | null;
  hasActiveFocus: boolean;
  interactionTelemetry: CellInteractionResult;
  schoolMark: BaZiSchoolMark | null;
  showSchoolMarks: boolean;
  isPlainView: boolean;
  onHoverCell: (focus: CellFocus) => void;
  onTogglePinCell: (focus: CellFocus) => void;
}) {
  const N = columns.length;
  const isColInvolved = (colIdx: number): boolean => {
    if (!activeCell) return true;
    return colIdx === activeCell.colIdx || interactionTelemetry.partnerCols.has(colIdx);
  };

  return (
    <div className="xuanyu-bazi-fine-row-wrap">
      {conns.length > 0 && (
        <div className="xuanyu-bazi-fine-hconn-layer" style={{ left: "var(--bazi-label-col, 62px)" }}>
          {conns.map((c) => (
            <div
              key={`${kind}-c-${c.i}`}
              className="xuanyu-bazi-fine-conn xuanyu-bazi-fine-conn-h"
              style={{ left: `${((c.i + 0.68) / N) * 100}%`, width: `${(0.64 / N) * 100}%`, top: "50%" }}
            >
              <span className="xuanyu-bazi-fine-conn-line" />
              <span className={`xuanyu-bazi-fine-conn-arrow xuanyu-bazi-fine-conn-arrow-${c.rel === "forward" ? "right" : "left"}`} />
            </div>
          ))}
        </div>
      )}
      <div className={`xuanyu-bazi-fine-row ${rowClass}`} style={{ gridTemplateColumns: colGrid }}>
        <div className="xuanyu-bazi-fine-label">{rowLabel}</div>
        {columns.map((c, i) => {
          const glyph = kind === "stem" ? c.stem : c.branch;
          const mainStem = kind === "stem" ? c.stem : BRANCH_MAIN_STEM[c.branch];
          const el = mainStem ? STEM_ELEMENT[mainStem] : undefined;
          const color = el ? ELEMENT_COLOR_VARS[el] : "var(--xy-text)";
          const isSource = activeCell?.kind === kind && activeCell.colIdx === i;
          const isPartner = activeCell?.kind === kind && interactionTelemetry.partnerCols.has(i);
          const partnerTone = isPartner ? interactionTelemetry.partnerTones.get(i) : undefined;
          const isDimmed = hasActiveFocus && !isSource && !isPartner && !isColInvolved(i);
          return (
            <div
              key={i}
              role="button"
              tabIndex={glyph ? 0 : -1}
              aria-pressed={pinnedCell?.kind === kind && pinnedCell.colIdx === i}
              aria-label={`${c.title}${rowLabel}${glyph || "空"}`}
              data-focus-tone={partnerTone || undefined}
              onMouseEnter={() => glyph && onHoverCell({ kind, colIdx: i })}
              onClick={() => glyph && onTogglePinCell({ kind, colIdx: i })}
              onKeyDown={(e) => {
                if (!glyph) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onTogglePinCell({ kind, colIdx: i });
                }
              }}
              className={`xuanyu-bazi-fine-cell xuanyu-bazi-fine-interactive-cell ${c.isNatalStart ? "xuanyu-bazi-fine-natal-start" : ""} ${c.kind === "day" ? "is-day-pillar" : ""} ${isSource ? "is-focus-source" : ""} ${isPartner ? "is-focus-partner" : ""} ${isDimmed ? "is-focus-dimmed" : ""}`.trim()}
            >
              <span
                className={`xuanyu-bazi-fine-glyph${resolveSchoolCellClass(schoolMark, showSchoolMarks, glyph, kind === "branch")}`}
                data-element={el ? el.toLowerCase() : undefined}
                data-el-label={isPlainView && el ? `${kind === "stem" ? (YANG_STEMS_SET.has(glyph) ? "阳" : "阴") : ""}${ELEMENT_ZH_LABEL[el]}` : undefined}
                style={{ color }}
              >
                {glyph || "—"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BaZiFineVConnRow({
  colGrid,
  columns,
  stemElements,
  branchElements,
}: {
  colGrid: string;
  columns: BaZiColumnData[];
  stemElements: (number | null)[];
  branchElements: (number | null)[];
}) {
  return (
    <div className="xuanyu-bazi-fine-row xuanyu-bazi-fine-vconn-row" style={{ gridTemplateColumns: colGrid }} aria-hidden="true">
      <div className="xuanyu-bazi-fine-label" />
      {columns.map((c, i) => {
        const r = interactionOf(stemElements[i], branchElements[i]);
        return !r || r === "same" ? (
          <div key={`vc-${i}`} className={`xuanyu-bazi-fine-cell ${c.isNatalStart ? "xuanyu-bazi-fine-natal-start" : ""}`} />
        ) : (
          <div key={`vc-${i}`} className={`xuanyu-bazi-fine-cell xuanyu-bazi-fine-vconn-cell ${c.isNatalStart ? "xuanyu-bazi-fine-natal-start" : ""}`}>
            <span className="xuanyu-bazi-fine-conn-vline" />
            <span className={`xuanyu-bazi-fine-conn-arrow xuanyu-bazi-fine-conn-arrow-${r === "forward" ? "down" : "up"}`} />
          </div>
        );
      })}
    </div>
  );
}

export function BaZiFineTelemetryStrip({
  hasActiveFocus,
  pinnedCell,
  simpleCellHint,
  interactionTelemetry,
  onClearPin,
}: {
  hasActiveFocus: boolean;
  pinnedCell: CellFocus | null;
  simpleCellHint: string | null;
  interactionTelemetry: CellInteractionResult;
  onClearPin: () => void;
}) {
  return (
    <div
      className={`xuanyu-bazi-rel-telemetry ${hasActiveFocus ? "is-active" : ""}`.trim()}
      aria-live="polite"
    >
      {hasActiveFocus ? (
        <>
          <span className="bazi-rel-telemetry-source">{interactionTelemetry.sourceLabel}</span>
          {simpleCellHint && <span className="bazi-rel-telemetry-simple">{simpleCellHint}</span>}
          {interactionTelemetry.entries.length > 0 ? (
            <div className="bazi-rel-telemetry-list">
              {interactionTelemetry.entries.map((entry) => (
                <span key={entry.id} className={`bazi-rel-telemetry-chip is-tone-${entry.tone}`}>
                  {entry.label}
                </span>
              ))}
            </div>
          ) : (
            <span className="bazi-rel-telemetry-empty">当前柱位无合冲刑害触发</span>
          )}
          <button
            type="button"
            className="xy-ask-phenomenon-btn"
            title="结合当前命局向灵枢问策"
            onClick={() => {
              const relSummary = interactionTelemetry.entries.map((e) => e.label).join("；");
              dispatchOracleAsk({
                label: `八字 · ${interactionTelemetry.sourceLabel}${relSummary ? ` (${interactionTelemetry.entries[0].label})` : ""}`,
                prompt: `请深度解读八字命盘中的「${interactionTelemetry.sourceLabel}」${relSummary ? `，其触发的干支作用关系为：${relSummary}` : ""}。它在命局喜忌、性格走势与流年应期上有何深意？`,
                technique: "bazi",
                anchor: interactionTelemetry.sourceLabel,
              });
            }}
          >
            ✦ 追问此象
          </button>
          {pinnedCell && (
            <button
              type="button"
              className="bazi-rel-telemetry-clear"
              aria-label="取消干支锁定"
              onClick={onClearPin}
            >
              清除
            </button>
          )}
        </>
      ) : (
        <span className="bazi-rel-telemetry-hint">悬停或点选任意干支，透视合冲刑害联动</span>
      )}
    </div>
  );
}

export function BaZiFineInfoRow({
  label,
  colGrid,
  columns,
  getter,
}: {
  label: string;
  colGrid: string;
  columns: BaZiColumnData[];
  getter: (c: BaZiColumnData) => string | undefined;
}) {
  return (
    <div className="xuanyu-bazi-fine-row xuanyu-bazi-fine-info-row" style={{ gridTemplateColumns: colGrid }}>
      <div className="xuanyu-bazi-fine-label">{label}</div>
      {columns.map((c, i) => (
        <div key={i} className={`xuanyu-bazi-fine-cell ${c.isNatalStart ? "xuanyu-bazi-fine-natal-start" : ""}`}>
          {getter(c) || "—"}
        </div>
      ))}
    </div>
  );
}
