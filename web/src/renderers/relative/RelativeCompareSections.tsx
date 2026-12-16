import { useMemo } from "react";
import { PlanetIcon } from "../../components/shared/PlanetIcon";
import { AspectIcon } from "../../components/shared/AspectIcon";
import { asNullableRecord } from "../astro/astroTypes";
import { REFERENCE_MIDPOINT_SUBJECTS } from "./RelativeCompareInfo";
import {
  aspectLabel,
  pointLabel,
  sectionTitle,
  type RelativePartnerBirth,
} from "./relativePanelCommon";

export interface CompareAspectRow {
  id: string;
  objects: Array<{ id: string; aspect: number; delta: number }>;
}

export interface CompareContact {
  idA: string;
  idB: string;
  delta: number;
}

export interface CompareMidpointRow {
  midpoint: { idA: string; idB: string; lon: number };
  delta: number;
  aspect: number;
}

export interface RelativeCompareRaw {
  inner?: unknown;
  outer?: unknown;
  inToOutAsp?: CompareAspectRow[];
  outToInAsp?: CompareAspectRow[];
  inToOutAnti?: CompareContact[];
  outToInAnti?: CompareContact[];
  inToOutCAnti?: CompareContact[];
  outToInCAnti?: CompareContact[];
  inToOutMidpoint?: Record<string, CompareMidpointRow[]>;
  outToInMidpoint?: Record<string, CompareMidpointRow[]>;
}

export interface RelativeCompareResult {
  score?: number;
  aspects?: unknown[];
  highlights?: unknown[];
  challenges?: unknown[];
  raw?: RelativeCompareRaw;
}

export type RelativeCompareExport = { key: string; nameA: string; nameB: string; text: string };

export const round3 = (value: unknown) => `${Math.round(Number(value) * 1000) / 1000}`;

export function unwrapPredictiveEnvelope(value: unknown): unknown {
  const envelope = value as { ResultCode?: unknown; Result?: unknown } | null;
  if (envelope && typeof envelope === "object" && "Result" in envelope) {
    const code = Number(envelope.ResultCode);
    if (Number.isFinite(code) && code !== 0) {
      throw new Error("比较盘暂时未能完成计算，请稍后重试");
    }
    return envelope.Result;
  }
  return value;
}

export function comparePayloadOf(value: unknown): RelativeCompareResult | null {
  const root = asNullableRecord(value);
  const candidates: unknown[] = [value, root?.result];
  for (const candidate of candidates) {
    const res = asNullableRecord(candidate) as RelativeCompareResult | null;
    if (!res) continue;
    const raw = res.raw && typeof res.raw === "object" ? res.raw : (res as RelativeCompareRaw);
    if (Array.isArray(raw.inToOutAsp) || Array.isArray(raw.outToInAsp)) {
      return res;
    }
  }
  return null;
}

export function buildCompareSnapshotText(
  data: RelativeCompareResult,
  pair: { a: RelativePartnerBirth; b: RelativePartnerBirth },
  nameA: string,
  nameB: string,
  referenceLayout: boolean,
): string {
  const raw = data.raw && data.raw.inToOutAsp ? data.raw : (data as RelativeCompareRaw);
  const aspects = (rows?: CompareAspectRow[]) =>
    !Array.isArray(rows)
      ? ["未提供"]
      : rows.length
        ? rows.map(
            (row) =>
              (Array.isArray(row?.objects) ? row.objects : [])
                .map((obj) => `${pointLabel(row.id)}${aspectLabel(obj.aspect)}${pointLabel(obj.id)}(误差${round3(obj.delta)})`)
                .join("；") || `${pointLabel(row?.id || "")}：无接触`,
          )
        : ["无接触"];
  const contacts = (rows?: CompareContact[]) =>
    !Array.isArray(rows)
      ? "未提供"
      : rows.length
        ? rows.map((c) => `${pointLabel(c.idA)}·${pointLabel(c.idB)}(${round3(c.delta)})`).join("；")
        : "无接触";
  const midpoints = (map?: Record<string, CompareMidpointRow[]>) =>
    !map
      ? ["未提供"]
      : Object.entries(map).flatMap(([id, rows]) =>
          Array.isArray(rows) && rows.length
            ? rows
                .filter((row) => row?.midpoint && typeof row.midpoint.idA === "string" && typeof row.midpoint.idB === "string")
                .map((row) => `${pointLabel(id)} ${aspectLabel(row.aspect)} ${pointLabel(row.midpoint.idA)}|${pointLabel(row.midpoint.idB)}(误差${round3(row.delta)})`)
            : [`${pointLabel(id)}：无接触`],
        );
  return [
    "[关系起盘信息]",
    referenceLayout ? "盘型：比较盘" : "盘型：影响盘（比较工具）",
    `星盘A：${nameA} ${pair.a.date} ${pair.a.time} ${pair.a.zone} ${pair.a.longitude} ${pair.a.latitude}`,
    `星盘B：${nameB} ${pair.b.date} ${pair.b.time} ${pair.b.zone} ${pair.b.longitude} ${pair.b.latitude}`,
    ...(typeof data.score === "number" ? [`关系量化分：${data.score} / 100`] : []),
    "", "[A对B相位]", ...aspects(raw.inToOutAsp), "", "[B对A相位]", ...aspects(raw.outToInAsp),
    "", `[A对B映点] ${contacts(raw.inToOutAnti)}`, `[A对B反映点] ${contacts(raw.inToOutCAnti)}`,
    `[B对A映点] ${contacts(raw.outToInAnti)}`, `[B对A反映点] ${contacts(raw.outToInCAnti)}`,
    "", "[A对B中点]", ...midpoints(raw.inToOutMidpoint), "", "[B对A中点]", ...midpoints(raw.outToInMidpoint),
  ].join("\n");
}

