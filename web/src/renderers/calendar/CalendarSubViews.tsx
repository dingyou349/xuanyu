import type { ReactNode, RefObject } from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { m as motionEl } from "motion/react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Table as SharedTable } from "@/components/ui/table";
import { AlmanacPillarsBar } from "../../components/almanac";
import { MoonPhaseIcon } from "../../components/shared/MoonPhaseIcon";
import { PRESS_SPRING, toMotionSpring } from "../../design/motion";
import { utcZoneText, Week } from "../../ai/original/misc/nongliSnapshot";
import type { CalendarDayRow } from "../../platform/calendar/monthCalendar";
import type { QimenYearGuaInfo } from "../../platform/calendar/qimenYearGua";
import { AlmanacDetailButton } from "./AlmanacDetailButton";
import { AlmanacMonthGrid } from "./AlmanacMonthGrid";
import { QimenYearGuaBlock } from "./CalendarQimenYearGua";
import { QUICK_EVENT_HIGHLIGHTS } from "./calendarBoardHelpers";
import type {
  AlmanacDay,
  AlmanacView,
  CalendarMonthData,
  HuangliMonthData,
  YearAuspiciousBoard,
  YearAuspiciousCategoryResult,
  YearAuspiciousReason,
} from "./calendarTypes";

const FILTER_PILL_TAP = { scale: 0.96 };
const FILTER_PILL_SPRING = toMotionSpring(PRESS_SPRING);

export function CalendarMonthHeading({
  y,
  m,
  view,
  showContext,
  zone,
  lon,
  onPrevMonth,
  onToday,
  onNextMonth,
  headerActions,
}: {
  y: number;
  m: number;
  view: AlmanacView;
  showContext: boolean;
  zone: string;
  lon: string;
  onPrevMonth: () => void;
  onToday: () => void;
  onNextMonth: () => void;
  headerActions?: ReactNode;
}) {
  return (
    <div className="calendar-p4-board-head calendar-month-heading">
      <div className="calendar-month-title">
        <h3>{y} 年 {m} 月</h3>
        {view === "nongli" && showContext && (
          <span className="calendar-p4-context xy-telemetry-num">
            {utcZoneText(zone)} · {Number.isFinite(Number(lon))
              ? `${Math.abs(Number(lon)).toFixed(2)}°${Number(lon) >= 0 ? "E" : "W"}`
              : lon}
          </span>
        )}
      </div>
      <div className="calendar-month-navigation">
        <div className="calendar-month-step" role="group" aria-label="月历换月">
          <ShadcnButton size="icon-sm" variant="outline" type="button" aria-label="上月" title="上月" onClick={onPrevMonth}>
            <ChevronLeft aria-hidden="true" />
          </ShadcnButton>
          <ShadcnButton size="compact" variant="outline" type="button" aria-label="回到今日" title="回到今日" onClick={onToday}>
            今日
          </ShadcnButton>
          <ShadcnButton size="icon-sm" variant="outline" type="button" aria-label="下月" title="下月" onClick={onNextMonth}>
            <ChevronRight aria-hidden="true" />
          </ShadcnButton>
        </div>
        {headerActions}
      </div>
    </div>
  );
}

