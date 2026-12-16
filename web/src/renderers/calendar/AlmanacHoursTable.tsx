import { Table } from "@/components/ui/table";
import type { buildHuangliDay } from "../../platform/calendar/huangliDay.js";

type AlmanacHour = {
  ganzhi: string;
  range: string;
  tianshen: string;
  luck: string;
  yi?: string[];
  ji?: string[];
  chong: string;
  sha: string;
};

function hourMatchesRange(range: string, selectedHour: number | undefined): boolean {
  if (typeof selectedHour !== "number" || !Number.isFinite(selectedHour)) return false;
  const match = /^(\d{2}):\d{2}-(\d{2}):\d{2}$/.exec(String(range || "").trim());
  if (!match) return false;
  const start = Number(match[1]);
  const end = Number(match[2]);
  if (start <= end) return selectedHour >= start && selectedHour <= end;
  return selectedHour >= start || selectedHour <= end;
}

export function AlmanacHoursTable({
  day,
  compact = false,
  selectedHour,
  onSelectHour,
}: {
  day: ReturnType<typeof buildHuangliDay>;
  compact?: boolean;
  selectedHour?: number;
  onSelectHour?: (hour: number) => void;
}) {
  const times: AlmanacHour[] = day.times || [];
  if (compact && !times.length) return <p role="status">该日暂无时辰资料。</p>;

  return (
    <Table
      density="compact"
      stickyHeader={!compact}
      stickyFirstColumn={!compact}
      wrap
      fitToPane={compact}
      containerProps={compact ? undefined : { className: "desktop-table-container calendar-p4-hours" }}
      className={compact ? "calendar-hours-table" : "xuanyu-pd-pixel-table calendar-hours-table"}
      aria-label="时辰吉凶"
    >
      <thead>
        <tr>
          <th scope="col" className="calendar-hours-col-nowrap">时辰</th>
          <th scope="col" className={compact ? "w-2/5 calendar-hours-col-nowrap" : "calendar-hours-col-nowrap"}>时间</th>
          <th scope="col" className="calendar-hours-col-nowrap">天神</th>
          <th scope="col" className="calendar-hours-col-nowrap">吉凶</th>
          {!compact && (
            <>
              <th scope="col">宜</th>
              <th scope="col">忌</th>
              <th scope="col" className="calendar-hours-col-nowrap">冲煞</th>
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {times.map((time) => {
          const isSelected = hourMatchesRange(time.range, selectedHour);
          const startHour = Number(String(time.range || "").slice(0, 2));
          return (
            <tr
              key={`${time.ganzhi}:${time.range}`}
              className={isSelected ? "is-selected-hour" : undefined}
              onClick={
                onSelectHour && Number.isInteger(startHour)
                  ? () => onSelectHour(startHour)
                  : undefined
              }
            >
              <th scope="row" className="calendar-hours-col-nowrap">{time.ganzhi}</th>
              <td className="calendar-hours-col-nowrap xy-telemetry-num">{time.range}</td>
              <td className="calendar-hours-col-nowrap">{time.tianshen}</td>
              <td
                className={`calendar-hours-col-nowrap font-semibold ${
                  time.luck === "吉"
                    ? "text-xy-success"
                    : time.luck === "凶"
                      ? "text-xy-danger"
                      : ""
                }`}
              >
                {time.luck || (compact ? "—" : "")}
              </td>
              {!compact && (
                <>
                  <td>{(time.yi || []).join("、") || "—"}</td>
                  <td>{(time.ji || []).join("、") || "—"}</td>
                  <td className="calendar-hours-col-nowrap">冲{time.chong} 煞{time.sha}</td>
                </>
              )}
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
