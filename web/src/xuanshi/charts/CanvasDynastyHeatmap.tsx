import React, { useEffect, useRef, useState } from "react";
import { formatCount } from "../dataService";

export interface HeatmapMatrixRow {
  macro: string;
  total: number;
  cells: Array<{ omen: string; n: number }>;
}

export interface CanvasDynastyHeatmapProps {
  rows: readonly HeatmapMatrixRow[];
  columns: readonly string[];
  maxCell: number;
  selectedDynasty: string;
  selectedOmen: string;
  onFilter: (filter: { dynasty: string; omen: string }) => void;
}

const ROW_H = 30;
const HEADER_H = 32;
const LABEL_W = 68;
const TOTAL_W = 58;
const MIN_CELL_W = 46;

function readCss(el: HTMLElement, token: string, fallback: string): string {
  return (
    getComputedStyle(el).getPropertyValue(token).trim() ||
    getComputedStyle(document.documentElement).getPropertyValue(token).trim() ||
    fallback
  );
}

function parseRgb(raw: string, fallback: [number, number, number]): [number, number, number] {
  const probe = document.createElement("span");
  probe.style.display = "none";
  probe.style.color = raw;
  document.documentElement.appendChild(probe);
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  const nums = resolved.match(/\d+(?:\.\d+)?/g);
  if (nums && nums.length >= 3) {
    return [Number(nums[0]), Number(nums[1]), Number(nums[2])];
  }
  return fallback;
}

/**
 * 高分屏 Canvas 2D 朝代 × 天象热力矩阵（21 × 10 = 210 格）。
 * 将原本 241 个 DOM Button 合并为单张 Retina Canvas 绘制 + 屏幕阅读器/键盘无障碍语义表代理。
 */
