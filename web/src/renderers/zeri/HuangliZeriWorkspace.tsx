import { Button } from "@/components/ui/button";
import { useState } from "react";
import { ToastNotice } from "../../components/shared";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { zeriCaseSubtab } from "../../platform/zeri/zeriCase";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { CalendarAlmanacBoard } from "../calendar/CalendarAlmanacBoard";
import type { AlmanacDay, CalendarChartInput, CalendarChartParams } from "../calendar/calendarTypes";
import { HuangliZeriPanel } from "./HuangliZeriPanel";
import { useZeriSaveCase, ZeriSaveCaseModal } from "./ZeriSaveCaseModal";
import { ZeriSearchDialog } from "./ZeriSearchDialog";
import { zeriGeoFromChart, type ZeriPanelProps } from "./zeriPanelBits";
import { asZeriRecord, chartOwnParams } from "./zeriTypes";
import "./tianxing-zeri-workspace.css";

type Selection = { date: string; hour: number; day: AlmanacDay };

/** Calendar and search share a date, while the search retains its own draft. */
export function HuangliZeriWorkspace({ chart, zone, referenceDate }: ZeriPanelProps) {
  const chartParams = chartOwnParams(chart);
  const effectiveZone = String(zone || chartParams.zone || "+08:00");
  const [initial] = useState(() => {
    const saved = zeriCaseSubtab(chart) === "huanglizeri";
    let current = "";
    try { current = chartZoneCurrentCivil(new Date(), effectiveZone).date; }
    catch { /* Calendar defaults to the local civil date if the zone is invalid. */ }
    const requestedDate = referenceDate && parseCivilInputDate(referenceDate) ? referenceDate : current;
    return { date: saved ? String(chartParams.date || current) : requestedDate,
      time: saved ? String(chartParams.time || "12:00:00") : "12:00:00" };
  });
  const [date, setDate] = useState(initial.date);
  const [selection, setSelection] = useState<Selection | null>(null);
  const ready = selection && selection.date === date && selection.day;
  const caseArchive = useZeriSaveCase({
    schema: "zeri-huangli-v1",
    module: "huanglizeri",
    successMessage: "事件盘已保存到本地档案。",
    validate: () => {
      const geo = zeriGeoFromChart(chart);
      return !geo.lat || !geo.lon ? "当前档案缺少经纬度，无法保存事件盘。" : null;
    },
    buildPayload: () => {
      if (!ready) return null;
      const geo = zeriGeoFromChart(chart);
      const source = chartParams;
      return {
        params: JSON.parse(JSON.stringify({ ...source, date: selection.date,
          time: `${String(selection.hour).padStart(2, "0")}:00:00`, hour: selection.hour, zone: effectiveZone,
          latitude: Number(geo.lat), longitude: Number(geo.lon),
          gender: typeof source.gender === "string" ? source.gender : source.gender === 0 ? "female" : "male" })),
        result: JSON.parse(JSON.stringify({ day: selection.day })),
      };
    },
  });
  const calendarChart: CalendarChartInput = {
    ...(asZeriRecord(chart) ?? {}),
    kind: "calendar",
    params: { ...(chartParams as CalendarChartParams), date: initial.date, time: initial.time, hour: Number(initial.time.slice(0, 2)) },
  };
  return <section className="huangli-zeri-workspace" aria-label="黄历择日工作台">
    <ToastNotice message={caseArchive.message} tone="success" onConsumed={caseArchive.clearMessage} />
    <CalendarAlmanacBoard zeriMode selectedDate={date}
      chart={calendarChart}
      onSelectionChange={next => { setSelection(next); setDate(next.date); }}
      actions={<>
        <ZeriSearchDialog label="黄历择日…" title="黄历择日·择吉工作台">
          {close => <HuangliZeriPanel compact dateStr={date} zone={effectiveZone} onPickDate={next => {
            setDate(next); close(); caseArchive.clearMessage();
          }} />}
        </ZeriSearchDialog>
        <Button size="sm" disabled={!ready} onClick={() => caseArchive.openWith(`黄历 ${selection?.date || ""}`)} variant="outline" type="button">存为事盘</Button>
        <ZeriSaveCaseModal controller={caseArchive} idPrefix="huangli-case" summary={selection?.date} />
      </>} />
  </section>;
}
