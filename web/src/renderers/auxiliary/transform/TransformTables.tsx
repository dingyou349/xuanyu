import { useMemo } from "react";
import type { TransformResult } from "../labResults";
import { auxTableHighlightProps, degreeMinute, longitudeText, numericText, pointName } from "../labText";
import { transformKindDefinition, type TransformSettings } from "./transformSettings";
import { StudioDeltaBadge, StudioProTable, type StudioProColumn } from "../../../components/workbench/StudioProTable";
import { signedShortestArc } from "../auxPlainInsights";

const planetList = (values: string[]) => (values.length ? values.map((id) => pointName(id)).join("、") : "—");
const ruler = (id?: string | null, retro?: string | null) =>
  id ? `${pointName(id)}${retro ? ` / ${pointName(retro)}逆` : ""}` : "—";
const longitude = (value: number | null) =>
  value == null ? (
    "—"
  ) : (
    <span className="xy-telemetry-num whitespace-nowrap" title={`${numericText(value, 6)}°`}>
      {longitudeText(value)}
    </span>
  );

export function TransformTables({
  result,
  settings,
  selectedId,
  hoveredId,
  onSelectId,
  onHoverId,
}: {
  result: TransformResult;
  settings: TransformSettings;
  selectedId?: string | null;
  hoveredId?: string | null;
  onSelectId?: (id: string) => void;
  onHoverId?: (id: string | null) => void;
}) {
  const rowHighlight = auxTableHighlightProps({ selectedId, hoveredId, onSelect: onSelectId, onHover: onHoverId });
  const posRows = useMemo(
    () =>
      (result.positions || []).map((row) => ({
        ...row,
        shift: signedShortestArc(row.natalLon, row.lon) ?? 0,
      })),
    [result.positions],
  );

  const posColumns: StudioProColumn<(typeof posRows)[number]>[] = useMemo(
    () => [
      {
        key: "id",
        header: "点",
        nowrap: true,
        sortable: true,
        sortValue: (row) => pointName(row.id),
        searchValue: (row) => `${row.id} ${pointName(row.id)}`,
        render: (row) => <strong className="font-semibold">{pointName(row.id)}</strong>,
      },
      {
        key: "natalLon",
        header: "本命",
        nowrap: true,
        sortable: true,
        sortValue: (row) => row.natalLon,
        render: (row) => longitude(row.natalLon),
      },
      {
        key: "lon",
        header: "变换后",
        nowrap: true,
        sortable: true,
        sortValue: (row) => row.lon,
        render: (row) => <strong className="font-semibold">{longitude(row.lon)}</strong>,
      },
      {
        key: "shift",
        header: "位移",
        align: "right",
        nowrap: true,
        sortable: true,
        sortValue: (row) => Math.abs(row.shift),
        render: (row) =>
          Math.abs(row.shift) < 0.01 ? (
            <StudioDeltaBadge tone="neutral">不动</StudioDeltaBadge>
          ) : Math.abs(Math.abs(row.shift) - 180) < 0.05 ? (
            <StudioDeltaBadge tone="shift">对冲 180°</StudioDeltaBadge>
          ) : (
            <StudioDeltaBadge tone="accent">
              {row.shift > 0 ? "+" : ""}
              {degreeMinute(row.shift)}
            </StudioDeltaBadge>
          ),
      },
    ],
    [],
  );

  if (settings.view === "vertical" && result.vertical?.length) {
    return (
      <StudioProTable
        title="赤纬相同的两解"
        note="出黄道带的星没有实解。"
        rows={result.vertical}
        {...rowHighlight}
        filters={[{ key: "oob", label: "仅看出黄道带", predicate: (r) => Boolean(r.outside) }]}
        columns={[
          { key: "id", header: "星", nowrap: true, render: (r) => pointName(r.id) },
          {
            key: "declination",
            header: "赤纬",
            numeric: true,
            sortable: true,
            sortValue: (r) => Math.abs(r.declination),
            render: (r) => `${r.declination < 0 ? "−" : "+"}${degreeMinute(Math.abs(r.declination))}`,
          },
          {
            key: "first",
            header: "解一",
            nowrap: true,
            render: (r) => (r.outside ? <StudioDeltaBadge tone="caution">出黄道带</StudioDeltaBadge> : longitude(r.first)),
          },
          { key: "second", header: "解二", nowrap: true, render: (r) => (r.outside ? "—" : longitude(r.second)) },
        ]}
      />
    );
  }

  if (settings.view === "rulers") {
    return (
      <StudioProTable
        title="现代宫主"
        note="按本命盘算：主星看宫头所在座，共主看宫序对应的座，次共主看跨入的下一座。"
        rows={result.rulers || []}
        getRowKey={(row) => String(row.house)}
        searchable
        columns={[
          { key: "house", header: "宫", nowrap: true, sortable: true, sortValue: (r) => r.house, render: (r) => `${r.house}宫` },
          { key: "ruler", header: "主星", nowrap: true, render: (r) => ruler(r.ruler, r.rulerRetro) },
          { key: "coRuler", header: "共主", nowrap: true, render: (r) => ruler(r.coRuler, r.coRulerRetro) },
          { key: "nextRuler", header: "次共主", nowrap: true, render: (r) => ruler(r.nextRuler, r.nextRulerRetro) },
          { key: "inside", header: "宫内星", render: (r) => planetList(r.inside) },
          { key: "nearCusp", header: "宫头前3°", render: (r) => planetList(r.nearCusp) },
        ]}
      />
    );
  }

  if (settings.view === "golden") {
    const start = transformKindDefinition(settings.kind).options?.includes("planet") ? pointName(settings.planet) : "白羊0°";
    return (
      <StudioProTable
        title="黄金分割点"
        note={`按本命盘算，从${start}量起；列出落点 1° 内的星。`}
        rows={result.golden || []}
        getRowKey={(_row, index) => String(index)}
        filters={[{ key: "hit", label: "仅看有星落点", predicate: (r) => r.near.length > 0 }]}
        columns={[
          { key: "lon", header: "黄经", nowrap: true, sortable: true, sortValue: (r) => r.lon, render: (r) => longitude(r.lon) },
          { key: "ratio", header: "比例", numeric: true, sortable: true, sortValue: (r) => r.ratio, render: (r) => numericText(r.ratio, 3) },
          { key: "extra", header: "四分投影", numeric: true, render: (r) => `+${r.extra}°` },
          {
            key: "near",
            header: "落点的星",
            render: (r) =>
              r.near.length ? <StudioDeltaBadge tone="angular">{planetList(r.near)}</StudioDeltaBadge> : "—",
          },
        ]}
      />
    );
  }

  return (
    <StudioProTable
      title="变换前后位置"
      note="本命与变换后的真实取数；悬停经度查看十进制值，点击行在左侧星盘高亮。"
      rows={posRows}
      columns={posColumns}
      {...rowHighlight}
      searchable
      filters={[{ key: "moved", label: "仅看有位移", predicate: (r) => Math.abs(r.shift) >= 0.01 }]}
      interactionHint="点击或悬停星体行，联动高亮左侧变换圆盘"
    />
  );
}