export const CanvasDynastyHeatmap: React.FC<CanvasDynastyHeatmapProps> = ({
  rows,
  columns,
  maxCell,
  selectedDynasty,
  selectedOmen,
  onFilter,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [containerW, setContainerW] = useState<number>(686);
  const [hoverCell, setHoverCell] = useState<{ row: number; col: number } | null>(null);
  const [themeTick, setThemeTick] = useState(0);

  const colCount = columns.length;
  const rowCount = rows.length;
  const cellW = Math.max(MIN_CELL_W, Math.floor((containerW - LABEL_W - TOTAL_W) / Math.max(1, colCount)));
  const totalW = LABEL_W + colCount * cellW + TOTAL_W;
  const totalH = HEADER_H + rowCount * ROW_H + 4;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver !== "function") return;
    const sync = () => {
      const w = el.clientWidth;
      if (w > 0) setContainerW(w);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const obs = new MutationObserver(() => setThemeTick((t) => t + 1));
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-accent", "data-xuanyu-tone", "style"],
    });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(totalW * dpr) || canvas.height !== Math.round(totalH * dpr)) {
      canvas.width = Math.round(totalW * dpr);
      canvas.height = Math.round(totalH * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, totalW, totalH);

    const accentRaw = readCss(canvas, "--xy-accent", "#c25e3e");
    const [ar, ag, ab] = parseRgb(accentRaw, [194, 94, 62]);
    const textMain = readCss(canvas, "--xy-text", "#1e1b18");
    const textMuted = readCss(canvas, "--xy-text-muted", "#7b7670");
    const contrastText = readCss(canvas, "--xy-accent-contrast", "#ffffff");
    const hairline = readCss(canvas, "--xy-hairline", "rgba(128,128,128,0.18)");
    const isLight = document.documentElement.getAttribute("data-theme") === "paper";
    const logMax = Math.log1p(Math.max(1, maxCell));

    // 表头
    ctx.font = "600 11.5px system-ui, -apple-system, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillStyle = textMuted;
    ctx.textAlign = "left";
    ctx.fillText("朝代", 8, HEADER_H / 2);

    ctx.textAlign = "center";
    columns.forEach((col, cIdx) => {
      const cx = LABEL_W + cIdx * cellW + cellW / 2;
      const isColPicked = selectedOmen === col && !selectedDynasty;
      const isHover = hoverCell?.row === -1 && hoverCell.col === cIdx;
      if (isColPicked || isHover) {
        ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${isColPicked ? 0.16 : 0.09})`;
        ctx.beginPath();
        ctx.roundRect(LABEL_W + cIdx * cellW + 2, 4, cellW - 4, HEADER_H - 8, 6);
        ctx.fill();
      }
      ctx.fillStyle = isColPicked || isHover ? accentRaw : textMain;
      ctx.fillText(col, cx, HEADER_H / 2);
    });

    ctx.textAlign = "right";
    ctx.fillStyle = textMuted;
    ctx.fillText("合计", totalW - 8, HEADER_H / 2);

    // 表头分隔线
    ctx.strokeStyle = hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, HEADER_H - 0.5);
    ctx.lineTo(totalW, HEADER_H - 0.5);
    ctx.stroke();

    // 数据行
    rows.forEach((row, rIdx) => {
      const y = HEADER_H + rIdx * ROW_H;
      const cy = y + ROW_H / 2;

      // 朝代列
      const isRowPicked = selectedDynasty === row.macro && !selectedOmen;
      const isRowHover = hoverCell?.row === rIdx && hoverCell.col === -1;
      if (isRowPicked || isRowHover) {
        ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${isRowPicked ? 0.16 : 0.09})`;
        ctx.beginPath();
        ctx.roundRect(2, y + 3, LABEL_W - 6, ROW_H - 6, 6);
        ctx.fill();
      }
      ctx.font = "600 11.5px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "left";
      ctx.fillStyle = isRowPicked || isRowHover ? accentRaw : textMain;
      ctx.fillText(row.macro, 8, cy);

      // 热力格
      ctx.font = "500 11.5px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "center";
      row.cells.forEach((cell, cIdx) => {
        const x = LABEL_W + cIdx * cellW;
        const isCellPicked = selectedDynasty === row.macro && selectedOmen === cell.omen;
        const isCellHover = hoverCell?.row === rIdx && hoverCell.col === cIdx;
        const ratio = cell.n > 0 ? Math.log1p(cell.n) / logMax : 0;
        const strength = cell.n > 0 ? 0.12 + Math.pow(ratio, 0.92) * 0.62 : 0;

        if (cell.n > 0) {
          ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${Math.min(0.88, strength + (isCellHover ? 0.1 : 0))})`;
          ctx.beginPath();
          ctx.roundRect(x + 2, y + 3, cellW - 4, ROW_H - 6, 6);
          ctx.fill();

          if (isCellPicked || isCellHover) {
            ctx.strokeStyle = accentRaw;
            ctx.lineWidth = isCellPicked ? 1.5 : 1;
            ctx.beginPath();
            ctx.roundRect(x + 2.5, y + 3.5, cellW - 5, ROW_H - 7, 6);
            ctx.stroke();
          }

          ctx.fillStyle = strength >= 0.46 || (!isLight && strength >= 0.36) ? contrastText : textMain;
          ctx.fillText(formatCount(cell.n), x + cellW / 2, cy);
        } else {
          ctx.fillStyle = textMuted;
          ctx.globalAlpha = 0.45;
          ctx.fillText("—", x + cellW / 2, cy);
          ctx.globalAlpha = 1;
        }
      });

      // 合计列
      ctx.font = "600 11.5px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "right";
      ctx.fillStyle = textMuted;
      ctx.fillText(formatCount(row.total), totalW - 8, cy);

      // 行底细线
      ctx.strokeStyle = hairline;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y + ROW_H - 0.25);
      ctx.lineTo(totalW, y + ROW_H - 0.25);
      ctx.stroke();
    });

    ctx.restore();
  }, [cellW, columns, hoverCell, maxCell, rows, selectedDynasty, selectedOmen, themeTick, totalH, totalW]);

  const hitTest = (clientX: number, clientY: number): { row: number; col: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (y < 0 || y > totalH || x < 0 || x > totalW) return null;

    if (y < HEADER_H) {
      if (x >= LABEL_W && x < LABEL_W + colCount * cellW) {
        return { row: -1, col: Math.floor((x - LABEL_W) / cellW) };
      }
      return null;
    }

    const rIdx = Math.floor((y - HEADER_H) / ROW_H);
    if (rIdx < 0 || rIdx >= rowCount) return null;
    if (x < LABEL_W) return { row: rIdx, col: -1 };
    if (x < LABEL_W + colCount * cellW) {
      return { row: rIdx, col: Math.floor((x - LABEL_W) / cellW) };
    }
    return null;
  };

  const handleClick = (clientX: number, clientY: number) => {
    const hit = hitTest(clientX, clientY);
    if (!hit) return;
    if (hit.row === -1 && hit.col >= 0) {
      onFilter({ dynasty: "", omen: columns[hit.col]! });
      return;
    }
    const row = rows[hit.row];
    if (!row) return;
    if (hit.col === -1) {
      onFilter({ dynasty: row.macro, omen: "" });
      return;
    }
    const cell = row.cells[hit.col];
    if (cell && cell.n > 0) {
      onFilter({ dynasty: row.macro, omen: cell.omen });
    }
  };

  const hoveredTitle = (() => {
    if (!hoverCell) return undefined;
    if (hoverCell.row === -1 && hoverCell.col >= 0) return `筛选 ${columns[hoverCell.col]}`;
    const row = rows[hoverCell.row];
    if (!row) return undefined;
    if (hoverCell.col === -1) return `筛选 ${row.macro}（共 ${formatCount(row.total)} 条）`;
    const cell = row.cells[hoverCell.col];
    return cell ? `${row.macro} · ${cell.omen} · ${formatCount(cell.n)} 条` : undefined;
  })();

  return (
    <div ref={wrapRef} className="xuanshi-cel-heat-scroll xuanshi-thin-scroll relative overflow-x-auto">
      <canvas
        ref={canvasRef}
        title={hoveredTitle}
        aria-hidden="true"
        className="block cursor-pointer"
        style={{ width: `${totalW}px`, height: `${totalH}px` }}
        onPointerMove={(e) => setHoverCell(hitTest(e.clientX, e.clientY))}
        onPointerLeave={() => setHoverCell(null)}
        onClick={(e) => handleClick(e.clientX, e.clientY)}
      />
    </div>
  );
};
