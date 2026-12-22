import { useMemo, useState } from "react";
import { ArrowRight, Calendar, ChevronLeft, ChevronRight, RotateCcw, Sparkles } from "lucide-react";
import { Solar } from "lunar-javascript";
import { Button } from "@/components/ui/button";
import { buildMonthCalendar, type CalendarDayRow } from "../../platform/calendar/monthCalendar";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import { formatCivilYmd } from "./lidianData";
import type { HuangliDayData } from "./lidianHuangliTypes";
import { computeDayTongshuDeep } from "./lidianPersonalDay";
import { LidianAuspiciousPanel } from "./LidianAuspiciousPanel";

const WEEKDAY_HEADERS = ["日", "一", "二", "三", "四", "五", "六"] as const;

interface MonthGridCell {
  ymd: string;
  dayNum: number;
  inCurrentMonth: boolean;
  lunarSub: string;
  subKind: "normal" | "term" | "festival" | "month";
  isGoodDay: boolean;
  isWeekend: boolean;
}

function shortFestivalName(solarY: number, solarM: number, solarD: number): string {
  try {
    const s = Solar.fromYmd(solarY, solarM, solarD);
    const l = s.getLunar();
    const list = [...(l.getFestivals?.() ?? []), ...(s.getFestivals?.() ?? [])].filter(Boolean);
    if (!list.length) return "";
    const first = list[0];
    return first.length > 4 ? first.replace(/节$/, "").slice(0, 4) : first;
  } catch {
    return "";
  }
}

function buildGridCell(row: CalendarDayRow, inCurrentMonth: boolean): MonthGridCell {
  const [y, m, d] = row.date.split("-").map(Number);
  const festival = inCurrentMonth ? shortFestivalName(y, m, d) : "";
  let isGoodDay = false;

  if (inCurrentMonth) {
    try {
      const hd = buildHuangliDay(y, m, d, 12) as HuangliDayData;
      const isYellow = hd.tianshen?.type === "黄道" || hd.huanghei?.dao === "黄道";
      isGoodDay = Boolean(isYellow && hd.jianchu?.jx === "good");
    } catch {
      isGoodDay = false;
    }
  }

  let lunarSub = row.day;
  let subKind: MonthGridCell["subKind"] = "normal";
  if (row.jieqi) {
    lunarSub = row.jieqi;
    subKind = "term";
  } else if (festival) {
    lunarSub = festival;
    subKind = "festival";
  } else if (row.dayInt === 1) {
    lunarSub = `${row.leap ? "闰" : ""}${row.monthCn}月`;
    subKind = "month";
  }

  return {
    ymd: row.date,
    dayNum: d,
    inCurrentMonth,
    lunarSub,
    subKind,
    isGoodDay,
    isWeekend: row.dayOfWeek === 0 || row.dayOfWeek === 6,
  };
}

function parseYmdToLocalDate(ymd: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return null;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
  return Number.isNaN(d.getTime()) ? null : d;
}

export interface LidianMonthCalendarViewProps {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  onInspectSelectedInToday: () => void;
  onOpenAlmanacDate?: (date: string, hour?: number, view?: "huangli" | "tongshu" | "nongli" | "rizi") => void;
  onAskDay?: (date: string, summary: string) => void;
}

