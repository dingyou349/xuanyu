import { Button } from "@/components/ui/button";
import { useState } from "react";
import { FieldSelect, SidebarSection } from "../../components/shared";
import { civilYmdExists } from "../../platform/calendar/civilCalendar";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import { TimePlaceControls, parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { type JinKouBirth } from "../../platform/jinkou/birth";
export { readJinKouBirth } from "../../platform/jinkou/birth";
export type { JinKouBirth } from "../../platform/jinkou/birth";

type BirthDraft = Omit<JinKouBirth, "latitude" | "longitude"> & { latitude: string | number; longitude: string | number };

export function JinKouBirthSection({ value, defaultPlace, defaultBoundary, onConfirm, title = "问测人出生时间", label = "问测人出生" }: {
  value: JinKouBirth | null;
  defaultPlace: Partial<TimePlaceValue>;
  defaultBoundary?: { after23NewDay: boolean; lateZiHourUseNextDay: boolean };
  onConfirm: (birth: JinKouBirth | null) => void;
  title?: string; label?: string;
}) {
  const newDraft = (): BirthDraft => {
    const zone = defaultPlace.zone || "+08:00";
    let now: { date: string; time: string };
    try { now = chartZoneCurrentCivil(new Date(), zone); }
    catch { now = chartZoneCurrentCivil(new Date(), "+08:00"); }
    return {
      date: defaultPlace.date || now.date, time: defaultPlace.time || now.time, zone,
      latitude: defaultPlace.latitude ?? "", longitude: defaultPlace.longitude ?? "", cityName: defaultPlace.cityName || "", gender: "male",
      after23NewDay: defaultBoundary?.after23NewDay ?? true, lateZiHourUseNextDay: defaultBoundary?.lateZiHourUseNextDay ?? true,
    };
  };
  const [draft, setDraft] = useState<BirthDraft>(() => value || newDraft());
  const [error, setError] = useState("");
  const update = (patch: Partial<BirthDraft>) => { setDraft(current => ({ ...current, ...patch })); setError(""); };
  const confirm = (place: TimePlaceValue) => {
    const date = /^(-?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(place.date.trim());
    const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(place.time.trim());
    const latitude = parseCoordinateDegrees(place.latitude, "latitude"), longitude = parseCoordinateDegrees(place.longitude, "longitude");
    if (!date || !civilYmdExists(Number(date[1]), Number(date[2]), Number(date[3])) || !time ||
        Number(time[1]) > 23 || Number(time[2]) > 59 || Number(time[3] || 0) > 59 || latitude === undefined || longitude === undefined) {
      setError("请填写有效的出生日期、时间和地点。"); return;
    }
    try { chartZoneCurrentCivil(new Date(), place.zone); } catch { setError("请选择有效的出生地时区。"); return; }
    const pad = (n: string) => n.padStart(2, "0");
    const year = `${Number(date[1]) < 0 ? "-" : ""}${String(Math.abs(Number(date[1]))).padStart(4, "0")}`;
    const next: JinKouBirth = { ...draft, ...place, date: `${year}-${pad(date[2])}-${pad(date[3])}`,
      time: `${pad(time[1])}:${time[2]}:${time[3] || "00"}`, latitude, longitude };
    setDraft(next); onConfirm(next); setError("");
  };
  const dirty = JSON.stringify(draft) !== JSON.stringify(value);
  return <SidebarSection title={title} storageKey={title === "问测人出生时间" ? "jinkou.birth" : "liureng.birth"} className="jinkou-birth-section">
    <TimePlaceControls label={label} className="jinkou-birth-time" value={draft} referenceView heading={null} onApply={confirm}
      onChange={place => update(place)} />
    <FieldSelect label="性别" value={draft.gender} onChange={gender => {
      if (gender === "unknown" || gender === "female" || gender === "male") {
        update({ gender });
        if (value) onConfirm({ ...value, gender });
      }
    }} options={[
      ...(draft.gender === "unknown" ? [{ value: "unknown", label: "未知" }] : []),
      { value: "female", label: "女" }, { value: "male", label: "男" },
    ]} />
    {dirty && <p className="jinkou-draft-note">出生资料需确认后才用于专题和行年。</p>}
    {error && <p role="alert">{error}</p>}
    {value && <div className="jinkou-birth-actions"><Button size="sm" onClick={() => { onConfirm(null); setDraft(newDraft()); }} variant="outline" type="button">清除出生资料</Button></div>}
  </SidebarSection>;
}
