import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { XQModal } from "../../components/xq-ui";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import { AlmanacDayGods, AlmanacDayHours, AlmanacDaySummary } from "../calendar/AlmanacDayCard";
import type { ZeriScanRow } from "./ZeriScanWorkbench";
import { parseZeriDate } from "./zeriPanelBits";

export function HuangliDayPopup({ row, onClose, finalFocus }: {
  row: ZeriScanRow | null;
  onClose: () => void;
  finalFocus: () => HTMLButtonElement | null;
}) {
  const date = parseZeriDate(row?.start);
  let day = null;
  if (date) {
    try { day = buildHuangliDay(date.y, date.m, date.d); }
    catch { /* The date may fall outside the calendar's calculation range. */ }
  }
  const range = row && (row.start === row.end ? row.start : `${row.start} ~ ${row.end}`);
  return <XQModal open={row !== null} title={range ? `${range} · 日课` : "日课"} onClose={onClose} finalFocus={finalFocus}>
    {day ? <div className="grid min-w-0 gap-(--xy-space-3)">
      <div className="calendar-day-reading"><AlmanacDaySummary day={day} /><AlmanacDayGods day={day} /></div>
      <AlmanacDayHours day={day} />
    </div> : <ResultFeedback compact empty="该日超出可算域。" />}
  </XQModal>;
}