export function LidianMonthCalendarView({
  selectedDate,
  onSelectDate,
  onInspectSelectedInToday,
  onOpenAlmanacDate,
  onAskDay,
}: LidianMonthCalendarViewProps) {
  const [viewYear, setViewYear] = useState(() => selectedDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => selectedDate.getMonth() + 1);

  const todayYmd = formatCivilYmd(new Date());
  const selectedYmd = formatCivilYmd(selectedDate);
  const now = new Date();
  const isCurrentMonth = viewYear === now.getFullYear() && viewMonth === now.getMonth() + 1;

  const { cells, yearGanZhi } = useMemo(() => {
    const cal = buildMonthCalendar(viewYear, viewMonth);
    const firstDow = cal.days[0]?.dayOfWeek ?? 0;
    const leading = firstDow > 0 ? cal.prevDays.slice(-firstDow) : [];
    const baseCount = leading.length + cal.days.length;
    const trailingCount = (7 - (baseCount % 7)) % 7;
    const trailing = trailingCount > 0 ? cal.nextDays.slice(0, trailingCount) : [];

    const grid: MonthGridCell[] = [
      ...leading.map((row) => buildGridCell(row, false)),
      ...cal.days.map((row) => buildGridCell(row, true)),
      ...trailing.map((row) => buildGridCell(row, false)),
    ];
    const midDay = cal.days[Math.min(14, cal.days.length - 1)];
    return { cells: grid, yearGanZhi: midDay?.yearJieqi || midDay?.year || "" };
  }, [viewYear, viewMonth]);

  const previewDay = useMemo(() => {
    try {
      return buildHuangliDay(
        selectedDate.getFullYear(),
        selectedDate.getMonth() + 1,
        selectedDate.getDate(),
        12,
      ) as HuangliDayData;
    } catch {
      return null;
    }
  }, [selectedYmd, selectedDate]);

  const previewDeep = useMemo(() => computeDayTongshuDeep(selectedDate), [selectedYmd, selectedDate]);

  const stepMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth - 1 + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth() + 1);
  };

  const resetCurrentMonth = () => {
    const today = new Date();
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth() + 1);
    onSelectDate(today);
  };

  const pickYmd = (ymd: string) => {
    const parsed = parseYmdToLocalDate(ymd);
    if (!parsed) return;
    setViewYear(parsed.getFullYear());
    setViewMonth(parsed.getMonth() + 1);
    onSelectDate(parsed);
  };

  const previewSummary = previewDay
    ? `${previewDay.solar.ymd} 星期${previewDay.solar.week} · 农历${previewDay.lunar.text}（${previewDay.lunar.dayGZ}日）· 建除${previewDay.jianchu?.name ?? ""} · 宜：${previewDay.yi.slice(0, 5).join("、") || "无"}；忌：${previewDay.ji.slice(0, 4).join("、") || "无"}`
    : "";

  return (
    <div className="xy-lidian-calendar-workspace">
      <div className="xy-lidian-calendar-main">
        {/* 交互式农历月历卡 */}
        <section className="xy-lidian-month-card" aria-label="交互式农历月历">
          <div className="xy-lidian-month-head">
            <div className="xy-lidian-month-title-group">
              <strong className="xy-lidian-month-title xy-telemetry-num">
                {viewYear}年 {viewMonth}月
              </strong>
              {yearGanZhi && <span className="xy-lidian-month-gz">{yearGanZhi}年</span>}
            </div>
            <div className="xy-lidian-month-nav" role="group" aria-label="月份切换">
              {!isCurrentMonth && (
                <Button variant="outline" size="compact" type="button" className="max-md:h-(--xy-touch) max-md:min-h-(--xy-touch)" onClick={resetCurrentMonth}>
                  <RotateCcw size={12} aria-hidden="true" />
                  <span>回本月</span>
                </Button>
              )}
              <Button variant="outline" size="icon-sm" type="button" aria-label="上一个月" className="max-md:size-(--xy-touch) max-md:min-h-(--xy-touch) max-md:min-w-(--xy-touch)" onClick={() => stepMonth(-1)}>
                <ChevronLeft size={15} aria-hidden="true" />
              </Button>
              <Button variant="outline" size="icon-sm" type="button" aria-label="下一个月" className="max-md:size-(--xy-touch) max-md:min-h-(--xy-touch) max-md:min-w-(--xy-touch)" onClick={() => stepMonth(1)}>
                <ChevronRight size={15} aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div className="xy-lidian-month-legend" aria-hidden="true">
            <span><i className="xy-lidian-legend-dot is-good" />黄道吉日</span>
            <span><i className="xy-lidian-legend-dot is-term" />节气</span>
            <span><i className="xy-lidian-legend-dot is-festival" />传统节日</span>
          </div>

          <div className="xy-lidian-month-weekdays" aria-hidden="true">
            {WEEKDAY_HEADERS.map((w, idx) => (
              <span key={w} className={idx === 0 || idx === 6 ? "is-weekend" : undefined}>{w}</span>
            ))}
          </div>

          <div className="xy-lidian-month-grid" role="grid" aria-label={`${viewYear}年${viewMonth}月农历日历`}>
            {cells.map((cell) => {
              const isSelected = cell.ymd === selectedYmd;
              const isToday = cell.ymd === todayYmd;
              return (
                <button
                  key={cell.ymd}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${cell.ymd} ${cell.lunarSub}${cell.isGoodDay ? " 黄道吉日" : ""}`}
                  className={`xy-lidian-day-cell${cell.inCurrentMonth ? "" : " is-outside"}${isSelected ? " is-selected" : ""}${isToday ? " is-today" : ""}${cell.isWeekend ? " is-weekend" : ""}`}
                  onClick={() => pickYmd(cell.ymd)}
                >
                  <span className="xy-lidian-day-num xy-telemetry-num">
                    {cell.dayNum}
                    {cell.isGoodDay && <i className="xy-lidian-day-dot" aria-hidden="true" />}
                  </span>
                  <span className={`xy-lidian-day-lunar is-${cell.subKind}`}>
                    {cell.lunarSub}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 所选日期速览条 */}
        {previewDay && (
          <section className="xy-lidian-day-preview" aria-label="所选日期黄历速览">
            <div className="xy-lidian-day-preview-head">
              <div className="xy-lidian-day-preview-title">
                <strong className="xy-telemetry-num">{previewDay.solar.ymd} 周{previewDay.solar.week}</strong>
                <span>农历 {previewDay.lunar.text} · {previewDay.lunar.dayGZ}日</span>
              </div>
              <div className="xy-lidian-day-preview-badges">
                {previewDay.jianchu?.name && (
                  <span className={`xy-lidian-mini-pill is-${previewDay.jianchu.jx === "good" ? "good" : "bad"}`}>
                    建除{previewDay.jianchu.name}
                  </span>
                )}
                {(previewDay.tianshen?.name || previewDay.huanghei?.shen) && (
                  <span className="xy-lidian-mini-pill">
                    {previewDay.tianshen?.type || previewDay.huanghei?.dao} · {previewDay.tianshen?.name || previewDay.huanghei?.shen}
                  </span>
                )}
                {previewDeep.donggong?.sanxing && (
                  <span className="xy-lidian-mini-pill is-gold">董公{previewDeep.donggong.sanxing}</span>
                )}
                {previewDeep.wutu && (
                  <span className="xy-lidian-mini-pill">乌兔·{previewDeep.wutu.star}</span>
                )}
              </div>
            </div>

            <div className="xy-lidian-day-preview-yiji">
              <p>
                <span className="xy-lidian-tip-badge is-good">宜</span>
                <span>{previewDay.yi.slice(0, 8).join("、") || "诸事温和"}</span>
              </p>
              <p>
                <span className="xy-lidian-tip-badge is-bad">忌</span>
                <span>{previewDay.ji.slice(0, 6).join("、") || "余事勿取"}</span>
              </p>
            </div>

            <div className="xy-lidian-day-preview-actions">
              <Button variant="default" size="sm" type="button" onClick={onInspectSelectedInToday}>
                <span>查看当日详版通书</span>
                <ArrowRight size={13} aria-hidden="true" />
              </Button>
              {onAskDay && (
                <Button variant="outline" size="sm" type="button" onClick={() => onAskDay(previewDay.solar.ymd, previewSummary)}>
                  <Sparkles size={13} aria-hidden="true" />
                  <span>问策该日</span>
                </Button>
              )}
              {onOpenAlmanacDate && (
                <Button variant="ghost" size="sm" type="button" onClick={() => onOpenAlmanacDate(previewDay.solar.ymd, 12, "rizi")}>
                  <Calendar size={13} aria-hidden="true" />
                  <span>日子馆择日</span>
                </Button>
              )}
            </div>
          </section>
        )}
      </div>

      {/* 右栏（桌面）/ 下方（移动）：按生活事项实算吉日速递 */}
      <LidianAuspiciousPanel
        onSelectYmd={pickYmd}
        onOpenAlmanacDate={onOpenAlmanacDate}
      />
    </div>
  );
}
