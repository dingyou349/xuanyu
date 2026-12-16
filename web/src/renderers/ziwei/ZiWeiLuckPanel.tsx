import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { CalendarCheck2, ChevronDown, RotateCcw } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import {
  type LuckItem,
  type LuckSelection,
  birthYearOf,
  buildDaxianItems,
  buildLiunianItems,
  buildLiuriItems,
  buildLiushiItems,
  buildLiuyueItems,
  buildXiaoxianItems,
  childLimits,
  emptyLuckSel,
  luckSelectDaxian,
  luckSelectLiunian,
  luckSelectLiuri,
  luckSelectLiushi,
  luckSelectLiuyue,
} from "./ziweiLuck";
import { ZiWeiLuckLayerCard } from "./ZiWeiLuckLayerCard";
import type { ZiWeiChartLike } from "./ziweiTypes";
import { zhongxianOf } from "../../ai/original/eastern/ziweiVerbatim/ziweiCore";

interface ZhongxianItem {
  index: number;
  startAge: number;
  endAge: number;
  houseIndex: number;
}

export interface ZiWeiLuckPanelProps {
  chart: ZiWeiChartLike | null | undefined;
  value: LuckSelection;
  onChange: (next: LuckSelection) => void;
  onHighlightHouse?: (houseIndex: number) => void;
  highlightedHouse?: number | null;
  /** 流派叠层开关（childLimit 童限轴 / zhongxian 沈氏三限）。 */
  overlayExtras?: Record<string, unknown>;
  /** 一键对齐今年流年回调 */
  onAlignToday?: () => void;
  /** 当前流派或自定义十干四化表 */
  sihuaMap?: Record<string, readonly string[]>;
}

