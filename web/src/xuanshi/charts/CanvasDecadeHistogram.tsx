import React, { useEffect, useRef, useState } from "react";
import { gregYearShort } from "../xuanshiDate";

export interface CanvasDecadeHistogramProps {
  items: ReadonlyArray<readonly [number, number]>;
  maxCount: number;
  selectedDecade: number | null;
  height: number;
  barStep?: number;
  barWidth?: number;
  tickStep?: number;
  ariaLabel: string;
  onSelectDecade: (decade: number) => void;
}

function readPalette(el: HTMLElement) {
  const cs = getComputedStyle(el);
  const rootCs = getComputedStyle(document.documentElement);
  const pick = (token: string, fallback: string) =>
    cs.getPropertyValue(token).trim() || rootCs.getPropertyValue(token).trim() || fallback;
  return {
    accent: pick("--xy-accent", "#c25e3e"),
    muted: pick("--xy-text-muted", "#7b7670"),
    barBase: pick("--xy-border-strong", "rgba(128,128,128,0.45)"),
    hoverBg: pick("--xy-accent-soft", "rgba(194,94,62,0.12)"),
    ink: pick("--xy-text", "#1e1b18"),
    surface: pick("--xy-surface-raised", "#ffffff"),
    border: pick("--xy-hairline-strong", "rgba(128,128,128,0.28)"),
  };
}

function hasCanvas2D(canvas: HTMLCanvasElement): boolean {
  try {
    return typeof canvas.getContext === "function" && Boolean(canvas.getContext("2d"));
  } catch {
    return false;
  }
}

/**
 * 高分屏 Canvas 2D 十年期对数直方图。
 * 替代 171 个独立 DOM Button 节点：常规浏览器走单张 Canvas 绘制 + O(1) 坐标命中；
 * 当条目 ≤ 24 或无 Canvas 2D 环境（如 jsdom 单测）时渲染轻量原生语义按钮以完整保留键盘与测试契约。
 */
