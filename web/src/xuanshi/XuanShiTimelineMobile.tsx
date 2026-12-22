import React, { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ResultFeedback } from "@/components/ui/feedback";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { MotionContentSwap, MotionSharedPill } from "@/components/motion/MotionPrimitives";
import { haptic } from "../mobile/mobileHaptics";
import { gregYearShort } from "./xuanshiDate";
import type { TimelineData, XuanxueEventItem } from "./dataService";

export interface TimelineEraItem {
  macro: string;
  span_start: number;
  span_end: number;
  total: number;
  style: CSSProperties;
}

export interface TimelineTechColumn {
  name: string;
  color: string;
}

export interface XuanShiTimelineMobileProps {
  eras: TimelineEraItem[];
  macro: string | null;
  selectedEra?: TimelineEraItem;
  drill: XuanxueEventItem[];
  drillLoading: boolean;
  drillError: boolean;
  matrix: TimelineData["matrix"];
  columns: TimelineTechColumn[];
  samplePreviewCount: number;
  mobileView: "samples" | "overview";
  onChangeMobileView: (view: "samples" | "overview") => void;
  onSelectMacro: (macro: string, force?: boolean) => void;
  renderEventList: (events: XuanxueEventItem[]) => ReactNode;
  overviewContent: ReactNode;
}

function yearRange(start: number, end: number): string {
  return `${gregYearShort(start)}—${gregYearShort(end)}`;
}

/**
 * 朝代时间轴移动端双态视图（<= 767px）：
 * 1. 「朝代样本」态：22 朝代横滑胶囊条 + 当朝术类占比横条 + 即刻可点读的样本事件；
 * 2. 「编年全览」态：一键切入完整公历编年标尺与 22 朝代 × 术类对比矩阵。
 */
