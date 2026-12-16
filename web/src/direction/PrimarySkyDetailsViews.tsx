import { Table as SharedTable } from "@/components/ui/table";
import React, { useMemo } from "react";
import {
  formatPdRawRow,
  parsePromittor,
  parseSignificator,
  type PdEventRow,
  type PdQueryParams,
} from "./primaryDirectionEngine";
import { civilInputMomentWallMs } from "../platform/calendar/civilCalendar";
import { AstroOriginalPrimaryEvent3DSphere } from "./AstroOriginalPrimaryEvent3DSphere";
import type { PrimaryCircleType } from "./astroPrimarySphereGeometry";
import { extractRawChart, type DirectionChartLike } from "./directionTypes";

/** `labelTurn` is present when the reference uses the southern-hemisphere reading. */
export interface SkyPoint {
  lon: number;
  lat: number;
  ra: number;
  decl: number;
  raZ: number;
  declZ: number;
  kind: string;
}

export interface SkyFrame {
  armc: number;
  phi: number;
  eps: number;
  epsMean: number;
  jd: number;
  pdMethod: string;
  pdType: number;
  pdTimeKey: string;
}

export interface SkyRow {
  i: number;
  arc: number;
  prom: string;
  sig: string;
  cat: string;
  date: string;
}

export interface SkyResult {
  frame: SkyFrame;
  points: Record<string, SkyPoint>;
  circles: Record<string, { type: string; points?: Array<Array<{ ra: number; decl: number }>> }>;
  rows: SkyRow[];
  labelTurn?: number;
}

const GLYPH: Record<string, string> = {
  Sun: "\u2609", Moon: "\u263d", Mercury: "\u263f", Venus: "\u2640",
  Mars: "\u2642", Jupiter: "\u2643", Saturn: "\u2644", Uranus: "\u2645",
  Neptune: "\u2646", Pluto: "\u2647", Asc: "AC", MC: "MC", Desc: "DC", IC: "IC", Vertex: "Vx",
};

const CIRCLE_CN: Record<string, string> = {
  "horizon-east": "地平东", meridian: "子午圈", "prime-vertical": "卯酉圈",
  "hour-circle": "时圈", "position-circle": "位置圈", "ecliptic-meridian": "黄道经圈",
  sampled: "半弧位置圈",
};

const radians = (degree: number) => (degree * Math.PI) / 180;
const num = (value: unknown, digits = 3) =>
  typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "\u2014";
const signed = (degree: number) => {
  const x = (((degree + 180) % 360) + 360) % 360;
  return x - 180;
};

/** `N_<体>_<相位>` / `S_...` / `D_...`：前缀 S=本体+asp，D=本体-asp，N 为隔离点（0 或 180）。 */
export function splitPointId(id: string) {
  const m = /^([NSD])_(.+)_([-\d.]+)$/.exec(id);
  return m ? { prefix: m[1], body: m[2], asp: Number(m[3]) } : { prefix: "N", body: id, asp: 0 };
}

export function rowsFromSky(sky: SkyResult, query: PdQueryParams): PdEventRow[] {
  const birthMs = civilInputMomentWallMs(query.birth || `${query.date} ${query.time}`);
  const birth = Number.isFinite(birthMs) ? birthMs : null;
  return (Array.isArray(sky.rows) ? sky.rows : []).flatMap((row, index) => {
    const arc = Number(row.arc);
    if (
      !Number.isFinite(arc) ||
      typeof row.prom !== "string" ||
      typeof row.sig !== "string" ||
      typeof row.date !== "string" ||
      !row.date
    ) {
      return [];
    }
    return [formatPdRawRow([arc, row.prom, row.sig, row.cat || "Z", row.date], index + 1, birth)];
  });
}

