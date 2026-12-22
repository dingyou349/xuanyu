import { Button as ShadcnButton } from "@/components/ui/button";
import { MotionDirectionalSwap } from "@/components/motion/MotionPrimitives";
import React, { memo } from "react";
import { VirtualListViewport } from "../components/shared/dataTable/VirtualListViewport";
import { armSharedMorphOrigin } from "../design/sharedElementMorph";
import type { UserProfile } from "../profile/profileManager";
import { convertEventToProfile, type XuanxueEventItem } from "./dataService";
import { collapseSoftBreaks, resolveChartDate } from "./xuanshiDate";
import { dynClass } from "./xuanshiDynClass";
import { splitEventList } from "./XuanShiEventDetail";
import { useXuanShiMobile } from "./XuanShiMobileShell";
import { XuanShiPagination } from "./XuanShiPagination";
import { XuanShiListSkeleton } from "./XuanShiSkeleton";

export const XuanShiEventsListSection = memo(function XuanShiEventsListSection({
  items,
  listKey,
  direction = 0,
  isUpdating = false,
  selectedEventId,
  density,
  loading,
  err,
  page,
  pages,
  onRetry,
  onOpenDetail,
  onGoPage,
  onPrefetchPage,
  onImportProfile,
  onChartLink,
}: {
  items: XuanxueEventItem[];
  listKey?: string;
  direction?: -1 | 0 | 1;
  isUpdating?: boolean;
  selectedEventId?: string;
  density: "compact" | "medium" | "spacious";
  loading: boolean;
  err: string;
  page: number;
  pages: number;
  onRetry: () => void;
  onOpenDetail: (id: string) => void;
  onGoPage: (p: number) => void;
  onPrefetchPage?: (p: number) => void;
  onImportProfile?: (profile: UserProfile, title?: string) => void;
  onChartLink?: (event: XuanxueEventItem, target: "astrochart" | "guolao" | "planetarium") => void;
}) {
  const { phone } = useXuanShiMobile();
  const renderPager = () => {
    if (pages <= 1) return null;
    if (phone) {
      return <XuanShiPagination label="玄学事件分页" page={page} pages={pages} onPage={onGoPage} />;
    }
    const from = Math.max(1, page - 2);
    const to = Math.min(pages, page + 2);
    const nums: number[] = [];
    for (let p = from; p <= to; p++) nums.push(p);
    return (
      <div className="xuanshi-evpager">
        {page > 1 ? (
          <ShadcnButton
            variant="pill"
            size="compact"
            motionPreset="press"
            type="button"
            className="xuanshi-chip is-ink rounded-full"
            onClick={() => onGoPage(1)}
          >
            « 首页
          </ShadcnButton>
        ) : null}
        {page > 1 ? (
          <ShadcnButton
            variant="pill"
            size="compact"
            motionPreset="press"
            type="button"
            className="xuanshi-chip is-ink rounded-full"
            onPointerEnter={() => onPrefetchPage?.(page - 1)}
            onFocus={() => onPrefetchPage?.(page - 1)}
            onClick={() => onGoPage(page - 1)}
          >
            ‹ 上一页
          </ShadcnButton>
        ) : null}
        {nums.map((p) => {
          const active = p === page;
          return (
            <ShadcnButton
              variant="pill"
              size="compact"
              motionPreset="press"
              type="button"
              key={p}
              className={`xuanshi-ios-chip xuanshi-chip relative isolate rounded-full ${
                active
                  ? "is-vermilion is-picked border-transparent bg-transparent text-xy-accent-contrast shadow-none aria-pressed:border-transparent aria-pressed:bg-transparent aria-pressed:font-medium hover:border-transparent hover:bg-transparent hover:text-xy-accent-contrast"
                  : "is-ink"
              }`}
              aria-label={`第 ${p} 页`}
              aria-current={active ? "page" : undefined}
              onPointerEnter={() => onPrefetchPage?.(p)}
              onFocus={() => onPrefetchPage?.(p)}
              onClick={() => onGoPage(p)}
            >
              {p}
            </ShadcnButton>
          );
        })}
        {page < pages ? (
          <ShadcnButton
            variant="pill"
            size="compact"
            motionPreset="press"
            type="button"
            className="xuanshi-chip is-ink rounded-full"
            onPointerEnter={() => onPrefetchPage?.(page + 1)}
            onFocus={() => onPrefetchPage?.(page + 1)}
            onClick={() => onGoPage(page + 1)}
          >
            下一页 ›
          </ShadcnButton>
        ) : null}
        {page < pages ? (
          <ShadcnButton
            variant="pill"
            size="compact"
            motionPreset="press"
            type="button"
            className="xuanshi-chip is-ink rounded-full"
            onClick={() => onGoPage(pages)}
          >
            末页 »
          </ShadcnButton>
        ) : null}
      </div>
    );
  };

  return (
    <>
      {loading ? (
        <XuanShiListSkeleton rows={6} label="检索事件中…" />
      ) : err ? (
        <div className="xuanshi-center" style={{ padding: "48px 0" }}>
          <div style={{ color: "var(--vermilion)", marginBottom: 8 }}>事件列表载入失败，请稍后重试</div>
          <ShadcnButton variant="ghost" size="compact" type="button" className="xuanshi-link" onClick={onRetry}>
            重试
          </ShadcnButton>
        </div>
      ) : (
        <MotionDirectionalSwap
          contentKey={listKey ?? String(page)}
          direction={direction}
          distance={18}
          feel="smooth"
          bleed
          singleLayer
          className={isUpdating ? "is-updating" : undefined}
        >
          {!items.length ? (
            <div className="xuanshi-center" style={{ padding: "48px 0", color: "var(--ink-muted)" }}>
              未找到符合条件的事件
            </div>
          ) : (
            <VirtualListViewport
              items={items}
              getItemKey={(e) => e.event_id}
              estimateSize={density === "compact" ? 96 : density === "spacious" ? 168 : 132}
              virtualizeThreshold={36}
              maxHeight="76vh"
              className={`xuanshi-evlist is-${density}`}
              renderItem={(e) => (
            <div
              className={`xy-ios-glass-card xuanshi-evrow${selectedEventId === e.event_id ? " is-selected" : ""}`}
              data-slot="glass-card"
              tabIndex={0}
              onClick={(ev) => {
                armSharedMorphOrigin(ev.currentTarget, ".xy-xs-split-detail");
                onOpenDetail(e.event_id);
              }}
              onKeyDown={(ev) => {
                if (ev.target === ev.currentTarget && (ev.key === "Enter" || ev.key === " ")) {
                  ev.preventDefault();
                  armSharedMorphOrigin(ev.currentTarget, ".xy-xs-split-detail");
                  onOpenDetail(e.event_id);
                }
              }}
            >
              <div className="xuanshi-evrow-chips">
                {e.dynasty ? (
                  <span className={`chip chip-dyn chip-dyn-${dynClass(e.dynasty)}`}>{e.dynasty}</span>
                ) : null}
                {e.history ? (
                  <span className="xuanshi-chip is-ink">
                    《{e.history}》{e.volume_no ? `卷${e.volume_no}` : ""}
                  </span>
                ) : null}
                {e.period ? <span className="xuanshi-chip">{e.period}</span> : null}
                {splitEventList(e.techniques)[0] ? (
                  <span className="xuanshi-chip is-jade">{splitEventList(e.techniques)[0]}</span>
                ) : null}
                {e.evidence === "高" ? <span className="xuanshi-chip is-gold">高证据</span> : null}
                <span className="xuanshi-evrow-id">{e.event_id}</span>
              </div>
              <div className="xuanshi-evrow-title">
                <span className="xuanshi-evrow-dot" aria-hidden="true" />
                <ShadcnButton
                  variant="ghost"
                  size="compact"
                  motionPreset="none"
                  type="button"
                  className="xuanshi-event-title-action h-auto p-0 text-left hover:border-transparent hover:bg-transparent"
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpenDetail(e.event_id);
                  }}
                >
                  {e.title || "—"}
                </ShadcnButton>
                {e.history ? (
                  <span className="xuanshi-evrow-src">
                    《{e.history}》{e.volume_no ? `卷${e.volume_no}` : ""}
                  </span>
                ) : null}
              </div>
              {e.modern_text || e.original_text ? (
                <p className={`xuanshi-evrow-sum${e.modern_text ? "" : " xuanyu-script-classic"}`}>
                  {e.modern_text
                    ? collapseSoftBreaks(e.modern_text).replace(/\*{1,2}([^*]+)\*{1,2}/g, "$1")
                    : `${(e.original_text || "").slice(0, 200)}…`}
                </p>
              ) : null}
              {resolveChartDate(e) ? (
                <div style={{ marginTop: 8, display: "flex", justifyContent: "flex-end" }}>
                  <ShadcnButton
                    variant="outline"
                    size="xs"
                    type="button"
                    className="xuanshi-btn"
                    onClick={(evBtn) => {
                      evBtn.stopPropagation();
                      if (onChartLink) {
                        onChartLink(e, "astrochart");
                        return;
                      }
                      const prof = convertEventToProfile(e);
                      if (prof && onImportProfile) onImportProfile(prof, `事件·${e.title}`);
                    }}
                  >
                    以此事件排盘 ↗
                  </ShadcnButton>
                </div>
              ) : null}
            </div>
          )}
        />
          )}
        </MotionDirectionalSwap>
      )}

      {renderPager()}
    </>
  );
});
