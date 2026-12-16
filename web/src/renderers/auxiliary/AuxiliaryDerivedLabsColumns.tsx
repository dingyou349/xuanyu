import { PlanetIcon, ZodiacIcon, resolveZodiacSign } from "../../components/shared";
import { AstroMsgCN, AstroTxtMsg } from "../astro/astroClassicalBridge";
import {
  StudioDeltaBadge,
  type StudioProColumn,
  type StudioProFilterChip,
} from "../../components/workbench/StudioProTable";
import {
  auxPlanetCn,
  auxSignCn,
  type RelocationAngleDelta,
  type RelocationHouseShift,
} from "./auxPlainInsights";

export type DerivedLabMethod = "harmonic" | "draconic" | "relocation";
export type DerivedLabPoint = { id: string; natalLon?: number; lon?: number; sign?: string; signlon?: number };
export type DerivedLabConjunction = { a: string; b: string; orb: number };

export interface DerivedChartEnvelope {
  chart?: {
    objects?: DerivedLabPoint[];
    houses?: DerivedLabPoint[];
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export type DerivedLabResult = {
  chart?: DerivedChartEnvelope;
  harmonic?: number;
  nodeLon?: number;
  positions?: DerivedLabPoint[];
  conjunctions?: DerivedLabConjunction[];
};

export const QUICK_HARMONICS = ["1", "3", "4", "5", "7", "9", "12"];

export const formatLabNumber = (v: unknown, digits = 2) =>
  v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v).toFixed(digits) : "—";

export function labSymbol(id: string) {
  const name = AstroTxtMsg[id] || AstroMsgCN[id] || id;
  const label = AstroMsgCN[id] || name;
  const fallback = resolveZodiacSign(id) ? (
    <ZodiacIcon sign={id} size="1.05em" label={label} title={name} className="aux-lab-glyph" />
  ) : (
    name
  );
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <PlanetIcon planet={id} size="1.05em" label={label} title={name} className="aux-lab-glyph" fallback={fallback} />
      <span>{auxPlanetCn(id)}</span>
    </span>
  );
}

export function labSignLabel(signId?: string) {
  const sign = auxSignCn(signId);
  if (!resolveZodiacSign(signId)) return <span className="whitespace-nowrap">{sign}</span>;
  return (
    <span className="aux-lab-degree-sign">
      <ZodiacIcon sign={signId} size="1em" />
      <span>{sign}</span>
    </span>
  );
}

export function labDegree(row?: DerivedLabPoint) {
  if (!row) return "—";
  const lon = row.signlon ?? (typeof row.lon === "number" ? ((row.lon % 30) + 30) % 30 : undefined);
  return (
    <span className="aux-lab-degree-inline">
      {labSignLabel(row.sign)}
      <span className="aux-lab-degree-num">{formatLabNumber(lon)}°</span>
    </span>
  );
}

export function parseLabCoordinate(value: unknown, axis: "lat" | "lon"): number | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(raw);
  let result: number;
  if (match) {
    const direction = match[2].toLowerCase();
    if (!(axis === "lat" ? "ns" : "ew").includes(direction) || Number(match[3]) >= 60 || Number(match[4] || 0) >= 60) return null;
    result = (Number(match[1]) + Number(match[3]) / 60 + Number(match[4] || 0) / 3600) * ("sw".includes(direction) ? -1 : 1);
  } else result = Number(raw);
  return Number.isFinite(result) && Math.abs(result) <= (axis === "lat" ? 90 : 180) ? result : null;
}

export function formatLabCoordinate(value: number | null, axis: "lat" | "lon") {
  if (value === null) return "—";
  const totalSeconds = Math.round(Math.abs(Number(value.toFixed(4))) * 3600);
  const degrees = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const direction = axis === "lat" ? (value < 0 ? "S" : "N") : value < 0 ? "W" : "E";
  return `${degrees}°${minutes}′${seconds}″${direction}`;
}

export function clampHarmonic(value: string) {
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isFinite(parsed) ? Math.min(360, Math.max(1, parsed)) : 9;
}

export function buildPositionColumns(method: DerivedLabMethod): StudioProColumn<DerivedLabPoint>[] {
  return [
    {
      key: "id",
      header: "点位",
      nowrap: true,
      sortable: true,
      sortValue: (row) => auxPlanetCn(row.id),
      searchValue: (row) => `${row.id} ${auxPlanetCn(row.id)} ${auxSignCn(row.sign)}`,
      render: (row) => labSymbol(row.id),
    },
    {
      key: "natalLon",
      header: "本命黄经",
      numeric: true,
      sortable: true,
      sortValue: (row) => row.natalLon ?? null,
      render: (row) => `${formatLabNumber(row.natalLon)}°`,
    },
    {
      key: "derived",
      header: method === "harmonic" ? "调波位置" : "龙盘位置",
      nowrap: true,
      sortable: true,
      sortValue: (row) => row.lon ?? null,
      render: (row) => labDegree(row),
    },
  ];
}

