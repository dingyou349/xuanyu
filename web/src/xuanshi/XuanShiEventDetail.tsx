import { navigateAppPath } from "../routes/router";
import { MotionContentSwap } from "@/components/motion/MotionPrimitives";
import { Button as ShadcnButton } from "@/components/ui/button";
import { SafeHtml } from "@/components/shared/SafeHtml";
import { BookOpen, Sparkles } from "lucide-react";
import React from "react";
import { findCanonsForTechniqueText } from "../dianshi/data/dianshiBridge";
import { requestOpenDianjiAt } from "../verify/verifyNav";
import type { UserProfile } from "../profile/profileManager";
import { convertEventToProfile, type XuanxueEventItem, type XuanxueEventRef } from "./dataService";
import { renderMarkdown } from "./xuanshiMarkdown";
import { chartDateExactLabel, collapseSoftBreaks, resolveChartDate } from "./xuanshiDate";
import { useXuanShiMobile, XuanShiMobileActionDock, XuanShiMobileBackBar } from "./XuanShiMobileShell";
import { XuanShiDetailSkeleton } from "./XuanShiSkeleton";
import XuanShiStar from "./XuanShiStar";

export type EventDetailRecord = Partial<XuanxueEventItem> & {
  event_id: string;
  _err?: string;
};

// 白话与原文字符集重合度 >0.85 视为近乎相同 → 隐藏白话免冗余
export function nearSameEventText(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const sa = new Set(a);
  const sb = new Set(b);
  let inter = 0;
  sa.forEach((c) => { if (sb.has(c)) inter++; });
  return inter / Math.max(sa.size, sb.size, 1) > 0.85;
}

export function splitEventList(s?: string | null): string[] {
  if (!s) return [];
  return `${s}`.split(/[;,、，]\s*/).map((x) => x.trim()).filter(Boolean);
}

export interface XuanShiEventDetailProps {
  detail: EventDetailRecord;
  loading: boolean;
  onClose: () => void;
  onBackToList: (patch?: { tradition?: string; dynasty?: string; history?: string }) => void;
  onOpenDetail: (id: string) => void;
  onImportProfile?: (profile: UserProfile, title?: string) => void;
  onChartLink?: (event: XuanxueEventItem, target: "astrochart" | "guolao" | "planetarium") => void;
  onOpenBook?: (bookId: string) => void;
  onAskAi?: (label: string, prompt: string) => void;
}

