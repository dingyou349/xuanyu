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
  resolveChartDate,
} from "./xuanshiDate";

export function XuanShiMicroEventRow({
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
  return (
    <div
      className="xuanshi-evrow"
      data-touch-tooltip-trigger="true"
      style={{ cursor: "help" }}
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
          <span className="xuanshi-chip is-vermilion" style={{ fontVariantNumeric: "tabular-nums" }}>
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

      <div className="xuanshi-evrow-title" style={{ whiteSpace: "normal" }}>
        {e.date_phrase || e.title || "—"}
      </div>

      {e.original ? (
        <p className="xuanshi-evrow-sum xuanyu-script-classic" style={{ fontFamily: "var(--xs-serif)", margin: "4px 0" }}>
          {collapseSoftBreaks(e.original)}
        </p>
      ) : null}

      {e.interpretation ? <p className="xuanshi-micro-interp">→ {e.interpretation}</p> : null}

      {e.event_id && onOpenCelestial ? (
        <div style={{ marginTop: 4 }}>
          <ShadcnButton
            unstyled
            type="button"
            data-xuanshi-action
            className="xuanshi-link"
            style={{ cursor: "pointer", fontSize: 11 }}
            onClick={(evt) => {
              evt.stopPropagation();
              onOpenCelestial(String(e.event_id));
            }}
          >
            查看天象详情 →
          </ShadcnButton>
        </div>
      ) : null}

      {onImportProfile && resolveChartDate(e) ? (
        <div style={{ marginTop: 6, display: "flex", justifyContent: "flex-end" }}>
          <ShadcnButton
            unstyled
            type="button"
            className="xuanshi-btn is-primary"
            style={{ fontSize: 11, padding: "2px 8px" }}
            onClick={(evt) => {
              evt.stopPropagation();
              const prof = convertCelestialToProfile(e as unknown as CelestialEventItem);
              if (prof) onImportProfile(prof, `天象·${e.omen || e.title}`);
            }}
          >
            以此天象排盘 ↗
          </ShadcnButton>
        </div>
      ) : null}
    </div>
  );
}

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