export function CalendarHuangliMonthPanel({
  y,
  m,
  ymd,
  zeriMode,
  huangliMonth,
  highlightEvent,
  highlightMatchDates,
  monthHeading,
  monthSource,
  huangliDetailsRef,
  onPrevMonth,
  onToday,
  onNextMonth,
  onOpenYearBoard,
  onHighlightEventChange,
  onSelectDate,
}: {
  y: number;
  m: number;
  ymd: string;
  zeriMode: boolean;
  huangliMonth: HuangliMonthData | null;
  highlightEvent: string;
  highlightMatchDates: Set<string>;
  monthHeading: ReactNode;
  monthSource: ReactNode;
  huangliDetailsRef: RefObject<HTMLElement | null>;
  onPrevMonth: () => void;
  onToday: () => void;
  onNextMonth: () => void;
  onOpenYearBoard: () => void;
  onHighlightEventChange: (event: string) => void;
  onSelectDate: (date: string) => void;
}) {
  return (
    <section className="calendar-p4-board" aria-label="老黄历月历">
      {zeriMode ? (
        <div className="calendar-p4-board-head">
          <strong>{y} 年 {m} 月</strong>
          <div className="calendar-p4-nav">
            <ShadcnButton size="sm" onClick={onPrevMonth} variant="outline" type="button">« 上月</ShadcnButton>
            <ShadcnButton size="sm" onClick={onToday} variant="outline" type="button">今日</ShadcnButton>
            <ShadcnButton size="sm" onClick={onNextMonth} variant="outline" type="button">下月 »</ShadcnButton>
            <ShadcnButton size="sm" onClick={onOpenYearBoard} variant="outline" type="button">年度吉日榜</ShadcnButton>
          </div>
        </div>
      ) : monthHeading}
      {!zeriMode && huangliMonth && (
        <div className="calendar-event-filter-bar" role="group" aria-label="本月用事吉日高亮筛选">
          <span className="calendar-event-filter-label">用事高亮</span>
          <div className="calendar-event-pills">
            <motionEl.button
              type="button"
              whileTap={FILTER_PILL_TAP}
              transition={FILTER_PILL_SPRING}
              aria-pressed={highlightEvent === ""}
              className={`calendar-event-pill${highlightEvent === "" ? " is-active" : ""}`}
              onClick={() => onHighlightEventChange("")}
            >
              全部
            </motionEl.button>
            {QUICK_EVENT_HIGHLIGHTS.map((ev) => {
              const active = highlightEvent === ev;
              return (
                <motionEl.button
                  key={ev}
                  type="button"
                  whileTap={FILTER_PILL_TAP}
                  transition={FILTER_PILL_SPRING}
                  aria-pressed={active}
                  className={`calendar-event-pill${active ? " is-active" : ""}`}
                  onClick={() => onHighlightEventChange(active ? "" : ev)}
                >
                  {ev}
                </motionEl.button>
              );
            })}
          </div>
          {highlightEvent && (
            <span className="calendar-event-count xy-telemetry-num" role="status">
              本月宜「{highlightEvent}」共 {highlightMatchDates.size} 日
            </span>
          )}
        </div>
      )}
      {huangliMonth ? (
        <AlmanacMonthGrid
          month={huangliMonth}
          label="老黄历月历"
          selected={ymd}
          onSelect={onSelectDate}
          cellClassName={(row) => {
            if (!highlightEvent) return undefined;
            return highlightMatchDates.has(row.date) ? "is-event-good" : "is-event-dim";
          }}
          readings={({ hd, wt, date, dayGanZi }) => {
            if (!hd) return <span className="calendar-p4-cell-missing">暂无数据</span>;
            const jc = hd.jianchu?.jx === "good" ? "is-good" : hd.jianchu?.jx === "bad" ? "is-bad" : "is-neutral";
            const yellow = hd.tianshen?.type === "黄道";
            const eventHit = highlightEvent && highlightMatchDates.has(date);
            const yiText = eventHit
              ? `宜 ${highlightEvent}`
              : hd.yi?.length ? `宜 ${hd.yi.slice(0, 2).join("·")}` : hd.ji?.length ? `忌 ${hd.ji.slice(0, 2).join("·")}` : "";
            return (
              <>
                <span className="calendar-p4-cell-mid">
                  <span className="calendar-p4-cell-gz">{dayGanZi}</span>
                  <span className="calendar-p4-cell-meta">
                    <span className={`calendar-p4-jc ${jc}`}>{hd.jianchu?.name}</span>
                    <span className={yellow ? "is-good" : "is-bad"}>{yellow ? "黄" : "黑"}</span>
                    <span className="calendar-p4-cell-xiu">{hd.xiu?.name}</span>
                    {wt && (
                      <span className={`calendar-p4-cell-wutu ${wt.jx === "good" ? "is-good" : "is-bad"}`}>
                        {wt.star}{wt.isMoon ? "☾" : ""}
                      </span>
                    )}
                  </span>
                </span>
                {yiText && <span className={`calendar-p4-cell-yiji${eventHit ? " is-event-hit" : ""}`}>{yiText}</span>}
              </>
            );
          }}
        />
      ) : (
        <p role="alert" className="calendar-p4-alert">本月历法暂不可用。</p>
      )}
      {monthSource}
      {!zeriMode && <AlmanacDetailButton target={huangliDetailsRef}>查看当日日课</AlmanacDetailButton>}
    </section>
  );
}

