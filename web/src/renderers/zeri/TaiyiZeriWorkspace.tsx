import { Button } from "@/components/ui/button";
import { useRef, useState } from "react";
import { ToastNotice } from "../../components/shared";
import { computeTaiyiScanPan } from "../../platform/zeri/taiyiZeriScanEngine.js";
import { TaiYiNativeBoard, type TaiyiSearchContext } from "../taiyi/TaiYiNativeBoard";
import { TaiyiZeriPanel } from "./TaiyiZeriPanel";
import { useZeriSaveCase, ZeriSaveCaseModal } from "./ZeriSaveCaseModal";
import { ZeriSearchDialog } from "./ZeriSearchDialog";
import { resolveZeriInitialSeed, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import { asZeriRecord, type ZeriRecord } from "./zeriTypes";
import "./tianxing-zeri-workspace.css";

interface TaiyiBoardParams extends ZeriRecord {
  date: string;
  time: string;
  zone: string;
  latitude?: number;
  longitude?: number;
  cityName?: string;
  place?: string;
  options: ZeriRecord;
}

interface TaiyiBoardState extends ZeriRecord {
  kind: "taiyi";
  params: TaiyiBoardParams;
}

/** Taiyi search always uses the hourly chart and the selected civil time. */
export function TaiyiZeriWorkspace({ chart, zone }: ZeriPanelProps) {
  const [board, setBoard] = useState<TaiyiBoardState>(() => {
    const { source, saved, geo, resolvedZone, now } = resolveZeriInitialSeed(chart, "taiyizeri", zone);
    return {
      ...(saved ? (asZeriRecord(chart) ?? {}) : {}),
      kind: "taiyi",
      params: {
        ...source,
        date: saved ? String(source.date || "") : now.date,
        time: saved ? String(source.time || "") : now.time,
        zone: resolvedZone,
        latitude: geo.lat === "" ? undefined : Number(geo.lat),
        longitude: geo.lon === "" ? undefined : Number(geo.lon),
        cityName: geo.pos,
        options: { ...(saved ? (asZeriRecord(source.options) ?? {}) : {}), style: 3, timeBasis: "direct", gameTheory: 0 },
      },
    };
  });
  const [context, setContext] = useState<TaiyiSearchContext | null>(null);
  const saveContextRef = useRef<TaiyiSearchContext | null>(null);
  const caseArchive = useZeriSaveCase({
    schema: "zeri-taiyi-v1",
    module: "taiyizeri",
    buildPayload: () => {
      const current = saveContextRef.current;
      const tp = current?.timePlace;
      const date = String(tp?.date || board.params?.date || "");
      const time = String(tp?.time || board.params?.time || "");
      const resolvedZone = String(tp?.zone || board.params?.zone || "+08:00");
      const options = { ...(board.params?.options || {}), ...(current?.options || {}), style: 3, timeBasis: "direct", gameTheory: 0 };
      const pan = date && time ? computeTaiyiScanPan({ zone: resolvedZone, ad: 1 }, options, date, time) : null;
      if (!pan) throw new Error("当前太乙择日盘面尚未生成，请先确认有效日期与时刻。");
      const params = {
        ...(board.params || {}),
        date,
        time,
        zone: resolvedZone,
        ...(tp?.latitude !== undefined && tp.latitude !== "" ? { latitude: Number(tp.latitude) } : {}),
        ...(tp?.longitude !== undefined && tp.longitude !== "" ? { longitude: Number(tp.longitude) } : {}),
        ...(tp?.cityName ? { cityName: tp.cityName, place: tp.cityName } : {}),
        options,
      };
      return {
        params: JSON.parse(JSON.stringify(params)),
        result: JSON.parse(JSON.stringify({ pan })),
      };
    },
  });
  const adopt = (payload: ZeriAdoptPayload, frozen: Record<string, unknown>) => {
    setBoard((previous) => {
      const params = previous.params;
      const options: ZeriRecord = { ...params.options, ...context?.options, ...frozen, style: 3, timeBasis: "direct", gameTheory: 0 };
      return {
        kind: "taiyi",
        params: {
          ...params,
          date: payload.dateStr,
          time: payload.timeStr,
          zone: payload.zone,
          latitude: payload.latitude ?? params.latitude,
          longitude: payload.longitude ?? params.longitude,
          ...(payload.pos ? { cityName: payload.pos, place: payload.pos } : {}),
          options,
        },
      };
    });
    caseArchive.clearMessage();
  };
  const summarySource = saveContextRef.current?.timePlace;
  const summaryText = [
    `${summarySource?.date || board.params?.date || ""} ${summarySource?.time || board.params?.time || ""}`.trim(),
    summarySource?.cityName || board.params?.cityName || "",
    summarySource?.zone || board.params?.zone || "",
  ].filter(Boolean).join(" · ");

  return <section className="taiyi-zeri-workspace" aria-label="太乙择日工作台">
    <ToastNotice message={caseArchive.message} tone="success" onConsumed={caseArchive.clearMessage} />
    <TaiYiNativeBoard chart={board} zeriMode renderZeriSearch={readContext => (
      <>
        <ZeriSearchDialog label="太乙择日…" title="太乙择日·择时工作台" onOpen={() => setContext(readContext())}>
          {close => context && <TaiyiZeriPanel compact chart={{ params: { ...board.params, ...context.timePlace } }}
            dateStr={context.timePlace.date} timeStr={context.timePlace.time} zone={context.timePlace.zone}
            initialScanOptions={context.options} onPickSearch={(payload, options) => {
              adopt(payload, options);
              close();
            }} />}
        </ZeriSearchDialog>
        <Button size="sm" variant="outline" type="button" onClick={() => {
          const current = readContext();
          saveContextRef.current = current;
          caseArchive.openWith(`太乙 ${current.timePlace.date} ${current.timePlace.time}`);
        }}>存为事盘</Button>
        {/* Keep dialogs inside the settings sheet so nested focus and accessibility work on phones. */}
        <ZeriSaveCaseModal controller={caseArchive} idPrefix="taiyi-case" summary={summaryText} />
      </>
    )} />
  </section>;
}
