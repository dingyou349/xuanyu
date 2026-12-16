import { Table as SharedTable } from "@/components/ui/table";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useState } from "react";
import { FieldSelect } from "../../components/shared";
import { civilJuldayDisplay } from "../../platform/calendar/civilCalendar";
import { parseDateTimeParts } from "../../platform/calendar/dateTimeParse";
import { rectificationHits, SA_RATE } from "../../platform/relative/uranianDial.js";
import { UranianReadingCard } from "./UranianReadingCard";
import { isRecord, type UranianRecord } from "./uranianDialModel";

type Point = { id: string; lon: number };
type RectifyEvent = { label: string; date: string; type: string };
type RectifyHit = { angle: string; factor: string; sep: number };
type RectifyRow = { event: string; arc: number; hits: RectifyHit[] };

const TYPES = [
  ["marriage", "婚姻"], ["children", "生育"], ["career", "事业"],
  ["move", "迁居"], ["loss", "丧亲"], ["accident", "意外"], ["other", "其他"],
];
const SA_RATE_MAP = SA_RATE as Record<string, number>;

function eventMoment(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(0, 0, 0, 0);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

// The reference converts the birth chart's Julian day to an instant, while
// the event date picker represents midnight in the browser's local zone.
function birthInstant(params: UranianRecord): number | null {
  const value = params.date && params.time ? `${params.date} ${params.time}` : String(params.birth || "");
  const parts = parseDateTimeParts(value);
  if (!parts || !parts.year) return null;
  const options = isRecord(params.options) ? params.options : undefined;
  const year = parts.year > 0 && Number(params.ad ?? options?.ad) < 0 ? -parts.year : parts.year;
  const zone = String(params.zone ?? options?.zone ?? "").trim();
  const match = /^([+-])(\d{2}):?(\d{2})(?::(\d{2}))?$/.exec(zone);
  if (!match || Number(match[2]) > 14 || Number(match[3]) > 59 || Number(match[4] || 0) > 59 ||
    (Number(match[2]) === 14 && Number(match[3]) !== 0)) return null;
  // The reference DateTime.getZoneJdn uses hours and minutes for this calculation.
  const zoneHours = (Number(match[2]) + Number(match[3]) / 60) * (match[1] === "-" ? -1 : 1);
  const jd = civilJuldayDisplay(year, parts.month, parts.day, 12) +
    (parts.hour + parts.minute / 60 + parts.second / 3600 - zoneHours) / 24 - 0.5;
  return Number.isFinite(jd) ? (jd - 2440587.5) * 86400000 : null;
}

export function UranianRectifyPanel({ params, points, base, orb, saKey, storedEvents, onEvents, name, openPanels, onPanelOpen }: {
  params: UranianRecord; points: Point[]; base: number; orb: number; saKey: string;
  storedEvents: unknown; onEvents: (events: RectifyEvent[]) => void; name: (id?: string) => string;
  openPanels: string[]; onPanelOpen: (id: string, open: boolean) => void;
}) {
  const [ascNudge, setAscNudge] = useState(0);
  const events: RectifyEvent[] = Array.isArray(storedEvents) ? storedEvents.map((raw) => {
    const e = isRecord(raw) ? raw : {};
    return {
      label: typeof e.label === "string" ? e.label : "",
      date: typeof e.date === "string" ? e.date.slice(0, 10) : "",
      type: typeof e.type === "string" && TYPES.some(([key]) => key === e.type) ? e.type : "other",
    };
  }) : [];
  const birth = birthInstant(params);
  const mc = points.find((point) => point.id === "MC")?.lon;
  const asc = points.find((point) => point.id === "Asc")?.lon;
  const angles: { mc?: number; asc?: number } = {};
  if (typeof mc === "number" && Number.isFinite(mc)) angles.mc = mc;
  if (typeof asc === "number" && Number.isFinite(asc)) angles.asc = ((asc + ascNudge) % 360 + 360) % 360;
  const inputs = events.map((event, index) => {
    const when = eventMoment(event.date);
    const years = birth != null && when ? (when.getTime() - birth) / (86400000 * 365.2422) : NaN;
    return { label: event.label.trim() || `事件${index + 1}`, years };
  });
  const rows = rectificationHits(inputs, angles, points, base, orb, SA_RATE_MAP[saKey] || SA_RATE_MAP.naibod) as RectifyRow[];
  const total = rows.reduce((sum, row) => sum + row.hits.length, 0);
  const patch = (index: number, update: Partial<RectifyEvent>) =>
    onEvents(events.map((event, i) => (i === index ? { ...event, ...update } : event)));

  return <UranianReadingCard id="rectify" openPanels={openPanels} onOpen={onPanelOpen} summary={<>校时 · 只读预览 {events.length || ""}</>}>
    <p>录入已知人生事件，推进 MC/Asc 查看命中；只预览，不改盘。1°MC≈4 分；1°弧≈1 年（{({ oneDeg: "1°/年", cardan: "59′12″", naibod: "均日弧" } as Record<string, string>)[saKey] || "均日弧"}）。</p>
    {!events.length && <p>暂无事件，点下方「+ 事件」添加。</p>}
    {events.map((event, index) => <div className="uranian-rectify-event" key={index}>
      <ShadcnInput unstyled aria-label={`事件日期 ${index + 1}`} type="date" value={event.date} onChange={(e) => patch(index, { date: e.target.value })} />
      <div className="uranian-rectify-type"><FieldSelect ariaLabel={`事件类型 ${index + 1}`} value={event.type}
        onChange={(value) => patch(index, { type: value })} options={TYPES.map(([value, label]) => ({ value, label }))} /></div>
      <ShadcnInput unstyled aria-label={`事件备注 ${index + 1}`} placeholder="备注" value={event.label} onChange={(e) => patch(index, { label: e.target.value })} />
      <ShadcnButton unstyled type="button" aria-label={`删除事件 ${index + 1}`} onClick={() => onEvents(events.filter((_, i) => i !== index))}>删</ShadcnButton>
    </div>)}
    <ShadcnButton unstyled type="button" onClick={() => onEvents([...events, { label: "", date: "", type: "other" }])}>+ 事件</ShadcnButton>
    {angles.asc !== undefined ? <div>
      <div>建议 Asc 微调 {ascNudge > 0 ? "+" : ""}{ascNudge.toFixed(2)}°（约 {(ascNudge * 4).toFixed(1)} 分钟出生时间）
        <Slider thumbLabel="Asc 微调" min={-3} max={3} step={0.05} value={ascNudge} onValueChange={setAscNudge} />
      </div>
      <small>命中合计 {total} · 只预览，不改盘</small>
    </div> : <p>本命缺 Asc，无法微调（仍可看 MC 推进命中）。</p>}
    {!!rows.length && <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }}><thead><tr><th>事件</th><th>弧°</th><th>命中（轴→本命因子）</th></tr></thead>
      <tbody>{rows.map((row, index) => <tr key={index}><td>{row.event}</td>
        <td>{Number.isFinite(row.arc) ? row.arc.toFixed(2) : "—"}</td><td>{row.hits.length ? row.hits.slice(0, 8).map((hit, i) =>
          <span key={i} style={{ marginRight: 8, whiteSpace: "nowrap" }}>{hit.angle} → {name(hit.factor)} · {hit.sep.toFixed(2)}°</span>) : "无命中"}</td>
      </tr>)}</tbody></SharedTable>}
  </UranianReadingCard>;
}
