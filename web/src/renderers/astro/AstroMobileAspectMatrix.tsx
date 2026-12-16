import React, { useMemo, useState } from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { PlanetIcon } from "../../components/shared/PlanetIcon";
import { AspectIcon } from "../../components/shared/AspectIcon";
import { UNICODE_FALLBACK } from "./astroConstants";
import type { AspectDisplaySelection } from "./astroWheelMath";
import type { AstrolabePalette } from "./astroWheelPalettes";
import {
  buildMobileAspectMatrix,
  type MobileAspectMatrixCell,
} from "./astroMobileAspectModel";
import { dispatchOracleAsk } from "../../ai/oracleBridge";

export interface AstroMobileAspectMatrixProps {
  chartData: unknown;
  palette: AstrolabePalette;
  visibleStars?: string[];
  aspectSelection?: AspectDisplaySelection;
  activePair?: [string, string] | null;
  onFocusPairOnWheel?: (pair: [string, string]) => void;
  onBackToWheel?: () => void;
  embedded?: boolean;
}

function isSamePair(a: [string, string] | null | undefined, b: [string, string]): boolean {
  if (!a) return false;
  return (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);
}

function phaseBadgeText(phase: MobileAspectMatrixCell["phase"]): string | null {
  if (phase === "Exact") return "正合";
  if (phase === "Applicative") return "入相";
  if (phase === "Separative") return "出相";
  return null;
}