export function staticSphereObjects(sky: SkyResult, chart: DirectionChartLike) {
  const natal = extractRawChart(chart);
  const natalObjects = Array.isArray(natal?.objects) ? natal.objects : [];
  const speeds = new Map<string, number>(
    natalObjects.flatMap((p) =>
      typeof p?.id === "string" && typeof p?.lonspeed === "number" && Number.isFinite(p.lonspeed)
        ? [[p.id, p.lonspeed] as [string, number]]
        : [],
    ),
  );
  const sourcePoints = Object.entries(sky.points)
    .filter(([, point]) => Number.isFinite(point.ra) && Number.isFinite(point.decl))
    .map(([id, point]) => ({
      id,
      kind: point.kind,
      ra: point.ra,
      decl: point.decl,
      raZ: point.raZ,
      declZ: point.declZ,
    }));
  const objects = Object.entries(sky.points)
    .filter(
      ([id, point]) =>
        /^N_/.test(id) &&
        splitPointId(id).asp === 0 &&
        Number.isFinite(point.lon) &&
        Number.isFinite(point.lat) &&
        Number.isFinite(point.ra) &&
        Number.isFinite(point.decl),
    )
    .map(([id, point]) => ({
      id: splitPointId(id).body,
      lon: point.lon,
      lat: point.lat,
      ra: point.ra,
      decl: point.decl,
      lonspeed: speeds.get(splitPointId(id).body),
    }));
  return { objects, sourcePoints };
}

export function SkyFrameInfo({ sky }: { sky: SkyResult }) {
  const f = sky.frame;
  return (
    <p className="primary-sky-frame-info xy-telemetry-num" aria-label="主限天球参考坐标">
      真 RAMC {num(f.armc, 4)}° · 平黄赤交角 {num(f.epsMean, 5)}° · 真黄赤交角 {num(f.eps, 5)}° ·
      地理纬度 {num(f.phi, 4)}° · 儒略日 {num(f.jd, 5)}
    </p>
  );
}

export function SkyPointTable({ sky }: { sky: SkyResult }) {
  const rows = Object.entries(sky.points);
  return (
    <SharedTable
      density="compact"
      containerProps={{ style: { overflow: "auto", maxHeight: 400 } }}
      aria-label="主限天球原生恒星几何"
    >
      <thead>
        <tr>
          <th>星体或相位点</th><th>黄经</th><th>黄纬</th>
          <th>赤经 RA</th><th>赤纬 Dec</th><th>RA 黄纬0</th><th>Dec 黄纬0</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([id, p]) => (
          <tr key={id}>
            <th>{parsePromittor(id).text}</th>
            <td>{num(p.lon, 3)}°</td><td>{num(p.lat, 3)}°</td>
            <td>{num(p.ra, 3)}°</td><td>{num(p.decl, 3)}°</td>
            <td>{num(p.raZ, 3)}°</td><td>{num(p.declZ, 3)}°</td>
          </tr>
        ))}
      </tbody>
    </SharedTable>
  );
}

export function SkyCircleTable({ sky }: { sky: SkyResult }) {
  const rows = Object.entries(sky.circles);
  if (rows.length === 0) return null;
  return (
    <SharedTable
      density="compact"
      containerProps={{ style: { overflow: "auto", maxHeight: 240 } }}
      aria-label="主限天球圈归属"
    >
      <thead><tr><th>应星</th><th>天球圈</th></tr></thead>
      <tbody>
        {rows.map(([id, c]) => (
          <tr key={id}>
            <th>{parseSignificator(id).glyph}</th>
            <td>{CIRCLE_CN[c?.type] || "—"}</td>
          </tr>
        ))}
      </tbody>
    </SharedTable>
  );
}