export function XuanShiTimelineMobile({
  eras,
  macro,
  selectedEra,
  drill,
  drillLoading,
  drillError,
  matrix,
  columns,
  samplePreviewCount,
  mobileView,
  onChangeMobileView,
  onSelectMacro,
  renderEventList,
  overviewContent,
}: XuanShiTimelineMobileProps) {
  const stripRef = useRef<HTMLDivElement>(null);
  const activeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (mobileView !== "samples") return;
    const strip = stripRef.current;
    const active = activeBtnRef.current;
    if (!strip || !active) return;
    const stripRect = strip.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    if (activeRect.left < stripRect.left + 8 || activeRect.right > stripRect.right - 8) {
      strip.scrollLeft +=
        activeRect.left - stripRect.left - (strip.clientWidth - activeRect.width) / 2;
    }
  }, [macro, mobileView]);

  const activeMatrixRow = macro ? matrix.find((row) => String(row.macro || "") === macro) : undefined;
  const activeSegments = activeMatrixRow
    ? columns
        .map((column) => ({ ...column, count: Number(activeMatrixRow[column.name]) || 0 }))
        .filter((item) => item.count > 0)
        .sort((a, b) => {
          if (a.name === "其他") return 1;
          if (b.name === "其他") return -1;
          return b.count - a.count;
        })
    : [];
  const remainingSamples = drill.length - samplePreviewCount;

  return (
    <div className="xy-xs-m-timeline" data-testid="xuanshi-timeline-mobile">
      <SegmentedControl<"samples" | "overview">
        ariaLabel="朝代时间轴视图切换"
        fullWidth
        size="sm"
        value={mobileView}
        onValueChange={(next) => {
          haptic("selection");
          onChangeMobileView(next);
        }}
        options={[
          { value: "samples", label: `朝代样本 (${eras.length} 朝)` },
          { value: "overview", label: "编年全览 · 术类" },
        ]}
      />

      {mobileView === "samples" ? (
        <>
          <div
            ref={stripRef}
            className="xy-xs-m-era-strip"
            role="tablist"
            aria-label="选择朝代查看史事样本"
            data-testid="xuanshi-timeline-era-strip"
          >
            {eras.map((era) => {
              const active = macro === era.macro;
              return (
                <button
                  key={era.macro}
                  ref={active ? activeBtnRef : undefined}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  style={era.style}
                  className={`xy-xs-m-era-chip${active ? " is-active" : ""}`}
                  onClick={() => {
                    haptic("selection");
                    onSelectMacro(era.macro, true);
                  }}
                >
                  {active && <MotionSharedPill layoutId="xy-xs-m-era-pill" />}
                  <span className="xy-xs-m-era-top">
                    <span className="xy-xs-m-era-dot" aria-hidden="true" />
                    <span>{era.macro}</span>
                  </span>
                  <span className="xy-xs-m-era-meta">
                    {era.total.toLocaleString()} 条
                  </span>
                </button>
              );
            })}
          </div>

          <MotionContentSwap contentKey={macro || "empty"} offsetY={6}>
            {selectedEra ? (
              <section className="xy-xs-m-era-hero" aria-label={`${selectedEra.macro}概览与事件样本`}>
                <div className="xy-xs-m-era-hero-head">
                  <h2 className="xy-xs-m-era-hero-title">{selectedEra.macro}</h2>
                  <span className="xy-xs-m-era-hero-years">
                    {yearRange(selectedEra.span_start, selectedEra.span_end)} 年 ·{" "}
                    {selectedEra.total.toLocaleString()} 条事件
                  </span>
                </div>

                {activeSegments.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <div className="xy-xs-m-tech-bar" aria-hidden="true">
                      {activeSegments.map((seg) => (
                        <span
                          key={seg.name}
                          style={{ flexGrow: seg.count, "--xs-seg-color": seg.color } as CSSProperties}
                        />
                      ))}
                    </div>
                    <div className="xy-xs-m-tech-pills" aria-label={`${selectedEra.macro}术类构成`}>
                      {activeSegments.slice(0, 6).map((seg) => (
                        <span key={seg.name} className="xy-xs-m-tech-pill">
                          <i style={{ "--xs-seg-color": seg.color } as CSSProperties} aria-hidden="true" />
                          <span>
                            {seg.name} {seg.count.toLocaleString()}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div aria-busy={drillLoading} className="xuanshi-timeline-sample-body">
                  {drillLoading ? (
                    <ResultFeedback className="xuanshi-timeline-status" loading loadingText="载入事件样本…" />
                  ) : drillError ? (
                    <ResultFeedback
                      error="事件样本载入失败"
                      action={
                        <Button type="button" size="sm" variant="outline" onClick={() => onSelectMacro(selectedEra.macro, true)}>
                          重试
                        </Button>
                      }
                    />
                  ) : !drill.length ? (
                    <ResultFeedback compact empty="该朝代暂无可查阅的事件样本。" />
                  ) : (
                    <>
                      {renderEventList(drill.slice(0, samplePreviewCount))}
                      {remainingSamples > 0 && (
                        <Collapsible key={selectedEra.macro}>
                          <CollapsibleTrigger
                            render={<Button type="button" size="field" variant="outline" className="xuanshi-timeline-more mt-2" />}
                          >
                            展开其余 {remainingSamples} 条样本 <ChevronDown aria-hidden="true" />
                          </CollapsibleTrigger>
                          <CollapsibleContent>
                            {renderEventList(drill.slice(samplePreviewCount))}
                          </CollapsibleContent>
                        </Collapsible>
                      )}
                    </>
                  )}
                </div>
              </section>
            ) : (
              <Card className="p-4">
                <ResultFeedback compact empty="轻点上方朝代查看事件样本。" />
              </Card>
            )}
          </MotionContentSwap>
        </>
      ) : (
        <MotionContentSwap contentKey="overview" offsetY={6} className="flex flex-col gap-3">
          {overviewContent}
        </MotionContentSwap>
      )}
    </div>
  );
}
