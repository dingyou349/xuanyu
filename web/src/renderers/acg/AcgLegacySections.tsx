import React from "react";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { PlanetIcon } from "@/components/shared/PlanetIcon";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Button as ShadcnButton } from "@/components/ui/button";
import { FieldSelect } from "@/components/shared/FieldSelect";
import {
  AstroLines, AsteroidLines,
  ACG_ANGLE_ORDER, ACG_ANGLE_CONST, ACG_ANGLE_CN, ACG_PLANET_CN,
  fmtAcgLat, fmtAcgLon,
  type AcgLineRow, type AcgPointReport,
} from "../../platform/acg";
import {
  ACG_POINT_SOURCE_NOTE,
  MUNDANE_EVENTS,
  MUNDANE_EVENT_LABEL,
  acgGlyph,
  mappingAngle,
  type AcgPanelProps,
  type MundaneEvent,
} from "./acgPanelHelpers";

export function AcgNotice({ title, body, extra }: { title: string; body: string; extra?: React.ReactNode }) {
  return (
    <Alert role="status" className="acg-notice text-xs">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{body}</AlertDescription>
      {extra}
    </Alert>
  );
}

export function AcgBirthSummary({ dateStr, timeStr, zone, lon, lat }: AcgPanelProps) {
  const item = (label: string, value: string | null) => (
    <span style={{ fontSize: 12, opacity: value ? 0.85 : 0.5, marginRight: 10 }}>
      {label}：{value || "暂无数据"}
    </span>
  );
  return (
    <SharedCard size="sm" className={`${INFO_CARD} acg-birth flex-row flex-wrap gap-0.5 text-xs`}>
      {item("出生日期", dateStr || null)}
      {item("时刻", timeStr || null)}
      {item("时区", zone || null)}
      {item("纬度", typeof lat === "number" && Number.isFinite(lat) ? fmtAcgLat(lat) : null)}
      {item("经度", typeof lon === "number" && Number.isFinite(lon) ? fmtAcgLon(lon) : null)}
    </SharedCard>
  );
}

export function AcgLineSelector({ lines, onToggle, onSelect, onClear, open, onToggleOpen, selected }: {
  lines: Set<string>;
  onToggle: (lineId: string) => void;
  onSelect: () => void;
  onClear: () => void;
  open: boolean;
  onToggleOpen: () => void;
  selected: number;
}) {
  const bodies: string[] = (AstroLines as string[]).concat(AsteroidLines as string[]);
  return (
    <SharedCard size="sm" className={`${INFO_CARD} acg-lines-selector gap-0 text-xs`}>
      <div style={{ display: "flex", gap: 8, marginBottom: open ? 6 : 0, alignItems: "center", flexWrap: "wrap" }}>
        <ShadcnButton size="xs" variant="outline" type="button" aria-expanded={open} className={open ? "border-xy-accent bg-xy-accent-soft text-xy-accent" : undefined} onClick={onToggleOpen}>
          {open ? "收起线选择" : `展开线选择（已选 ${selected}）`}
        </ShadcnButton>
        {open ? (
          <>
            <ShadcnButton size="xs" variant="outline" type="button" onClick={onSelect}>全选（主线）</ShadcnButton>
            <ShadcnButton size="xs" variant="outline" type="button" onClick={onClear}>全部清除</ShadcnButton>
            <span style={{ fontSize: 11, opacity: 0.55, alignSelf: "center" }}>小行星线默认不勾选（默认口径）</span>
          </>
        ) : null}
      </div>
      {open ? bodies.map((planet) => (
        <div key={planet} style={{ display: "flex", alignItems: "center", gap: 6, padding: "2px 0" }}>
          <span className="inline-flex items-center gap-1" style={{ fontSize: 12, minWidth: 62 }}>
            <PlanetIcon planet={planet} size={14} fallback={<span style={{ fontFamily: "ywastro" }}>{acgGlyph(planet)}</span>} />
            {ACG_PLANET_CN[planet] || planet}
          </span>
          {ACG_ANGLE_ORDER.map((angle) => {
            const lineId = `${planet}:${ACG_ANGLE_CONST[angle]}`;
            return (
              <ShadcnButton size="xs" variant="outline" key={angle} type="button" aria-pressed={lines.has(lineId)} className={lines.has(lineId) ? "border-xy-accent bg-xy-accent-soft text-xy-accent" : undefined} onClick={() => onToggle(lineId)}>
                {ACG_ANGLE_CN[angle]}
              </ShadcnButton>
            );
          })}
        </div>
      )) : null}
    </SharedCard>
  );
}

