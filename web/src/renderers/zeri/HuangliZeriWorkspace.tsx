import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { XQInput, XQModal, XQTextArea, XQToastNotice } from "../../components/xq-ui";
import { archiveRepository } from "../../archive/repository";
import { zeriCaseSubtab } from "../../platform/zeri/zeriCase";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { CalendarAlmanacBoard } from "../calendar/CalendarAlmanacBoard";
import { HuangliZeriPanel } from "./HuangliZeriPanel";
import { ZeriSearchDialog } from "./ZeriSearchDialog";
import { zeriGeoFromChart, type ZeriPanelProps } from "./zeriPanelBits";
import "./TianxingZeriWorkspace.css";

type Selection = { date: string; hour: number; day: any };

/** Calendar and search share a date, while the search retains its own draft. */
export function HuangliZeriWorkspace({ chart, zone }: ZeriPanelProps) {
  const effectiveZone = String(zone || chart?.params?.zone || "+08:00");
  const [initial] = useState(() => {
    const saved = zeriCaseSubtab(chart) === "huanglizeri";
    let current = "";
    try { current = chartZoneCurrentCivil(new Date(), effectiveZone).date; }
    catch { /* Calendar defaults to the local civil date if the zone is invalid. */ }
    return { date: saved ? String(chart.params?.date || current) : current,
      time: saved ? String(chart.params?.time || "12:00:00") : "12:00:00" };
  });
  const [date, setDate] = useState(initial.date);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseError, setCaseError] = useState("");
  const [caseMessage, setCaseMessage] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);
  const ready = selection && selection.date === date && selection.day;
  const saveCase = async () => {
    if (!ready || caseBusy) return;
    const name = caseName.trim();
    if (!name) { setCaseError("请输入事件名称。"); return; }
    const geo = zeriGeoFromChart(chart);
    if (!geo.lat || !geo.lon) { setCaseError("当前档案缺少经纬度，无法保存事件盘。"); return; }
    setCaseBusy(true); setCaseError("");
    try {
      const source = chart?.params || {};
      const params = JSON.parse(JSON.stringify({ ...source, date: selection.date,
        time: `${String(selection.hour).padStart(2, "0")}:00:00`, hour: selection.hour, zone: effectiveZone,
        latitude: Number(geo.lat), longitude: Number(geo.lon),
        gender: typeof source.gender === "string" ? source.gender : source.gender === 0 ? "female" : "male" }));
      const result = JSON.parse(JSON.stringify({ day: selection.day }));
      await archiveRepository.saveLocal({ kind: "zeri", name, params, result,
        coreVersion: "zeri-huangli-v1", calculatedAt: new Date().toISOString() },
        { recordType: "case", name, notes: caseNotes, settings: { schema: "zeri-huangli-v1", module: "huanglizeri" } });
      setCaseOpen(false); setCaseMessage("事件盘已保存到本地档案。");
    } catch (error) { setCaseError(error instanceof Error ? error.message : String(error)); }
    finally { setCaseBusy(false); }
  };
  return <section className="huangli-zeri-workspace" aria-label="黄历择日工作台">
    <XQToastNotice message={caseMessage} tone="success" onConsumed={() => setCaseMessage("")} />
    <CalendarAlmanacBoard zeriMode selectedDate={date}
      chart={{ ...chart, kind: "calendar", params: { ...chart?.params, date: initial.date, time: initial.time, hour: Number(initial.time.slice(0, 2)) } }}
      onSelectionChange={next => { setSelection(next); setDate(next.date); }}
      actions={<>
        <ZeriSearchDialog label="黄历择日…" title="黄历择日·择吉工作台">
          {close => <HuangliZeriPanel compact dateStr={date} zone={effectiveZone} onPickDate={next => {
            setDate(next); close(); setCaseMessage("");
          }} />}
        </ZeriSearchDialog>
        <Button size="sm" disabled={!ready} onClick={() => { setCaseName(`黄历 ${selection?.date || ""}`); setCaseNotes(""); setCaseError(""); setCaseMessage(""); setCaseOpen(true); }} variant="outline" type="button">存为事盘</Button>
    <XQModal open={caseOpen} title="存为事盘" width={420} closable={!caseBusy} onClose={() => { if (!caseBusy) setCaseOpen(false); }} footer={<>
      <Button disabled={caseBusy} onClick={() => setCaseOpen(false)} variant="outline" type="button">取消</Button>
      <Button variant="default" loading={caseBusy} onClick={() => void saveCase()} type="button">保存事盘</Button>
    </>}>
      <div className="tianxing-field"><label htmlFor="huangli-case-name">事件名称</label><XQInput id="huangli-case-name" aria-label="事件名称" value={caseName} maxLength={80} onChange={event => setCaseName(event.target.value)} /></div>
      <div className="tianxing-field"><label htmlFor="huangli-case-notes">备注</label><XQTextArea id="huangli-case-notes" aria-label="备注" value={caseNotes} maxLength={20000} onChange={event => setCaseNotes(event.target.value)} /></div>
      <p>{selection?.date}</p>{caseError && <ResultFeedback  error={<>{caseError}</>} />}
    </XQModal>
      </>} />
    

  </section>;
}
