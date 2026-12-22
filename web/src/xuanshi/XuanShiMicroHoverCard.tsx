import { BottomSheet } from "@/components/ui/adaptive-dialog";
import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
import type { UserProfile } from "../profile/profileManager";
import {
  convertCelestialToProfile,
  type CelestialEventItem,
  type MicrochronologyEventItem,
} from "./dataService";
import {
  celestialCalendarLabel,
  celestialDateWithCalendar,
  collapseSoftBreaks,
  gregYearShort,
  resolveChartDate,
} from "./xuanshiDate";

import { CanvasDecadeHistogram } from "./charts/CanvasDecadeHistogram";

export function XuanShiMicroHistogram({
  byDecade,
  maxDec,
  decade,
  phone,
  onSelectDecade,
}: {
  byDecade: Array<[number, number]>;
  maxDec: number;
  decade: number | null;
  phone: boolean;
  onSelectDecade: (next: number | null) => void;
}) {
  return (
    <div className="xuanshi-cel-panel xuanshi-micro-chart-card">
      {!phone && (
        <div className="xuanshi-micro-chart-head">
          <div className="xuanshi-stat-label text-left">
            十年期事件密度{decade != null ? `（已选 ${gregYearShort(decade)} 年代）` : ""}
          </div>
          <span className="xuanshi-ev-trad-note">对数比例 · 点柱筛选年代</span>
        </div>
      )}
      <CanvasDecadeHistogram
        items={byDecade}
        maxCount={maxDec}
        selectedDecade={decade}
        height={phone ? 124 : 158}
        barStep={18}
        barWidth={11}
        tickStep={100}
        ariaLabel="十年期事件密度直方图"
        onSelectDecade={(decVal) => onSelectDecade(decade === decVal ? null : decVal)}
      />
    </div>
  );
}

