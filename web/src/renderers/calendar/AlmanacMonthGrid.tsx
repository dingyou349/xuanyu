import { useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { lunarDayLabel, type CalendarDayRow } from "../../platform/calendar/monthCalendar";

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
const ARROW_OFFSETS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

function localTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function AlmanacMonthGrid<Day extends CalendarDayRow>({
  month,
  label,
  selected,
  onSelect,
  readings,
  cellClassName,
}: {
  month: { days: Day[]; prevDays: CalendarDayRow[]; nextDays: CalendarDayRow[] };
  label: string;
  selected: string;
  onSelect: (date: string) => void;
  readings?: (day: Day) => ReactNode;
  cellClassName?: (day: Day) => string | undefined;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const todayYmd = localTodayYmd();
  const firstWeekday = month.days[0]?.dayOfWeek ?? 0;
  const leading = firstWeekday ? month.prevDays.slice(-firstWeekday) : [];
  const lastWeekCount = (leading.length + month.days.length) % 7;
  const trailing = lastWeekCount ? month.nextDays.slice(0, 7 - lastWeekCount) : [];
  const days = [...leading, ...month.days, ...trailing];
  const confirmedPick = days.some((row) => row.date === selected) ? selected : month.days[0]?.date;
  const inMonth = new Map(month.days.map((row) => [row.date, row]));

  return (
    <div ref={gridRef} role="grid" aria-label={label} className="calendar-p4-grid">
      <div role="row" className="contents">
        {WEEKDAYS.map((weekday, idx) => (
          <div
            key={weekday}
            role="columnheader"
            className={`calendar-p4-week${idx === 0 || idx === 6 ? " is-weekend" : ""}`}
          >
            {weekday}
          </div>
        ))}
      </div>
      {Array.from({ length: Math.ceil(days.length / 7) }, (_, week) => (
        <div key={week} role="row" className="contents">
          {days.slice(week * 7, week * 7 + 7).map((row, column) => {
            const current = inMonth.get(row.date);
            const active = row.date === selected;
            const isToday = row.date === todayYmd;
            const isWeekend = column === 0 || column === 6;
            const extraClass = current && cellClassName ? cellClassName(current) : "";
            const termTooltip = row.jieqi
              ? `${row.date} · ${row.jieqi}${row.jieqiTime ? `（交节 ${row.jieqiTime}）` : ""}`
              : undefined;
            return (
              <Button
                variant="ghost"
                size="field"
                motionPreset="none"
                key={row.date}
                type="button"
                role="gridcell"
                aria-label={row.date}
                aria-selected={active}
                title={termTooltip}
                tabIndex={row.date === confirmedPick ? 0 : -1}
                data-calendar-date={row.date}
                data-calendar-outside={current ? undefined : ""}
                data-calendar-today={isToday ? "" : undefined}
                className={[
                  "calendar-p4-cell grid h-auto min-h-[82px] min-w-0 content-start justify-items-stretch gap-1 rounded-none border-0 bg-xy-surface-raised px-2 py-1.5 text-left font-normal tracking-normal shadow-none hover:border-transparent hover:bg-xy-surface focus-visible:-outline-offset-2",
                  active ? "is-active" : "",
                  current ? "" : "is-outside",
                  isToday ? "is-today" : "",
                  isWeekend ? "is-weekend" : "",
                  extraClass || "",
                ].filter(Boolean).join(" ")}
                onClick={() => onSelect(row.date)}
                onKeyDown={(event) => {
                  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
                  const offset = ARROW_OFFSETS[event.key];
                  if (!offset) return;
                  const next = days[week * 7 + column + offset];
                  if (!next) return;
                  const target = gridRef.current?.querySelector<HTMLElement>(`[data-calendar-date="${next.date}"]`);
                  if (!target) return;
                  event.preventDefault();
                  target.focus();
                  target.scrollIntoView?.({ block: "nearest", inline: "nearest" });
                }}
              >
                <span className="calendar-p4-cell-top">
                  <strong className={`calendar-p4-cell-day${isToday ? " is-today-badge" : ""}`}>
                    {Number(row.date.slice(-2))}
                  </strong>
                  <span className={`calendar-p4-cell-lunar${row.jieqi ? " is-term" : ""}`}>
                    {lunarDayLabel(row)}
                  </span>
                </span>
                {current && readings ? (
                  readings(current)
                ) : (
                  <span className="calendar-p4-cell-gz">{row.dayGanZi}</span>
                )}
              </Button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
