import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
import type { UserProfile } from "../profile/profileManager";
import { convertEventToProfile, type XuanxueEventItem } from "./dataService";
import { collapseSoftBreaks, resolveChartDate } from "./xuanshiDate";
import { dynClass } from "./xuanshiDynClass";
import { splitEventList } from "./XuanShiEventDetail";

export function XuanShiEventsListSection({
  items,
  density,
  loading,
  err,
  page,
  pages,
  onRetry,
  onOpenDetail,
  onGoPage,
  onImportProfile,
  onChartLink,
}: {
  items: XuanxueEventItem[];
  density: "compact" | "medium" | "spacious";
  loading: boolean;
  err: string;
  page: number;
  pages: number;
  onRetry: () => void;
  onOpenDetail: (id: string) => void;
  onGoPage: (p: number) => void;
  onImportProfile?: (profile: UserProfile, title?: string) => void;
  onChartLink?: (event: XuanxueEventItem, target: "astrochart" | "guolao" | "planetarium") => void;
}) {
  const renderPager = () => {
    if (pages <= 1) return null;
    const from = Math.max(1, page - 2);
    const to = Math.min(pages, page + 2);
    const nums: number[] = [];
    for (let p = from; p <= to; p++) nums.push(p);
    return (
      <div className="xuanshi-evpager">
        {page > 1 ? (
          <ShadcnButton variant="pill" size="compact" type="button" className="xuanshi-chip is-ink" onClick={() => onGoPage(1)}>
            « 首页
          </ShadcnButton>
        ) : null}
        {page > 1 ? (
          <ShadcnButton variant="pill" size="compact" type="button" className="xuanshi-chip is-ink" onClick={() => onGoPage(page - 1)}>
            ‹ 上一页
          </ShadcnButton>
        ) : null}
        {nums.map((p) => (
          <ShadcnButton
            variant={p === page ? "default" : "pill"}
            size="compact"
            type="button"
            key={p}
            className={`xuanshi-chip ${p === page ? "is-vermilion" : "is-ink"}`}
            aria-label={`第 ${p} 页`}
            aria-current={p === page ? "page" : undefined}
            onClick={() => onGoPage(p)}
          >
            {p}
          </ShadcnButton>
        ))}
        {page < pages ? (
          <ShadcnButton variant="pill" size="compact" type="button" className="xuanshi-chip is-ink" onClick={() => onGoPage(page + 1)}>
            下一页 ›
          </ShadcnButton>
        ) : null}
        {page < pages ? (
          <ShadcnButton variant="pill" size="compact" type="button" className="xuanshi-chip is-ink" onClick={() => onGoPage(pages)}>
            末页 »
          </ShadcnButton>
        ) : null}
      </div>
    );
  };

  return (
    <>
      {loading ? (
        <div className="xuanshi-center" style={{ padding: "48px 0" }}>
          <span style={{ color: "var(--ink-muted)", fontSize: 14 }}>检索事件中…</span>
        </div>
      ) : err ? (
        <div className="xuanshi-center" style={{ padding: "48px 0" }}>
          <div style={{ color: "var(--vermilion)", marginBottom: 8 }}>事件列表载入失败，请稍后重试</div>
          <ShadcnButton variant="ghost" size="compact" type="button" className="xuanshi-link" onClick={onRetry}>
            重试
          </ShadcnButton>
        </div>
      ) : !items.length ? (
        <div className="xuanshi-center" style={{ padding: "48px 0", color: "var(--ink-muted)" }}>
          未找到符合条件的事件
        </div>
      ) : (
        <div className={`xuanshi-evlist is-${density}`}>
          {items.map((e) => (
            <div
              className="xuanshi-evrow"
              key={e.event_id}
              tabIndex={0}
              onClick={() => onOpenDetail(e.event_id)}
              onKeyDown={(ev) => {
                if (ev.target === ev.currentTarget && (ev.key === "Enter" || ev.key === " ")) {
                  ev.preventDefault();
                  onOpenDetail(e.event_id);
                }
              }}
            >
              <div className="xuanshi-evrow-chips">
                {e.dynasty ? <span className={`chip chip-dyn chip-dyn-${dynClass(e.dynasty)}`}>{e.dynasty}</span> : null}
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
                  type="button"
                  className="xuanshi-event-title-action h-auto p-0 text-left"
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
                  {e.modern_text ? collapseSoftBreaks(e.modern_text) : `${(e.original_text || "").slice(0, 200)}…`}
                </p>
              ) : null}
              {resolveChartDate(e) ? (
                <div style={{ marginTop: 8, display: "flex", justifyContent: "flex-end" }}>
                  <ShadcnButton
                    variant="default"
                    size="compact"
                    type="button"
                    className="xuanshi-btn is-primary"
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
          ))}
        </div>
      )}

      {renderPager()}
    </>
  );
}
