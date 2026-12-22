import { useMemo } from "react";
import { formatLocalDateStr } from "../../companion/dailyRhythmEngine";
import {
  MOOD_META,
  type DailyCheckInRecord,
  type JournalEntryRecord,
} from "../../companion/observationJournalStore";

export interface JournalHeatmapCalendarProps {
  checkIns: DailyCheckInRecord[];
  entries: JournalEntryRecord[];
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
  days?: number;
}

interface DayCell {
  date: string;
  mood?: DailyCheckInRecord["mood"];
  entryCount: number;
  title: string;
}

/**
 * Day One / habit-tracker style 84-day semantic rhythm heatmap calendar.
 * Click any date cell to filter check-ins & journal entries for that exact day.
 */
export function JournalHeatmapCalendar({
  checkIns,
  entries,
  selectedDate,
  onSelectDate,
  days = 84,
}: JournalHeatmapCalendarProps) {
  const cells = useMemo<DayCell[]>(() => {
    const checkInByDate = new Map(checkIns.map((c) => [c.date, c]));
    const entryCountByDate = new Map<string, number>();
    for (const e of entries) {
      entryCountByDate.set(e.date, (entryCountByDate.get(e.date) || 0) + 1);
    }
    const today = new Date();
    const out: DayCell[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const dateStr = formatLocalDateStr(d);
      const ci = checkInByDate.get(dateStr);
      const count = entryCountByDate.get(dateStr) || 0;
      const parts = [dateStr];
      if (ci) parts.push(`体感：${MOOD_META[ci.mood].label}`);
      if (count > 0) parts.push(`手账 ${count} 条`);
      if (!ci && count === 0) parts.push("无记录");
      out.push({
        date: dateStr,
        mood: ci?.mood,
        entryCount: count,
        title: parts.join(" · "),
      });
    }
    return out;
  }, [checkIns, days, entries]);

  return (
    <div className="xy-journal-heatmap-wrap" aria-label="近 12 周观象热力日历" data-testid="journal-heatmap">
      <div className="xy-journal-heatmap-head">
        <span className="xy-journal-block-title">近 12 周观象热力日历</span>
        <div className="xy-journal-heatmap-legend" aria-hidden="true">
          <span className="xy-journal-legend-item"><i className="xy-hm-dot" data-tone="smooth" />顺遂</span>
          <span className="xy-journal-legend-item"><i className="xy-hm-dot" data-tone="steady" />平稳</span>
          <span className="xy-journal-legend-item"><i className="xy-hm-dot" data-tone="bumpy" />有阻</span>
          <span className="xy-journal-legend-item"><i className="xy-hm-dot" data-tone="entry" />仅手账</span>
        </div>
      </div>

      <div className="xy-journal-heatmap-grid" role="grid" aria-label="按日期筛选观象记录">
        {cells.map((cell) => {
          const isSelected = selectedDate === cell.date;
          const tone = cell.mood ? cell.mood : cell.entryCount > 0 ? "entry" : "empty";
          return (
            <button
              key={cell.date}
              type="button"
              className={`xy-journal-hm-cell${isSelected ? " is-selected" : ""}`}
              data-tone={tone}
              title={cell.title}
              aria-label={cell.title}
              aria-pressed={isSelected}
              onClick={() => onSelectDate(isSelected ? null : cell.date)}
            />
          );
        })}
      </div>
    </div>
  );
}