export function SkyPrimaryDirectionTable({ sky }: { sky: SkyResult }) {
  const rows = sky.rows;
  const categoryLabels: Record<string, string> = { Z: "黄道", M: "世俗", T: "界" };
  return (
    <>
      <SharedTable
        containerProps={{ style: { overflow: "auto", maxHeight: 360 } }}
        density="compact"
        aria-label="主限天球事件表"
      >
        <thead>
          <tr><th>序号</th><th>主限弧</th><th>推进星</th><th>应星</th><th>类型</th><th>到期日</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.i}>
              <td>{r.i}</td><td>{num(r.arc, 6)}°</td>
              <td>{parsePromittor(r.prom).text}</td><td>{parseSignificator(r.sig).glyph}</td>
              <td>{categoryLabels[r.cat] || "—"}</td><td>{r.date}</td>
            </tr>
          ))}
        </tbody>
      </SharedTable>
      <p role="status">共 {rows.length} 条主限事件。</p>
    </>
  );
}

function horizonOf(sky: SkyResult, p: SkyPoint) {
  const ha = signed(sky.frame.armc - p.ra);
  const phi = radians(sky.frame.phi);
  const d = radians(p.decl);
  const h = radians(ha);
  const altitude =
    (Math.asin(Math.max(-1, Math.min(1, Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(h)))) *
      180) /
    Math.PI;
  const cosAlt = Math.cos(radians(altitude));
  const sinAz = -(Math.sin(h) * Math.cos(d)) / (Math.abs(cosAlt) > 1e-12 ? cosAlt : 1e-12);
  const cosAz =
    (Math.sin(d) - Math.sin(radians(altitude)) * Math.sin(phi)) /
    (Math.abs(cosAlt * Math.cos(phi)) > 1e-12 ? Math.abs(cosAlt * Math.cos(phi)) : 1e-12);
  const azimuth = (((Math.atan2(sinAz, cosAz) * 180) / Math.PI) % 360 + 360) % 360;
  const cosHa0 = -Math.tan(phi) * Math.tan(d);
  const semiArc = cosHa0 <= -1 ? 180 : cosHa0 >= 1 ? 0 : (Math.acos(cosHa0) * 180) / Math.PI;
  return { hourAngle: ha, altitude, azimuth, diurnalSemiArc: semiArc, aboveHorizon: altitude >= 0 };
}

export function SkyHorizonDome({ sky, showBelow }: { sky: SkyResult; showBelow: boolean }) {
  const natal = Object.entries(sky.points)
    .map(([id, p]) => ({ id, ...splitPointId(id), point: p }))
    .filter((r) => r.prefix === "N" && r.asp === 0)
    .map((r) => ({ ...r, ...horizonOf(sky, r.point) }));
  return (
    <svg role="img" aria-label="真实地平投影天球" viewBox="0 0 440 440" style={{ width: "100%", maxWidth: 490 }}>
      <circle cx="220" cy="220" r="173" stroke="currentColor" strokeOpacity=".65" fill="none" />
      <circle cx="220" cy="220" r="87" stroke="currentColor" strokeOpacity=".25" strokeDasharray="4 5" fill="none" />
      <line x1="220" y1="35" x2="220" y2="405" stroke="currentColor" strokeOpacity=".2" />
      <line x1="35" y1="220" x2="405" y2="220" stroke="currentColor" strokeOpacity=".2" />
      {([["N", 220, 31], ["E", 409, 222], ["S", 220, 418], ["W", 31, 222]] as const).map(([t, x, y]) => (
        <text key={t} x={x} y={y} fontSize="14" textAnchor="middle" fill="currentColor">{t}</text>
      ))}
      {natal
        .filter((p) => showBelow || p.aboveHorizon)
        .map((p) => {
          const dist = (173 * (90 - p.altitude)) / 90;
          const x = 220 + dist * Math.sin(radians(p.azimuth));
          const y = 220 - dist * Math.cos(radians(p.azimuth));
          return (
            <g key={p.id}>
              <circle cx={x} cy={y} r="4" fill={p.aboveHorizon ? "#b18c43" : "#7f91a9"} />
              <text x={x + 5} y={y - 5} fontSize="13" fill="currentColor">{GLYPH[p.body] || "\u2605"}</text>
            </g>
          );
        })}
      <text x="220" y="214" textAnchor="middle" fill="currentColor" fontSize="11">天顶 90°</text>
    </svg>
  );
}