export function AstroMobileAspectMatrix({
  chartData,
  palette,
  visibleStars,
  aspectSelection,
  activePair = null,
  onFocusPairOnWheel,
  onBackToWheel,
  embedded = false,
}: AstroMobileAspectMatrixProps) {
  const matrix = useMemo(
    () => buildMobileAspectMatrix(chartData, { visibleStars, aspectSelection }),
    [chartData, visibleStars, aspectSelection],
  );
  const [selectedCell, setSelectedCell] = useState<MobileAspectMatrixCell | null>(null);
  const [viewMode, setViewMode] = useState<"matrix" | "list">("matrix");

  const flatCells = useMemo(() => {
    const list: MobileAspectMatrixCell[] = [];
    for (const row of matrix.cells) {
      for (const cell of row) {
        if (cell) list.push(cell);
      }
    }
    return list;
  }, [matrix.cells]);

  const activeCell = useMemo(() => {
    if (selectedCell) return selectedCell;
    if (!activePair) return null;
    for (const row of matrix.cells) {
      for (const cell of row) {
        if (cell && isSamePair(activePair, cell.pair)) return cell;
      }
    }
    return null;
  }, [selectedCell, activePair, matrix.cells]);

  const colCount = Math.max(2, matrix.bodies.length);

  return (
    <section
      className={`astro-mobile-matrix-panel${embedded ? " is-embedded" : ""}`}
      aria-label="主要相位"
      data-mobile-aspect-matrix="true"
    >
      {!embedded && (
        <div className="astro-mobile-matrix-head">
          <div className="astro-mobile-matrix-title-group">
            <h4>主要相位</h4>
            <span className="astro-mobile-matrix-count xy-telemetry-num">{matrix.aspectCount} 组</span>
          </div>
          <div className="astro-mobile-matrix-mode-row">
            {flatCells.length > 0 && (
              <ShadcnButton
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setViewMode((m) => (m === "matrix" ? "list" : "matrix"))}
              >
                {viewMode === "matrix" ? "列表视图" : "矩阵视图"}
              </ShadcnButton>
            )}
            {onBackToWheel && (
              <ShadcnButton
                type="button"
                size="sm"
                variant="outline"
                className="astro-mobile-matrix-back"
                onClick={onBackToWheel}
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>返回星盘</span>
              </ShadcnButton>
            )}
          </div>
        </div>
      )}

      {matrix.bodies.length < 2 || !matrix.hasAspectSource ? (
        <div className="astro-mobile-matrix-empty">
          {matrix.hasAspectSource ? "当前盘星曜数量不足，无法构成相位矩阵" : "当前盘未提供相位数据"}
        </div>
      ) : viewMode === "list" ? (
        <div className="astro-mobile-matrix-cards" role="list" aria-label="主要相位列表">
          {flatCells.map((cell) => {
            const aspColor = palette.aspects[cell.aspDeg] || cell.color;
            const selected = isSamePair(activeCell?.pair ?? activePair, cell.pair);
            const phaseZh = phaseBadgeText(cell.phase);
            return (
              <button
                key={`card-${cell.rowId}-${cell.colId}`}
                type="button"
                role="listitem"
                className={`astro-mobile-matrix-card-row${selected ? " is-selected" : ""}`}
                aria-pressed={selected}
                onClick={() => setSelectedCell(selected ? null : cell)}
              >
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span style={{ color: aspColor }} aria-hidden="true">
                    <AspectIcon aspect={cell.aspDeg} size={14} fallback={UNICODE_FALLBACK.aspects[cell.aspDeg] || "✦"} />
                  </span>
                  <span>{cell.rowZh} {cell.aspectLabel} {cell.colZh}</span>
                </span>
                <span className="xy-telemetry-num text-xs text-xy-text-secondary">
                  {cell.aspDeg}°{phaseZh ? ` · ${phaseZh}` : ""}{cell.compactOrb ? ` · ${cell.compactOrb}` : ""}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div
          className="astro-mobile-matrix-grid"
          style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}
          role="grid"
          aria-label="下三角主要相位表"
        >
          {matrix.bodies.map((body, rowIndex) => {
            const diagCol = rowIndex + 1;
            const rowCells = matrix.cells[rowIndex] || [];
            return (
              <React.Fragment key={`matrix-row-${body.id}`}>
                {/* Lower-triangle cells */}
                {rowCells.map((cell, colIndex) => {
                  const gridCol = colIndex + 1;
                  const gridRow = rowIndex + 1;
                  if (!cell) {
                    return (
                      <div
                        key={`empty-${rowIndex}-${colIndex}`}
                        className="astro-mobile-matrix-cell is-empty"
                        style={{ gridRow, gridColumn: gridCol }}
                        aria-hidden="true"
                      />
                    );
                  }
                  const aspColor = palette.aspects[cell.aspDeg] || cell.color;
                  const selected = isSamePair(activeCell?.pair ?? activePair, cell.pair);
                  const phaseZh = phaseBadgeText(cell.phase);
                  return (
                    <button
                      key={`cell-${cell.rowId}-${cell.colId}`}
                      type="button"
                      className={`astro-mobile-matrix-cell is-populated${selected ? " is-selected" : ""}`}
                      style={{ gridRow, gridColumn: gridCol }}
                      aria-pressed={selected}
                      aria-label={`${cell.rowZh}与${cell.colZh} ${cell.aspectLabel} ${cell.aspDeg}度${cell.compactOrb ? `，误差 ${cell.compactOrb}` : ""}${phaseZh ? `，${phaseZh}` : ""}`}
                      onClick={() => setSelectedCell(selected ? null : cell)}
                    >
                      <span className="astro-mobile-matrix-asp-icon" style={{ color: aspColor }} aria-hidden="true">
                        <AspectIcon
                          aspect={cell.aspDeg}
                          size="1.05em"
                          fallback={UNICODE_FALLBACK.aspects[cell.aspDeg] || "✦"}
                        />
                      </span>
                      {cell.compactOrb && (
                        <svg
                          className="astro-mobile-matrix-orb-svg"
                          viewBox="0 0 48 13"
                          preserveAspectRatio="xMidYMid meet"
                          focusable="false"
                        >
                          <text
                            x="24"
                            y="10.2"
                            textAnchor="middle"
                            fill={aspColor}
                            className="astro-mobile-matrix-orb-text"
                            textLength={cell.compactOrb.length >= 7 ? 44 : undefined}
                            lengthAdjust={cell.compactOrb.length >= 7 ? "spacingAndGlyphs" : undefined}
                          >
                            {cell.compactOrb}
                          </text>
                        </svg>
                      )}
                    </button>
                  );
                })}

                {/* Stepped diagonal header cell */}
                <div
                  className="astro-mobile-matrix-header-cell is-diag-header"
                  style={{ gridRow: rowIndex + 1, gridColumn: diagCol }}
                  title={body.zh}
                  aria-label={body.zh}
                >
                  <PlanetIcon
                    planet={body.id}
                    size="1.15em"
                    fallback={UNICODE_FALLBACK.planets[body.id] || body.zh.slice(0, 2)}
                  />
                </div>
              </React.Fragment>
            );
          })}
        </div>
      )}

      {activeCell && (
        <div className="astro-mobile-matrix-detail" role="status" aria-label="已选相位明细">
          <div className="astro-mobile-matrix-detail-copy">
            <strong>
              {activeCell.rowZh} {UNICODE_FALLBACK.aspects[activeCell.aspDeg] || ""} {activeCell.colZh}
            </strong>
            <span className="xy-telemetry-num">
              {activeCell.aspectLabel} {activeCell.aspDeg}°
              {activeCell.handedness ? ` · ${activeCell.handedness}` : ""}
              {phaseBadgeText(activeCell.phase) ? ` · ${phaseBadgeText(activeCell.phase)}` : ""}
              {activeCell.compactOrb ? ` · 误差 ${activeCell.compactOrb}` : ""}
            </span>
          </div>
          <div className="astro-mobile-matrix-detail-actions">
            {onFocusPairOnWheel && (
              <ShadcnButton
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => onFocusPairOnWheel(activeCell.pair)}
              >
                高亮星盘连线
              </ShadcnButton>
            )}
            <ShadcnButton
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                dispatchOracleAsk({
                  label: `${activeCell.rowZh} ${activeCell.aspectLabel} ${activeCell.colZh}`,
                  prompt: `请用通俗清晰且专业的方式解读本命盘中「${activeCell.rowZh}${activeCell.aspectLabel}${activeCell.colZh}」（${activeCell.aspDeg}°${activeCell.compactOrb ? `，误差 ${activeCell.compactOrb}` : ""}）：它在性格、人际与人生课题上意味着什么？`,
                  technique: "astrology",
                  anchor: `${activeCell.rowZh}${activeCell.aspectLabel}${activeCell.colZh}`,
                })
              }
            >
              <Sparkles size={13} aria-hidden="true" />
              <span>问此相位</span>
            </ShadcnButton>
          </div>
        </div>
      )}
    </section>
  );
}