export function CalendarNongliView({
  ymd,
  calendarMonth,
  referenceMonthLoaded,
  nongliDay,
  day,
  nongliGua,
  monthHeading,
  monthSource,
  nongliDetailsRef,
  onSelectDate,
  onOpenHuangli,
}: {
  ymd: string;
  calendarMonth: CalendarMonthData | null;
  referenceMonthLoaded: boolean;
  nongliDay: CalendarDayRow | undefined;
  day: AlmanacDay | null;
  nongliGua: QimenYearGuaInfo | null;
  monthHeading: ReactNode;
  monthSource: ReactNode;
  nongliDetailsRef: RefObject<HTMLElement | null>;
  onSelectDate: (date: string) => void;
  onOpenHuangli: () => void;
}) {
  return (
    <div aria-label="农历月历" className="calendar-reading-layout calendar-p4-nongli-layout">
      <section className="calendar-p4-board" aria-label="农历月历主区">
        {monthHeading}
        {calendarMonth
          ? <AlmanacMonthGrid month={calendarMonth} label="农历整月网格" selected={ymd} onSelect={onSelectDate} />
          : <p role="alert" className="calendar-p4-alert">本月历法暂不可用。</p>}
        {monthSource}
        {nongliDay && <AlmanacDetailButton target={nongliDetailsRef}>查看所选日期</AlmanacDetailButton>}
      </section>
      {nongliDay && (
        <section className="calendar-p4-day calendar-p4-nongli-detail" aria-label="选中日农历详情" ref={nongliDetailsRef} tabIndex={-1}>
          <div className="calendar-p4-nongli-heading">
            <span className="calendar-p4-context xy-telemetry-num">{nongliDay.date} · {Week[nongliDay.dayOfWeek]}</span>
            <div className="calendar-p4-nongli-title-row">
              <h3>{nongliDay.year}年{nongliDay.leap ? "闰" : ""}{nongliDay.month}{nongliDay.day}</h3>
              {day?.yuexiang && (
                <span className="calendar-p4-day-tag is-jieqi inline-flex items-center gap-1">
                  <MoonPhaseIcon phase={day.yuexiang} size={13} />
                  <span>{day.yuexiang}</span>
                </span>
              )}
            </div>
          </div>
          <AlmanacPillarsBar
            compact
            pillars={[
              { label: "年柱", value: nongliDay.yearJieqi },
              { label: "月柱", value: nongliDay.monthGanZi },
              { label: "日柱", value: nongliDay.dayGanZi, primary: true },
              { label: "时柱", value: nongliDay.time },
            ]}
          />
          <p className="calendar-p4-context">月干支按{referenceMonthLoaded ? "当地" : "北京时间"}正午是否跨节计算</p>
          <dl className="calendar-p4-nongli-facts">
            {nongliDay.yearNaying && <div><dt>年纳音</dt><dd>{nongliDay.yearNaying}</dd></div>}
            {nongliDay.chef && <div><dt>节候</dt><dd>{[nongliDay.jiedelta, nongliDay.chef].filter(Boolean).join("，")}</dd></div>}
            {nongliDay.jieqi && (
              <div>
                <dt>{nongliDay.jieqi}</dt><dd className="xy-telemetry-num">{nongliDay.jieqiTime}</dd>
                {nongliDay.jieqiJdn ? <dd className="calendar-p4-context xy-telemetry-num">儒略日 {nongliDay.jieqiJdn}</dd> : null}
              </div>
            )}
            {nongliDay.moonTime && (
              <div>
                <dt>{nongliDay.dayInt === 1 ? "朔月" : nongliDay.dayInt === 15 ? "望月" : "月相"}</dt>
                <dd className="xy-telemetry-num">{nongliDay.date} {nongliDay.moonTime}</dd>
                {nongliDay.moonJdn ? <dd className="calendar-p4-context xy-telemetry-num">儒略日 {nongliDay.moonJdn}</dd> : null}
              </div>
            )}
          </dl>
          <QimenYearGuaBlock info={nongliGua} />
          <div className="calendar-p4-nongli-actions">
            <ShadcnButton type="button" size="sm" variant="outline" onClick={onOpenHuangli}>
              <Calendar size={14} aria-hidden="true" />
              <span>查看该日老黄历</span>
            </ShadcnButton>
          </div>
        </section>
      )}
    </div>
  );
}