export const ZiWeiLuckPanel: React.FC<ZiWeiLuckPanelProps> = ({
  chart,
  value,
  onChange,
  onHighlightHouse,
  highlightedHouse,
  overlayExtras,
  onAlignToday,
  sihuaMap,
}) => {
  const sel = value || emptyLuckSel();
  const hasFineActive = Boolean(sel.liuyue || sel.liuri || sel.liushi);
  const [fineOpen, setFineOpen] = useState<boolean>(hasFineActive);

  useEffect(() => {
    if (hasFineActive) setFineOpen(true);
  }, [hasFineActive]);

  const daxianItems = buildDaxianItems(chart);
  const currentDaxian = sel.daxian || daxianItems[0] || null;
  const liunianItems = buildLiunianItems(chart, currentDaxian);
  const xiaoxianItems = buildXiaoxianItems(chart, currentDaxian);
  const currentLiunian = sel.liunian;
  const currentYear =
    currentLiunian?.year ??
    (currentDaxian?.start != null
      ? birthYearOf(chart) + currentDaxian.start - 1
      : new Date().getFullYear());
  const liuyueItems = buildLiuyueItems(chart, currentYear);
  const currentLiuyue = sel.liuyue;
  const liuriItems = buildLiuriItems(chart, currentYear, currentLiuyue);
  const currentLiuri = sel.liuri;
  const liushiItems = buildLiushiItems(chart, currentLiuri);
  const childLimitList = overlayExtras?.childLimit === true ? childLimits(chart) : [];
  const zhongxianList: ZhongxianItem[] =
    overlayExtras?.zhongxian === true && currentDaxian
      ? ((zhongxianOf(currentDaxian.start, currentDaxian.mingIndex) || []) as ZhongxianItem[])
      : [];

  const handlePickDaxian = (item: LuckItem) => {
    onChange(luckSelectDaxian(chart, item, sel));
  };
  const handlePickLiunian = (item: LuckItem) => {
    onChange(luckSelectLiunian(chart, item, sel));
  };
  const handlePickLiuyue = (item: LuckItem) => {
    onChange(luckSelectLiuyue(chart, item, sel));
  };
  const handlePickLiuri = (item: LuckItem) => {
    onChange(luckSelectLiuri(chart, item, sel));
  };
  const handlePickLiushi = (item: LuckItem) => {
    onChange(luckSelectLiushi(chart, item, sel));
  };
  const handleReset = () => {
    onChange(emptyLuckSel());
  };

  const hasAnyLuckActive = Boolean(
    sel.daxian || sel.liunian || sel.liuyue || sel.liuri || sel.liushi,
  );
  const activeLayers = [sel.liushi, sel.liuri, sel.liuyue, sel.liunian, sel.daxian].filter(
    (item): item is LuckItem => Boolean(item),
  );
  const selectedPath = (
    [
      ["大限", sel.daxian],
      ["流年", sel.liunian],
      ["流月", sel.liuyue],
      ["流日", sel.liuri],
      ["流时", sel.liushi],
    ] as Array<[string, LuckItem | null]>
  )
    .filter((entry): entry is [string, LuckItem] => Boolean(entry[1]))
    .map(([label, item]) => `${label} ${item.top} ${item.sub}`);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const activeNodes = root.querySelectorAll<HTMLElement>(
      ".xuanyu-ziwei-luck-axis .xuanyu-ziwei-luck-chip.is-selected",
    );
    activeNodes.forEach((node) => {
      if (typeof node.scrollIntoView === "function") {
        try {
          node.scrollIntoView({ inline: "center", block: "nearest", behavior: "auto" });
        } catch {
          /* ignore in non-layout environments */
        }
      }
    });
  }, [sel.daxian?.id, sel.liunian?.id, sel.liuyue?.id, sel.liuri?.id, sel.liushi?.id]);

  return (
    <div ref={containerRef} className="xuanyu-ziwei-luck-container ziwei-luck-panel-v2">
      {/* 1. 顶部控制与当前运限路径 */}
      <div className="xuanyu-ziwei-luck-header ziwei-luck-v2-head">
        <div className="luck-header-title">行运推演 · 五层联动</div>
        <div className="ziwei-luck-v2-actions">
          {onAlignToday && (
            <button type="button" className="ziwei-luck-v2-btn is-today" onClick={onAlignToday}>
              <CalendarCheck2 size={12} aria-hidden="true" />
              对齐今年
            </button>
          )}
          {hasAnyLuckActive && (
            <button type="button" className="luck-reset-btn ziwei-luck-v2-btn" onClick={handleReset}>
              <RotateCcw size={11} aria-hidden="true" />
              复位本命
            </button>
          )}
        </div>
      </div>

      <p className="xuanyu-ziwei-luck-path ziwei-luck-v2-path" role="status" aria-label="当前运限路径">
        当前：{selectedPath.length ? selectedPath.join(" › ") : "本命盘（点选下方大限或「对齐今年」开启推演）"}
      </p>

      {/* 2. 结果置顶：当前激活运限四化、叠宫与三合详情卡 */}
      {hasAnyLuckActive && (
        <div className="xuanyu-ziwei-luck-cards-stack ziwei-luck-top-results" data-testid="ziwei-luck-active-results">
          {activeLayers.map((layer) => (
            <ZiWeiLuckLayerCard
              key={layer.id}
              chart={chart}
              layer={layer}
              onHighlightHouse={onHighlightHouse}
              sihuaMap={sihuaMap}
            />
          ))}
        </div>
      )}

      {/* 3. 核心双网格：大限十年 + 流年小限 */}
      <div className="xuanyu-ziwei-luck-axis-row is-grid-axis ziwei-luck-axis-card">
        <div className="xuanyu-ziwei-luck-axis-label">大限十年</div>
        <RadioGroup<string | null>
          className="xuanyu-ziwei-luck-axis ziwei-luck-axis-grid-4"
          aria-label="大限"
          value={sel.daxian?.id ?? null}
          onValueChange={(id) => {
            const item = daxianItems.find((entry) => entry.id === id);
            if (item) handlePickDaxian(item);
          }}
        >
          {daxianItems.map((item) => (
            <RadioGroupItem
              variant="segment"
              nativeButton
              render={<button type="button" />}
              key={item.id}
              value={item.id}
              className={`xuanyu-ziwei-luck-chip ${sel.daxian?.id === item.id ? "is-selected" : ""}`}
              onClick={() => {
                if (sel.daxian?.id === item.id) handlePickDaxian(item);
              }}
            >
              <span className="chip-top xy-telemetry-num">{item.top}</span>
              <span className="chip-sub xy-telemetry-num">{item.sub}</span>
            </RadioGroupItem>
          ))}
        </RadioGroup>
      </div>

      {/* 沈氏三限（若开启叠层开关） */}
      {zhongxianList.length > 0 && (
        <div className="xuanyu-ziwei-luck-axis-row zhongxian-row ziwei-luck-axis-card">
          <div className="xuanyu-ziwei-luck-axis-label">中限</div>
          <div className="xuanyu-ziwei-luck-axis">
            {zhongxianList.map((z) => (
              <button
                key={`zx-${z.index}`}
                type="button"
                className={`xuanyu-ziwei-luck-chip is-zhongxian ${
                  highlightedHouse === z.houseIndex ? "is-selected" : ""
                }`}
                aria-current={highlightedHouse === z.houseIndex ? "true" : undefined}
                onClick={() => onHighlightHouse?.(z.houseIndex)}
              >
                <span className="chip-top">中限{z.index + 1}</span>
                <span className="chip-sub xy-telemetry-num">
                  {z.startAge}~{z.endAge}岁
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 童限（若开启叠层开关） */}
      {childLimitList.length > 0 && (
        <div className="xuanyu-ziwei-luck-axis-row child-limit-row ziwei-luck-axis-card">
          <div className="xuanyu-ziwei-luck-axis-label">童限</div>
          <div className="xuanyu-ziwei-luck-axis">
            {childLimitList.map((item) => (
              <button
                type="button"
                key={item.id}
                className={`xuanyu-ziwei-luck-chip is-child ${
                  highlightedHouse === item.houseIndex ? "is-selected" : ""
                }`}
                aria-current={highlightedHouse === item.houseIndex ? "true" : undefined}
                onClick={() => onHighlightHouse?.(item.houseIndex)}
              >
                <span className="chip-top">{item.top}</span>
                <span className="chip-sub">{item.sub}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 流年小限 */}
      {liunianItems.length > 0 && (
        <div className="xuanyu-ziwei-luck-axis-row is-grid-axis ziwei-luck-axis-card">
          <div className="xuanyu-ziwei-luck-axis-label">流年与小限</div>
          <RadioGroup<string | null>
            className="xuanyu-ziwei-luck-axis ziwei-luck-axis-grid-5"
            aria-label="流年"
            value={sel.liunian?.id ?? null}
            onValueChange={(id) => {
              const item = liunianItems.find((entry) => entry.id === id);
              if (item) handlePickLiunian(item);
            }}
          >
            {liunianItems.map((item) => {
              const matchingXiao = xiaoxianItems.find((x) => x.age === item.age);
              const subText = matchingXiao
                ? `${matchingXiao.ganzi} ${matchingXiao.age}岁`
                : `${item.age}岁`;
              return (
                <RadioGroupItem
                  variant="segment"
                  nativeButton
                  render={<button type="button" />}
                  key={item.id}
                  value={item.id}
                  className={`xuanyu-ziwei-luck-chip ${sel.liunian?.id === item.id ? "is-selected" : ""}`}
                  onClick={() => {
                    if (sel.liunian?.id === item.id) handlePickLiunian(item);
                  }}
                >
                  <span className="chip-top xy-telemetry-num">
                    {item.top} {item.ganzi}
                  </span>
                  <span className="chip-sub xy-telemetry-num">{subText}</span>
                </RadioGroupItem>
              );
            })}
          </RadioGroup>
        </div>
      )}

      {/* 4. 低频精细推演折叠舱（流月 / 流日 / 流时） */}
      {(liuyueItems.length > 0 || liuriItems.length > 0 || liushiItems.length > 0) && (
        <section className="ziwei-luck-fine-drawer">
          <button
            type="button"
            className="ziwei-luck-fine-toggle"
            aria-expanded={fineOpen}
            onClick={() => setFineOpen((prev) => !prev)}
          >
            <span>
              精细推演（流月 · 流日 · 流时）
              {hasFineActive && <em className="ziwei-luck-fine-badge">已选</em>}
            </span>
            <ChevronDown size={14} aria-hidden="true" className={fineOpen ? "is-open" : ""} />
          </button>

          {fineOpen && (
            <div className="ziwei-luck-fine-body">
              {(
                [
                  ["流月", liuyueItems, sel.liuyue?.id ?? null, handlePickLiuyue],
                  ["流日", liuriItems, sel.liuri?.id ?? null, handlePickLiuri],
                  ["流时", liushiItems, sel.liushi?.id ?? null, handlePickLiushi],
                ] as const
              ).map(([label, items, activeId, onPick]) =>
                items.length > 0 ? (
                  <div key={label} className="xuanyu-ziwei-luck-axis-row">
                    <div className="xuanyu-ziwei-luck-axis-label">{label}</div>
                    <RadioGroup<string | null>
                      className="xuanyu-ziwei-luck-axis flex"
                      aria-label={label}
                      value={activeId}
                      onValueChange={(id) => {
                        const item = items.find((entry) => entry.id === id);
                        if (item) onPick(item);
                      }}
                    >
                      {items.map((item) => (
                        <RadioGroupItem
                          variant="segment"
                          nativeButton
                          render={<button type="button" />}
                          key={item.id}
                          value={item.id}
                          className={`xuanyu-ziwei-luck-chip ${activeId === item.id ? "is-selected" : ""}`}
                          onClick={() => {
                            if (activeId === item.id) onPick(item);
                          }}
                        >
                          <span className="chip-top">{item.top}</span>
                          <span className="chip-sub">{item.sub}</span>
                        </RadioGroupItem>
                      ))}
                    </RadioGroup>
                  </div>
                ) : null,
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