export const CONJUNCTION_COLUMNS: StudioProColumn<DerivedLabConjunction>[] = [
  {
    key: "a",
    header: "点 A",
    nowrap: true,
    sortable: true,
    sortValue: (row) => auxPlanetCn(row.a),
    searchValue: (row) => `${row.a} ${auxPlanetCn(row.a)} ${row.b} ${auxPlanetCn(row.b)}`,
    render: (row) => labSymbol(row.a),
  },
  {
    key: "b",
    header: "点 B",
    nowrap: true,
    sortable: true,
    sortValue: (row) => auxPlanetCn(row.b),
    render: (row) => labSymbol(row.b),
  },
  {
    key: "orb",
    header: "误差",
    numeric: true,
    sortable: true,
    sortValue: (row) => row.orb,
    render: (row) => (
      <StudioDeltaBadge tone={row.orb <= 0.5 ? "warn" : "accent"}>{formatLabNumber(row.orb, 3)}°</StudioDeltaBadge>
    ),
  },
];

export const RELOCATION_ANGLE_COLUMNS: StudioProColumn<RelocationAngleDelta>[] = [
  { key: "id", header: "角点", nowrap: true, render: (row) => labSymbol(row.id) },
  { key: "natal", header: "本命", nowrap: true, render: (row) => labDegree(row.natal) },
  { key: "moved", header: "重置后", nowrap: true, render: (row) => labDegree(row.moved) },
  {
    key: "delta",
    header: "变化",
    align: "right",
    nowrap: true,
    render: (row) => {
      if (row.deltaDeg === null || Math.abs(row.deltaDeg) < 0.01) {
        return <StudioDeltaBadge tone="neutral">未变</StudioDeltaBadge>;
      }
      return (
        <StudioDeltaBadge tone={row.signChanged ? "shift" : "accent"}>
          {row.deltaDeg > 0 ? "+" : ""}
          {row.deltaDeg.toFixed(1)}°{row.signChanged ? " 换座" : ""}
        </StudioDeltaBadge>
      );
    },
  },
];

export const RELOCATION_SHIFT_COLUMNS: StudioProColumn<RelocationHouseShift>[] = [
  {
    key: "id",
    header: "星体",
    nowrap: true,
    sortable: true,
    sortValue: (row) => auxPlanetCn(row.id),
    searchValue: (row) => `${row.id} ${auxPlanetCn(row.id)} ${auxSignCn(row.sign)}`,
    render: (row) => labSymbol(row.id),
  },
  {
    key: "houses",
    header: "落宫迁移",
    nowrap: true,
    sortable: true,
    sortValue: (row) => row.movedHouse ?? 99,
    render: (row) =>
      row.changed ? (
        <span className="xy-telemetry-num whitespace-nowrap">
          {row.natalHouse}宫 → <strong>{row.movedHouse}宫</strong>
        </span>
      ) : (
        <span className="xy-telemetry-num whitespace-nowrap text-xy-text-muted">
          {row.movedHouse ?? "—"}宫
        </span>
      ),
  },
  {
    key: "status",
    header: "角化 / 状态",
    align: "right",
    nowrap: true,
    sortable: true,
    sortValue: (row) => row.angularHit?.orb ?? 99,
    render: (row) =>
      row.angularHit ? (
        <StudioDeltaBadge tone={row.angularHit.orb <= 1.5 ? "warn" : "angular"}>
          合{row.angularHit.angleId} Δ{row.angularHit.orb.toFixed(2)}°
        </StudioDeltaBadge>
      ) : row.changed ? (
        <StudioDeltaBadge tone="shift">换宫</StudioDeltaBadge>
      ) : (
        <StudioDeltaBadge tone="neutral">原宫</StudioDeltaBadge>
      ),
  },
];

export const RELOCATION_SHIFT_FILTERS: StudioProFilterChip<RelocationHouseShift>[] = [
  { key: "angular", label: "仅看角化 ≤5°", predicate: (r) => Boolean(r.angularHit) },
  { key: "changed", label: "仅看换宫", predicate: (r) => r.changed },
];

export const RELOCATION_HOUSE_COLUMNS: StudioProColumn<DerivedLabPoint>[] = [
  {
    key: "id",
    header: "宫位",
    nowrap: true,
    sortable: true,
    sortValue: (row) => Number(row.id.replace(/\D/g, "")),
    render: (row) => {
      const n = Number(row.id.replace(/\D/g, ""));
      const isAngular = [1, 4, 7, 10].includes(n);
      return (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="xy-telemetry-num font-semibold">{n}宫</span>
          {isAngular ? <StudioDeltaBadge tone="angular">角</StudioDeltaBadge> : null}
        </span>
      );
    },
  },
  {
    key: "sign",
    header: "落座",
    nowrap: true,
    sortable: true,
    sortValue: (row) => auxSignCn(row.sign),
    render: (row) => labSignLabel(row.sign),
  },
  {
    key: "deg",
    header: "宫头度",
    numeric: true,
    sortable: true,
    sortValue: (row) => row.signlon ?? (typeof row.lon === "number" ? row.lon % 30 : null),
    render: (row) => `${formatLabNumber(row.signlon ?? (typeof row.lon === "number" ? row.lon % 30 : undefined))}°`,
  },
];
