import type { ZodiacResult } from "../labResults";
import { auxTableHighlightProps, degreeMinute, longitudeText, numericText, pointName } from "../labText";
import type { ZodiacSettings } from "./zodiacSettings";
import { StudioDeltaBadge, StudioProTable } from "../../../components/workbench/StudioProTable";

export function ZodiacTables({
  result,
  view,
  selectedId,
  hoveredId,
  onSelectId,
  onHoverId,
}: {
  result: ZodiacResult;
  view: ZodiacSettings["view"];
  selectedId?: string | null;
  hoveredId?: string | null;
  onSelectId?: (id: string) => void;
  onHoverId?: (id: string | null) => void;
}) {
  const rowHighlight = auxTableHighlightProps({ selectedId, hoveredId, onSelect: onSelectId, onHover: onHoverId });
  if (view === "around") {
    return (
      <StudioProTable
        title="上次与下次换星座"
        note="按真实赤经赤纬查星座边界。未查到的时刻显示 —。"
        rows={result.around}
        {...rowHighlight}
        searchable
        filters={[{ key: "retro", label: "仅看逆行", predicate: (r) => Boolean(r.retro) }]}
        columns={[
          { key: "id", header: "星", nowrap: true, render: (r) => pointName(r.id) },
          {
            key: "now",
            header: "现在",
            nowrap: true,
            render: (r) => (
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <span>{r.conName}</span>
                {r.retro ? <StudioDeltaBadge tone="caution">逆</StudioDeltaBadge> : null}
              </span>
            ),
          },
          {
            key: "last",
            header: "上次",
            nowrap: true,
            render: (r) =>
              r.last ? (
                <span className="xy-telemetry-num">
                  {r.last.date}
                  <span className="block text-[11px] text-xy-text-secondary">自 {r.last.fromName}</span>
                </span>
              ) : (
                "—"
              ),
          },
          {
            key: "next",
            header: "下次",
            nowrap: true,
            render: (r) =>
              r.next ? (
                <span className="xy-telemetry-num">
                  {r.next.date}
                  <span className="block text-[11px] text-xy-text-secondary">入 {r.next.toName}</span>
                </span>
              ) : (
                "—"
              ),
          },
        ]}
      />
    );
  }

  if (view === "year") {
    return (
      <StudioProTable
        title="此后一年的跨界"
        note="月亮太频繁不列；按时间顺序排列。"
        rows={result.year}
        {...rowHighlight}
        getRowKey={(row, idx) => `${row.date}-${row.id}-${idx}`}
        searchable
        emptyText="未来一年内无主要跨界记录"
        columns={[
          { key: "date", header: "时刻", numeric: true, align: "left", sortable: true, sortValue: (r) => r.date, render: (r) => r.date },
          { key: "id", header: "星", nowrap: true, sortable: true, sortValue: (r) => pointName(r.id), render: (r) => pointName(r.id) },
          { key: "change", header: "变化", nowrap: true, render: (r) => `${r.fromName} → ${r.toName}` },
        ]}
      />
    );
  }

  if (view === "houses13") {
    return (
      <StudioProTable
        title="十三宫"
        note={
          result.houses13Cusps.length
            ? `第 1 宫头 = 上升 ${numericText(result.houses13Cusps[0])}°。固定按十三星座甲本的座长排，不随版本变。`
            : "这张盘取不到上升，排不出十三宫。"
        }
        rows={result.rows.filter((row) => row.houses13)}
        {...rowHighlight}
        emptyText="缺少上升数据，无法排十三宫"
        columns={[
          { key: "id", header: "点", nowrap: true, render: (r) => pointName(r.id) },
          { key: "lon", header: "回归黄经", nowrap: true, render: (r) => <span className="xy-telemetry-num">{longitudeText(r.lon)}</span> },
          { key: "house", header: "宫", numeric: true, sortable: true, sortValue: (r) => r.houses13!.house, render: (r) => `${r.houses13!.house}宫` },
          { key: "deg", header: "离宫头", numeric: true, render: (r) => degreeMinute(r.houses13!.deg) },
          { key: "eq", header: "折30°", numeric: true, render: (r) => degreeMinute(r.houses13!.fraction * 30) },
          { key: "cusp", header: "本宫宫头", nowrap: true, render: (r) => <span className="xy-telemetry-num">{longitudeText(result.houses13Cusps[r.houses13!.house - 1])}</span> },
        ]}
      />
    );
  }

  return (
    <StudioProTable
      title="各点落段"
      note={`银心回归黄经 ${numericText(result.galacticCenter)}°；带 * 表示位于黄道外天文星座。点击行联动高亮黄道环。`}
      rows={result.rows}
      {...rowHighlight}
      searchable
      filters={[{ key: "off", label: "仅看黄道外 (*)", predicate: (r) => !r.onZodiac }]}
      interactionHint="点击或悬停行，联动高亮左侧黄道环星曜"
      columns={[
        {
          key: "id",
          header: "点",
          nowrap: true,
          sortable: true,
          sortValue: (r) => pointName(r.id),
          searchValue: (r) => `${r.id} ${pointName(r.id)} ${r.conName}`,
          render: (r) => <strong className="font-semibold">{pointName(r.id)}</strong>,
        },
        {
          key: "lon",
          header: "回归黄经",
          nowrap: true,
          sortable: true,
          sortValue: (r) => r.lon,
          render: (r) => <span className="xy-telemetry-num">{longitudeText(r.lon)}</span>,
        },
        {
          key: "ver",
          header: "本版本",
          nowrap: true,
          render: (r) => {
            const seg = r.versions[result.version];
            return seg ? <span className="xy-telemetry-num">{seg.sign} {degreeMinute(seg.deg)}</span> : "—";
          },
        },
        {
          key: "eq",
          header: "折算",
          numeric: true,
          render: (r) => {
            const seg = r.versions[result.version];
            return seg ? degreeMinute(seg.equalDeg) : "—";
          },
        },
        {
          key: "con",
          header: "88星座",
          nowrap: true,
          sortable: true,
          sortValue: (r) => r.conName,
          render: (r) =>
            r.onZodiac ? (
              <span>{r.conName}</span>
            ) : (
              <StudioDeltaBadge tone="shift">{r.conName} *</StudioDeltaBadge>
            ),
        },
        {
          key: "gal",
          header: "银河黄道",
          nowrap: true,
          render: (r) => (r.galactic ? <span className="xy-telemetry-num">{r.galactic.sign} {degreeMinute(r.galactic.deg)}</span> : "—"),
        },
      ]}
    />
  );
}