export function AspectSection({ title, rows, planetDisplay, onlyContacts = false }: {
  title: string;
  rows?: CompareAspectRow[];
  planetDisplay?: string[] | null;
  onlyContacts?: boolean;
}) {
  const visible = useMemo(() => {
    if (!Array.isArray(rows)) return null;
    const allow = planetDisplay && planetDisplay.length > 0 ? new Set(planetDisplay) : null;
    return rows
      .filter((row) => !allow || allow.has(row.id))
      .map((row) => ({
        ...row,
        objects: row.objects.filter((obj) => !allow || allow.has(obj.id)),
      }))
      .filter((row) => !onlyContacts || row.objects.length > 0);
  }, [rows, planetDisplay, onlyContacts]);
  if (!visible) return <p role="status">当前方向暂无相位数据。</p>;
  return (
    <div>
      {sectionTitle(title)}
      <div className={`relative-compare-section-list${onlyContacts ? " is-two-col" : ""}`}>
        {visible.map((row) => (
          <div key={`asp-${row.id}`} className="relative-compare-row-card">
            <div className="relative-compare-row-head">
              <span className="relative-compare-row-label">主体</span>
              <strong className="inline-flex items-center gap-1"><PlanetIcon planet={row.id} size={13} />{pointLabel(row.id)}</strong>
            </div>
            {row.objects.length === 0
              ? <div className="relative-compare-row-empty">无严格相位（&lt;1°）</div>
              : <div className="relative-compare-row-items">{row.objects.map((obj, index) => (
                <div key={`asp-${row.id}-${obj.id}-${index}`} className="relative-compare-row-item">
                  <AspectIcon aspect={obj.aspect} size={12} />
                  <span>{aspectLabel(obj.aspect).replace(/^[☌⚹□△☍]\s*/, "")}</span>
                  <span>（<PlanetIcon planet={obj.id} size={12} /> {pointLabel(obj.id)}）</span>
                  <span className="relative-compare-orb xy-telemetry-num">误差 {round3(obj.delta)}°</span>
                </div>
              ))}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function AntisciaSection({ title, contacts, labels, contra }: {
  title: string;
  contacts?: CompareContact[];
  labels: [string, string];
  contra: boolean;
}) {
  if (!Array.isArray(contacts)) return <p role="status">当前方向暂无映点数据。</p>;
  if (contacts.length === 0) return <div>{sectionTitle(title)}<p role="status">无接触（&lt;1°）。</p></div>;
  return (
    <div>
      {sectionTitle(title)}
      <div className="relative-compare-section-list">
        {contacts.map((item, index) => (
          <div key={`anti-${item.idA}-${item.idB}-${index}`} className="relative-compare-row-card">
            <div className="relative-compare-row-item">
              {labels[0]} <strong>{pointLabel(item.idA)}</strong> 与 {labels[1]} <strong>{pointLabel(item.idB)}</strong> 成{contra ? "反映点" : "映点"} <span className="relative-compare-orb xy-telemetry-num">误差 {round3(item.delta)}°</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MidpointSection({ title, map, visibleSubjects }: {
  title: string;
  map?: Record<string, CompareMidpointRow[]>;
  visibleSubjects?: readonly string[];
}) {
  if (!map) return <p role="status">当前方向暂无中点数据。</p>;
  const keys = visibleSubjects
    ? REFERENCE_MIDPOINT_SUBJECTS.filter((key) => visibleSubjects.includes(key) && Array.isArray(map[key]))
    : Object.keys(map);
  return (
    <div>
      {sectionTitle(title)}
      <div className="relative-compare-section-list">
        {keys.map((key) => (
          <div key={`mid-${key}`} className="relative-compare-row-card">
            <div className="relative-compare-row-head">
              <span className="relative-compare-row-label">主体</span>
              <strong className="inline-flex items-center gap-1"><PlanetIcon planet={key} size={13} />{pointLabel(key)}</strong>
            </div>
            {(map[key] || []).length === 0
              ? <div className="relative-compare-row-empty">无中点接触（&lt;1°）</div>
              : <div className="relative-compare-row-items">{(map[key] || []).map((row, index) => (
                <div key={`mid-${key}-${index}`} className="relative-compare-row-item">
                  <AspectIcon aspect={row.aspect} size={12} />
                  <span>{aspectLabel(row.aspect).replace(/^[☌⚹□△☍]\s*/, "")}</span>
                  <span>（<PlanetIcon planet={row.midpoint.idA} size={12} /> {pointLabel(row.midpoint.idA)} | <PlanetIcon planet={row.midpoint.idB} size={12} /> {pointLabel(row.midpoint.idB)}）</span>
                  <span className="relative-compare-orb xy-telemetry-num">误差 {round3(row.delta)}°</span>
                </div>
              ))}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