export function PrimarySkySphereView({
  sky, query, chart, selectedRow, autoPlayToken, onPickSource, controlsInPortal, controlsTarget,
}: {
  sky: SkyResult; query: PdQueryParams; chart: DirectionChartLike; selectedRow: PdEventRow | null;
  autoPlayToken: number; onPickSource: (id: string) => boolean; controlsInPortal?: boolean; controlsTarget?: HTMLElement | null;
}) {
  const { objects, sourcePoints } = useMemo(() => staticSphereObjects(sky, chart), [sky, chart]);
  const markers = useMemo(() => {
    if (!selectedRow) return [];
    return ([
      { id: selectedRow.promittorId, role: "promittor" as const },
      { id: selectedRow.significatorId, role: "significator" as const },
    ]).flatMap((item) => {
      const p = sky.points[item.id];
      return p && [p.lon, p.lat, p.ra, p.decl, p.raZ, p.declZ].every(Number.isFinite)
        ? [{ ...item, kind: p.kind, natal: p }]
        : [];
    });
  }, [sky, selectedRow]);

  const circle = selectedRow ? sky.circles[selectedRow.significatorId] : undefined;
  const circleType = (
    circle &&
    ["horizon-east", "meridian", "prime-vertical", "position-circle", "ecliptic-meridian", "hour-circle", "sampled"].includes(circle.type)
      ? circle.type
      : undefined
  ) as PrimaryCircleType | undefined;

  const sampled = useMemo(
    () =>
      Array.isArray(circle?.points)
        ? circle.points
            .filter(Array.isArray)
            .map((segment) => segment.filter((point) => Number.isFinite(point?.ra) && Number.isFinite(point?.decl)))
        : undefined,
    [circle],
  );
  const missing = selectedRow
    ? [selectedRow.promittorId, selectedRow.significatorId].filter((id) => !markers.some((marker) => marker.id === id))
    : [];

  return (
    <div aria-label="主限三维天球">
      <p role="status" className="primary-sky-selected" aria-label="天球所选事件">
        {selectedRow
          ? `${selectedRow.isConverse ? "逆向" : "顺向"} ${Math.abs(selectedRow.degree).toFixed(4)}° · ${selectedRow.promittorText} → ${selectedRow.significatorText} · ${selectedRow.date}`
          : "点时间轴事件播放；拖动横轴按年龄检索。"}
      </p>
      {missing.length > 0 && (
        <p role="status" aria-label="主限天球事件点缺失">
          {missing.map((id) => parsePromittor(id).text).join("、")}缺少坐标，无法显示完整的推进轨迹。
        </p>
      )}
      {Boolean(sky.labelTurn) && <p>点表与地平投影显示实际坐标；事件黄经和星座标签按南半球读法显示。</p>}
      <AstroOriginalPrimaryEvent3DSphere
        ramc={sky.frame.armc} natalRamc={sky.frame.armc}
        latitude={sky.frame.phi} obliquity={sky.frame.eps}
        eventObliquity={sky.frame.epsMean} pdFrame={query.pdFrame || "alcabitius"} labelTurn={sky.labelTurn}
        arc={selectedRow?.degree ?? 0} projection={query.pdProjection || "ptolemy"}
        category={selectedRow?.category || "Z"} significatorId={selectedRow?.significatorId || ""}
        objects={objects} markers={markers} sampled={sampled} circleType={circleType}
        autoPlayToken={autoPlayToken} sourcePoints={sourcePoints} onPickSource={onPickSource}
        staticMode={!selectedRow} controlsInPortal={controlsInPortal} controlsTarget={controlsTarget}
      />
    </div>
  );
}