export function AcgLineTable({ rows }: { rows: AcgLineRow[] }) {
  if (!rows.length) {
    return <div style={{ fontSize: 12, opacity: 0.6 }}>未选择任何行星线。</div>;
  }
  return (
    <SharedCard size="sm" className={`${INFO_CARD} acg-line-table gap-0 text-xs`}>
      {rows.map((row) => (
        <div key={row.lineId} style={{ padding: "6px 0", borderBottom: "1px solid rgba(128,128,128,0.16)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5 }}>
            <span className="inline-flex items-center gap-1">
              <PlanetIcon planet={row.planet} size={14} fallback={<span style={{ fontFamily: "ywastro" }}>{acgGlyph(row.planet)}</span>} />
              <PlanetIcon planet={ACG_ANGLE_CONST[row.angle]} size={13} fallback={<span style={{ fontFamily: "ywastro" }}>{acgGlyph(ACG_ANGLE_CONST[row.angle])}</span>} />
              {row.planetCN} {row.angleCN}
            </span>
            <span style={{ opacity: 0.85 }}>{row.display}{row.points ? `（${row.points} 点曲线）` : ""}</span>
          </div>
          {row.interp ? <div style={{ fontSize: 11.5, lineHeight: 1.6, opacity: 0.7, marginTop: 2 }}>{row.interp}</div> : null}
        </div>
      ))}
    </SharedCard>
  );
}

export function AcgMundaneEventCard({
  dateStr,
  eventKind,
  eventDirection,
  mundane,
  onKindChange,
  onDirectionChange,
}: {
  dateStr?: string;
  eventKind: string;
  eventDirection: "next" | "prev";
  mundane: { data: MundaneEvent | null; error: string | null; pending: boolean };
  onKindChange: (next: string) => void;
  onDirectionChange: (next: "next" | "prev") => void;
}) {
  return (
    <SharedCard size="sm" className={`${INFO_CARD} acg-mundane-event gap-0 text-xs`} aria-label="世运事件查询">
      <SectionHeader title="世运事件" className="mb-1" />
      <div style={{ fontSize: 11.5, opacity: 0.72, lineHeight: 1.6 }}>
        按本命日期与时区查询该方向最近一次事件的精确时刻；未命中时将如实说明。
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6, alignItems: "center" }}>
        <FieldSelect
          ariaLabel="世运事件种类"
          value={eventKind}
          onChange={onKindChange}
          options={[{ value: "", label: "选择事件…" }, ...MUNDANE_EVENTS.map(([value, label]) => ({ value, label }))]}
        />
        <FieldSelect<"next" | "prev">
          ariaLabel="世运事件方向"
          value={eventDirection}
          onChange={onDirectionChange}
          options={[
            { value: "next", label: "之后最近一次" },
            { value: "prev", label: "之前最近一次" },
          ]}
        />
        {!dateStr ? <span style={{ fontSize: 11.5, color: "var(--xy-warning)" }}>暂无数据：缺少出生日期</span> : null}
      </div>
      {mundane.pending ? <div style={{ marginTop: 6, fontSize: 12 }}>推算中…</div> : null}
      {mundane.error ? (
        <div role="alert" style={{ marginTop: 6, fontSize: 12, color: "var(--xy-warning)", lineHeight: 1.6 }}>{mundane.error}</div>
      ) : null}
      {mundane.data ? (
        <div className="acg-mundane-event-result" aria-label="世运事件结果" style={{ marginTop: 6, fontSize: 12.5, lineHeight: 1.7 }}>
          <div>
            {MUNDANE_EVENT_LABEL[mundane.data.kind] || mundane.data.kind}：
            <b>{mundane.data.date} {mundane.data.time}</b>
            {mundane.data.zone ? `（时区 ${mundane.data.zone}）` : ""}
          </div>
          {mundane.data.jd !== undefined && mundane.data.jd !== null ? (
            <div style={{ fontSize: 11.5, opacity: 0.7 }}>JD {mundane.data.jd}</div>
          ) : null}
        </div>
      ) : null}
      {!eventKind && !mundane.data && !mundane.error && !mundane.pending ? (
        <div style={{ marginTop: 6, fontSize: 12, opacity: 0.65 }}>暂无数据：尚未选择世运事件。</div>
      ) : null}
    </SharedCard>
  );
}

export function AcgPointAnalysisCard({
  clickMarker,
  effectivePointReport,
  nativePoint,
}: {
  clickMarker: { lat: number; lon: number } | null;
  effectivePointReport: AcgPointReport | null;
  nativePoint: { report: AcgPointReport | null; error: string | null; pending: boolean };
}) {
  return (
    <SharedCard size="sm" className={`${INFO_CARD} acg-point gap-0 text-xs`}>
      {clickMarker ? (
        <>
          <div style={{ fontSize: 12.5, marginBottom: 4 }}>
            目标点 {fmtAcgLat(clickMarker.lat)} {fmtAcgLon(clickMarker.lon)}
          </div>
          {effectivePointReport ? (
            <div style={{ fontSize: 12 }}>
              <div style={{ opacity: 0.8 }}>
                此地命中 {Array.isArray(effectivePointReport.hits) ? effectivePointReport.hits.length : 0} 条行星线（orb {String(effectivePointReport.orb ?? "—")}°）
              </div>
              {(effectivePointReport.hits || []).map((hit, index) => (
                <div key={index} style={{ padding: "3px 0", borderBottom: "1px solid rgba(128,128,128,0.14)" }}>
                  <span className="inline-flex items-center gap-1 mr-1">
                    <PlanetIcon planet={hit.planet} size={14} fallback={<span style={{ fontFamily: "ywastro" }}>{acgGlyph(hit.planet)}</span>} />
                    <PlanetIcon planet={String(hit.angle)} size={13} fallback={<span style={{ fontFamily: "ywastro" }}>{acgGlyph(String(hit.angle))}</span>} />
                  </span>
                  {ACG_PLANET_CN[hit.planet] || hit.planet} {ACG_ANGLE_CN[mappingAngle(hit.angle)] || hit.angle}
                  <span style={{ opacity: 0.6, marginLeft: 6 }}>偏差 {String(hit.orb ?? "—")}°</span>
                </div>
              ))}
            </div>
          ) : nativePoint.pending ? (
            <div style={{ fontSize: 12, lineHeight: 1.7, color: "var(--xy-text-secondary)" }}>
              落点分析推算中…
            </div>
          ) : (
            <div style={{ fontSize: 12, lineHeight: 1.7, color: "var(--xy-text-secondary)" }}>
              暂无数据：{ACG_POINT_SOURCE_NOTE}
              {nativePoint.error ? <div style={{ color: "var(--xy-warning)" }}>{nativePoint.error}</div> : null}
            </div>
          )}
        </>
      ) : (
        <div style={{ fontSize: 12, opacity: 0.65 }}>点击地图任意位置查看落点</div>
      )}
    </SharedCard>
  );
}