export function XuanShiEventDetail({
  detail: d,
  loading,
  onClose,
  onBackToList,
  onOpenDetail,
  onImportProfile,
  onChartLink,
  onOpenBook,
  onAskAi,
}: XuanShiEventDetailProps) {
  const { phone } = useXuanShiMobile();
  if (loading || !d.title) {
    if (!d._err) return <XuanShiDetailSkeleton label="载入事件…" />;
  }
  if (d._err) {
    return (
      <div className="xuanshi-center" style={{ padding: "48px 0" }}>
        <div style={{ color: "var(--vermilion)", marginBottom: 12 }}>事件详情载入失败，请稍后重试</div>
        <ShadcnButton variant="ghost" size="compact" type="button" className="xuanshi-link" onClick={onClose}>
          ← 返回列表
        </ShadcnButton>
      </div>
    );
  }

  const eventObj = d as XuanxueEventItem;
  const isYezai = d.tradition === "野载";
  const techs = splitEventList(d.techniques);
  const sameDyn = d.same_dyn || [];
  const sameHist = d.same_hist || [];

  const fieldBox = (label: string, val: string | undefined, variant: string, isMd: boolean) =>
    val ? (
      <div className={`xuanshi-field is-${variant}`}>
        <div className="xuanshi-field-label">{label}</div>
        {isMd ? (
          <SafeHtml className="xuanshi-field-body" html={renderMarkdown(collapseSoftBreaks(val))} />
        ) : (
          <div
            className={`xuanshi-field-body${variant === "original" ? " xuanyu-script-classic" : ""}`}
            style={{ whiteSpace: "pre-line", fontFamily: "var(--xs-serif)" }}
          >
            {val}
          </div>
        )}
      </div>
    ) : null;

  const relList = (title: string, arr: XuanxueEventRef[]) =>
    arr.length ? (
      <div style={{ flex: "1 1 240px", minWidth: 0 }}>
        <h3 className="xuanshi-display is-h2" style={{ fontSize: 15, marginBottom: 8 }}>
          {title}
        </h3>
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {arr.map((r) => (
            <li key={r.event_id} style={{ marginBottom: 6 }}>
              <ShadcnButton
                variant="ghost"
                size="compact"
                type="button"
                className="xuanshi-link h-auto p-0 text-left"
                style={{ fontSize: 13, lineHeight: 1.45 }}
                onClick={() => onOpenDetail(r.event_id)}
              >
                {r.title || r.event_id}
              </ShadcnButton>
              {r.history ? (
                <div className="xuanshi-stat-sub" style={{ fontSize: 11 }}>
                  《{r.history}》{r.volume_no ? `卷${r.volume_no}` : ""}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  const rd = resolveChartDate(d);

  const openChartTarget = (target: "astrochart" | "guolao" | "planetarium", prefix: string) => {
    if (onChartLink) {
      onChartLink(eventObj, target);
    } else {
      const prof = convertEventToProfile(eventObj);
      if (prof && onImportProfile) onImportProfile(prof, `${prefix}·${d.title}`);
    }
  };

  const starNode = (
    <XuanShiStar
      item={{
        kind: "event",
        ref: d.event_id,
        title: d.title || d.event_id,
        subtitle: d.dynasty || "",
      }}
    />
  );

  return (
    <MotionContentSwap contentKey={d.event_id} offsetY={5} className="xuanshi-event-detail-root">
      {phone ? (
        <XuanShiMobileBackBar backLabel="返回" title={d.title || "事件详情"} onBack={onClose} action={starNode} />
      ) : (
        <div className="xuanshi-ev-detail-topbar">
          <div className="xuanshi-crumbs mb-0">
            <ShadcnButton variant="ghost" size="compact" motionPreset="press" type="button" className="xuanshi-crumb h-auto p-0" onClick={() => onBackToList()}>
              玄学万象
            </ShadcnButton>
            <span className="xuanshi-crumb-sep">/</span>
            <ShadcnButton variant="ghost" size="compact" motionPreset="press" type="button" className="xuanshi-crumb h-auto p-0" onClick={() => onBackToList({ tradition: d.tradition || "" })}>
              {d.tradition || "正史"}
            </ShadcnButton>
            {d.dynasty ? (
              <>
                <span className="xuanshi-crumb-sep">/</span>
                <ShadcnButton
                  variant="ghost"
                  size="compact"
                  motionPreset="press"
                  type="button"
                  className="xuanshi-crumb h-auto p-0"
                  onClick={() => onBackToList({ tradition: d.tradition || "", dynasty: d.dynasty })}
                >
                  {d.dynasty}
                </ShadcnButton>
              </>
            ) : null}
            {d.history ? (
              <>
                <span className="xuanshi-crumb-sep">/</span>
                <span style={{ color: "var(--ink-soft)" }}>《{d.history}》</span>
              </>
            ) : null}
          </div>
          <ShadcnButton variant="ghost" size="xs" motionPreset="press" type="button" className="xuanshi-link h-auto rounded-full px-2 py-1" onClick={onClose}>
            ← 返回列表
          </ShadcnButton>
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
        <span className={`xuanshi-chip ${isYezai ? "is-vermilion" : "is-gold"}`}>{d.tradition || "正史"}</span>
        {d.dynasty ? <span className="xuanshi-chip is-ink">{d.dynasty}</span> : null}
        {d.history ? (
          <span className="xuanshi-chip is-ink">
            《{d.history}》{d.volume_no ? `卷${d.volume_no}` : ""}
          </span>
        ) : null}
        {d.period ? <span className="xuanshi-chip">{d.period}</span> : null}
        {techs.slice(0, 3).map((t) => (
          <span className="xuanshi-chip is-jade" key={t}>{t}</span>
        ))}
        {d.evidence === "高" ? (
          <span className="xuanshi-chip is-gold">高证据</span>
        ) : d.evidence ? (
          <span className="xuanshi-chip">证据 {d.evidence}</span>
        ) : null}
      </div>

      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <h2 className="xuanshi-display is-h2" style={{ marginTop: 2 }}>{d.title}</h2>
        {!phone && starNode}
      </div>

      {d.citation ? (
        <div className="xuanshi-stat-sub" style={{ marginTop: 6, fontFamily: "var(--xs-serif)", fontSize: 13 }}>
          出处：{d.citation}
        </div>
      ) : null}

      {isYezai && d.reliability_note ? (
        <div style={{ marginTop: 10, fontSize: 12.5, lineHeight: 1.7, color: "var(--ink-muted)" }}>
          <span style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--vermilion)", marginRight: 6 }}>
            史源
          </span>
          {d.reliability_note}
        </div>
      ) : null}

      <div className="xuanshi-detail-grid" style={{ marginTop: 18 }}>
        <div style={{ minWidth: 0 }}>
          {fieldBox("原文", d.original_text, "original", false)}
          {nearSameEventText(d.modern_text, d.original_text) ? null : fieldBox("白话译文", d.modern_text, "modern", true)}

          {d.dianjing || d.mifa ? (
            <div className="xuanshi-hook-card">
              {d.dianjing ? (
                <div className="xuanshi-hook-row">
                  <span className="xuanshi-hook-tag is-dianjing">点睛</span>
                  <SafeHtml as="span" className="xuanshi-hook-text" html={renderMarkdown(collapseSoftBreaks(d.dianjing))} />
                </div>
              ) : null}
              {d.mifa ? (
                <div className="xuanshi-hook-row">
                  <span className="xuanshi-hook-tag is-mifa">秘法</span>
                  <SafeHtml as="span" className="xuanshi-hook-text" html={renderMarkdown(collapseSoftBreaks(d.mifa))} />
                </div>
              ) : null}
            </div>
          ) : null}

          {fieldBox("解读", d.reading, "reading", true)}

          {d.trigger || d.procedure || d.outcome ? (
            <div style={{ marginBottom: 18 }}>
              <div className="xuanshi-field-label" style={{ color: "var(--ink-muted)", marginBottom: 8 }}>事件脉络</div>
              <div className="xuanshi-flow">
                {d.trigger ? (
                  <div className="xuanshi-flow-step is-trigger">
                    <div className="xuanshi-flow-label">起因</div>
                    <div className="xuanshi-flow-text">{d.trigger}</div>
                  </div>
                ) : null}
                {d.procedure ? (
                  <div className="xuanshi-flow-step is-procedure">
                    <div className="xuanshi-flow-label">过程</div>
                    <div className="xuanshi-flow-text">{d.procedure}</div>
                  </div>
                ) : null}
                {d.outcome ? (
                  <div className="xuanshi-flow-step is-outcome">
                    <div className="xuanshi-flow-label">应验</div>
                    <div className="xuanshi-flow-text">{d.outcome}</div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {d.version_risk ? (
            <details style={{ marginBottom: 16 }}>
              <summary style={{ fontSize: 13, color: "var(--ink-muted)", cursor: "pointer" }}>版本风险与异文</summary>
              <div style={{ marginTop: 6, fontSize: 13.5, lineHeight: 1.75, color: "var(--ink-soft)", fontFamily: "var(--xs-serif)" }}>
                {d.version_risk}
              </div>
            </details>
          ) : null}

          {rd ? (
            <div className="xuanshi-detail-quiet-tray">
              <div className="xuanshi-detail-quiet-note">
                {rd.exact
                  ? chartDateExactLabel(rd)
                  : `此事${d.period ? `「${d.period}」` : ""}——按 ${rd.disp} 起盘 · 地点按朝代都城近似`}
              </div>
              <div className="xuanshi-detail-quiet-actions">
                <ShadcnButton variant="outline" size="xs" type="button" className="xuanshi-btn" onClick={() => openChartTarget("astrochart", "事件")}>
                  排此时 · 占星盘
                </ShadcnButton>
                <ShadcnButton variant="outline" size="xs" type="button" className="xuanshi-btn" onClick={() => openChartTarget("guolao", "七政")}>
                  排此时 · 七政四余
                </ShadcnButton>
                <ShadcnButton variant="outline" size="xs" type="button" className="xuanshi-btn" onClick={() => openChartTarget("planetarium", "天文馆")}>
                  此时此地 · 天文馆
                </ShadcnButton>
                {onAskAi && (
                  <ShadcnButton
                    variant="ghost"
                    size="xs"
                    type="button"
                    className="xuanshi-btn"
                    onClick={() =>
                      onAskAi(
                        `史事考据 · ${d.title}`,
                        `请用白话为我解读以下历史术数事件背后的推演逻辑、时代背景与对应典籍脉络：\n\n【标题】${d.title}（${d.dynasty || ""} · ${d.history || ""}）\n【内容】${d.modern_text || d.original_text || ""}`,
                      )
                    }
                  >
                    <Sparkles className="size-3.5" aria-hidden="true" />
                    <span>问灵枢考据</span>
                  </ShadcnButton>
                )}
              </div>
            </div>
          ) : onChartLink || onImportProfile ? (
            <div className="xuanshi-hint">这条事件缺少可用于排盘的日期。</div>
          ) : null}

          {(() => {
            const relatedCanons = findCanonsForTechniqueText(
              [d.techniques, d.title, d.modern_text].filter(Boolean).join(" "),
              3,
            ).filter((c) => Boolean(c.dianjiBookId));
            if (relatedCanons.length === 0) return null;
            return (
              <div className="xy-dianshi-linked-strip">
                <div className="text-xs font-semibold text-xy-accent">关联传世原典 · 对照研读</div>
                <div className="flex flex-wrap gap-2">
                  {relatedCanons.map((c) => (
                    <ShadcnButton
                      key={c.id}
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        if (onOpenBook && c.dianjiBookId) onOpenBook(c.dianjiBookId);
                        else if (c.dianjiBookId) {
                          requestOpenDianjiAt({ bookId: c.dianjiBookId, chapter: 0 });
                          navigateAppPath("/dianji");
                        }
                      }}
                    >
                      <BookOpen className="size-3" aria-hidden="true" />
                      <span>翻开《{c.title}》</span>
                    </ShadcnButton>
                  ))}
                </div>
              </div>
            );
          })()}

          {sameDyn.length > 0 || sameHist.length > 0 ? (
            <div style={{ marginTop: 18, paddingTop: 16, borderTop: "1px solid var(--line)", display: "flex", flexWrap: "wrap", gap: 24 }}>
              {relList(`同朝代 · ${d.dynasty || ""}`, sameDyn)}
              {relList(`《${d.history || ""}》同史`, sameHist)}
            </div>
          ) : null}
        </div>

        <aside style={{ minWidth: 0 }}>
          {d.operators || d.targets ? (
            <div className="xuanshi-meta-card" style={{ marginTop: 12 }}>
              {d.operators ? (
                <div style={{ marginBottom: d.targets ? 10 : 0 }}>
                  <div className="xuanshi-meta-label">施术者</div>
                  <div style={{ fontSize: 13.5, color: "var(--ink)", fontFamily: "var(--xs-serif)" }}>{d.operators}</div>
                </div>
              ) : null}
              {d.targets ? (
                <div>
                  <div className="xuanshi-meta-label">求问者 / 受影响者</div>
                  <div style={{ fontSize: 13, color: "var(--ink-soft)" }}>{d.targets}</div>
                </div>
              ) : null}
            </div>
          ) : null}
          {techs.length > 0 ? (
            <div className="xuanshi-meta-card">
              <div className="xuanshi-meta-label">术类</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                {techs.map((t) => (
                  <span className="xuanshi-chip is-jade" key={t}>{t}</span>
                ))}
              </div>
            </div>
          ) : null}
          <div className="xuanshi-meta-card">
            <div className="xuanshi-meta-label">元信息</div>
            {d.event_id ? (
              <div className="xuanshi-meta-row">
                <span className="k">事件 ID</span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{d.event_id}</span>
              </div>
            ) : null}
            {d.history ? <div className="xuanshi-meta-row"><span className="k">史书</span>《{d.history}》</div> : null}
            {d.volume_no ? <div className="xuanshi-meta-row"><span className="k">卷次</span>{d.volume_no}</div> : null}
            {d.region ? <div className="xuanshi-meta-row"><span className="k">地域</span>{d.region}</div> : null}
            {d.evidence ? <div className="xuanshi-meta-row"><span className="k">证据强度</span>{d.evidence}</div> : null}
            {d.cross_ref ? <div className="xuanshi-meta-row"><span className="k">互见</span>{d.cross_ref}</div> : null}
          </div>
        </aside>
      </div>
      {phone && (rd || onAskAi) && (
        <XuanShiMobileActionDock ariaLabel="事件排盘与考据操作">
          {rd && <ShadcnButton variant="default" size="sm" type="button" onClick={() => openChartTarget("astrochart", "事件")}>占星排盘</ShadcnButton>}
          {rd && <ShadcnButton variant="outline" size="sm" type="button" onClick={() => openChartTarget("guolao", "七政")}>七政四余</ShadcnButton>}
          {onAskAi && (
            <ShadcnButton variant={rd ? "outline" : "default"} size="sm" type="button"
              onClick={() => onAskAi(`史事考据 · ${d.title}`, `请用白话为我解读以下历史术数事件背后的推演逻辑、时代背景与对应典籍脉络：\n\n【标题】${d.title}（${d.dynasty || ""} · ${d.history || ""}）\n【内容】${d.modern_text || d.original_text || ""}`)}>
              <Sparkles className="size-3.5" aria-hidden="true" /><span>问灵枢考据</span>
            </ShadcnButton>
          )}
        </XuanShiMobileActionDock>
      )}
    </MotionContentSwap>
  );
}