export function CalendarYearBoardPanel({
  y,
  yearBoard,
  yearList,
  onPickDate,
}: {
  y: number;
  yearBoard: YearAuspiciousBoard;
  yearList: YearAuspiciousCategoryResult | null | undefined;
  onPickDate: (ymd: string) => void;
}) {
  return (
    <section className="calendar-p4-board" aria-label="年度吉日榜">
      <div className="calendar-p4-board-head">
        <div className="calendar-month-title">
          <strong>{y} 年度黄道吉日榜</strong>
          <span className="calendar-p4-context">点击任意日期可直达该日老黄历完整日课</span>
        </div>
      </div>
      {!yearBoard.ok ? (
        <p role="alert" className="calendar-p4-alert">{yearBoard.error}</p>
      ) : (
        <SharedTable density="compact" wrap className="xuanyu-pd-pixel-table calendar-year-table" aria-label="年度吉凶榜">
          <thead>
            <tr>
              <th scope="col" className="calendar-col-nowrap">日期</th>
              <th className="calendar-col-nowrap">星期</th>
              <th className="calendar-col-nowrap">农历</th>
              <th className="calendar-col-nowrap">干支</th>
              <th className="calendar-col-nowrap">建除</th>
              <th className="calendar-col-nowrap">星宿</th>
              <th className="calendar-col-nowrap">黄道</th>
              <th scope="col" className="calendar-col-nowrap">评分</th>
              <th>依据</th>
            </tr>
          </thead>
          <tbody>
            {(yearList?.list || []).map((row) => {
              const reasonList: YearAuspiciousReason[] = Array.isArray(row.reasons) ? row.reasons : [];
              const reasons = reasonList.map((r) => `${r.t === "good" ? "＋" : "－"}${r.text}`).join("；");
              const scoreTone = row.score >= 8 ? "is-good" : row.score <= 4 ? "is-bad" : "is-neutral";
              return (
                <tr
                  key={row.ymd}
                  className="calendar-clickable-row"
                  onClick={() => onPickDate(row.ymd)}
                  title="跳转该日老黄历"
                >
                  <th scope="row">
                    <ShadcnButton variant="ghost" size="sm" motionPreset="none" type="button" className="calendar-p4-year-date h-auto min-h-0 justify-start px-0 py-0.5 text-left">
                      {row.ymd}
                    </ShadcnButton>
                    <span className="calendar-ranking-mobile">星期{row.week} · {row.lunar} · {row.ganzhi} · {row.jianchu} · {row.xiu} · {row.huangdao}</span>
                    <span className="calendar-ranking-mobile">{reasons}</span>
                  </th>
                  <td className="calendar-col-nowrap">{row.week}</td>
                  <td className="calendar-col-nowrap">{row.lunar}</td>
                  <td className="calendar-col-nowrap">{row.ganzhi}</td>
                  <td className="calendar-col-nowrap">{row.jianchu}</td>
                  <td className="calendar-col-nowrap">{row.xiu}</td>
                  <td className="calendar-col-nowrap">{row.huangdao}</td>
                  <td className="calendar-col-nowrap">
                    <span className={`calendar-score-pill xy-telemetry-num ${scoreTone}`}>{row.score}</span>
                  </td>
                  <td className="calendar-year-reasons">
                    <div className="calendar-reason-pills">
                      {reasonList.map((r, idx) => (
                        <span key={idx} className="rizi-reason" data-tone={r.t}>
                          {r.t === "good" ? "＋" : "－"}{r.text}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </SharedTable>
      )}
    </section>
  );
}
