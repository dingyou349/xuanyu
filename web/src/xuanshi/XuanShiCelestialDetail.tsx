import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { ResultFeedback } from "@/components/ui/feedback";
import { SafeHtml } from "@/components/shared/SafeHtml";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MotionContentSwap } from "@/components/motion/MotionPrimitives";
import { ArrowLeft, ChevronRight } from "lucide-react";
import React from "react";
import type { UserProfile } from "../profile/profileManager";
import { convertCelestialToProfile, type CelestialEventItem } from "./dataService";
import {
  celestialCalendarLabel,
  celestialDateWithCalendar,
  chartDateExactLabel,
  collapseSoftBreaks,
  gregYearShort,
  resolveChartDate,
} from "./xuanshiDate";
import { renderMarkdown } from "./xuanshiMarkdown";
import { useXuanShiMobile, XuanShiMobileActionDock, XuanShiMobileBackBar } from "./XuanShiMobileShell";
import XuanShiStar from "./XuanShiStar";

export type CelestialRecord = CelestialEventItem & { source_label?: string; routing_theme?: string };
export type CelestialChartTarget = "astrochart" | "guolao" | "planetarium";

export function celBookmarkItem(e: CelestialRecord) {
  return {
    kind: "celestial",
    ref: e.event_id,
    title: e.date_phrase || (e.original || "").slice(0, 16) || e.event_id,
    subtitle: [e.omen, e.dynasty].filter(Boolean).join(" · "),
  };
}

// 白话与原文字符集重合 >0.85 视为近乎相同(硬古文白话≈原文)→ 隐藏白话免冗余
export function nearSame(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const sa = new Set(a);
  const sb = new Set(b);
  let inter = 0;
  sa.forEach((c) => {
    if (sb.has(c)) inter++;
  });
  return inter / Math.max(sa.size, sb.size, 1) > 0.85;
}

export function CelestialEntry({
  event,
  onOpen,
  bookmark,
  onPreview,
  onPreviewEnd,
}: {
  event: CelestialRecord;
  onOpen: (event: CelestialRecord) => void;
  bookmark?: boolean;
  onPreview?: (anchor: Element, event: CelestialRecord) => void;
  onPreviewEnd?: () => void;
}) {
  const date =
    celestialDateWithCalendar(event) ||
    (event.year != null ? gregYearShort(event.year) + " 年" : event.date_phrase || "日期未详");
  return (
    <li>
      <Card
        as="article"
        data-slot="glass-card"
        className="xy-ios-glass-card xuanshi-cel-entry grid grid-cols-[minmax(0,1fr)_auto] items-start gap-1.5 p-2"
        variant="default"
      >
        <Button
          type="button"
          size="field"
          variant="ghost"
          motionPreset="none"
          className="xuanshi-cel-entry-open grid h-auto w-full items-start justify-items-start text-start whitespace-normal hover:border-transparent hover:bg-transparent"
          data-celestial-entry={event.event_id}
          onPointerEnter={(pointer) => {
            if (pointer.pointerType === "mouse") onPreview?.(pointer.currentTarget, event);
          }}
          onPointerLeave={onPreviewEnd}
          onFocus={(focus) => {
            if (focus.currentTarget.matches(":focus-visible")) onPreview?.(focus.currentTarget, event);
          }}
          onBlur={onPreviewEnd}
          onKeyDown={(key) => {
            if (key.key === "Escape") onPreviewEnd?.();
          }}
          onClick={() => onOpen(event)}
        >
          <span className="xuanshi-cel-entry-date">
            {date} <ChevronRight aria-hidden="true" />
          </span>
          <span className="xuanshi-cel-meta">
            {event.omen && <span className="xuanshi-chip is-vermilion">{event.omen}</span>}
            {event.dynasty && <span>{event.dynasty}</span>}
            {event.history && <span>《{event.history}》</span>}
          </span>
          <span className={`xuanshi-cel-entry-excerpt${event.original ? " xuanyu-script-classic" : ""}`}>
            {collapseSoftBreaks(event.original || event.interpretation || event.date_phrase || event.event_id)}
          </span>
        </Button>
        {bookmark && <XuanShiStar item={celBookmarkItem(event)} />}
      </Card>
    </li>
  );
}

export function CelestialHoverCard({
  hover,
  hoverPos,
  hoverRef,
}: {
  hover: CelestialRecord;
  hoverPos: React.CSSProperties;
  hoverRef: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div ref={hoverRef} role="tooltip" className="xuanshi-micro-hover" style={hoverPos}>
      {hover.omen && <span className="xuanshi-chip is-jade">{hover.omen}</span>}
      <div className="xuanshi-mh-field">
        <div className="k">日期</div>
        <div className="v">
          {hover.date_phrase || "—"}
          {celestialDateWithCalendar(hover) && ` · ${celestialDateWithCalendar(hover, { prefix: true })}`}
        </div>
      </div>
      {hover.original && (
        <div className="xuanshi-mh-field">
          <div className="k">原文</div>
          <div className="v xuanyu-script-classic">{collapseSoftBreaks(hover.original)}</div>
        </div>
      )}
      {hover.modern && !nearSame(hover.modern, hover.original) && (
        <div className="xuanshi-mh-field">
          <div className="k">白话译文</div>
          <div className="v">{collapseSoftBreaks(hover.modern)}</div>
        </div>
      )}
      {hover.interpretation && (
        <div className="xuanshi-mh-field">
          <div className="k">解读</div>
          <div className="v">{collapseSoftBreaks(hover.interpretation)}</div>
        </div>
      )}
      <div className="xuanshi-mh-meta">
        {[hover.source_label || (hover.history ? `《${hover.history}》` : ""), hover.event_id].filter(Boolean).join(" · ")}
      </div>
    </div>
  );
}

