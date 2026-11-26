import { useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { lunarDayLabel, type CalendarDayRow } from "../../platform/calendar/monthCalendar";

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
const ARROW_OFFSETS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

export function AlmanacMonthGrid<Day extends CalendarDayRow>({ month, label, selected, onSelect, readings }: {
  month: { days: Day[]; prevDays: CalendarDayRow[]; nextDays: CalendarDayRow[] };
  label: string;
  selected: string;
  onSelect: (date: string) => void;
  readings?: (day: Day) => ReactNode;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const firstWeekday = month.days[0]?.dayOfWeek ?? 0;
  const leading = firstWeekday ? month.prevDays.slice(-firstWeekday) : [];
  const lastWeekCount = (leading.length + month.days.length) % 7;
  const trailing = lastWeekCount ? month.nextDays.slice(0, 7 - lastWeekCount) : [];
  const days = [...leading, ...month.days, ...trailing];
  const confirmedPick = days.some((row) => row.date === selected) ? selected : month.days[0]?.date;
  const inMonth = new Map(month.days.map((row) => [row.date, row]));

  return <div ref={gridRef} role="grid" aria-label={label} className="calendar-p4-grid">
    <div role="row" className="contents">
      {WEEKDAYS.map((weekday) => <div key={weekday} role="columnheader" className="calendar-p4-week">{weekday}</div>)}
    </div>
    {Array.from({ length: Math.ceil(days.length / 7) }, (_, week) => (
      <div key={week} role="row" className="contents">
        {days.slice(week * 7, week * 7 + 7).map((row, column) => {
          const current = inMonth.get(row.date);
          const active = row.date === selected;
          return <Button variant="ghost" size="field" key={row.date} type="button" role="gridcell"
            aria-label={row.date} aria-selected={active} tabIndex={row.date === confirmedPick ? 0 : -1}
            data-calendar-date={row.date} data-calendar-outside={current ? undefined : ""}
            className={`calendar-p4-cell${active ? " is-active" : ""}${current ? "" : " is-outside"}`}
            onClick={() => onSelect(row.date)}
            onKeyDown={(event) => {
              const offset = ARROW_OFFSETS[event.key];
              if (!offset) return;
              const next = days[week * 7 + column + offset];
              if (!next) return;
              event.preventDefault();
              gridRef.current?.querySelector<HTMLElement>(`[data-calendar-date="${next.date}"]`)?.focus();
            }}>
            <span className="calendar-p4-cell-top">
              <strong className="calendar-p4-cell-day">{Number(row.date.slice(-2))}</strong>
              <span className={`calendar-p4-cell-lunar${row.jieqi ? " is-term" : ""}`}>{lunarDayLabel(row)}</span>
            </span>
            <span className="calendar-p4-cell-gz">{row.dayGanZi}</span>
            {row.jieqiTime && <time className="calendar-p4-cell-term-time">{row.jieqiTime.split(" ")[1]}</time>}
            {current && readings?.(current)}
          </Button>;
        })}
      </div>
    ))}
  </div>;
}
