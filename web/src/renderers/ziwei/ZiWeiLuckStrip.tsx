import React, { useMemo } from "react";
import { ChevronLeft, ChevronRight, RotateCcw, CalendarCheck2 } from "lucide-react";
import { FieldSelect } from "@/components/shared/FieldSelect";
import {
  buildDaxianItems,
  buildLiunianItems,
  emptyLuckSel,
  luckSelectDaxian,
  luckSelectLiunian,
  type LuckSelection,
} from "./ziweiLuck";
import type { ZiWeiChartLike } from "./ziweiTypes";

export interface ZiWeiLuckStripProps {
  chart: ZiWeiChartLike | null | undefined;
  value: LuckSelection;
  onChange: (next: LuckSelection) => void;
  onAlignToday: () => void;
  onOpenFullLuck?: () => void;
}

/**
 * 盘下极简一行运限快选条（替代原占高 86px 且易遮挡盘面的 ChronometerScrubber）：
 * 本命复位 | 大限下拉 + 前后步进 | 流年下拉 + 前后步进 | 一键今时 | 五层详表入口
 */
export const ZiWeiLuckStrip: React.FC<ZiWeiLuckStripProps> = ({
  chart,
  value,
  onChange,
  onAlignToday,
  onOpenFullLuck,
}) => {
  const daxianItems = useMemo(() => buildDaxianItems(chart), [chart]);
  const activeDaxian = value.daxian || null;
  const daxianIdx = activeDaxian
    ? daxianItems.findIndex((item) => item.id === activeDaxian.id)
    : -1;

  const liunianItems = useMemo(
    () => buildLiunianItems(chart, activeDaxian || daxianItems[0] || null),
    [chart, activeDaxian, daxianItems],
  );
  const activeLiunian = value.liunian || null;
  const liunianIdx = activeLiunian
    ? liunianItems.findIndex((item) => item.id === activeLiunian.id)
    : -1;

  const hasActiveLuck = Boolean(
    value.daxian || value.liunian || value.liuyue || value.liuri || value.liushi,
  );

  const stepDaxian = (delta: number) => {
    if (!daxianItems.length) return;
    const nextIdx =
      daxianIdx < 0
        ? delta >= 0
          ? 0
          : daxianItems.length - 1
        : Math.max(0, Math.min(daxianItems.length - 1, daxianIdx + delta));
    const item = daxianItems[nextIdx];
    if (item) onChange(luckSelectDaxian(chart, item, value));
  };

  const stepLiunian = (delta: number) => {
    if (!liunianItems.length) return;
    let baseSel = value;
    if (!activeDaxian && daxianItems[0]) {
      baseSel = luckSelectDaxian(chart, daxianItems[0], value);
    }
    const nextIdx =
      liunianIdx < 0
        ? delta >= 0
          ? 0
          : liunianItems.length - 1
        : Math.max(0, Math.min(liunianItems.length - 1, liunianIdx + delta));
    const item = liunianItems[nextIdx];
    if (item) onChange(luckSelectLiunian(chart, item, baseSel));
  };

  return (
    <div
      className="ziwei-luck-strip"
      data-liquid-glass="pill"
      role="region"
      aria-label="紫微运限快捷切换"
      data-testid="ziwei-luck-strip"
    >
      <div className="ziwei-luck-strip-group">
        <button
          type="button"
          className={`ziwei-luck-strip-pill ${!hasActiveLuck ? "is-active" : ""}`}
          onClick={() => onChange(emptyLuckSel())}
          aria-pressed={!hasActiveLuck}
        >
          本命
        </button>

        {/* 大限步进 + 下拉 */}
        <div className="ziwei-luck-stepper">
          <span className="ziwei-luck-stepper-lbl">大限</span>
          <button
            type="button"
            className="ziwei-luck-step-btn"
            aria-label="上一大限"
            disabled={!daxianItems.length || daxianIdx === 0}
            onClick={() => stepDaxian(-1)}
          >
            <ChevronLeft size={13} aria-hidden="true" />
          </button>
          <div className="ziwei-select-shell">
            <FieldSelect
              ariaLabel="选择大限"
              density="compact"
              selectClassName="ziwei-luck-select"
              value={activeDaxian?.id || ""}
              onChange={(id) => {
                if (!id) {
                  onChange(emptyLuckSel());
                  return;
                }
                const item = daxianItems.find((entry) => entry.id === id);
                if (item) onChange(luckSelectDaxian(chart, item, value));
              }}
              options={[
                { value: "", label: "未选大限" },
                ...daxianItems.map((item) => ({
                  value: item.id,
                  label: `${item.top}岁 · ${item.sub}`,
                })),
              ]}
            />
          </div>
          <button
            type="button"
            className="ziwei-luck-step-btn"
            aria-label="下一大限"
            disabled={!daxianItems.length || daxianIdx === daxianItems.length - 1}
            onClick={() => stepDaxian(1)}
          >
            <ChevronRight size={13} aria-hidden="true" />
          </button>
        </div>

        {/* 流年步进 + 下拉 */}
        <div className="ziwei-luck-stepper">
          <span className="ziwei-luck-stepper-lbl">流年</span>
          <button
            type="button"
            className="ziwei-luck-step-btn"
            aria-label="上一年流年"
            disabled={!liunianItems.length || liunianIdx === 0}
            onClick={() => stepLiunian(-1)}
          >
            <ChevronLeft size={13} aria-hidden="true" />
          </button>
          <div className="ziwei-select-shell">
            <FieldSelect
              ariaLabel="选择流年"
              density="compact"
              selectClassName="ziwei-luck-select"
              value={activeLiunian?.id || ""}
              onChange={(id) => {
                if (!id) {
                  onChange({ ...value, liunian: null, liuyue: null, liuri: null, liushi: null });
                  return;
                }
                let baseSel = value;
                if (!activeDaxian && daxianItems[0]) {
                  baseSel = luckSelectDaxian(chart, daxianItems[0], value);
                }
                const item = liunianItems.find((entry) => entry.id === id);
                if (item) onChange(luckSelectLiunian(chart, item, baseSel));
              }}
              options={[
                { value: "", label: "未选流年" },
                ...liunianItems.map((item) => ({
                  value: item.id,
                  label: `${item.year} ${item.ganzi}(${item.age}岁)`,
                })),
              ]}
            />
          </div>
          <button
            type="button"
            className="ziwei-luck-step-btn"
            aria-label="下一年流年"
            disabled={!liunianItems.length || liunianIdx === liunianItems.length - 1}
            onClick={() => stepLiunian(1)}
          >
            <ChevronRight size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="ziwei-luck-strip-actions">
        <button
          type="button"
          className="ziwei-luck-action-btn is-today"
          onClick={onAlignToday}
          title="自动定位当前大限与今年流年"
        >
          <CalendarCheck2 size={13} aria-hidden="true" />
          <span>今时</span>
        </button>

        {hasActiveLuck && (
          <button
            type="button"
            className="ziwei-luck-action-btn"
            onClick={() => onChange(emptyLuckSel())}
            title="清除运限，回到本命盘"
            aria-label="复位本命"
          >
            <RotateCcw size={12} aria-hidden="true" />
          </button>
        )}

        {onOpenFullLuck && (
          <button
            type="button"
            className="ziwei-luck-action-btn is-more"
            onClick={onOpenFullLuck}
            title="在右侧打开完整五层运限（流月/流日/流时）"
          >
            月日时 ›
          </button>
        )}
      </div>
    </div>
  );
};