export function XuanShiCelestialDetail({
  event,
  detailHeaderRef,
  detailTitleRef,
  onClose,
  onChartLink,
  onImportProfile,
}: {
  event: CelestialRecord;
  detailHeaderRef: React.RefObject<HTMLElement | null>;
  detailTitleRef: React.RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
  onChartLink?: (d: CelestialRecord, target: CelestialChartTarget) => void;
  onImportProfile?: (profile: UserProfile, title?: string) => void;
}) {
  const { phone } = useXuanShiMobile();
  const date = resolveChartDate(event);
  const calendarDate = celestialDateWithCalendar(event);
  const archive = [
    { label: "出处", value: event.citation },
    { label: "原历日", value: event.date_phrase },
    { label: "纪年", value: event.era },
    { label: "主体", value: event.subject },
    { label: "动作", value: event.action },
    { label: "对象", value: event.target },
    { label: celestialCalendarLabel(event) || "公历", value: event.modern_date_disp || event.modern_date },
    { label: "主题", value: event.routing_theme },
  ].filter((field) => field.value);
  const readings = [
    { label: "原文", text: event.original, classic: true },
    { label: "白话", text: nearSame(event.modern, event.original) ? undefined : event.modern },
    { label: "解读", text: event.interpretation },
  ].filter((reading) => reading.text);

  const openChart = (target: CelestialChartTarget) => {
    if (onChartLink) {
      onChartLink(event, target);
    } else if (onImportProfile) {
      const profile = convertCelestialToProfile(event);
      if (profile) onImportProfile(profile, `天象·${event.date_phrase || event.omen || ""}`);
    }
  };

  const detailTitle = [event.omen || "天象", event.dynasty].filter(Boolean).join(" · ");

  return (
    <MotionContentSwap contentKey={event.event_id} offsetY={5} className="xuanshi-celestial">
      {phone && (
        <XuanShiMobileBackBar
          backLabel="返回"
          title={detailTitle}
          onBack={onClose}
          action={<XuanShiStar item={celBookmarkItem(event)} />}
        />
      )}
      <header ref={detailHeaderRef} className="xuanshi-cel-detail-heading">
        {!phone && (
          <Button type="button" size="sm" variant="ghost" motionPreset="press" className="justify-self-start rounded-full hover:border-transparent" onClick={onClose}>
            <ArrowLeft aria-hidden="true" /> 返回列表
          </Button>
        )}
        <div className="xuanshi-cel-panel-head">
          <div className="min-w-0">
            <h1 className="xuanshi-display is-hero" ref={detailTitleRef} tabIndex={-1}>
              {detailTitle}
            </h1>
            {(calendarDate || event.date_phrase) && (
              <p className="xuanshi-cel-detail-date">{calendarDate || event.date_phrase}</p>
            )}
          </div>
          {!phone && <XuanShiStar item={celBookmarkItem(event)} />}
        </div>
        <div className="xuanshi-cel-meta">
          {event.history && (
            <span className="xuanshi-chip is-gold">
              《{event.history}》
              {event.volume_no && (String(event.volume_no).startsWith("卷") ? event.volume_no : `卷${event.volume_no}`)}
            </span>
          )}
          {event.has_crosswalk && <span className="xuanshi-chip is-jade">有交叉</span>}
        </div>
      </header>
      <div className="xuanshi-cel-detail-layout">
        <Card as="article" className="xuanshi-cel-panel xuanshi-cel-reading">
          {readings.map((reading) => (
            <section key={reading.label}>
              <h2 className="xuanshi-cel-heading">{reading.label}</h2>
              <SafeHtml
                className={`xuanshi-prose${reading.classic ? " xuanyu-script-classic" : ""}`}
                html={renderMarkdown(collapseSoftBreaks(String(reading.text)))}
              />
            </section>
          ))}
          {!readings.length && <ResultFeedback compact empty="该条天象暂无正文。" />}
        </Card>
        <div className="xuanshi-cel-detail-rail">
          {archive.length > 0 && (
            <Card as="section" className="xuanshi-cel-panel">
              <h2 className="xuanshi-cel-heading">天象档案</h2>
              <dl className="xuanshi-cel-archive">
                {archive.map((field) => (
                  <KeyValueRow as="div" key={field.label} label={field.label} value={field.value} />
                ))}
              </dl>
            </Card>
          )}
          {date && (
            <Card as="section" className="xuanshi-cel-panel">
              <h2 className="xuanshi-cel-heading">排盘与观测</h2>
              <p className="xuanshi-cel-note">
                {date.exact
                  ? chartDateExactLabel(date)
                  : `${date.disp}（${date.note || "按年份最早"}${date.calendar === "julian" ? "·儒略历" : ""}）`}
                <br />
                采用朝代都城的近似经纬与地方平时。
              </p>
              <div className="xuanshi-cel-chart-actions">
                <Button type="button" size="field" onClick={() => openChart("astrochart")}>排此日 · 占星盘</Button>
                <Button type="button" variant="outline" size="field" onClick={() => openChart("guolao")}>排此日 · 七政四余</Button>
                <Button type="button" variant="outline" size="field" onClick={() => openChart("planetarium")}>此时此地 · 天文馆</Button>
              </div>
            </Card>
          )}
        </div>
      </div>
      {phone && date && (
        <XuanShiMobileActionDock ariaLabel="天象排盘与观星操作">
          <Button type="button" size="sm" onClick={() => openChart("astrochart")}>占星排盘</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => openChart("guolao")}>七政四余</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => openChart("planetarium")}>天文馆</Button>
        </XuanShiMobileActionDock>
      )}
    </MotionContentSwap>
  );
}