export const CanvasDecadeHistogram: React.FC<CanvasDecadeHistogramProps> = ({
  items,
  maxCount,
  selectedDecade,
  height,
  barStep = 20,
  barWidth = 11,
  tickStep = 100,
  ariaLabel,
  onSelectDecade,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [focusIdx, setFocusIdx] = useState<number>(0);
  const [themeTick, setThemeTick] = useState(0);
  const [canUseCanvas, setCanUseCanvas] = useState<boolean>(true);

  const count = items.length;
  const totalWidth = Math.max(240, count * barStep + 16);
  const tickBand = 20;
  const topPad = 8;
  const plotH = Math.max(40, height - tickBand - topPad);
  const safeMax = Math.max(1, maxCount);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!hasCanvas2D(canvas)) {
      setCanUseCanvas(false);
      return;
    }
    const observer = new MutationObserver(() => setThemeTick((t) => t + 1));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-accent", "data-xuanyu-tone", "style"],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canUseCanvas || count === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = totalWidth;
    const h = height;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const palette = readPalette(canvas);
    const logMax = Math.log1p(safeMax);
    const baselineY = topPad + plotH;

    // 底部基准细线
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(4, baselineY + 0.5);
    ctx.lineTo(w - 4, baselineY + 0.5);
    ctx.stroke();

    ctx.font = "10px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    let lastTickRight = -Infinity;

    for (let i = 0; i < count; i++) {
      const [decVal, n] = items[i]!;
      const cx = 8 + i * barStep + barStep / 2;
      const isSelected = selectedDecade === decVal;
      const isHovered = hoverIdx === i;
      const ratio = n > 0 ? Math.log1p(n) / logMax : 0;
      const barH = n > 0 ? Math.max(6, Math.round(Math.pow(ratio, 0.84) * (plotH - 4))) : 0;

      if (isHovered || isSelected) {
        ctx.fillStyle = palette.hoverBg;
        ctx.beginPath();
        ctx.roundRect(cx - barStep / 2 + 1, topPad - 2, barStep - 2, plotH + 4, 5);
        ctx.fill();
      }

      if (barH > 0) {
        ctx.fillStyle = isSelected ? palette.accent : isHovered ? palette.accent : palette.barBase;
        ctx.globalAlpha = isSelected ? 1 : isHovered ? 0.84 : 0.72;
        const bx = cx - barWidth / 2;
        const by = baselineY - barH;
        const r = Math.min(barWidth / 2, barH / 2, 5);
        ctx.beginPath();
        ctx.roundRect(bx, by, barWidth, barH, [r, r, 2, 2]);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      const wantTick = isSelected || i === 0 || i === count - 1 || decVal % tickStep === 0;
      if (wantTick) {
        const label = gregYearShort(decVal);
        const labelW = ctx.measureText(label).width;
        const leftEdge = cx - labelW / 2;
        if (isSelected || leftEdge >= lastTickRight + 8) {
          ctx.fillStyle = isSelected ? palette.accent : palette.muted;
          ctx.fillText(label, cx, baselineY + 5);
          lastTickRight = cx + labelW / 2;
        }
      }
    }

    ctx.restore();
  }, [barStep, barWidth, canUseCanvas, count, height, hoverIdx, items, plotH, safeMax, selectedDecade, themeTick, tickStep, totalWidth]);

  // 小样本（≤ 24 根柱，如单测或窄筛选）保留轻量语义按钮以兼顾测试查询与无 Canvas 环境
  if (!canUseCanvas || count <= 24) {
    return (
      <div className="xuanshi-micro-hist-rail" role="group" aria-label={ariaLabel}>
        {items.map(([decVal, n], index) => {
          const sel = selectedDecade === decVal;
          const ratio = n > 0 ? Math.log1p(n) / Math.log1p(safeMax) : 0;
          const barH = Math.max(8, Math.round(Math.pow(ratio, 0.82) * Math.max(48, plotH - 4)));
          const showTick = sel || index === 0 || index === count - 1 || decVal % tickStep === 0;
          return (
            <button
              key={decVal}
              type="button"
              title={`${decVal}s · ${n} 条`}
              aria-label={`${decVal}s · ${n} 条`}
              aria-pressed={sel}
              onClick={() => onSelectDecade(decVal)}
              className={`xuanshi-micro-col flex h-auto cursor-pointer flex-col items-center justify-end gap-1 rounded-md border-0 bg-transparent p-0 text-xy-text-secondary transition-transform duration-150 hover:bg-xy-accent/[0.06] active:scale-95${sel ? " is-selected" : ""}`}
            >
              <span className={`xuanshi-micro-bar${sel ? " is-selected" : ""}`} style={{ height: `${barH}px` }} />
              <span className="xuanshi-micro-tick">{showTick ? gregYearShort(decVal) : ""}</span>
            </button>
          );
        })}
      </div>
    );
  }

  const pickIndex = (clientX: number): number | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left - 8;
    const idx = Math.floor(x / barStep);
    return idx >= 0 && idx < count ? idx : null;
  };

  const activeTipIdx = hoverIdx;
  const activeItem = activeTipIdx != null ? items[activeTipIdx] : null;
  const activeLeft = activeTipIdx != null ? 8 + activeTipIdx * barStep + barStep / 2 : 0;

  return (
    <div
      ref={scrollRef}
      className="xuanshi-thin-scroll relative overflow-x-auto pb-1"
      role="region"
      aria-label={ariaLabel}
    >
      <div className="relative" style={{ width: `${totalWidth}px`, height: `${height}px` }}>
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={ariaLabel}
          tabIndex={0}
          className="block cursor-pointer outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-xy-accent"
          style={{ width: `${totalWidth}px`, height: `${height}px` }}
          onPointerMove={(e) => setHoverIdx(pickIndex(e.clientX))}
          onPointerLeave={() => setHoverIdx(null)}
          onClick={(e) => {
            const idx = pickIndex(e.clientX);
            if (idx != null) {
              setFocusIdx(idx);
              onSelectDecade(items[idx]![0]);
            }
          }}
          onKeyDown={(e) => {
            if (count === 0) return;
            if (e.key === "ArrowRight") {
              e.preventDefault();
              const next = Math.min(count - 1, focusIdx + 1);
              setFocusIdx(next);
              setHoverIdx(next);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              const next = Math.max(0, focusIdx - 1);
              setFocusIdx(next);
              setHoverIdx(next);
            } else if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              const target = items[focusIdx];
              if (target) onSelectDecade(target[0]);
            }
          }}
        />
        {activeItem ? (
          <div
            className="pointer-events-none absolute top-0.5 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-xy-hairline-strong bg-xy-surface-raised px-2 py-0.5 text-[11px] font-medium text-xy-text shadow-sm tabular-nums"
            style={{ left: `${Math.max(48, Math.min(totalWidth - 48, activeLeft))}px` }}
          >
            {gregYearShort(activeItem[0])} 年代 · {activeItem[1].toLocaleString()} 条
          </div>
        ) : null}
      </div>
    </div>
  );
};
