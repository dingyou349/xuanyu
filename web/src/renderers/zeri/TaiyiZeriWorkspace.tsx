import { useState } from "react";
import { zeriCaseSubtab } from "../../platform/zeri/zeriCase";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { TaiYiNativeBoard, type TaiyiSearchContext } from "../taiyi/TaiYiNativeBoard";
import { TaiyiZeriPanel } from "./TaiyiZeriPanel";
import { ZeriSearchDialog } from "./ZeriSearchDialog";
import { zeriGeoFromChart, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import "./TianxingZeriWorkspace.css";

/** Taiyi search always uses the hourly chart and the selected civil time. */
export function TaiyiZeriWorkspace({ chart, zone }: ZeriPanelProps) {
  const [board, setBoard] = useState<any>(() => {
    const source = chart?.params || {};
    const saved = zeriCaseSubtab(chart) === "taiyizeri";
    const geo = zeriGeoFromChart(chart);
    const resolvedZone = String(zone || source.zone || "+08:00");
    let now = { date: "", time: "" };
    try { now = chartZoneCurrentCivil(new Date(), resolvedZone); } catch { /* Board presents its time error. */ }
    return {
      ...(saved ? chart : {}), kind: "taiyi",
      params: { ...source, date: saved ? String(source.date || "") : now.date, time: saved ? String(source.time || "") : now.time,
        zone: resolvedZone,
        latitude: geo.lat === "" ? undefined : Number(geo.lat), longitude: geo.lon === "" ? undefined : Number(geo.lon),
        cityName: geo.pos, options: { ...(saved ? source.options || {} : {}), style: 3, timeBasis: "direct", gameTheory: 0 } },
    };
  });
  const [context, setContext] = useState<TaiyiSearchContext | null>(null);
  const adopt = (payload: ZeriAdoptPayload, frozen: Record<string, unknown>) => {
    setBoard((previous: any) => {
      const params = previous.params || {};
      const options = { ...params.options, ...context?.options, ...frozen, style: 3, timeBasis: "direct", gameTheory: 0 };
      return { kind: "taiyi", params: { ...params, date: payload.dateStr, time: payload.timeStr, zone: payload.zone,
        latitude: payload.latitude ?? params.latitude, longitude: payload.longitude ?? params.longitude,
        ...(payload.pos ? { cityName: payload.pos, place: payload.pos } : {}), options } };
    });
  };
  return <section className="taiyi-zeri-workspace" aria-label="太乙择日工作台">
    <TaiYiNativeBoard chart={board} zeriMode renderZeriSearch={readContext => (
      <ZeriSearchDialog label="太乙择日…" title="太乙择日·择时工作台" onOpen={() => setContext(readContext())}>
        {close => context && <TaiyiZeriPanel compact chart={{ params: { ...board.params, ...context.timePlace } }}
          dateStr={context.timePlace.date} timeStr={context.timePlace.time} zone={context.timePlace.zone}
          initialScanOptions={context.options} onPickSearch={(payload, options) => {
            adopt(payload, options);
            close();
          }} />}
      </ZeriSearchDialog>
    )} />
  </section>;
}