export function XuanShiMicroMobileSheet({
  hover,
  onClose,
  onOpenCelestial,
  onImportProfile,
}: {
  hover: MicrochronologyEventItem;
  onClose: () => void;
  onOpenCelestial?: (eventId: string) => void;
  onImportProfile?: (profile: UserProfile, title?: string) => void;
}) {
  return (
    <BottomSheet open title={hover.omen || hover.date_phrase || "天象记录"} onClose={onClose}>
      <div className="flex flex-col gap-3 px-4 pb-5 text-sm">
        <div className="text-xs text-xy-text-muted">
          {hover.date_phrase || "—"}
          {hover.modern_date_disp ? ` · ${celestialDateWithCalendar(hover, { prefix: true })}` : ""}
          {hover.history ? ` · 《${hover.history}》` : ""}
        </div>
        {hover.original && <p className="m-0 rounded-lg bg-xy-surface-sunken p-3 font-serif leading-7 xuanyu-script-classic">{collapseSoftBreaks(hover.original)}</p>}
        {hover.interpretation && <p className="m-0 leading-6 text-xy-text-secondary">{collapseSoftBreaks(hover.interpretation)}</p>}
        <div className="flex flex-wrap gap-2">
          {hover.event_id && onOpenCelestial && (
            <ShadcnButton type="button" size="sm" motionPreset="press" className="min-h-10 flex-1 rounded-full" onClick={() => { const id = String(hover.event_id); onClose(); onOpenCelestial(id); }}>
              查看星象大典详情
            </ShadcnButton>
          )}
          {onImportProfile && resolveChartDate(hover) && (
            <ShadcnButton type="button" size="sm" variant="outline" motionPreset="press" className="min-h-10 flex-1 rounded-full" onClick={() => {
              const prof = convertCelestialToProfile(hover as unknown as CelestialEventItem);
              if (prof) { onClose(); onImportProfile(prof, `天象·${hover.date_phrase || hover.omen || ""}`); }
            }}>
              以此天象排盘
            </ShadcnButton>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}

const ROW_MEMO_EQUAL = (
  a: { event: MicrochronologyEventItem },
  b: { event: MicrochronologyEventItem },
) => a.event === b.event;

export const XuanShiMicroEventRow = React.memo(function XuanShiMicroEventRow({
  event: e,
  onShowHover,
  onToggleHover,
  onHideHover,
  onOpenCelestial,
  onImportProfile,
}: {
  event: MicrochronologyEventItem;
  onShowHover: (evt: React.MouseEvent | React.FocusEvent, item: MicrochronologyEventItem) => void;
  onToggleHover: (evt: React.MouseEvent, item: MicrochronologyEventItem) => void;
  onHideHover: () => void;
  onOpenCelestial?: (eventId: string) => void;
  onImportProfile?: (profile: UserProfile, title?: string) => void;
}) {
  const showChartBtn = Boolean(onImportProfile && resolveChartDate(e));
  const showDetailBtn = Boolean(e.event_id && onOpenCelestial);
  const formattedInterp = e.interpretation ? e.interpretation.replace(/;\s*/g, " · ") : "";
  return (
    <div
      className="xy-ios-glass-card xuanshi-evrow"
      data-slot="glass-card"
      data-touch-tooltip-trigger="true"
      onMouseEnter={(ev) => onShowHover(ev, e)}
      onClick={(ev) => onToggleHover(ev, e)}
      tabIndex={0}
      onFocus={(ev) => onShowHover(ev, e)}
      onBlur={onHideHover}
      onKeyDown={(ev) => {
        if (ev.key === "Escape") onHideHover();
      }}
      onMouseLeave={onHideHover}
    >
      <div className="xuanshi-evrow-chips">
        {e.year != null ? (
          <span className="xuanshi-chip is-vermilion tabular-nums">
            公元 {e.year}
          </span>
        ) : null}
        {e.modern_date_disp ? (
          <span
            className="xuanshi-chip is-gold"
            title={
              celestialCalendarLabel(e) === "儒略历"
                ? "史料所载儒略历日期(1582-10-15 改历之前);带儒略日的条目才是格里历"
                : undefined
            }
          >
            {celestialDateWithCalendar(e)}
          </span>
        ) : e.era ? (
          <span className="xuanshi-chip is-gold">{e.era}</span>
        ) : null}
        {e.omen ? <span className="xuanshi-chip is-jade">{e.omen}</span> : null}
        {e.history ? (
          <span className="xuanshi-chip is-ink">
            《{e.history}》{e.volume_no ? `卷${e.volume_no}` : ""}
          </span>
        ) : null}
      </div>

      <div className="xuanshi-evrow-title whitespace-normal">
        {e.date_phrase || e.title || "—"}
      </div>

      {e.original ? (
        <p className="xuanshi-evrow-sum xuanyu-script-classic my-1">
          {collapseSoftBreaks(e.original)}
        </p>
      ) : null}

      {formattedInterp ? <p className="xuanshi-micro-interp">→ {formattedInterp}</p> : null}

      {(showDetailBtn || showChartBtn) ? (
        <div className="xuanshi-micro-row-foot">
          {showDetailBtn ? (
            <ShadcnButton
              variant="ghost"
              size="xs"
              motionPreset="press"
              type="button"
              data-xuanshi-action
              className="xuanshi-link h-auto rounded-full px-1.5 py-0.5 text-xs hover:border-transparent hover:bg-xy-accent-soft"
              onClick={(evt) => {
                evt.stopPropagation();
                onOpenCelestial!(String(e.event_id));
              }}
            >
              查看天象详情 →
            </ShadcnButton>
          ) : <span />}

          {showChartBtn ? (
            <ShadcnButton
              variant="outline"
              size="xs"
              motionPreset="press"
              type="button"
              className="h-7 rounded-full px-3 text-xs"
              onClick={(evt) => {
                evt.stopPropagation();
                const prof = convertCelestialToProfile(e as unknown as CelestialEventItem);
                if (prof) onImportProfile!(prof, `天象·${e.omen || e.title}`);
              }}
            >
              以此天象排盘 ↗
            </ShadcnButton>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}, ROW_MEMO_EQUAL);

export function XuanShiMicroHoverCard({
  hover,
  hoverPos,
  hoverRef,
}: {
  hover: MicrochronologyEventItem;
  hoverPos: { left: number; top: number };
  hoverRef: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      ref={hoverRef}
      role="tooltip"
      className="xuanshi-micro-hover"
      style={{
        position: "fixed",
        left: hoverPos.left,
        top: hoverPos.top,
        zIndex: "var(--xy-z-tooltip)",
      }}
    >
      {hover.omen ? (
        <span className="xuanshi-chip is-jade" style={{ marginBottom: 8, display: "inline-block" }}>
          {hover.omen}
        </span>
      ) : null}
      <div className="xuanshi-mh-field">
        <div className="k">日期</div>
        <div className="v">
          {hover.date_phrase || "—"}
          {hover.modern_date_disp ? ` · ${celestialDateWithCalendar(hover, { prefix: true })}` : ""}
        </div>
      </div>
      {hover.original ? (
        <div className="xuanshi-mh-field">
          <div className="k">原文</div>
          <div className="v xuanyu-script-classic" style={{ fontFamily: "var(--xs-serif)" }}>
            {collapseSoftBreaks(hover.original)}
          </div>
        </div>
      ) : null}
      {hover.interpretation ? (
        <div className="xuanshi-mh-field">
          <div className="k">白话译文</div>
          <div className="v xuanshi-mh-modern">{collapseSoftBreaks(hover.interpretation)}</div>
        </div>
      ) : null}
      <div className="xuanshi-mh-meta">
        {hover.history ? `来源 《${hover.history}》` : ""}
        {hover.event_id ? `${hover.history ? " · " : ""}事件ID ${hover.event_id}` : ""}
      </div>
    </div>
  );
}
